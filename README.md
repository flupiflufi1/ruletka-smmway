# smmway - рулетка

Telegram Mini App с денежной рулеткой и апгрейдом 50/50.

## Что уже готово
- вход по логину сайта
- спец-пароль `ruadmin888`
- проверка правил: 7+ дней и баланс 100+ ₽
- Telegram Mini App из бота через WebApp-кнопку
- денежная рулетка
- апгрейд x2 / 0
- лог выигрышей в `data/wins.txt`
- хранение активного спина в `data/sessions.json`
- мягкий фолбэк на mock, если реальный API ещё не подключён

## Запуск
```bash
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
python bot.py
```

## Реальный API
Когда будет точный endpoint, заполни:
- `SMMWAY_API_URL`
- `SMMWAY_API_KEY`

Сейчас код уже умеет пробовать реальный POST-запрос и, если endpoint ещё не готов или ответ не того формата, автоматически откатывается на mock, чтобы приложение не падало.
