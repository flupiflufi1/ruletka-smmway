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


def read_recent_wins(limit: int = 10) -> list[dict[str, Any]]:
    if not WINS_PATH.exists():
        return []

    with _FILE_LOCK:
        lines = WINS_PATH.read_text(encoding="utf-8").splitlines()

    recent: list[dict[str, Any]] = []
    for line in reversed(lines):
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not isinstance(row, dict):
            continue
        if row.get("event_type") not in {"claimed", "upgraded"}:
            continue
        recent.append(row)
        if len(recent) >= limit:
            break
    return recent
