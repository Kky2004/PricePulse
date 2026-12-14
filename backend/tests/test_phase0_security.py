import uuid

import pytest

from app.database import SessionLocal
from app.models.user import User
from app.services.security import is_bcrypt_hash


def _signup(client, password="correct-horse-1"):
    email = f"user-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post("/auth/signup", json={"full_name": "Test", "email": email, "password": password})
    assert r.status_code == 201, r.text
    return email, password


def _token(client, email, password):
    r = client.post("/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_password_is_stored_as_bcrypt_hash(client):
    email, password = _signup(client)
    db = SessionLocal()
    try:
        stored = db.query(User).filter(User.email == email).one().password_hash
    finally:
        db.close()
    assert stored != password
    assert is_bcrypt_hash(stored)


def test_login_works_with_correct_password(client):
    email, password = _signup(client)
    _token(client, email, password)


def test_unknown_email_and_wrong_password_give_identical_error(client):
    email, _ = _signup(client)
    wrong_pw = client.post("/auth/login", json={"email": email, "password": "nope-nope-nope"})
    unknown = client.post("/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-nope"})
    assert wrong_pw.status_code == unknown.status_code == 401
    assert wrong_pw.json() == unknown.json()


def test_password_over_72_bytes_rejected(client):
    r = client.post("/auth/signup", json={"full_name": "T", "email": "long@example.com", "password": "x" * 73})
    assert r.status_code == 422


def test_me_requires_valid_token(client):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    email, password = _signup(client)
    r = client.get("/auth/me", headers=_token(client, email, password))
    assert r.status_code == 200 and r.json()["email"] == email


@pytest.mark.parametrize(
    "method,url,body",
    [
        ("post", "/products/", {"title": "T", "category": "C", "brand": "B"}),
        ("post", "/listings", {"product_id": 1, "platform": "Amazon", "price": 1.0}),
        ("put", "/listings/1", {"product_id": 1, "platform": "Amazon", "price": 1.0}),
        ("delete", "/listings/1", None),
        ("post", "/price-history", {"product_listing_id": 1, "price": 1.0}),
        ("post", "/history/iphone", None),
        ("get", "/history/", None),
        ("delete", "/history/1", None),
    ],
)
def test_protected_routes_reject_anonymous(client, method, url, body):
    kwargs = {"json": body} if body is not None else {}
    assert getattr(client, method)(url, **kwargs).status_code == 401


def test_search_history_is_per_user(client):
    a = _token(client, *_signup(client))
    b = _token(client, *_signup(client))

    assert client.post("/history/pixel", headers=a).status_code == 200
    assert client.post("/history/galaxy", headers=b).status_code == 200

    a_items = client.get("/history/", headers=a).json()
    b_items = client.get("/history/", headers=b).json()
    assert [i["product_name"] for i in a_items] == ["pixel"]
    assert [i["product_name"] for i in b_items] == ["galaxy"]

    # B cannot delete A's item; it looks the same as a missing one.
    assert client.delete(f"/history/{a_items[0]['id']}", headers=b).status_code == 404
    assert client.delete(f"/history/{a_items[0]['id']}", headers=a).status_code == 200


def test_anonymous_dashboard_shows_no_searches(client):
    a = _token(client, *_signup(client))
    client.post("/history/secret-query", headers=a)
    r = client.get("/dashboard/stats")
    assert r.status_code == 200
    assert r.json()["recentSearches"] == [] and r.json()["totalSearches"] == 0
    mine = client.get("/dashboard/stats", headers=a).json()
    assert "secret-query" in mine["recentSearches"]
