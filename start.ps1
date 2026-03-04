Write-Host "Запуск backend..." -ForegroundColor Green
Start-Process powershell -ArgumentList "uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"
Start-Sleep -Seconds 2
Write-Host "Запуск бота..." -ForegroundColor Green
python bot.py
