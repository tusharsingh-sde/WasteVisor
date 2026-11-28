"""Unit tests for Neon Auth asymmetric JWT verification and atomic guest session claiming."""

import time
from collections.abc import Iterator
from pathlib import Path
from unittest.mock import MagicMock, patch

import jwt
import pytest
from app.core.config import Settings
from app.main import create_app
from cryptography.hazmat.primitives.asymmetric import ed25519
from fastapi.testclient import TestClient

PRIVATE_KEY = ed25519.Ed25519PrivateKey.generate()
PUBLIC_KEY = PRIVATE_KEY.public_key()


def create_test_token(
    sub: str = "usr_test_123", exp_offset: int = 3600, aud: str | None = None
) -> str:
    """Create a signed EdDSA JWT for testing."""
    payload = {
        "sub": sub,
        "exp": int(time.time()) + exp_offset,
        "iat": int(time.time()),
    }
    if aud:
        payload["aud"] = aud
    return jwt.encode(payload, PRIVATE_KEY, algorithm="EdDSA")


@pytest.fixture
def mock_jwks():
    """Mock PyJWKClient to return our test public key without network calls."""
    mock_key = MagicMock()
    mock_key.key = PUBLIC_KEY
    mock_client = MagicMock()
    mock_client.get_signing_key_from_jwt.return_value = mock_key

    with patch("app.core.auth.get_jwks_client", return_value=mock_client):
        yield mock_client


@pytest.fixture
def client(tmp_path: Path) -> Iterator[TestClient]:
    """Build an API test client with lifespan context and isolated in-memory DB."""
    settings = Settings(
        _env_file=None,
        demo_mode=False,
        database_url="sqlite:///:memory:",
        db_path=str(tmp_path / "unused.db"),
        neon_auth_base_url="https://auth.example.com/neondb/auth",
        max_upload_size_bytes=5 * 1024 * 1024,
    )
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def test_guest_mode_without_auth_header(client: TestClient) -> None:
    """Requests with no Authorization header operate cleanly in guest mode."""
    res = client.get("/api/impact", headers={"X-Session-Id": "guest_mode_sess"})
    assert res.status_code == 200
    data = res.json()
    assert "kg_diverted" in data
    assert data["kg_diverted"]["value"] == 0.0


def test_invalid_auth_header_format(client: TestClient) -> None:
    """Non-Bearer or malformed Authorization headers return 401 unauthorized."""
    res = client.get("/api/impact", headers={"Authorization": "Basic 12345"})
    assert res.status_code == 401
    err = res.json()["error"]
    assert err["code"] == "unauthorized"


def test_expired_jwt_rejected(client: TestClient, mock_jwks: MagicMock) -> None:
    """Expired tokens are rejected with 401."""
    expired_token = create_test_token(exp_offset=-3600)
    res = client.get("/api/impact", headers={"Authorization": f"Bearer {expired_token}"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_valid_jwt_authenticated_access(client: TestClient, mock_jwks: MagicMock) -> None:
    """Valid JWT authenticates and scopes impact to the user."""
    token = create_test_token(sub="usr_neon_999")
    res = client.get("/api/impact", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["kg_diverted"]["value"] == 0.0


def test_valid_jwt_with_neon_audience_claim(client: TestClient, mock_jwks: MagicMock) -> None:
    """Real Neon Better Auth tokens carrying an 'aud' claim authenticate successfully."""
    token = create_test_token(sub="usr_neon_with_aud", aud="neon-auth-wastevisor")
    res = client.get("/api/impact", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["kg_diverted"]["value"] == 0.0


def test_claim_session_requires_auth(client: TestClient) -> None:
    """Unauthenticated requests to /api/auth/claim-session fail with 401."""
    res = client.post("/api/auth/claim-session", json={"session_id": "sess_guest_1"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_guest_to_account_merge_flow(client: TestClient, mock_jwks: MagicMock) -> None:
    """Full lifecycle: guest logs item, signs up, claims session, and history merges seamlessly."""
    session_id = "temp_guest_flow_session"
    user_id = "usr_signed_up_456"
    auth_header = {"Authorization": f"Bearer {create_test_token(sub=user_id)}"}

    # 1. Guest logs an action
    log_res = client.post(
        "/api/actions/complete",
        json={
            "item": "old_smartphone",
            "condition": "working",
            "action_type": "resale",
            "recovered_value_inr": 3500.0,
        },
        headers={"X-Session-Id": session_id},
    )
    assert log_res.status_code == 201
    entry_id = log_res.json()["history_entry"]["id"]

    # 2. Guest sees 1 entry in history
    guest_history = client.get("/api/history", headers={"X-Session-Id": session_id})
    assert guest_history.status_code == 200
    assert guest_history.json()["total"] == 1

    # 3. Signed-in user initially sees 0 entries
    user_history_before = client.get("/api/history", headers=auth_header)
    assert user_history_before.status_code == 200
    assert user_history_before.json()["total"] == 0

    # 4. User claims the guest session
    claim_res = client.post(
        "/api/auth/claim-session",
        json={"session_id": session_id},
        headers=auth_header,
    )
    assert claim_res.status_code == 200
    claim_data = claim_res.json()
    assert claim_data["claimed_count"] == 1
    assert claim_data["user_id"] == user_id
    assert claim_data["session_id"] == session_id

    # 5. User now sees the merged action in their account history
    user_history_after = client.get("/api/history", headers=auth_header)
    assert user_history_after.status_code == 200
    assert user_history_after.json()["total"] == 1
    assert user_history_after.json()["items"][0]["id"] == entry_id

    # 6. Guest session query now returns 0 (since user_id is no longer NULL)
    guest_history_after = client.get("/api/history", headers={"X-Session-Id": session_id})
    assert guest_history_after.status_code == 200
    assert guest_history_after.json()["total"] == 0

    # 7. User can delete their merged action
    del_res = client.delete(f"/api/history/{entry_id}", headers=auth_header)
    assert del_res.status_code == 204

    user_history_final = client.get("/api/history", headers=auth_header)
    assert user_history_final.json()["total"] == 0
