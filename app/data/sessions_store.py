from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Any

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

SESSIONS_PATH = DATA_DIR / "sessions.json"
_FILE_LOCK = Lock()


def _ensure_file() -> None:
    if not SESSIONS_PATH.exists():
        SESSIONS_PATH.write_text("{}", encoding="utf-8")


def read_sessions() -> dict[str, Any]:
    _ensure_file()
    with _FILE_LOCK:
        raw = SESSIONS_PATH.read_text(encoding="utf-8").strip()
        if not raw:
            return {}
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return {}
        if not isinstance(data, dict):
            return {}
        return data


def write_sessions(data: dict[str, Any]) -> None:
    _ensure_file()
    with _FILE_LOCK:
        tmp_path = SESSIONS_PATH.with_suffix('.tmp')
        tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        tmp_path.replace(SESSIONS_PATH)


def get_user_session(user_id: int) -> dict[str, Any]:
    data = read_sessions()
    return data.get(str(user_id), {})


def set_user_session(user_id: int, payload: dict[str, Any]) -> None:
    data = read_sessions()
    data[str(user_id)] = payload
    write_sessions(data)


def clear_user_session(user_id: int) -> None:
    data = read_sessions()
    data.pop(str(user_id), None)
    write_sessions(data)


def has_active_session_for_login(site_login: str) -> bool:
    normalized = (site_login or '').strip().lower()
    if not normalized:
        return False
    data = read_sessions()
    for session in data.values():
        if not isinstance(session, dict):
            continue
        if str(session.get('site_login') or '').strip().lower() != normalized:
            continue
        if session.get('status') in {'waiting_upgrade', 'ready_claim'}:
            return True
    return False
