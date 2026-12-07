import os

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.user import User
from app.models.role import Role
from app.core.security import hash_password


def create_admin():
    db: Session = SessionLocal()

    try:
        role = db.query(Role).filter(
            Role.name == "admin"
        ).first()

        if not role:
            role = Role(name="admin")
            db.add(role)
            db.flush()

        existing_user = db.query(User).filter(
            User.username == "admin"
        ).first()

        if existing_user:
            print("Admin user already exists")
            return

        admin = User(
            username="admin",
            password_hash=hash_password(os.environ["ADMIN_PASSWORD"]),
            full_name="System Administrator",
            role_id=role.id,
            is_active=True,
        )

        db.add(admin)
        db.commit()

        print("Admin created successfully")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    create_admin()