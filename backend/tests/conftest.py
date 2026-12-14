"""Test setup: point the app at a throwaway SQLite file BEFORE it is imported,
so tests never touch the real Supabase database. load_dotenv() does not
override variables that are already set, so these win over app/.env."""
import os
import sys
import tempfile

_db_file = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DB_URL"] = f"sqlite:///{_db_file}"
os.environ["JWT_SECRET_KEY"] = "test-only-secret"

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402  (creates tables on the SQLite file)


@pytest.fixture(scope="session")
def client():
    return TestClient(app)
