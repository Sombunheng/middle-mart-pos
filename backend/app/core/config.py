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
