"""
Safe additive migration for an existing WORLDVEST database.
Run from backend folder after activating the virtual environment:
    python migrate_additive.py

This creates missing tables only. It does not drop, truncate, or rewrite
existing countries or their current columns.
"""
from app.database import Base, engine
from app import models  # noqa: F401 - registers all SQLAlchemy models

if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    print("Migration complete: missing WORLDVEST tables created; existing data preserved.")
