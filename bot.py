from __future__ import annotations

import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.filters import CommandStart
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

from app.core.config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

dp = Dispatcher()


def build_main_keyboard() -> InlineKeyboardMarkup:
    mini_app_url = f"{settings.app_base_url.rstrip('/')}/miniapp"
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="🎰 Открыть рулетку",
                    web_app=WebAppInfo(url=mini_app_url),
                )
            ]
        ]
    )


@dp.message(CommandStart())
async def cmd_start(message: Message) -> None:
    text = (
        "Привет! Это Telegram mini app \"smmway - рулетка\".\n\n"
        "1) Открой приложение\n"
        "2) Введи логин сайта\n"
        "3) Пройди проверку (7+ дней и баланс 100+ ₽, либо спец-доступ)\n"
        "4) Крути рулетку и решай: забрать или апгрейдить приз"
    )
    await message.answer(text, reply_markup=build_main_keyboard())


async def main() -> None:
    if not settings.bot_token or settings.bot_token == "PUT_YOUR_TELEGRAM_BOT_TOKEN_HERE":
        raise RuntimeError("Заполни BOT_TOKEN в .env")

    bot = Bot(token=settings.bot_token)
    logger.info("Bot started")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
