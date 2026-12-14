"""Password hashing.

We call the `bcrypt` library directly instead of passlib: passlib is
unmaintained and breaks with bcrypt >= 4.1. bcrypt salts each hash itself
and is deliberately slow, which makes brute-forcing a leaked hash expensive.
"""
import bcrypt

# bcrypt only looks at the first 72 bytes of a password and silently ignores
# the rest. We reject longer passwords instead of letting two different
# passwords produce the same hash.
MAX_PASSWORD_BYTES = 72


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        # Stored value is not a valid bcrypt hash (e.g. a legacy plain-text row).
        return False


def is_bcrypt_hash(value: str) -> bool:
    return value.startswith(("$2a$", "$2b$", "$2y$")) and len(value) == 60


# A real hash of a random string. On "unknown email" we still run one bcrypt
# check against it, so both failure paths take about the same time and an
# attacker can't use response time to find out which emails are registered.
DUMMY_HASH = hash_password("timing-equaliser-not-a-real-password")
