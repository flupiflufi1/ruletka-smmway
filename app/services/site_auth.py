from __future__ import annotations

from dataclasses import dataclass

import httpx

from app.core.config import settings


@dataclass(slots=True)
class SiteAuthResult:
    ok: bool
    message: str
    allowed: bool
    api_mode: str = "real"


@dataclass(slots=True)
class BalanceChangeResult:
    ok: bool
    message: str
    credited_amount: int = 0


async def _call_private_api(method: str, params: dict) -> dict:
    if not settings.socpanel_api_token:
        raise RuntimeError("SOCPANEL_API_TOKEN не заполнен")

    base = settings.socpanel_api_base.rstrip('/')
    url = f"{base}/{method}"
    payload = {**params, 'token': settings.socpanel_api_token}

    async with httpx.AsyncClient(timeout=settings.socpanel_api_timeout_seconds) as client:
        response = await client.get(url, params=payload)
        response.raise_for_status()
        data = response.json()

    if not isinstance(data, dict):
        raise RuntimeError('API вернул неожиданный ответ')
    return data


async def check_site_login(login: str, access_code: str | None = None) -> SiteAuthResult:
    normalized = (login or '').strip()
    if len(normalized) < 2:
        return SiteAuthResult(ok=True, message='Введи корректный логин', allowed=False, api_mode='local')

    try:
        data = await _call_private_api(
            'decrementUserBalance',
            {'login': normalized, 'amount': 0},
        )
    except httpx.HTTPError:
        return SiteAuthResult(ok=True, message='Не удалось проверить логин через API', allowed=False)
    except Exception as exc:
        return SiteAuthResult(ok=True, message=str(exc), allowed=False)

    if data.get('ok') is True:
        return SiteAuthResult(ok=True, message='Логин подтверждён', allowed=True)

    error_text = str(data.get('message') or data.get('error') or 'Логин не найден')
    return SiteAuthResult(ok=True, message=error_text, allowed=False)


async def increment_balance(login: str, amount: int) -> BalanceChangeResult:
    normalized = (login or '').strip()
    if not normalized:
        return BalanceChangeResult(ok=False, message='Логин не указан')
    if amount <= 0:
        return BalanceChangeResult(ok=True, message='Нечего начислять', credited_amount=0)

    try:
        data = await _call_private_api(
            'incrementUserBalance',
            {'login': normalized, 'amount': int(amount)},
        )
    except httpx.HTTPError:
        return BalanceChangeResult(ok=False, message='Сайт не принял запрос на начисление')
    except Exception as exc:
        return BalanceChangeResult(ok=False, message=str(exc))

    if data.get('ok') is True:
        return BalanceChangeResult(ok=True, message='Баланс успешно пополнен', credited_amount=int(amount))

    error_text = str(data.get('message') or data.get('error') or 'Не удалось начислить приз')
    return BalanceChangeResult(ok=False, message=error_text)
