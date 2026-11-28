"""Environment-backed WasteVisor backend settings."""

from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration loaded from environment variables only."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "WasteVisor"
    gemini_api_key: str = ""
    gemini_model_id: str = "gemini-2.5-flash"
    groq_api_key: str = ""
    groq_model_id: str = "meta-llama/llama-4-scout-17b-16e-instruct"
    groq_guide_model_id: str = "qwen/qwen3.8-27b"
    guide_timeout_seconds: float = Field(default=8.0, gt=0)
    vision_timeout_seconds: float = Field(default=15.0, gt=0)
    demo_mode: bool = True
    database_url: str = ""
    db_path: str = "./wastevisor.db"
    neon_auth_base_url: str = ""
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )
    max_upload_size_bytes: int = Field(default=5 * 1024 * 1024, gt=0)

    @property
    def has_vision_provider(self) -> bool:
        """Report whether at least one vision provider is configured."""
        has_gemini = bool(self.gemini_api_key.strip() and self.gemini_model_id.strip())
        has_groq = bool(self.groq_api_key.strip() and self.groq_model_id.strip())
        return has_gemini or has_groq

    @property
    def neon_auth_jwks_url(self) -> str:
        """Derive JWKS URL from NEON_AUTH_BASE_URL if configured."""
        base = self.neon_auth_base_url.strip().rstrip("/")
        if not base:
            return ""
        return f"{base}/.well-known/jwks.json"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached process settings without opening any dotenv file."""
    return Settings()
