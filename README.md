

## Технологии

- Python 3.11+
- FastAPI (веб-сервер и API)
- aiogram 3.x (Telegram бот)
- Интеграция с SocPanel API

## Установка и запуск

### Локальный запуск

1. Клонировать репозиторий
```bash
git clone <repository-url>
cd ruletka-smmway
```

2. Установить зависимости
```bash
pip install -r requirements.txt
```

3. Настроить переменные окружения
```bash
cp .env.example .env
```

Отредактировать .env файл:
```env
BOT_TOKEN=ваш_токен_бота
APP_BASE_URL=https://ваш-домен.com
SOCPANEL_API_TOKEN=ваш_токен_socpanel
```

4. Запустить приложение
```bash
# Веб-сервер
uvicorn app.main:app --reload

# В отдельном терминале - бот
python bot.py
```

### Развертывание на Railway

Railway - это платформа для хостинга приложений с автоматическим деплоем из GitHub.

#### Регистрация на Railway

1. Перейти на https://railway.app
2. Нажать "Login" в правом верхнем углу
3. Выбрать "Login with GitHub"
4. Авторизовать Railway доступ к GitHub аккаунту
5. Подтвердить email если потребуется

#### Создание проекта

1. На главной странице Railway нажать "New Project"
2. Выбрать "Deploy from GitHub repo"
3. Выбрать репозиторий с проектом
4. Railway автоматически определит Python приложение

#### Настройка переменных окружения

1. Открыть созданный проект
2. Перейти во вкладку "Variables"
3. Добавить переменные:

```
BOT_TOKEN=ваш_токен_от_botfather
APP_BASE_URL=https://ваш-проект.up.railway.app
SOCPANEL_API_BASE=https://socpanel.com/privateApi
SOCPANEL_API_TOKEN=ваш_токен_socpanel
SECRET_KEY=любая_случайная_строка
ADMIN_IDS=ваш_telegram_id
SPIN_COOLDOWN_SECONDS=3
SHOW_RECENT_WINS_COUNT=8
ALLOW_DEV_FALLBACK_USER=false
```

4. Нажать "Add" для каждой переменной

#### Получение публичного URL

1. Перейти во вкладку "Settings"
2. Найти раздел "Networking"
3. Нажать "Generate Domain"
4. Скопировать сгенерированный URL (например: web-production-c3476.up.railway.app)
5. Вернуться в "Variables" и обновить APP_BASE_URL этим URL

#### Первый деплой

Railway автоматически запустит деплой после настройки. Следить за процессом можно во вкладке "Deployments".

Статусы деплоя:
- Building - сборка приложения
- Deploying - развертывание
- Active - приложение запущено
- Failed - ошибка (проверить логи)

#### Просмотр логов

1. Открыть проект в Railway
2. Перейти во вкладку "Deployments"
3. Выбрать активный деплой
4. Нажать "View Logs"

Здесь видны все логи приложения и ошибки если они есть.

### Обновление кода на Railway

После внесения изменений в код:
```bash
git add .
git commit -m "описание изменений"
git push
```

Railway автоматически задеплоит обновления.

## Структура проекта

```
app/
├── api/          # API эндпоинты
├── core/         # Конфигурация и безопасность
├── data/         # Хранилища данных (сессии, выигрыши)
├── models/       # Pydantic схемы
├── services/     # Бизнес-логика (игра, авторизация)
├── static/       # Frontend (HTML, CSS, JS)
└── main.py       # Точка входа FastAPI

bot.py            # Telegram бот
data/             # Файлы данных
```

## Конфигурация

Все настройки в .env файле:

- BOT_TOKEN - токен Telegram бота от @BotFather
- APP_BASE_URL - публичный URL приложения
- APP_TITLE - название приложения
- SECRET_KEY - секретный ключ для сессий
- SPIN_COOLDOWN_SECONDS - задержка между спинами
- SHOW_RECENT_WINS_COUNT - количество последних выигрышей
- SOCPANEL_API_BASE - базовый URL SocPanel API
- SOCPANEL_API_TOKEN - токен для SocPanel API
- ADMIN_IDS - ID администраторов через запятую

## API эндпоинты

- GET / - главная страница Mini App
- POST /api/auth/check - проверка логина
- POST /api/game/spin - запуск рулетки
- POST /api/game/upgrade - апгрейд приза
- POST /api/game/claim - получение приза
- GET /api/game/recent-wins - последние выигрыши
- GET /api/game/prizes - список призов

## Поддержка

При возникновении проблем проверьте:
1. Правильность токенов в .env
2. Доступность SocPanel API
3. Логи Railway или локального сервера
