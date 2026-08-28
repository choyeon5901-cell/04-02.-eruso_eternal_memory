# start-dev.ps1
# eruso 앱 개발 환경 시작 스크립트
# - FastAPI 백엔드 (1210)
# - Metro 번들러 (1250)
# - adb reverse (에뮬레이터 포트 터널)
#
# 실행:
#   powershell -ExecutionPolicy Bypass -File "C:\GitHub\04-02. eruso_eternal_memory\start-dev.ps1"

$ErrorActionPreference = 'Continue'

$ROOT    = $PSScriptRoot
$BACKEND = "$ROOT\backend"
$APP_DIR = "$ROOT\eruso_app"
$PYTHON  = "C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe"
$ADB     = "C:\Users\user\AppData\Local\Android\Sdk\platform-tools\adb.exe"
$VOLTA   = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0"
$EXPO    = "$APP_DIR\node_modules\.bin\expo.cmd"

# ─── 포트 충돌 해소 ──────────────────────────────────────────────────────────
function Kill-Port {
    param([int]$Port)
    $lines = netstat -ano | Select-String ":${Port}\s.*LISTEN"
    foreach ($line in $lines) {
        $pid_ = $line.ToString().Trim().Split()[-1]
        if ($pid_ -match '^\d+$' -and [int]$pid_ -gt 0) {
            Stop-Process -Id ([int]$pid_) -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep 1
}

# ─── 헬스체크 ────────────────────────────────────────────────────────────────
function Wait-Port {
    param([int]$Port, [string]$Url, [int]$MaxSec = 20)
    for ($i = 0; $i -lt $MaxSec; $i++) {
        try { $null = Invoke-RestMethod $Url -TimeoutSec 2; return $true }
        catch { Start-Sleep 1 }
    }
    return $false
}

Clear-Host
Write-Host ""
Write-Host "  📱 eruso 앱 개발 환경 시작" -ForegroundColor Cyan
Write-Host "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host ""

# ── 0) adb reverse — 에뮬레이터 포트 터널 ────────────────────────────────────
Write-Host "  [0/3] adb reverse 설정..." -ForegroundColor Yellow

if (-not (Test-Path $ADB)) {
    Write-Host "  ⚠️  adb 없음: $ADB" -ForegroundColor DarkYellow
} else {
    # 연결된 기기/에뮬레이터 목록
    $devices = & $ADB devices | Select-String "emulator|device" | Where-Object { $_ -notmatch "List of" }

    if (-not $devices) {
        Write-Host "  ⚠️  연결된 에뮬레이터/기기 없음 — 나중에 수동으로 실행하세요:" -ForegroundColor DarkYellow
        Write-Host "       adb reverse tcp:1210 tcp:1210" -ForegroundColor DarkGray
        Write-Host "       adb reverse tcp:1250 tcp:1250" -ForegroundColor DarkGray
    } else {
        foreach ($dev in $devices) {
            $serial = $dev.ToString().Trim().Split()[0]
            $type   = if ($serial -match "emulator") { "에뮬레이터" } else { "실기기" }

            # 실기기(FORCE_LOCAL=false)는 reverse 불필요, 에뮬레이터만 적용
            if ($serial -match "emulator") {
                $r1 = & $ADB -s $serial reverse tcp:1210 tcp:1210 2>&1
                $r2 = & $ADB -s $serial reverse tcp:1250 tcp:1250 2>&1
                Write-Host "  ✅ [$serial] $type — tcp:1210, tcp:1250 reverse 완료" -ForegroundColor Green
            } else {
                Write-Host "  ℹ️  [$serial] $type — reverse 불필요 (공인IP 방식 사용)" -ForegroundColor DarkGray
            }
        }

        # reverse 목록 출력
        Write-Host "  --- reverse 현황 ---" -ForegroundColor DarkGray
        & $ADB reverse --list 2>$null | ForEach-Object { Write-Host "       $_" -ForegroundColor DarkGray }
    }
}

# ── 1) FastAPI 백엔드 (1210) ──────────────────────────────────────────────────
Write-Host ""
Write-Host "  [1/3] FastAPI 백엔드 시작 (포트 1210)..." -ForegroundColor Yellow
Kill-Port 1210
Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/k chcp 65001 && title FastAPI-1210 && `"$PYTHON`" -m uvicorn app.main:app --host 0.0.0.0 --port 1210" `
    -WorkingDirectory $BACKEND `
    -WindowStyle Normal

$ok = Wait-Port 1210 "https://api.erum2026.co.kr/" 20
if ($ok) {
    Write-Host "  ✅ FastAPI 정상 (https://api.erum2026.co.kr)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  FastAPI 응답 없음 — 계속 진행" -ForegroundColor DarkYellow
}

# ── 2) Metro 번들러 (1250) ────────────────────────────────────────────────────
Write-Host ""
Write-Host "  [2/3] Metro 번들러 시작 (포트 1250)..." -ForegroundColor Yellow
Kill-Port 1250

$metroCmd = "/k chcp 65001 && title Metro-1250 && set PATH=$VOLTA;%PATH% && `"$EXPO`" start --port 1250 --clear"
Start-Process -FilePath "cmd.exe" `
    -ArgumentList $metroCmd `
    -WorkingDirectory $APP_DIR `
    -WindowStyle Normal

Write-Host "  ⏳ Metro 초기화 중 (약 15초)..." -ForegroundColor DarkGray
$okM = Wait-Port 1250 "http://localhost:1250/status" 30
if ($okM) {
    Write-Host "  ✅ Metro 정상 (http://localhost:1250)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Metro 응답 없음 — Metro 창에서 직접 확인하세요" -ForegroundColor DarkYellow
}

# ── adb reverse 재확인 (Metro 기동 후 에뮬레이터가 늦게 뜨는 경우 대비) ──────
Write-Host ""
Write-Host "  [3/3] adb reverse 재확인 (에뮬레이터 지연 대비)..." -ForegroundColor Yellow
if (Test-Path $ADB) {
    Start-Sleep 3
    $devs2 = & $ADB devices | Select-String "emulator" | Where-Object { $_ -notmatch "List of" }
    foreach ($dev in $devs2) {
        $serial = $dev.ToString().Trim().Split()[0]
        & $ADB -s $serial reverse tcp:1210 tcp:1210 2>&1 | Out-Null
        & $ADB -s $serial reverse tcp:1250 tcp:1250 2>&1 | Out-Null
        Write-Host "  ✅ [$serial] reverse 재적용 완료" -ForegroundColor Green
    }
}

# ── 완료 요약 ─────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host "  ✅ 개발 환경 기동 완료" -ForegroundColor Green
Write-Host ""
Write-Host "  🌐 접속 URL" -ForegroundColor White
Write-Host "     FastAPI      : https://api.erum2026.co.kr"          -ForegroundColor Cyan
Write-Host "     Swagger 문서 : https://api.erum2026.co.kr/docs"     -ForegroundColor Cyan
Write-Host "     검증 대시보드: http://123.215.44.172:1210/status" -ForegroundColor Cyan
Write-Host "     APK 다운로드 : http://123.215.44.172:1210/apk" -ForegroundColor Cyan
Write-Host "     Metro        : http://localhost:1250"           -ForegroundColor Cyan
Write-Host ""
Write-Host "  📱 에뮬레이터 수동 adb reverse (재시작 후 필요 시):" -ForegroundColor DarkGray
Write-Host "     adb -s emulator-5554 reverse tcp:1210 tcp:1210" -ForegroundColor DarkGray
Write-Host "     adb -s emulator-5554 reverse tcp:1250 tcp:1250" -ForegroundColor DarkGray
Write-Host ""
Write-Host "  🔒 종료: 각 콘솔 창에서 Ctrl+C" -ForegroundColor DarkGray
Write-Host ""
