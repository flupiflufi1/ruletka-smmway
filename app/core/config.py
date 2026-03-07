from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    bot_token: str = Field(default="PUT_YOUR_TELEGRAM_BOT_TOKEN_HERE", alias="BOT_TOKEN")
    app_base_url: str = Field(default="https://your-domain.example.com", alias="APP_BASE_URL")
    admin_ids: str = Field(default="", alias="ADMIN_IDS")
    app_title: str = Field(default="NesterWay — рулетка", alias="APP_TITLE")
    secret_key: str = Field(default="change-me-please", alias="SECRET_KEY")
    allow_dev_fallback_user: bool = Field(default=True, alias="ALLOW_DEV_FALLBACK_USER")
    spin_cooldown_seconds: int = Field(default=2, alias="SPIN_COOLDOWN_SECONDS")
    show_recent_wins_count: int = Field(default=8, alias="SHOW_RECENT_WINS_COUNT")

    socpanel_api_base: str = Field(default="https://socpanel.com/privateApi", alias="SOCPANEL_API_BASE")
    socpanel_api_token: str = Field(default="", alias="SOCPANEL_API_TOKEN")
    socpanel_api_timeout_seconds: int = Field(default=10, alias="SOCPANEL_API_TIMEOUT_SECONDS")

    @property
    def admin_id_list(self) -> list[int]:
        raw = self.admin_ids.strip()
        if not raw:
            return []
        result: list[int] = []
        for chunk in raw.split(","):
            chunk = chunk.strip()
            if chunk.isdigit():
                result.append(int(chunk))
        return result


settings = Settings()
