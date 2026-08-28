Set-Location "C:\GitHub\04-02. eruso_eternal_memory\backend"
& "C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8200 --reload