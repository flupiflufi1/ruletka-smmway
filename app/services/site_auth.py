from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings


@dataclass(slots=True)
class SiteAuthResult:
    ok: bool
    message: str
    allowed: bool
    account_age_days: int | None = None
    balance_rub: int | None = None
    bypass_used: bool = False
    api_mode: str = "mock"


def _to_int(value: Any, default: int | None = None) -> int | None:
    if value is None:
        return default
    try:
        return int(float(str(value).replace(',', '.').strip()))
    except Exception:
        return default


async def _check_via_real_api(login: str) -> SiteAuthResult:
    if not settings.smmway_api_url or not settings.smmway_api_key:
        raise RuntimeError('API endpoint не настроен')

    payload = {
        'key': settings.smmway_api_key,
        'login': login,
    }

    async with httpx.AsyncClient(timeout=settings.smmway_api_timeout_seconds) as client:
        response = await client.post(settings.smmway_api_url, data=payload)
        response.raise_for_status()
        data = response.json()

    # Здесь сделан максимально гибкий парсер под разные форматы ответа.
    # Когда будет точная документация, можно сузить поля до конкретных ключей.
    if isinstance(data, dict) and data.get('error'):
        return SiteAuthResult(
            ok=True,
            message=str(data.get('error')),
            allowed=False,
            api_mode='real',
        )

    account_age_days = _to_int(
        data.get('account_age_days')
        if isinstance(data, dict)
        else None,
        None,
    )
    if account_age_days is None and isinstance(data, dict):
        account_age_days = _to_int(data.get('days'), None)

    balance_rub = None
    if isinstance(data, dict):
        balance_rub = _to_int(
            data.get('balance_rub', data.get('balance', data.get('rub_balance'))),
            None,
        )

    if account_age_days is None or balance_rub is None:
        raise RuntimeError('Ответ API не содержит account_age_days/balance')

    allowed = (
        account_age_days >= settings.smmway_min_account_days
        and balance_rub >= settings.smmway_min_balance_rub
    )
    if not allowed:
        if account_age_days < settings.smmway_min_account_days:
            message = f'Аккаунту меньше {settings.smmway_min_account_days} дней'
        else:
            message = f'На балансе меньше {settings.smmway_min_balance_rub} ₽'
    else:
        message = 'Проверка пройдена'

    return SiteAuthResult(
        ok=True,
        message=message,
        allowed=allowed,
        account_age_days=account_age_days,
        balance_rub=balance_rub,
        api_mode='real',
    )


async def _check_via_mock(login: str) -> SiteAuthResult:
    normalized = login.strip().lower()

    if len(normalized) < 3:
        return SiteAuthResult(
            ok=True,
            message='Логин слишком короткий',
            allowed=False,
            account_age_days=0,
            balance_rub=0,
        )

    # MOCK-ПРАВИЛА ДО РЕАЛЬНОГО API:
    # bad*  -> логин не найден
    # new*  -> аккаунт слишком новый
    # low*  -> мало денег на балансе
    # иначе -> вход разрешён
    if normalized.startswith('bad'):
        return SiteAuthResult(
            ok=True,
            message='Логин не найден на сайте',
            allowed=False,
            account_age_days=None,
            balance_rub=None,
        )

    if normalized.startswith('new'):
        return SiteAuthResult(
            ok=True,
            message=f'Аккаунту меньше {settings.smmway_min_account_days} дней',
            allowed=False,
            account_age_days=3,
            balance_rub=350,
        )

    if normalized.startswith('low'):
        return SiteAuthResult(
            ok=True,
            message=f'На балансе меньше {settings.smmway_min_balance_rub} ₽',
            allowed=False,
            account_age_days=14,
            balance_rub=50,
        )

    return SiteAuthResult(
        ok=True,
        message='Проверка пройдена',
        allowed=True,
        account_age_days=14,
        balance_rub=250,
    )


async def check_site_login(login: str, access_code: str | None = None) -> SiteAuthResult:
    code = (access_code or '').strip()

    if code and code == settings.special_access_code:
        return SiteAuthResult(
            ok=True,
            message='Вход выполнен по спец-коду',
            allowed=True,
            account_age_days=settings.smmway_min_account_days,
            balance_rub=settings.smmway_min_balance_rub,
            bypass_used=True,
            api_mode='bypass',
        )

    if settings.smmway_api_url and settings.smmway_api_key:
        try:
            return await _check_via_real_api(login)
        except Exception:
            # Мягкий фолбэк: приложение не ломается, даже если endpoint ещё не готов.
            pass

    return await _check_via_mock(login)
