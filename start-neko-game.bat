@echo off
title Neko Game - локальный сервер
cd /d "%~dp0"

set "PORT=8000"
set "URL=http://127.0.0.1:%PORT%/"

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo Python не найден. Установи Python с сайта python.org и запусти этот файл снова.
  echo.
  pause
  exit /b 1
)

python -c "import socket,sys; s=socket.socket(); s.settimeout(0.4); sys.exit(0 if s.connect_ex(('127.0.0.1', %PORT%))==0 else 1)"
if not errorlevel 1 (
  echo Сервер Neko Game уже работает. Открываю сайт: %URL%
  start "" "%URL%"
  exit /b 0
)

echo Запускаю Neko Game...
echo Адрес на этом компьютере: %URL%
echo Для телефона в той же Wi-Fi сети открой адрес вида http://192.168.x.x:%PORT%/
echo Это окно - сервер. Пока оно открыто, сайт работает. Закрой окно, чтобы остановить сервер.
echo.
start "" "%URL%"
python -m http.server %PORT% --bind 0.0.0.0
echo.
echo Сервер остановлен.
pause
