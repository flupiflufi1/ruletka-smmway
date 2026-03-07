# smmway Рулетка Mini App

## Быстрый старт
1. Скопируй `.env.example` в `.env`
2. Вставь:
   - `BOT_TOKEN`
   - `APP_BASE_URL`
   - `SOCPANEL_API_TOKEN`
3. Установи зависимости: `pip install -r requirements.txt`
4. Запусти backend: `uvicorn app.main:app --host 0.0.0.0 --port 8000`
5. Запусти бота: `python bot.py`

## Почему пишет, что токен недоступен
Чаще всего причина одна из этих:
- ты не вставил `SOCPANEL_API_TOKEN` в `.env`
- не перезапустил backend после изменения `.env`
- в `.env` остались кавычки или пробелы
- приложение запущено не из той папки

Правильная строка в `.env`:
`SOCPANEL_API_TOKEN=VS8bZ4Cljvm6kPcXzaBiaoY2S32DmR0q2TnwQIKFQ7H9VfzKc1jvSMoKxksk`

## Проверка API
Открой:
- `/api/health`
- `/api/debug/api-status`

## Логика
- проверка логина через `decrementUserBalance?login=...&amount=0&token=...`
- 1 спин на 1 логин
- начисление выигрыша через `incrementUserBalance`
- лог побед в `data/wins.txt`
