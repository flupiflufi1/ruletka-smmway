from __future__ import annotations

import hashlib
import hmac
import json
from typing import Any
from urllib.parse import parse_qsl

from fastapi import HTTPException

from app.core.config import settings


class TelegramAuthError(HTTPException):
    def __init__(self, detail: str, status_code: int = 401) -> None:
        super().__init__(status_code=status_code, detail=detail)


def _safe_json_loads(value: str) -> dict[str, Any]:
    try:
        data = json.loads(value)
    except json.JSONDecodeError as exc:
        raise TelegramAuthError("Invalid telegram user payload", 400) from exc
    if not isinstance(data, dict):
        raise TelegramAuthError("Invalid telegram user payload", 400)
    return data


def parse_telegram_user_from_header(x_telegram_user: str | None) -> dict[str, Any]:
    if not x_telegram_user:
        raise TelegramAuthError("Missing X-Telegram-User header")

    if x_telegram_user.lstrip().startswith("{"):
        data = _safe_json_loads(x_telegram_user)
        user_id = data.get("id")
        if not isinstance(user_id, int):
            raise TelegramAuthError("Invalid telegram user payload", 400)
        username = data.get("username") or data.get("first_name") or None
        return {"id": user_id, "username": str(username).strip() or None}

    try:
        user_id_raw, username = x_telegram_user.split(":", 1)
        user_id = int(user_id_raw)
    except (ValueError, TypeError) as exc:
        raise TelegramAuthError("Invalid X-Telegram-User header", 400) from exc

    return {
        "id": user_id,
        "username": username.strip() or None,
    }


def _verify_init_data_hash(init_data: str) -> dict[str, str]:
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        raise TelegramAuthError("Missing hash in initData", 400)

    data_check_string = "\n".join(f"{key}={value}" for key, value in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", settings.bot_token.encode("utf-8"), hashlib.sha256).digest()
    expected_hash = hmac.new(secret, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected_hash, received_hash):
        raise TelegramAuthError("Invalid Telegram initData signature")

    return pairs


def resolve_telegram_user(
    x_telegram_init_data: str | None,
    x_telegram_user: str | None,
) -> dict[str, Any]:
    """
    Приоритет: валидный Telegram initData.
    Фолбэк: X-Telegram-User для локальной разработки.
    """
    if x_telegram_init_data and settings.bot_token and settings.bot_token != "PUT_YOUR_TELEGRAM_BOT_TOKEN_HERE":
        pairs = _verify_init_data_hash(x_telegram_init_data)
        user_raw = pairs.get("user")
        if not user_raw:
            raise TelegramAuthError("Missing user in initData", 400)
        data = _safe_json_loads(user_raw)
        user_id = data.get("id")
        if not isinstance(user_id, int):
            raise TelegramAuthError("Invalid user in initData", 400)
        username = data.get("username") or data.get("first_name") or None
        return {"id": user_id, "username": str(username).strip() or None}

    if settings.allow_dev_fallback_user:
        return parse_telegram_user_from_header(x_telegram_user)

    raise TelegramAuthError("Telegram auth required")
