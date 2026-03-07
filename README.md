# NesterWay — рулетка

Telegram Mini App с денежной рулеткой и апгрейдом 50/50.

## Что готово
- проверка логина сайта через `decrementUserBalance?login=...&amount=0&token=...`
- один спин на один логин
- призы: 100 / 200 / 290 / 888
- апгрейд x2 / 0
- начисление выигрыша на сайт через `incrementUserBalance`
- лог завершённых результатов в `data/wins.txt`
- восстановление активного спина после перезагрузки mini app

## Запуск
```bash
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
python bot.py
```
