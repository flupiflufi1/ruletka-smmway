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
    app_title: str = Field(default="smmway - рулетка", alias="APP_TITLE")
    secret_key: str = Field(default="change-me-please", alias="SECRET_KEY")
    allow_dev_fallback_user: bool = Field(default=True, alias="ALLOW_DEV_FALLBACK_USER")
    spin_cooldown_seconds: int = Field(default=4, alias="SPIN_COOLDOWN_SECONDS")
    show_recent_wins_count: int = Field(default=8, alias="SHOW_RECENT_WINS_COUNT")

    smmway_api_key: str = Field(default="", alias="SMMWAY_API_KEY")
    smmway_api_url: str = Field(default="", alias="SMMWAY_API_URL")
    smmway_api_timeout_seconds: int = Field(default=10, alias="SMMWAY_API_TIMEOUT_SECONDS")
    smmway_min_account_days: int = Field(default=7, alias="SMMWAY_MIN_ACCOUNT_DAYS")
    smmway_min_balance_rub: int = Field(default=100, alias="SMMWAY_MIN_BALANCE_RUB")
    special_access_code: str = Field(default="ruadmin888", alias="SPECIAL_ACCESS_CODE")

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
