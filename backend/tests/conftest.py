"""Pytest fixtures ensuring isolated offline test execution."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from app.core.config import get_settings


@pytest.fixture(autouse=True)
def isolated_test_settings(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[None]:
    """Isolate unit tests from live external databases and API credentials in .env."""
    db_file = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("DB_PATH", str(db_file))
    monkeypatch.setenv("NEON_AUTH_BASE_URL", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("GROQ_API_KEY", "")
    monkeypatch.setenv("DEMO_MODE", "true")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
