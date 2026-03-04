from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.security import resolve_telegram_user
from app.models.schemas import (
    AuthRequest,
    AuthResponse,
    ConfigResponse,
    RecentWinsResponse,
    SessionResponse,
    SpinResponse,
    UpgradeRequest,
    UpgradeResponse,
)
from app.services.game import (
    finalize_without_upgrade,
    get_active_spin,
    get_public_config,
    get_recent_wins_public,
    perform_spin,
    perform_upgrade,
)
from app.services.site_auth import check_site_login

router = APIRouter()
BASE_DIR = Path(__file__).resolve().parents[2]


@router.get("/config", response_model=ConfigResponse)
async def get_config() -> ConfigResponse:
    public = get_public_config()
    return ConfigResponse(ok=True, **public)


@router.get("/session", response_model=SessionResponse)
async def session_state(
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> SessionResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    result = get_active_spin(telegram_user["id"])
    return SessionResponse(**result)


@router.get("/wins/recent", response_model=RecentWinsResponse)
async def recent_wins() -> RecentWinsResponse:
    result = get_recent_wins_public(settings.show_recent_wins_count)
    return RecentWinsResponse(**result)


@router.post("/auth/check", response_model=AuthResponse)
async def auth_check(
    payload: AuthRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> AuthResponse:
    _ = resolve_telegram_user(x_telegram_init_data, x_telegram_user)

    result = await check_site_login(payload.site_login, payload.access_code)
    return AuthResponse(
        ok=result.ok,
        message=result.message,
        user_allowed=result.allowed,
        account_age_days=result.account_age_days,
        balance_rub=result.balance_rub,
    )


@router.post("/spin", response_model=SpinResponse)
async def spin(
    payload: AuthRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> SpinResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    auth = await check_site_login(payload.site_login, payload.access_code)
    if not auth.allowed:
        raise HTTPException(status_code=403, detail=auth.message)

    result = perform_spin(
        user_id=telegram_user["id"],
        telegram_username=telegram_user.get("username"),
        site_login=payload.site_login,
    )

    if not result["ok"]:
        raise HTTPException(status_code=409, detail=result["message"])

    return SpinResponse(**result)


@router.post("/upgrade", response_model=UpgradeResponse)
async def upgrade(
    payload: UpgradeRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> UpgradeResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)

    result = perform_upgrade(user_id=telegram_user["id"], spin_id=payload.spin_id)
    if not result["ok"]:
        raise HTTPException(status_code=409, detail=result["message"])

    return UpgradeResponse(**result)


@router.post("/claim")
async def claim(
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> dict:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    result = finalize_without_upgrade(user_id=telegram_user["id"])
    if not result["ok"]:
        raise HTTPException(status_code=409, detail=result["message"])
    return result


@router.get("/health")
async def health() -> dict:
    return {"ok": True}


@router.get("/wins/download")
async def download_wins() -> FileResponse:
    wins_file = BASE_DIR / "data" / "wins.txt"
    return FileResponse(
        path=wins_file,
        filename="wins.txt",
        media_type="text/plain",
    )
