@echo off
chcp 65001 > nul
echo ================================================================
echo  Eruso Eternal Memory - 서버 시작
echo  Backend  : http://0.0.0.0:8200  (외부: http://123.215.44.172:8200)
echo  Frontend : http://localhost:3100 (외부: http://123.215.44.172:3100)
echo ================================================================

:: ── 백엔드 ──
echo [1/2] 백엔드 시작 중...
start "Eruso Backend" cmd /k "cd /d C:\GitHub\04-01. eruso_eternal_memory\backend && C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8200"

timeout /t 2 > nul

:: ── 프론트엔드 ──
echo [2/2] 프론트엔드 시작 중...
start "Eruso Frontend" cmd /k "cd /d C:\GitHub\04-01. eruso_eternal_memory\frontend && set PORT=3100 && C:\Program Files\nodejs\npm.cmd start"

echo.
echo 서버가 시작되었습니다.
echo 브라우저: http://localhost:3100
