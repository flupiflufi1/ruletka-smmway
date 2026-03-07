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
    finalize_claim_success,
    get_active_spin,
    get_public_config,
    get_recent_wins_public,
    login_has_used_spin,
    perform_spin,
    perform_upgrade,
)
from app.services.site_auth import check_site_login, increment_balance, ping_api

router = APIRouter()
BASE_DIR = Path(__file__).resolve().parents[2]


@router.get('/config', response_model=ConfigResponse)
async def get_config() -> ConfigResponse:
    return ConfigResponse(ok=True, **get_public_config())


@router.get('/session', response_model=SessionResponse)
async def session_state(
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> SessionResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    return SessionResponse(**get_active_spin(telegram_user['id']))


@router.get('/wins/recent', response_model=RecentWinsResponse)
async def recent_wins() -> RecentWinsResponse:
    return RecentWinsResponse(**get_recent_wins_public(settings.show_recent_wins_count))


@router.get('/debug/api-status')
async def debug_api_status() -> dict:
    ok, message = await ping_api()
    return {'ok': ok, 'message': message, 'base_url': settings.socpanel_api_base}


@router.post('/auth/check', response_model=AuthResponse)
async def auth_check(
    payload: AuthRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> AuthResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    normalized_login = (payload.site_login or '').strip().lower()
    result = await check_site_login(normalized_login, payload.access_code)
    is_admin = int(telegram_user.get('id') or 0) in settings.admin_id_list
    if result.allowed and (not is_admin) and login_has_used_spin(normalized_login):
        return AuthResponse(ok=True, message='Этот логин уже использовал свой спин', user_allowed=False)
    return AuthResponse(ok=result.ok, message=result.message, user_allowed=result.allowed)


@router.post('/spin', response_model=SpinResponse)
async def spin(
    payload: AuthRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> SpinResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    normalized_login = (payload.site_login or '').strip().lower()
    auth = await check_site_login(normalized_login, payload.access_code)
    if not auth.allowed:
        raise HTTPException(status_code=403, detail=auth.message)

    result = perform_spin(
        user_id=telegram_user['id'],
        telegram_username=telegram_user.get('username'),
        site_login=normalized_login,
        is_admin=int(telegram_user.get('id') or 0) in settings.admin_id_list,
    )
    if not result['ok']:
        raise HTTPException(status_code=409, detail=result['message'])
    return SpinResponse(**result)


@router.post('/upgrade', response_model=UpgradeResponse)
async def upgrade(
    payload: UpgradeRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> UpgradeResponse:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    result = perform_upgrade(user_id=telegram_user['id'], spin_id=payload.spin_id)
    if not result['ok']:
        raise HTTPException(status_code=409, detail=result['message'])
    return UpgradeResponse(**result)


@router.post('/claim')
async def claim(
    payload: AuthRequest,
    x_telegram_init_data: str | None = Header(default=None),
    x_telegram_user: str | None = Header(default=None),
) -> dict:
    telegram_user = resolve_telegram_user(x_telegram_init_data, x_telegram_user)
    session = get_active_spin(telegram_user['id'])
    if not session.get('has_active_spin'):
        raise HTTPException(status_code=409, detail='Нет активного выигрыша')

    normalized_login = (payload.site_login or '').strip().lower()
    payout = await increment_balance(normalized_login, int(session.get('prize_amount') or 0))
    if not payout.ok:
        raise HTTPException(status_code=502, detail=payout.message)

    result = finalize_claim_success(telegram_user['id'], f'Приз зачислен на сайт: {payout.credited_amount} ₽')
    if not result['ok']:
        raise HTTPException(status_code=409, detail=result['message'])
    return result


@router.get('/health')
async def health() -> dict:
    ok, message = await ping_api()
    return {'ok': True, 'api_ok': ok, 'api_message': message}


@router.get('/wins/download')
async def download_wins() -> FileResponse:
    wins_file = BASE_DIR / 'data' / 'wins.txt'
    return FileResponse(path=wins_file, filename='wins.txt', media_type='text/plain')
