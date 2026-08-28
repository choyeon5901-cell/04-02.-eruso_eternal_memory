# start-kiosk.ps1
# 은하수공원 봉안당 AI 키오스크 — 별도 운영 지원
#
# 실행 (프로젝트 루트):
#   powershell -ExecutionPolicy Bypass -File .\start-kiosk.ps1
#   powershell -ExecutionPolicy Bypass -File .\start-kiosk.ps1 -KioskOnly
#
# -KioskOnly : Whisper(1230) + 키오스크 API(1220) + React(1200) 만 기동
#              FastAPI(1210) / 추모관 백엔드 생략 — 현장 단독 운영용

param(
    [switch]$KioskOnly,
    [switch]$SkipBrowser
)

$ErrorActionPreference = 'Continue'
$ROOT     = $PSScriptRoot
$FRONTEND = Join-Path $ROOT 'frontend'
$SERVER   = Join-Path $ROOT 'backend\kiosk\server'
$BACKEND  = Join-Path $ROOT 'backend'
$KIOSK    = Join-Path $ROOT 'backend\kiosk'

# Node / Python — PATH 우선, 없으면 일반 설치 경로
$NODE = if ($env:ERUSO_NODE) { $env:ERUSO_NODE }
        elseif (Test-Path 'C:\Program Files\nodejs\node.exe') { 'C:\Program Files\nodejs\node.exe' }
        else {
            $cmd = Get-Command node -EA 0
            if ($cmd) { $cmd.Source } else { 'node' }
        }
$NPM = if ($env:ERUSO_NPM) { $env:ERUSO_NPM }
       elseif (Test-Path 'C:\Program Files\nodejs\npm.cmd') { 'C:\Program Files\nodejs\npm.cmd' }
       else {
           $cmd = Get-Command npm -EA 0
           if ($cmd) { $cmd.Source } else { 'npm' }
       }
$PYTHON = if ($env:ERUSO_PYTHON) { $env:ERUSO_PYTHON }
          else {
              $cmd = Get-Command python -EA 0
              if ($cmd) { $cmd.Source } else { 'python' }
          }

$env:PATH = (Split-Path $NODE -Parent) + ';' + $env:PATH

# ── .env.kiosk 로드 ───────────────────────────────────────────────
$ENV_FILE = Join-Path $KIOSK '.env.kiosk'
if (Test-Path $ENV_FILE) {
    Get-Content $ENV_FILE | ForEach-Object {
        if ($_ -match '^\s*([^#=\s][^=]*)=(.*)') {
            $k = $Matches[1].Trim(); $v = $Matches[2].Trim()
            if (-not [System.Environment]::GetEnvironmentVariable($k)) {
                [System.Environment]::SetEnvironmentVariable($k, $v, 'Process')
                Set-Item -Path "Env:$k" -Value $v
            }
        }
    }
    Write-Host "  .env.kiosk 로드 완료 (STT_FALLBACK_MODE=$env:STT_FALLBACK_MODE)" -ForegroundColor DarkGray
} else {
    Write-Host "  .env.kiosk 없음 — 기본값 사용 (STT_FALLBACK_MODE=local)" -ForegroundColor DarkGray
}

if ($env:KIOSK_ONLY -eq '1' -or $env:KIOSK_ONLY -eq 'true') { $KioskOnly = $true }

# ffmpeg (faster-whisper webm 디코딩)
$FFMPEG_CANDIDATES = @(
    $env:FFMPEG_BIN,
    'C:\ffmpeg\ffmpeg-master-latest-win64-gpl\bin',
    'C:\ffmpeg\bin'
) | Where-Object { $_ }
foreach ($bin in $FFMPEG_CANDIDATES) {
    if ($bin -and (Test-Path $bin)) {
        $env:PATH = "$bin;" + $env:PATH
        Write-Host "  ffmpeg PATH 등록: $bin" -ForegroundColor DarkGray
        break
    }
}

function Kill-Port {
    param([int]$Port)
    $lines = netstat -ano | Select-String ":${Port}\s.*LISTEN"
    foreach ($line in $lines) {
        $procId = $line.ToString().Trim().Split()[-1]
        if ($procId -match '^\d+$' -and [int]$procId -gt 0) {
            Stop-Process -Id ([int]$procId) -Force -ErrorAction SilentlyContinue
            Write-Host "   포트 $Port 기존 프로세스(PID $procId) 종료" -ForegroundColor DarkGray
        }
    }
    Start-Sleep 1
}

function Wait-Port {
    param([int]$Port, [string]$HealthUrl, [int]$MaxSec = 15)
    for ($i = 0; $i -lt $MaxSec; $i++) {
        try {
            $null = Invoke-RestMethod $HealthUrl -TimeoutSec 2
            return $true
        } catch { Start-Sleep 1 }
    }
    return $false
}

Clear-Host
Write-Host ""
Write-Host "  은하수공원 봉안당 AI 키오스크" -ForegroundColor Cyan
if ($KioskOnly) {
    Write-Host "  모드: 키오스크 단독 운영 (-KioskOnly)" -ForegroundColor Yellow
} else {
    Write-Host "  모드: 통합 기동 (키오스크 + FastAPI)" -ForegroundColor DarkGray
}
Write-Host "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host ""

# ── 0) Whisper STT (1230) ─────────────────────────────────────────
$_raw = if ($env:WHISPER_MODEL) { $env:WHISPER_MODEL.ToUpper() } else { 'A' }
if ($_raw -eq 'C') {
    Write-Host "  경고: WHISPER_MODEL=C 비권장 → A 로 폴백" -ForegroundColor DarkYellow
    $_raw = 'A'
}
$WHISPER_SWITCH = $_raw
$WHISPER_LABEL  = switch ($WHISPER_SWITCH) {
    'B'     { 'SungBeom/faster-whisper-large-v3-ko (한국어 특화)' }
    default { 'Systran/faster-whisper-large-v3 (다국어)' }
}

Write-Host "  [0] Whisper STT 서버 (포트 1230)" -ForegroundColor Yellow
Write-Host "      모델[$WHISPER_SWITCH]: $WHISPER_LABEL" -ForegroundColor Cyan

Kill-Port 1230
$WHISPER_SCRIPT = Join-Path $KIOSK 'whisper-server.py'
Start-Process -FilePath 'cmd.exe' `
    -ArgumentList "/k chcp 65001 && title Whisper-STT-1230[$WHISPER_SWITCH] && set WHISPER_MODEL=$WHISPER_SWITCH && `"$PYTHON`" `"$WHISPER_SCRIPT`" --device auto --port 1230" `
    -WorkingDirectory $BACKEND `
    -WindowStyle Normal
Write-Host "  Whisper 모델 로드 중 (약 10~15초)..." -ForegroundColor DarkGray
Start-Sleep 12
$okW = Wait-Port 1230 'http://localhost:1230/health' 20
if ($okW) {
    Write-Host "  OK Whisper STT (http://localhost:1230)" -ForegroundColor Green
} else {
    Write-Host "  경고: Whisper 응답 없음 — STT 폴백 모드로 동작" -ForegroundColor DarkYellow
}

# ── 1) FastAPI (선택) ─────────────────────────────────────────────
if (-not $KioskOnly) {
    Write-Host "  [1] FastAPI 백엔드 (포트 1210)..." -ForegroundColor Yellow
    Kill-Port 1210
    Start-Process -FilePath 'cmd.exe' `
        -ArgumentList "/k chcp 65001 && title FastAPI-1210 && `"$PYTHON`" -m uvicorn app.main:app --host 0.0.0.0 --port 1210" `
        -WorkingDirectory $BACKEND `
        -WindowStyle Normal

    $ok = Wait-Port 1210 'http://localhost:1210/docs' 20
    if ($ok) {
        Write-Host "  OK FastAPI (http://localhost:1210)" -ForegroundColor Green
    } else {
        Write-Host "  경고: FastAPI 응답 없음 — 키오스크는 계속 기동" -ForegroundColor DarkYellow
    }
} else {
    Write-Host "  [1] FastAPI 생략 (KioskOnly)" -ForegroundColor DarkGray
}

# ── 2) 키오스크 API (1220) ────────────────────────────────────────
Write-Host ""
Write-Host "  [2] 키오스크 API 서버 (포트 1220)..." -ForegroundColor Yellow
Kill-Port 1220
Start-Process -FilePath 'cmd.exe' `
    -ArgumentList "/k chcp 65001 && title KioskAPI-1220 && `"$NODE`" `"$SERVER\index.js`"" `
    -WorkingDirectory $SERVER `
    -WindowStyle Normal

$ok = Wait-Port 1220 'http://localhost:1220/api/health' 15
if ($ok) {
    Write-Host "  OK 키오스크 API (http://localhost:1220)" -ForegroundColor Green
} else {
    Write-Host "  경고: 키오스크 API 응답 없음" -ForegroundColor DarkYellow
}

# ── 3) React (1200) ───────────────────────────────────────────────
Write-Host ""
Write-Host "  [3] React 프론트엔드 (포트 1200)..." -ForegroundColor Yellow
Kill-Port 1200

# 별도 운영 시 프론트 환경변수 주입
$standAloneFlag = if ($KioskOnly -or $env:REACT_APP_KIOSK_STANDALONE -eq 'true') { 'true' } else { 'false' }
$frontEnv = "/k chcp 65001 && title React-1200 && set PORT=1200 && set HOST=0.0.0.0 && set REACT_APP_KIOSK_API=http://localhost:1220 && set REACT_APP_KIOSK_STANDALONE=$standAloneFlag && `"$NPM`" start"
Start-Process -FilePath 'cmd.exe' `
    -ArgumentList $frontEnv `
    -WorkingDirectory $FRONTEND `
    -WindowStyle Normal

Write-Host "  React 컴파일 중 (약 20~40초)..." -ForegroundColor DarkGray
$ok = Wait-Port 1200 'http://localhost:1200' 60
if ($ok) {
    Write-Host "  OK React (http://localhost:1200)" -ForegroundColor Green
} else {
    Write-Host "  경고: React 응답 없음 — 컴파일 완료 후 직접 접속" -ForegroundColor DarkYellow
}

# ── 완료 ──────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host "  시스템 기동 완료" -ForegroundColor Green
Write-Host ""
Write-Host "  접속 URL" -ForegroundColor White
Write-Host "     키오스크 UI : http://localhost:1200/kiosk" -ForegroundColor Cyan
Write-Host "     마이크 테스트: http://localhost:1220/mic-test" -ForegroundColor Cyan
Write-Host "     API 헬스    : http://localhost:1220/api/health" -ForegroundColor DarkGray
if (-not $KioskOnly) {
    Write-Host "     FastAPI     : http://localhost:1210/docs" -ForegroundColor DarkGray
}
Write-Host ""
Write-Host "  종료: 각 콘솔 창에서 Ctrl+C" -ForegroundColor DarkGray
Write-Host "  단독 재기동: .\start-kiosk.ps1 -KioskOnly" -ForegroundColor DarkGray
Write-Host ""

if (-not $SkipBrowser) {
    Start-Sleep 2
    Start-Process 'http://localhost:1200/kiosk'
}
