"""One-time migration: replace plain-text passwords in users.password_hash with bcrypt hashes.

Safe to run more than once: rows that already hold a bcrypt hash are skipped.
Users keep logging in with the same password. Nothing is deleted.

    cd backend
    venv/Scripts/python.exe -m scripts.hash_existing_passwords            # dry run (default)
    venv/Scripts/python.exe -m scripts.hash_existing_passwords --apply    # write changes
"""
import sys

from app.database import SessionLocal
from app.models.user import User
from app.services.security import hash_password, is_bcrypt_hash


def main(apply: bool) -> None:
    db = SessionLocal()
    try:
        users = db.query(User).all()
        to_fix = [u for u in users if not is_bcrypt_hash(u.password_hash or "")]
        print(f"{len(users)} users, {len(to_fix)} with plain-text passwords.")
        if not apply:
            print("Dry run: nothing changed. Re-run with --apply to hash them.")
            return
        for u in to_fix:
            # Never print the password itself, only counts.
            u.password_hash = hash_password(u.password_hash)
        db.commit()
        print(f"Hashed {len(to_fix)} passwords.")
    finally:
        db.close()


if __name__ == "__main__":
    main(apply="--apply" in sys.argv)
