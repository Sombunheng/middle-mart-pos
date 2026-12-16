"""
Backups of the shop's data.

A backup is one .zip file holding:
  - database.dump  the whole PostgreSQL database (pg_dump custom format)
  - uploads/       the uploaded files (product photos)
  - info.json      when it was made, by whom, and the database schema version

Backups are kept in BACKUP_DIR (backend/backups unless set in .env). Point
BACKUP_DIR at a folder synced to the cloud (Google Drive, iCloud, Dropbox) or
on a USB drive so a copy survives if this computer breaks.

An automatic backup is made every BACKUP_EVERY_HOURS hours while the API is
running. Only the newest BACKUP_KEEP automatic backups are kept; backups made
by hand are never deleted automatically.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import zipfile
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.engine import make_url

from app.core.config import (
    BACKUP_DIR,
    BACKUP_EVERY_HOURS,
    BACKUP_KEEP,
    DATABASE_URL,
    PG_BIN_DIR,
    UPLOAD_DIR,
)
from app.core.database import engine

BACKEND_DIR = Path(__file__).resolve().parents[2]

# kinds: manual, auto, pre-restore (made just before a restore), uploaded
NAME_RE = re.compile(r"^middlemart-(\d{8}-\d{6})-(manual|auto|pre-restore|uploaded)(-\d+)?\.zip$")

# Only one backup or restore at a time
_lock = threading.Lock()


class BackupError(Exception):
    pass


@dataclass
class BackupInfo:
    name: str
    kind: str
    created_at: datetime
    size_bytes: int
    created_by: str | None
    schema_revision: str | None


# ---------------- PostgreSQL tools ----------------

def _pg_env() -> dict[str, str]:
    """Connection details for pg_dump / pg_restore, passed as environment
    variables so the password never shows in a process list."""
    url = make_url(DATABASE_URL)
    env = dict(os.environ)
    if url.host:
        env["PGHOST"] = url.host
    if url.port:
        env["PGPORT"] = str(url.port)
    if url.username:
        env["PGUSER"] = url.username
    if url.password:
        env["PGPASSWORD"] = url.password
    if url.database:
        env["PGDATABASE"] = url.database
    return env


def _server_major() -> int:
    with engine.connect() as conn:
        return int(conn.execute(text("SHOW server_version_num")).scalar()) // 10000


def _tool_major(path: str) -> int | None:
    try:
        out = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.TimeoutExpired):
        return None
    # e.g. "pg_dump (PostgreSQL) 17.2 (Homebrew)"
    m = re.search(r"\)\s*(\d+)", out)
    return int(m.group(1)) if m else None


def _candidate_dirs() -> list[Path]:
    dirs: list[Path] = []
    if PG_BIN_DIR:
        dirs.append(Path(PG_BIN_DIR))
    on_path = shutil.which("pg_dump")
    if on_path:
        dirs.append(Path(on_path).resolve().parent)
    for root in ("/opt/homebrew/opt", "/usr/local/opt"):
        dirs += sorted(Path(root).glob("postgresql@*/bin"), reverse=True)
        dirs.append(Path(root) / "postgresql/bin")
    dirs += sorted(Path("/Applications/Postgres.app/Contents/Versions").glob("*/bin"), reverse=True)
    dirs += sorted(Path("/usr/lib/postgresql").glob("*/bin"), reverse=True)
    dirs += sorted(Path("C:/Program Files/PostgreSQL").glob("*/bin"), reverse=True)
    return dirs


def find_pg_tools() -> tuple[str, str]:
    """Paths to pg_dump and pg_restore that can work with this database.

    pg_dump refuses to dump a server newer than itself, so look for one whose
    version is the server's version or newer (the same version preferred)."""
    server = _server_major()
    exe = ".exe" if sys.platform == "win32" else ""
    best: tuple[int, Path] | None = None
    for d in _candidate_dirs():
        dump, restore = d / f"pg_dump{exe}", d / f"pg_restore{exe}"
        if not (dump.is_file() and restore.is_file()):
            continue
        major = _tool_major(str(dump))
        if major is None or major < server:
            continue
        if major == server:
            return str(dump), str(restore)
        if best is None or major < best[0]:
            best = (major, d)
    if best:
        return str(best[1] / f"pg_dump{exe}"), str(best[1] / f"pg_restore{exe}")
    raise BackupError(
        f"Could not find pg_dump version {server} or newer (the database is PostgreSQL {server}). "
        f"Install it, or set PG_BIN_DIR in backend/.env to the folder that has pg_dump."
    )


def _schema_revision() -> str | None:
    try:
        with engine.connect() as conn:
            return conn.execute(text("SELECT version_num FROM alembic_version")).scalar()
    except Exception:
        return None


# ---------------- Files ----------------

def backup_dir() -> Path:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    return BACKUP_DIR


def backup_path(name: str) -> Path:
    """Path of a backup by its file name; refuses anything that isn't one of
    our backup names (so a request can't reach other files)."""
    if not NAME_RE.match(name):
        raise BackupError("Unknown backup.")
    path = backup_dir() / name
    if not path.is_file():
        raise BackupError("That backup no longer exists.")
    return path


def _new_name(kind: str, when: datetime) -> Path:
    stamp = when.strftime("%Y%m%d-%H%M%S")
    path = backup_dir() / f"middlemart-{stamp}-{kind}.zip"
    n = 2
    while path.exists():
        path = backup_dir() / f"middlemart-{stamp}-{kind}-{n}.zip"
        n += 1
    return path


def _read_info(path: Path) -> dict:
    try:
        with zipfile.ZipFile(path) as z:
            return json.loads(z.read("info.json"))
    except Exception:
        return {}


def list_backups() -> list[BackupInfo]:
    items = []
    for path in backup_dir().glob("middlemart-*.zip"):
        m = NAME_RE.match(path.name)
        if not m:
            continue
        info = _read_info(path)
        items.append(
            BackupInfo(
                name=path.name,
                kind=m.group(2),
                created_at=datetime.strptime(m.group(1), "%Y%m%d-%H%M%S"),
                size_bytes=path.stat().st_size,
                created_by=info.get("created_by"),
                schema_revision=info.get("schema_revision"),
            )
        )
    items.sort(key=lambda b: (b.created_at, b.name), reverse=True)
    return items


def delete_backup(name: str) -> None:
    backup_path(name).unlink()


# ---------------- Create ----------------

def create_backup(kind: str = "manual", created_by: str | None = None) -> BackupInfo:
    with _lock:
        return _create_backup(kind, created_by)


def _create_backup(kind: str, created_by: str | None) -> BackupInfo:
    pg_dump, _ = find_pg_tools()
    now = datetime.now()
    final = _new_name(kind, now)
    partial = final.with_suffix(".zip.partial")

    with tempfile.TemporaryDirectory() as tmp:
        dump_file = Path(tmp) / "database.dump"
        result = subprocess.run(
            [pg_dump, "--format=custom", "--no-owner", "--no-privileges", f"--file={dump_file}"],
            env=_pg_env(),
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise BackupError(f"pg_dump failed: {result.stderr.strip()[:500]}")

        info = {
            "app": "middlemart-pos",
            "format": 1,
            "created_at": now.isoformat(timespec="seconds"),
            "kind": kind,
            "created_by": created_by,
            "schema_revision": _schema_revision(),
        }
        try:
            with zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("info.json", json.dumps(info, indent=2))
                # The dump is already compressed
                z.write(dump_file, "database.dump", compress_type=zipfile.ZIP_STORED)
                if UPLOAD_DIR.is_dir():
                    for f in UPLOAD_DIR.rglob("*"):
                        if f.is_file() and f.name != ".gitkeep":
                            z.write(f, "uploads/" + f.relative_to(UPLOAD_DIR).as_posix())
            # Only a finished file gets a backup name
            partial.replace(final)
        finally:
            partial.unlink(missing_ok=True)

    if kind == "auto":
        _prune_auto()
    return next(b for b in list_backups() if b.name == final.name)


def _prune_auto() -> None:
    autos = [b for b in list_backups() if b.kind == "auto"]
    for b in autos[BACKUP_KEEP:]:
        (backup_dir() / b.name).unlink(missing_ok=True)


# ---------------- Upload ----------------

def check_backup_file(path: Path) -> dict:
    """Make sure a file is one of our backups; returns its info.json."""
    try:
        with zipfile.ZipFile(path) as z:
            names = set(z.namelist())
            if "database.dump" not in names or "info.json" not in names:
                raise BackupError("This is not a Middle Mart backup file.")
            for n in names:
                if n.startswith("/") or ".." in Path(n).parts:
                    raise BackupError("This backup file is damaged.")
            info = json.loads(z.read("info.json"))
    except zipfile.BadZipFile:
        raise BackupError("This is not a Middle Mart backup file.")
    if info.get("app") != "middlemart-pos":
        raise BackupError("This is not a Middle Mart backup file.")
    return info


def save_uploaded(src: Path) -> BackupInfo:
    check_backup_file(src)
    final = _new_name("uploaded", datetime.now())
    shutil.move(str(src), final)
    return next(b for b in list_backups() if b.name == final.name)


# ---------------- Restore ----------------

def _code_head_revision() -> str | None:
    try:
        from alembic.config import Config
        from alembic.script import ScriptDirectory

        cfg = Config(str(BACKEND_DIR / "alembic.ini"))
        return ScriptDirectory.from_config(cfg).get_current_head()
    except Exception:
        return None


def restore_backup(name: str, restored_by: str | None = None) -> dict:
    """Replace ALL current data with the backup's. A safety backup of the
    current data is made first, so a restore can itself be undone."""
    with _lock:
        path = backup_path(name)
        check_backup_file(path)
        pg_dump, pg_restore = find_pg_tools()
        psql = str(Path(pg_dump).with_name(Path(pg_dump).name.replace("pg_dump", "psql")))
        if not Path(psql).is_file():
            raise BackupError(f"Could not find psql next to {pg_dump}.")

        safety = _create_backup("pre-restore", restored_by)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            with zipfile.ZipFile(path) as z:
                z.extractall(tmp_dir)

            # Turn the dump into SQL, then run it after wiping the current
            # data, all in ONE transaction: if anything fails, the database
            # is left exactly as it was.
            sql_file = tmp_dir / "restore.sql"
            with open(sql_file, "w", encoding="utf-8") as out:
                out.write("SET lock_timeout = '30s';\n")
                out.write("DROP SCHEMA public CASCADE;\nCREATE SCHEMA public;\n")
            with open(sql_file, "a", encoding="utf-8") as out:
                result = subprocess.run(
                    [pg_restore, "--no-owner", "--no-privileges", "--file=-", str(tmp_dir / "database.dump")],
                    stdout=out,
                    stderr=subprocess.PIPE,
                    text=True,
                )
            if result.returncode != 0:
                raise BackupError(f"Could not read the backup: {result.stderr.strip()[:500]}")

            # Close our pooled connections so they don't hold locks
            engine.dispose()
            result = subprocess.run(
                [psql, "--no-psqlrc", "--quiet", "--single-transaction", "-v", "ON_ERROR_STOP=1",
                 f"--file={sql_file}"],
                env=_pg_env(),
                capture_output=True,
                text=True,
            )
            if result.returncode != 0:
                raise BackupError(
                    "Restore failed, nothing was changed: " + result.stderr.strip()[-500:]
                )

            # Photos: replace with the backup's
            if UPLOAD_DIR.is_dir():
                for f in UPLOAD_DIR.iterdir():
                    if f.name == ".gitkeep":
                        continue
                    shutil.rmtree(f) if f.is_dir() else f.unlink()
            src_uploads = tmp_dir / "uploads"
            if src_uploads.is_dir():
                shutil.copytree(src_uploads, UPLOAD_DIR, dirs_exist_ok=True)
            (UPLOAD_DIR / "products").mkdir(parents=True, exist_ok=True)

        # An older backup may be missing newer tables or columns: bring the
        # database up to the version this code expects.
        warning = None
        if _schema_revision() != _code_head_revision():
            up = subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                cwd=BACKEND_DIR,
                capture_output=True,
                text=True,
            )
            if up.returncode != 0:
                warning = (
                    "Data restored, but updating it to this version of the app failed. "
                    "Run 'alembic upgrade head' in the backend folder. "
                    + up.stderr.strip()[-300:]
                )

        return {"restored": name, "safety_backup": safety.name, "warning": warning}


# ---------------- Automatic backups ----------------

def _last_auto() -> datetime | None:
    autos = [b for b in list_backups() if b.kind == "auto"]
    return autos[0].created_at if autos else None


def next_auto_at() -> datetime | None:
    if BACKUP_EVERY_HOURS <= 0:
        return None
    last = _last_auto()
    return (last + timedelta(hours=BACKUP_EVERY_HOURS)) if last else datetime.now()


def _auto_loop(stop: threading.Event) -> None:
    # Wait a little after start-up, then check every 10 minutes
    if stop.wait(60):
        return
    while True:
        try:
            due = next_auto_at()
            if due is not None and datetime.now() >= due:
                create_backup("auto", "automatic")
                print(f"[backup] automatic backup made in {backup_dir()}", flush=True)
        except Exception as e:  # keep the loop alive; try again later
            print(f"[backup] automatic backup failed: {e}", flush=True)
        if stop.wait(600):
            return


def start_auto_backups() -> threading.Event | None:
    """Start the automatic-backup thread. Returns an event that stops it."""
    if BACKUP_EVERY_HOURS <= 0:
        return None
    stop = threading.Event()
    threading.Thread(target=_auto_loop, args=(stop,), daemon=True, name="auto-backup").start()
    return stop
