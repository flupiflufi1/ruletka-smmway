from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import uuid4

from app.core.config import settings
from app.data.sessions_store import clear_user_session, get_user_session, set_user_session
from app.data.wins_store import append_win, read_recent_wins


@dataclass(slots=True)
class Prize:
    label: str
    amount: int
    chance_percent: float


PRIZES: list[Prize] = [
    Prize(label="100 ₽", amount=100, chance_percent=28.0),
    Prize(label="250 ₽", amount=250, chance_percent=24.0),
    Prize(label="500 ₽", amount=500, chance_percent=18.0),
    Prize(label="1000 ₽", amount=1000, chance_percent=12.0),
    Prize(label="2500 ₽", amount=2500, chance_percent=9.0),
    Prize(label="5000 ₽", amount=5000, chance_percent=6.0),
    Prize(label="10000 ₽", amount=10000, chance_percent=3.0),
]

UPGRADE_WIN_CHANCE_PERCENT = 50


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_public_config() -> dict:
    return {
        "app_title": settings.app_title,
        "prizes": [
            {
                "label": prize.label,
                "amount": prize.amount,
                "chance_percent": prize.chance_percent,
            }
            for prize in PRIZES
        ],
        "upgrade_chance_percent": UPGRADE_WIN_CHANCE_PERCENT,
        "spin_cooldown_seconds": settings.spin_cooldown_seconds,
        "recent_wins_limit": settings.show_recent_wins_count,
    }


def _choose_prize() -> Prize:
    weights = [prize.chance_percent for prize in PRIZES]
    return random.choices(PRIZES, weights=weights, k=1)[0]


def _mask_login(login: str) -> str:
    text = (login or "user").strip()
    if len(text) <= 2:
        return text[0] + "*" if text else "user"
    if len(text) <= 4:
        return text[:1] + "*" * (len(text) - 2) + text[-1:]
    return text[:2] + "*" * (len(text) - 4) + text[-2:]


def get_active_spin(user_id: int) -> dict:
    session = get_user_session(user_id)
    if not session or session.get("status") != "waiting_upgrade":
        return {
            "ok": True,
            "has_active_spin": False,
            "spin_id": None,
            "prize_amount": None,
            "site_login": None,
            "can_upgrade": False,
            "message": "Активного выигрыша нет",
        }

    return {
        "ok": True,
        "has_active_spin": True,
        "spin_id": session.get("spin_id"),
        "prize_amount": int(session.get("base_amount", 0)),
        "site_login": session.get("site_login"),
        "can_upgrade": True,
        "message": "Найден активный выигрыш",
    }


def get_recent_wins_public(limit: int | None = None) -> dict:
    rows = read_recent_wins(limit or settings.show_recent_wins_count)
    items = [
        {
            "site_login": _mask_login(str(row.get("site_login") or "user")),
            "final_prize": int(row.get("final_prize") or 0),
            "upgraded": bool(row.get("upgraded")),
            "upgrade_success": bool(row.get("upgrade_success")),
            "timestamp": str(row.get("timestamp") or ""),
        }
        for row in rows
    ]
    return {"ok": True, "items": items}


def perform_spin(user_id: int, telegram_username: str | None, site_login: str) -> dict:
    existing = get_user_session(user_id)
    if existing and existing.get("status") == "waiting_upgrade":
        return {
            "ok": False,
            "message": "Сначала заверши текущий выигрыш",
            "spin_id": existing.get("spin_id", ""),
            "prize_amount": int(existing.get("base_amount", 0)),
            "can_upgrade": True,
            "cooldown_seconds": settings.spin_cooldown_seconds,
        }

    if existing and existing.get("last_spin_at"):
        try:
            last_spin_at = datetime.fromisoformat(existing["last_spin_at"])
            seconds_since = (datetime.now(timezone.utc) - last_spin_at).total_seconds()
            if seconds_since < settings.spin_cooldown_seconds:
                left = max(1, settings.spin_cooldown_seconds - int(seconds_since))
                return {
                    "ok": False,
                    "message": f"Подожди {left} сек. перед следующим спином",
                    "spin_id": "",
                    "prize_amount": 0,
                    "can_upgrade": False,
                    "cooldown_seconds": left,
                }
        except Exception:
            pass

    prize = _choose_prize()
    spin_id = str(uuid4())
    now_iso = _now_iso()
    session = {
        "status": "waiting_upgrade",
        "spin_id": spin_id,
        "base_amount": prize.amount,
        "site_login": site_login,
        "telegram_id": user_id,
        "telegram_username": telegram_username,
        "created_at": now_iso,
        "last_spin_at": now_iso,
    }
    set_user_session(user_id, session)

    return {
        "ok": True,
        "message": f"Тебе выпало {prize.amount} ₽",
        "spin_id": spin_id,
        "prize_amount": prize.amount,
        "can_upgrade": True,
        "cooldown_seconds": settings.spin_cooldown_seconds,
    }


def finalize_without_upgrade(user_id: int) -> dict:
    session = get_user_session(user_id)
    if not session or session.get("status") != "waiting_upgrade":
        return {
            "ok": False,
            "message": "Нет активного выигрыша",
            "final_amount": 0,
        }

    record = {
        "timestamp": _now_iso(),
        "event_type": "claimed",
        "telegram_id": session["telegram_id"],
        "telegram_username": session.get("telegram_username"),
        "site_login": session["site_login"],
        "spin_id": session["spin_id"],
        "base_prize": session["base_amount"],
        "upgraded": False,
        "upgrade_success": False,
        "final_prize": session["base_amount"],
    }
    append_win(record)

    set_user_session(
        user_id,
        {
            "status": "idle",
            "last_spin_at": session.get("created_at") or _now_iso(),
        },
    )

    return {
        "ok": True,
        "message": f"Выигрыш зафиксирован: {session['base_amount']} ₽",
        "final_amount": session["base_amount"],
    }


def perform_upgrade(user_id: int, spin_id: str | None = None) -> dict:
    session = get_user_session(user_id)
    if not session or session.get("status") != "waiting_upgrade":
        return {
            "ok": False,
            "upgrade_attempted": False,
            "upgrade_success": False,
            "spin_id": "",
            "base_amount": 0,
            "final_amount": 0,
            "message": "Нет активного выигрыша для апгрейда",
        }

    if spin_id and spin_id != session.get("spin_id"):
        return {
            "ok": False,
            "upgrade_attempted": False,
            "upgrade_success": False,
            "spin_id": session.get("spin_id", ""),
            "base_amount": int(session.get("base_amount", 0)),
            "final_amount": 0,
            "message": "ID активного спина не совпадает",
        }

    base_amount = int(session["base_amount"])
    success = random.randint(1, 100) <= UPGRADE_WIN_CHANCE_PERCENT
    final_amount = base_amount * 2 if success else 0

    record = {
        "timestamp": _now_iso(),
        "event_type": "upgraded",
        "telegram_id": session["telegram_id"],
        "telegram_username": session.get("telegram_username"),
        "site_login": session["site_login"],
        "spin_id": session["spin_id"],
        "base_prize": base_amount,
        "upgraded": True,
        "upgrade_success": success,
        "final_prize": final_amount,
    }
    append_win(record)

    set_user_session(
        user_id,
        {
            "status": "idle",
            "last_spin_at": session.get("created_at") or _now_iso(),
        },
    )

    return {
        "ok": True,
        "upgrade_attempted": True,
        "upgrade_success": success,
        "spin_id": session["spin_id"],
        "base_amount": base_amount,
        "final_amount": final_amount,
        "message": (
            f"Апгрейд успешен! Теперь у тебя {final_amount} ₽"
            if success
            else "Апгрейд не зашёл. Приз сгорел."
        ),
    }
