from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import uuid4

from app.core.config import settings
from app.data.sessions_store import get_user_session, has_active_session_for_login, set_user_session
from app.data.wins_store import append_win, has_login_completed_spin, read_recent_wins


@dataclass(slots=True)
class Prize:
    label: str
    amount: int
    chance_percent: float


PRIZES: list[Prize] = [
    Prize(label="100 ₽", amount=100, chance_percent=50.0),
    Prize(label="200 ₽", amount=200, chance_percent=25.0),
    Prize(label="290 ₽", amount=290, chance_percent=20.0),
    Prize(label="888 ₽", amount=888, chance_percent=5.0),
]

UPGRADE_WIN_CHANCE_PERCENT = 50


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_public_config() -> dict:
    return {
        'app_title': settings.app_title,
        'prizes': [
            {'label': prize.label, 'amount': prize.amount, 'chance_percent': prize.chance_percent}
            for prize in PRIZES
        ],
        'upgrade_chance_percent': UPGRADE_WIN_CHANCE_PERCENT,
        'spin_cooldown_seconds': settings.spin_cooldown_seconds,
        'recent_wins_limit': settings.show_recent_wins_count,
    }


def _choose_prize() -> Prize:
    return random.choices(PRIZES, weights=[p.chance_percent for p in PRIZES], k=1)[0]


def _mask_login(login: str) -> str:
    text = (login or 'user').strip()
    if len(text) <= 2:
        return text[0] + '*' if text else 'user'
    if len(text) <= 4:
        return text[:1] + '*' * (len(text) - 2) + text[-1:]
    return text[:2] + '*' * (len(text) - 4) + text[-2:]


def login_has_used_spin(site_login: str) -> bool:
    normalized = (site_login or '').strip().lower()
    return has_login_completed_spin(normalized) or has_active_session_for_login(normalized)


def get_active_spin(user_id: int) -> dict:
    session = get_user_session(user_id)
    if not session or session.get('status') not in {'waiting_upgrade', 'ready_claim'}:
        return {
            'ok': True,
            'has_active_spin': False,
            'spin_id': None,
            'prize_amount': None,
            'site_login': None,
            'can_upgrade': False,
            'can_claim': False,
            'message': 'Активного выигрыша нет',
        }

    prize_amount = int(session.get('final_amount') or session.get('base_amount') or 0)
    can_upgrade = session.get('status') == 'waiting_upgrade'
    can_claim = session.get('status') in {'waiting_upgrade', 'ready_claim'} and prize_amount > 0
    return {
        'ok': True,
        'has_active_spin': True,
        'spin_id': session.get('spin_id'),
        'prize_amount': prize_amount,
        'site_login': session.get('site_login'),
        'can_upgrade': can_upgrade,
        'can_claim': can_claim,
        'message': 'Найден активный выигрыш',
    }


def get_recent_wins_public(limit: int | None = None) -> dict:
    rows = read_recent_wins(limit or settings.show_recent_wins_count)
    items = [
        {
            'site_login': _mask_login(str(row.get('site_login') or 'user')),
            'final_prize': int(row.get('final_prize') or 0),
            'upgraded': bool(row.get('upgraded')),
            'upgrade_success': bool(row.get('upgrade_success')),
            'timestamp': str(row.get('timestamp') or ''),
        }
        for row in rows
    ]
    return {'ok': True, 'items': items}


def perform_spin(user_id: int, telegram_username: str | None, site_login: str, is_admin: bool = False) -> dict:
    site_login = (site_login or '').strip().lower()
    existing = get_user_session(user_id)
    if existing and existing.get('status') in {'waiting_upgrade', 'ready_claim'}:
        current_amount = int(existing.get('final_amount') or existing.get('base_amount') or 0)
        return {
            'ok': False,
            'message': 'Сначала заверши текущий выигрыш',
            'spin_id': existing.get('spin_id', ''),
            'prize_amount': current_amount,
            'can_upgrade': existing.get('status') == 'waiting_upgrade',
            'cooldown_seconds': settings.spin_cooldown_seconds,
        }

    if (not is_admin) and login_has_used_spin(site_login):
        return {
            'ok': False,
            'message': 'Этот логин уже использовал свой спин',
            'spin_id': '',
            'prize_amount': 0,
            'can_upgrade': False,
            'cooldown_seconds': settings.spin_cooldown_seconds,
        }

    prize = _choose_prize()
    spin_id = str(uuid4())
    now_iso = _now_iso()
    session = {
        'status': 'waiting_upgrade',
        'spin_id': spin_id,
        'base_amount': prize.amount,
        'site_login': site_login,
        'telegram_id': user_id,
        'telegram_username': telegram_username,
        'created_at': now_iso,
        'last_spin_at': now_iso,
        'upgraded': False,
        'upgrade_success': False,
        'final_amount': prize.amount,
    }
    set_user_session(user_id, session)

    return {
        'ok': True,
        'message': f'Тебе выпало {prize.amount} ₽',
        'spin_id': spin_id,
        'prize_amount': prize.amount,
        'can_upgrade': True,
        'cooldown_seconds': settings.spin_cooldown_seconds,
    }


def finalize_claim_success(user_id: int, payout_message: str = 'Приз зачислен') -> dict:
    session = get_user_session(user_id)
    if not session or session.get('status') not in {'waiting_upgrade', 'ready_claim'}:
        return {'ok': False, 'message': 'Нет активного выигрыша', 'final_amount': 0}

    final_amount = int(session.get('final_amount') or session.get('base_amount') or 0)
    if final_amount <= 0:
        return {'ok': False, 'message': 'Нечего зачислять', 'final_amount': 0}

    record = {
        'timestamp': _now_iso(),
        'event_type': 'upgrade_claimed' if session.get('upgraded') else 'claimed',
        'telegram_id': session['telegram_id'],
        'telegram_username': session.get('telegram_username'),
        'site_login': session['site_login'],
        'spin_id': session['spin_id'],
        'base_prize': int(session.get('base_amount') or 0),
        'upgraded': bool(session.get('upgraded')),
        'upgrade_success': bool(session.get('upgrade_success')),
        'final_prize': final_amount,
    }
    append_win(record)

    set_user_session(user_id, {'status': 'idle', 'last_spin_at': _now_iso(), 'site_login': session['site_login']})
    return {'ok': True, 'message': payout_message, 'final_amount': final_amount}


def finalize_upgrade_loss(user_id: int) -> dict:
    session = get_user_session(user_id)
    if not session:
        return {'ok': False, 'message': 'Нет активного выигрыша', 'final_amount': 0}

    base_amount = int(session.get('base_amount') or 0)
    record = {
        'timestamp': _now_iso(),
        'event_type': 'upgrade_lost',
        'telegram_id': session.get('telegram_id'),
        'telegram_username': session.get('telegram_username'),
        'site_login': session.get('site_login'),
        'spin_id': session.get('spin_id'),
        'base_prize': base_amount,
        'upgraded': True,
        'upgrade_success': False,
        'final_prize': 0,
    }
    append_win(record)
    set_user_session(user_id, {'status': 'idle', 'last_spin_at': _now_iso(), 'site_login': session.get('site_login')})
    return {'ok': True, 'message': 'Апгрейд не зашёл. Итог: 0 ₽', 'final_amount': 0}


def perform_upgrade(user_id: int, spin_id: str | None = None) -> dict:
    session = get_user_session(user_id)
    if not session or session.get('status') != 'waiting_upgrade':
        return {
            'ok': False,
            'upgrade_attempted': False,
            'upgrade_success': False,
            'spin_id': '',
            'base_amount': 0,
            'final_amount': 0,
            'needs_claim': False,
            'message': 'Нет активного выигрыша для апгрейда',
        }

    if spin_id and spin_id != session.get('spin_id'):
        return {
            'ok': False,
            'upgrade_attempted': False,
            'upgrade_success': False,
            'spin_id': session.get('spin_id', ''),
            'base_amount': int(session.get('base_amount', 0)),
            'final_amount': 0,
            'needs_claim': False,
            'message': 'ID активного спина не совпадает',
        }

    base_amount = int(session['base_amount'])
    success = random.randint(1, 100) <= UPGRADE_WIN_CHANCE_PERCENT
    final_amount = base_amount * 2 if success else 0

    if success:
        updated = dict(session)
        updated['status'] = 'ready_claim'
        updated['upgraded'] = True
        updated['upgrade_success'] = True
        updated['final_amount'] = final_amount
        set_user_session(user_id, updated)
        return {
            'ok': True,
            'upgrade_attempted': True,
            'upgrade_success': True,
            'spin_id': session['spin_id'],
            'base_amount': base_amount,
            'final_amount': final_amount,
            'needs_claim': True,
            'message': f'Апгрейд успешен! Теперь можно забрать {final_amount} ₽',
        }

    finalize_upgrade_loss(user_id)
    return {
        'ok': True,
        'upgrade_attempted': True,
        'upgrade_success': False,
        'spin_id': session['spin_id'],
        'base_amount': base_amount,
        'final_amount': 0,
        'needs_claim': False,
        'message': 'Апгрейд не зашёл. Итог: 0 ₽',
    }
