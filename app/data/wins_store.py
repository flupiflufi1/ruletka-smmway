from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Any

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

WINS_PATH = DATA_DIR / "wins.txt"
_FILE_LOCK = Lock()


def append_win(record: dict[str, Any]) -> None:
    line = json.dumps(record, ensure_ascii=False)
    with _FILE_LOCK:
        with WINS_PATH.open("a", encoding="utf-8") as file:
            file.write(line + "\n")


def _read_all_rows() -> list[dict[str, Any]]:
    if not WINS_PATH.exists():
        return []

    with _FILE_LOCK:
        lines = WINS_PATH.read_text(encoding="utf-8").splitlines()

    rows: list[dict[str, Any]] = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(row, dict):
            rows.append(row)
    return rows


def read_recent_wins(limit: int = 10) -> list[dict[str, Any]]:
    recent: list[dict[str, Any]] = []
    for row in reversed(_read_all_rows()):
        if row.get("event_type") not in {"claimed", "upgrade_lost", "upgrade_claimed"}:
            continue
        recent.append(row)
        if len(recent) >= limit:
            break
    return recent


def has_login_completed_spin(site_login: str) -> bool:
    normalized = (site_login or "").strip().lower()
    if not normalized:
        return False
    for row in _read_all_rows():
        if str(row.get("site_login") or "").strip().lower() == normalized:
            if row.get("event_type") in {"claimed", "upgrade_lost", "upgrade_claimed"}:
                return True
    return False
