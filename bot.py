from __future__ import annotations

import asyncio
import logging

from aiogram import Bot, Dispatcher, F
from aiogram.filters import Command, CommandStart
from aiogram.types import BotCommand, InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

from app.core.config import settings

logging.basicConfig(level=logging.INFO, format='%(asctime)s | %(levelname)s | %(name)s | %(message)s')
logger = logging.getLogger(__name__)

dp = Dispatcher()


def build_main_keyboard() -> InlineKeyboardMarkup:
    mini_app_url = f"{settings.app_base_url.rstrip('/')}/miniapp"
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="🎰 Открыть рулетку", web_app=WebAppInfo(url=mini_app_url))],
            [InlineKeyboardButton(text="🌐 Открыть в браузере", url=mini_app_url)],
        ]
    )


WELCOME_TEXT = (
    f'Привет! Это mini app "{settings.app_title}".\n\n'
    'Как это работает:\n'
    '— вводишь логин от сайта\n'
    '— если логин существует, получаешь 1 спин\n'
    '— выпавшую сумму можно забрать или отправить в апгрейд x2 / 0\n\n'
    'Открывай ниже 👇'
)


@dp.message(CommandStart())
async def cmd_start(message: Message) -> None:
    await message.answer(WELCOME_TEXT, reply_markup=build_main_keyboard())


@dp.message(Command('menu'))
async def cmd_menu(message: Message) -> None:
    await message.answer('Главное меню mini app.', reply_markup=build_main_keyboard())


@dp.message(Command('help'))
async def cmd_help(message: Message) -> None:
    text = (
        'Команды:\n'
        '/start — открыть приветствие\n'
        '/menu — показать кнопку mini app\n'
        '/help — краткая помощь\n\n'
        'Если mini app не открывается, проверь APP_BASE_URL и что ссылка доступна по HTTPS.'
    )
    await message.answer(text, reply_markup=build_main_keyboard())


@dp.message(F.web_app_data)
async def on_web_app_data(message: Message) -> None:
    await message.answer('Данные из mini app получены.', reply_markup=build_main_keyboard())


async def set_commands(bot: Bot) -> None:
    await bot.set_my_commands([
        BotCommand(command='start', description='Запустить бота'),
        BotCommand(command='menu', description='Открыть меню'),
        BotCommand(command='help', description='Помощь'),
    ])


async def main() -> None:
    if not settings.bot_token or settings.bot_token == 'PUT_YOUR_TELEGRAM_BOT_TOKEN_HERE':
        raise RuntimeError('Заполни BOT_TOKEN в .env')

    if not settings.app_base_url.startswith('https://'):
        logger.warning('APP_BASE_URL должен быть HTTPS, иначе Telegram Mini App не откроется корректно')

    bot = Bot(token=settings.bot_token)
    await set_commands(bot)
    logger.info('Bot started')
    await dp.start_polling(bot)


if __name__ == '__main__':
    asyncio.run(main())
