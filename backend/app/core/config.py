import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

SECRET_KEY = os.getenv("SECRET_KEY")

ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_MINUTES = 60
# Uploaded files (product photos) live in backend/uploads and are served at /uploads
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"

# Backups (see app/services/backup_service.py)
BACKUP_DIR = Path(os.getenv("BACKUP_DIR") or Path(__file__).resolve().parents[2] / "backups").expanduser()
# Optional second copy in a cloud-synced folder (e.g. Google Drive for desktop)
BACKUP_CLOUD_DIR = Path(os.environ["BACKUP_CLOUD_DIR"]).expanduser() if os.getenv("BACKUP_CLOUD_DIR") else None
BACKUP_EVERY_HOURS = float(os.getenv("BACKUP_EVERY_HOURS", "24"))  # 0 turns automatic backups off
BACKUP_KEEP = int(os.getenv("BACKUP_KEEP", "30"))  # automatic backups to keep
PG_BIN_DIR = os.getenv("PG_BIN_DIR")  # folder with pg_dump/pg_restore/psql, if not found automatically

# Telegram alerts to the admin (see app/services/telegram_service.py). Optional.
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID")
