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
    token = (settings.socpanel_api_token or '').strip()
    if not token:
        raise RuntimeError("SOCPANEL_API_TOKEN не заполнен в .env")

    base = settings.socpanel_api_base.rstrip('/')
    url = f"{base}/{method}"
    payload = {**params, 'token': token}

    async with httpx.AsyncClient(timeout=settings.socpanel_api_timeout_seconds, follow_redirects=True) as client:
        response = await client.get(url, params=payload)
        response.raise_for_status()
        data = response.json()

    if not isinstance(data, dict):
        raise RuntimeError('API вернул неожиданный ответ')
    return data


def _extract_error(data: dict, fallback: str) -> str:
    for key in ('message', 'error', 'detail', 'msg'):
        value = data.get(key)
        if value:
            return str(value)
    return fallback


async def check_site_login(login: str, access_code: str | None = None) -> SiteAuthResult:
    normalized = (login or '').strip()
    if len(normalized) < 2:
        return SiteAuthResult(ok=True, message='Введи корректный логин', allowed=False, api_mode='local')

    try:
        data = await _call_private_api(
            'decrementUserBalance',
            {'login': normalized, 'amount': 0},
        )
    except httpx.HTTPStatusError as exc:
        return SiteAuthResult(ok=True, message=f'API вернул ошибку {exc.response.status_code}', allowed=False)
    except httpx.ConnectError:
        return SiteAuthResult(ok=True, message='Нет соединения с SocPanel API', allowed=False)
    except httpx.TimeoutException:
        return SiteAuthResult(ok=True, message='SocPanel API долго отвечает', allowed=False)
    except Exception as exc:
        return SiteAuthResult(ok=True, message=str(exc), allowed=False)

    if data.get('ok') is True:
        return SiteAuthResult(ok=True, message='Логин подтверждён', allowed=True)

    return SiteAuthResult(ok=True, message=_extract_error(data, 'Логин не найден'), allowed=False)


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
    except httpx.HTTPStatusError as exc:
        return BalanceChangeResult(ok=False, message=f'Сайт вернул ошибку {exc.response.status_code}')
    except httpx.ConnectError:
        return BalanceChangeResult(ok=False, message='Нет соединения с SocPanel API')
    except httpx.TimeoutException:
        return BalanceChangeResult(ok=False, message='SocPanel API долго отвечает')
    except Exception as exc:
        return BalanceChangeResult(ok=False, message=str(exc))

    if data.get('ok') is True:
        return BalanceChangeResult(ok=True, message='Баланс успешно пополнен', credited_amount=int(amount))

    return BalanceChangeResult(ok=False, message=_extract_error(data, 'Не удалось начислить приз'))


async def ping_api() -> tuple[bool, str]:
    token = (settings.socpanel_api_token or '').strip()
    if not token:
        return False, 'SOCPANEL_API_TOKEN не заполнен'
    try:
        await _call_private_api('decrementUserBalance', {'login': '__ping__', 'amount': 0})
    except httpx.HTTPStatusError as exc:
        # Даже 4xx/5xx означает, что токен и endpoint вообще стучатся наружу.
        return True, f'API доступен, статус {exc.response.status_code}'
    except Exception as exc:
        return False, str(exc)
    return True, 'API доступен'
