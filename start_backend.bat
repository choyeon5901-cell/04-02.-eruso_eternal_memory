@echo off
cd /d "%~dp0backend"
"C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8200
