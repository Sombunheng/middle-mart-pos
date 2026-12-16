"""
Back up or restore the shop's data from the command line.

    python backup.py                 make a backup now
    python backup.py list            list backups
    python backup.py restore NAME    replace ALL data with backup NAME
                                     (a backup of the current data is made first)

Backups are saved in BACKUP_DIR (backend/backups unless set in .env).
"""

import sys

from app.services import backup_service
from app.services.backup_service import BackupError


def main() -> int:
    args = sys.argv[1:]
    try:
        if not args or args[0] == "create":
            b = backup_service.create_backup("manual", "command line")
            print(f"Backup made: {backup_service.backup_dir() / b.name} ({b.size_bytes / 1e6:.1f} MB)")
        elif args[0] == "list":
            print(f"Folder: {backup_service.backup_dir()}")
            for b in backup_service.list_backups():
                print(f"  {b.name}  {b.size_bytes / 1e6:7.1f} MB  {b.kind}")
        elif args[0] == "restore" and len(args) == 2:
            answer = input(f"This replaces ALL current data with {args[1]}. Type RESTORE to go on: ")
            if answer.strip() != "RESTORE":
                print("Cancelled.")
                return 1
            result = backup_service.restore_backup(args[1], "command line")
            print(f"Restored. The data from before is saved as {result['safety_backup']}.")
            if result["warning"]:
                print(result["warning"])
        else:
            print(__doc__)
            return 1
    except BackupError as e:
        print(f"Error: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
