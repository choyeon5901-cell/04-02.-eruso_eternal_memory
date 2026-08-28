# eruso_eternal_memory — AI 디지털 추모 서비스

> FastAPI (Python 3.10) + React CRA  
> Backend: `https://api.erum2026.co.kr` | Frontend: `http://localhost:3100`

---

## ⚡ 빠른 시작

### 1. 백엔드 시작 (Python 3.10 필수)

```powershell
# 방법 A — bat 파일 (권장)
cd "C:\GitHub\04-02. eruso_eternal_memory"
start_backend.bat

# 방법 B — 직접 실행
cd "C:\GitHub\04-02. eruso_eternal_memory\backend"
"C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8200

# ⚠️ 절대 사용 금지: `python` 또는 `uvicorn` 단독 실행 → Python 3.14 실행됨 (audiocraft 미설치)
```

### 2. 프론트엔드 시작

```powershell
cd "C:\GitHub\04-02. eruso_eternal_memory\frontend"
npm start
# → http://localhost:3100 자동 오픈
```

---

## 🔄 재시작 방법

### 백엔드 재시작

```powershell
# 포트 8200 프로세스 종료 후 재시작
$proc = (Get-NetTCPConnection -LocalPort 8200 -State Listen -ErrorAction SilentlyContinue).OwningProcess
if ($proc) { Stop-Process -Id $proc -Force }
Start-Sleep 2

cd "C:\GitHub\04-02. eruso_eternal_memory"
start_backend.bat
```

또는 **Windows Terminal 탭** `ETERNAL_backend` 닫고 다시 열기  
→ 탭 설정이 Python 3.10으로 고정돼 있음

### 프론트엔드 재시작

```powershell
# 방법 A — 터미널에서 Ctrl+C 후 npm start 재실행

# 방법 B — 빌드 캐시까지 초기화 (코드 반영 안 될 때)
$proc = (Get-NetTCPConnection -LocalPort 3100 -State Listen -ErrorAction SilentlyContinue).OwningProcess
if ($proc) { Stop-Process -Id $proc -Force }

Remove-Item "C:\GitHub\04-02. eruso_eternal_memory\frontend\node_modules\.cache" -Recurse -Force

cd "C:\GitHub\04-02. eruso_eternal_memory\frontend"
npm start
```

> **캐시 초기화가 필요한 경우**: 코드 수정 후 브라우저에 반영이 안 될 때  
> (특히 탭 목록, CSS 레이아웃 등 정적 상수 변경 시)

### 브라우저 강제 새로고침

```
Ctrl + Shift + R   (Chrome/Edge — 브라우저 캐시 무시 새로고침)
```

---

## 🌐 Windows Terminal 프로필

| 프로필명 | 역할 | Python |
|---|---|---|
| `ETERNAL_backend` | 백엔드 uvicorn | **3.10 고정** |

설정 파일: `%LOCALAPPDATA%\Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState\settings.json`

---

## 🧪 통합테스트

→ [TEST_INTEGRATION.md](TEST_INTEGRATION.md) 참조

---

## 📁 프로젝트 구조

```
eruso_eternal_memory/
├── backend/
│   ├── app/
│   │   ├── api/          # FastAPI 라우터
│   │   ├── models/       # SQLAlchemy 모델
│   │   ├── schemas/      # Pydantic 스키마
│   │   ├── services/     # AI 서비스 (memorial_ai, avatar_engine)
│   │   └── main.py
│   ├── uploads/          # 업로드 파일
│   └── .env              # 환경변수
├── frontend/
│   ├── src/
│   │   ├── pages/        # 주요 페이지
│   │   ├── components/   # 공통 컴포넌트
│   │   └── api/          # API 클라이언트
│   └── public/
├── start_backend.bat     # Python 3.10 고정 백엔드 시작
├── TEST_INTEGRATION.md   # 통합테스트 체크리스트
└── README.md
```

---

## 🔑 환경변수 (backend/.env)

| 변수 | 설명 |
|---|---|
| `DATABASE_URL` | MariaDB 연결 문자열 |
| `OPENAI_API_KEY` | GPT-4o-mini / gpt-image-1 |
| `FUNERAL_API_KEY` | 보건복지부 장례식장 공공API (승인 대기) |

---

## 👤 테스트 계정

| 계정 | 비밀번호 | 역할 |
|---|---|---|
| `admin` | `Eruso2025!` | 관리자 |
| `testuser` | `Test1234` | 관리자 |
| `user01` | `User1234` | 일반 사용자 (room 37/38/39 보유) |

---

## ⚠️ 주요 주의사항

1. **Python 버전**: 백엔드는 반드시 **Python 3.10** 사용 (`audiocraft` 의존성)
2. **Pydantic + response_model**: FastAPI `response_model=` 사용 시 Pydantic 모델도 반드시 동시 업데이트
3. **BGM 업로드**: mp3/wav/ogg/m4a/aac/flac 지원, 저장 경로 `/uploads/bgm/room_{id}/`
4. **MusicGen**: `start_backend.bat` 로 시작해야 audiocraft 로드 가능
