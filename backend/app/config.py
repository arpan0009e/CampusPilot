from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    # MongoDB configuration
    mongodb_url: str
    database_name: str = "campuspilot"

    # Application configuration
    app_name: str = "CampusPilot"
    debug: bool = True
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # JWT configuration
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Gemini AI configuration
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.1-flash-lite"
    gemini_fallback_model: str = "gemini-3.1-flash-lite"
    gemini_timeout_ms: int = 30000
    gemini_primary_failover_seconds: float = 8.0
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.allowed_origins.split(",")
            if origin.strip()
        ]


settings = Settings()