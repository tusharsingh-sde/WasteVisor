"""Slice 5 API behavior tests with isolated SQLite storage."""

from collections.abc import Iterator

import pytest
from app.core.config import Settings
from app.main import create_app
from app.schemas.identification import Identification
from app.schemas.knowledge import Condition
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path) -> Iterator[TestClient]:
    """Build an API instance with an isolated in-memory database."""
    settings = Settings(
        _env_file=None,
        demo_mode=False,
        database_url="sqlite:///:memory:",
        db_path=str(tmp_path / "unused.db"),
        max_upload_size_bytes=5 * 1024 * 1024,
    )
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def test_identify_returns_structured_confirmation_fallback(client, monkeypatch) -> None:
    async def fallback(*_args, **_kwargs):
        return Identification(
            item="unknown",
            material=[],
            category="unknown",
            condition=Condition.UNKNOWN,
            hazard_flags=[],
            confidence=0,
            needs_confirmation=True,
            safe_guidance="Keep separate until confirmed.",
        )

    monkeypatch.setattr("app.api.identify.identify_image", fallback)

    response = client.post(
        "/api/identify",
        files={"image": ("sample.png", b"sample-image", "image/png")},
    )

    assert response.status_code == 200
    assert response.json()["identification"]["needs_confirmation"] is True
    assert response.json()["demo"]["is_demo"] is False


def test_identify_rejects_unsupported_mime_type(client) -> None:
    response = client.post(
        "/api/identify",
        files={"image": ("sample.gif", b"GIF89a", "image/gif")},
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "bad_request"


def test_identify_rejects_upload_over_five_megabytes(client) -> None:
    response = client.post(
        "/api/identify",
        files={"image": ("large.jpg", b"x" * (5 * 1024 * 1024 + 1), "image/jpeg")},
    )

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "payload_too_large"


def test_recommend_returns_ranked_action_and_unknown_fallback(client) -> None:
    known = client.post(
        "/api/recommend",
        json={"item": "old_smartphone", "condition": "working"},
    )
    unknown = client.post(
        "/api/recommend",
        json={"item": "unlisted_item", "condition": "unknown"},
    )

    assert known.status_code == 200
    assert known.json()["recommended_actions"][0]["action_type"] == "resale"
    assert known.json()["recommended_actions"][0]["impact"]["is_estimate"] is True
    assert unknown.json()["needs_confirmation"] is True
    assert unknown.json()["safe_guidance"]


def test_completed_actions_persist_and_update_impact_totals(client) -> None:
    completion = client.post(
        "/api/actions/complete",
        json={
            "item": "old_smartphone",
            "condition": "working",
            "action_type": "resale",
            "recovered_value_inr": 3500,
        },
    )
    history = client.get("/api/history")
    impact = client.get("/api/impact")

    assert completion.status_code == 201
    assert completion.json()["totals"]["kg_diverted"]["is_estimate"] is True
    assert history.json()["total"] == 1
    assert history.json()["items"][0]["action_type"] == "resale"
    assert impact.json()["kg_diverted"]["value"] == 0.18
    assert impact.json()["co2e_saved_kg"]["is_estimate"] is True
    assert impact.json()["recovered_value_inr"]["value"] == 3500


def test_rejects_action_not_eligible_for_item_and_condition(client) -> None:
    response = client.post(
        "/api/actions/complete",
        json={
            "item": "household_battery",
            "condition": "dead",
            "action_type": "recycling",
        },
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_items_endpoint_lists_supported_conditions(client) -> None:
    response = client.get("/api/items")
    items = {item["id"]: item for item in response.json()["items"]}

    assert len(items) == 14
    assert items["old_smartphone"]["conditions"] == ["working", "damaged", "dead", "unknown"]


def test_demo_sample_list_and_cached_identification(client) -> None:
    client.app.state.settings.demo_mode = True
    sample_list = client.get("/api/demo/samples")
    sample_ids = {sample["id"] for sample in sample_list.json()["samples"]}

    assert sample_ids == {"smartphone_working", "food_scraps", "used_battery"}
    image_response = client.get("/samples/smartphone_working.jpg")
    assert image_response.status_code == 200
    identification = client.post(
        "/api/identify",
        data={"sample_id": "smartphone_working"},
        files={"image": ("smartphone.jpg", b"sample image bytes", "image/jpeg")},
    )

    assert identification.status_code == 200
    assert identification.json()["identification"]["item"] == "old_smartphone"
    assert identification.json()["demo"] == {
        "is_demo": True,
        "sample_id": "smartphone_working",
    }


def test_hazard_override_works_end_to_end_across_recommend_and_complete(client) -> None:
    rec = client.post(
        "/api/recommend",
        json={
            "item": "old_smartphone",
            "condition": "working",
            "hazard_flags": ["swollen_battery"],
        },
    )
    assert rec.status_code == 200
    assert rec.json()["recommended_actions"][0]["action_type"] == "authorized_disposal"
    assert rec.json()["recommended_actions"][0]["safety_warning"]

    unsafe_complete = client.post(
        "/api/actions/complete",
        json={
            "item": "old_smartphone",
            "condition": "working",
            "action_type": "resale",
            "hazard_flags": ["swollen_battery"],
        },
    )
    assert unsafe_complete.status_code == 422

    safe_complete = client.post(
        "/api/actions/complete",
        json={
            "item": "old_smartphone",
            "condition": "working",
            "action_type": "authorized_disposal",
            "hazard_flags": ["swollen_battery"],
        },
    )
    assert safe_complete.status_code == 201


def test_completed_disposal_persists_action_scaled_co2e(client) -> None:
    completion = client.post(
        "/api/actions/complete",
        json={
            "item": "old_smartphone",
            "condition": "dead",
            "action_type": "authorized_disposal",
        },
    )
    impact = client.get("/api/impact")

    assert completion.status_code == 201
    assert impact.json()["co2e_saved_kg"]["value"] == 3.5


def test_recommend_supports_category_fallback_for_unlisted_item(client) -> None:
    response = client.post(
        "/api/recommend",
        json={
            "item": "old_headphones",
            "condition": "dead",
            "category": "e_waste",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["needs_confirmation"] is True
    assert body["recommended_actions"][0]["action_type"] == "authorized_disposal"
    assert body["recommended_actions"][0]["impact"] is None


def test_sessions_are_isolated_for_history_impact_and_delete(client) -> None:
    headers_a = {"X-Session-Id": "session-alpha-01"}
    headers_b = {"X-Session-Id": "session-beta-02"}

    created = client.post(
        "/api/actions/complete",
        headers=headers_a,
        json={
            "item": "old_smartphone",
            "condition": "working",
            "action_type": "resale",
            "recovered_value_inr": 4000,
        },
    )
    assert created.status_code == 201
    entry_id = created.json()["history_entry"]["id"]

    assert client.get("/api/history", headers=headers_a).json()["total"] == 1
    assert (
        client.get("/api/impact", headers=headers_a).json()["recovered_value_inr"]["value"]
        == 4000
    )

    assert client.get("/api/history", headers=headers_b).json()["total"] == 0
    assert client.get("/api/impact", headers=headers_b).json()["kg_diverted"]["value"] == 0

    cross_delete = client.delete(f"/api/history/{entry_id}", headers=headers_b)
    assert cross_delete.status_code == 404

    own_delete = client.delete(f"/api/history/{entry_id}", headers=headers_a)
    assert own_delete.status_code == 204
    assert client.get("/api/history", headers=headers_a).json()["total"] == 0
    assert client.get("/api/impact", headers=headers_a).json()["kg_diverted"]["value"] == 0


def test_invalid_session_id_header_returns_400(client) -> None:
    response = client.get("/api/history", headers={"X-Session-Id": "bad session!@#"})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "bad_request"


def test_legacy_sqlite_table_upgrades_with_session_id_column(tmp_path) -> None:
    import sqlite3

    from app.services.history import HistoryStore, normalize_database_url

    db_file = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_file)
    conn.execute(
        """
        CREATE TABLE completed_actions (
            id VARCHAR(36) PRIMARY KEY,
            item VARCHAR(100) NOT NULL,
            condition VARCHAR(20) NOT NULL,
            action_type VARCHAR(50) NOT NULL,
            completed_at DATETIME NOT NULL,
            kg_diverted FLOAT NOT NULL,
            co2e_saved_kg FLOAT NOT NULL,
            recovered_value_inr FLOAT NOT NULL
        )
        """
    )
    conn.execute(
        """
        INSERT INTO completed_actions
        VALUES ('legacy-1', 'old_smartphone', 'working', 'resale',
                '2026-10-29 05:57:16', 0.18, 35.0, 2500.0)
        """
    )
    conn.commit()
    conn.close()

    store = HistoryStore(f"sqlite:///{db_file.as_posix()}")
    history = store.list_history(limit=10, offset=0)

    assert history.total == 1
    assert history.items[0].id == "legacy-1"
    assert (
        normalize_database_url("postgres://u:p@host/db")
        == "postgresql+psycopg://u:p@host/db"
    )
