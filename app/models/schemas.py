from __future__ import annotations

from pydantic import BaseModel, Field


class AuthRequest(BaseModel):
    site_login: str = Field(min_length=2, max_length=64)
    access_code: str | None = Field(default=None, max_length=64)


class AuthResponse(BaseModel):
    ok: bool
    message: str
    user_allowed: bool
    account_age_days: int | None = None
    balance_rub: int | None = None


class SpinResponse(BaseModel):
    ok: bool
    spin_id: str
    prize_amount: int
    can_upgrade: bool
    message: str
    cooldown_seconds: int


class UpgradeRequest(BaseModel):
    spin_id: str


class UpgradeResponse(BaseModel):
    ok: bool
    spin_id: str
    upgrade_attempted: bool
    upgrade_success: bool
    base_amount: int
    final_amount: int
    message: str


class PrizeView(BaseModel):
    label: str
    amount: int
    chance_percent: float


class ConfigResponse(BaseModel):
    ok: bool
    app_title: str
    prizes: list[PrizeView]
    upgrade_chance_percent: int
    spin_cooldown_seconds: int
    recent_wins_limit: int


class SessionResponse(BaseModel):
    ok: bool
    has_active_spin: bool
    spin_id: str | None = None
    prize_amount: int | None = None
    site_login: str | None = None
    can_upgrade: bool = False
    message: str


class RecentWinItem(BaseModel):
    site_login: str
    final_prize: int
    upgraded: bool
    upgrade_success: bool
    timestamp: str


class RecentWinsResponse(BaseModel):
    ok: bool
    items: list[RecentWinItem]
