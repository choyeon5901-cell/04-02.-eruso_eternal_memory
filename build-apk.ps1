# build-apk.ps1
# eruso 앱 APK 빌드 스크립트
#
# 버전 체계:
#   versionCode 10000  → b10    (새 설치 / 메이저 빌드)
#   versionCode 10001  → b10001 (b10 위 업데이트)
#   versionCode 10002  → b10002 (b10 위 두 번째 업데이트)
#   versionCode 11000  → b11    (다시 새 설치)
#   versionCode 11001  → b11001 (b11 위 업데이트)
#
# 사용법:
#   새 설치용 (메이저):  .\build-apk.ps1 -Major
#   업데이트용 (패치):   .\build-apk.ps1
#   버전 확인만:         .\build-apk.ps1 -DryRun

param(
    [switch]$Major,    # 메이저 빌드 (XXX000 단위 증가 → 새 설치용)
    [switch]$DryRun    # 빌드 없이 버전 정보만 출력
)

$ErrorActionPreference = "Stop"

$ROOT      = $PSScriptRoot
$APP_DIR   = "$ROOT\eruso_app"
$ANDROID   = "$APP_DIR\android"
$GRADLE    = "$ANDROID\app\build.gradle"
$CLIENT_JS = "$APP_DIR\src\api\client.js"
$RELEASES  = "$ROOT\releases"
$VOLTA     = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0"
$EXPO      = "$APP_DIR\node_modules\.bin\expo.cmd"
$APK_SRC   = "$ANDROID\app\build\outputs\apk\debug\app-debug.apk"

# ── 현재 versionCode 읽기 ─────────────────────────────────────
$gradleContent = Get-Content $GRADLE -Raw
if ($gradleContent -match 'versionCode\s+(\d+)') {
    $currentCode = [int]$Matches[1]
} else {
    Write-Host "❌ versionCode를 읽을 수 없습니다." -ForegroundColor Red
    exit 1
}

# ── 새 versionCode 계산 ───────────────────────────────────────
if ($Major) {
    # 메이저: 현재 메이저 + 1, 패치 000
    $majorNum    = [math]::Floor($currentCode / 1000) + 1
    $newCode     = $majorNum * 1000
} else {
    # 패치: +1
    $newCode = $currentCode + 1
}

# ── 파일명용 버전 문자열 생성 ─────────────────────────────────
function Get-VersionLabel([int]$code) {
    $major = [math]::Floor($code / 1000)
    $patch = $code % 1000
    if ($patch -eq 0) {
        return "b$major"           # b10
    } else {
        return "b$major$('{0:D3}' -f $patch)"  # b10001
    }
}

$currentLabel = Get-VersionLabel $currentCode
$newLabel     = Get-VersionLabel $newCode
$date         = Get-Date -Format "yyyyMMdd"
$apkName      = "eruso-v1.0.0-${newLabel}-${date}-device.apk"

# ── 정보 출력 ─────────────────────────────────────────────────
Clear-Host
Write-Host ""
Write-Host "  📦 eruso APK 빌드" -ForegroundColor Cyan
Write-Host "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host ""
Write-Host "  현재: versionCode $currentCode  →  $currentLabel" -ForegroundColor DarkGray
Write-Host "  새버전: versionCode $newCode  →  $newLabel" -ForegroundColor Yellow
Write-Host "  파일명: $apkName" -ForegroundColor Cyan
if ($Major) {
    Write-Host "  타입: 🔴 메이저 빌드 (삭제 후 새 설치)" -ForegroundColor Red
} else {
    Write-Host "  타입: 🟢 패치 빌드 (업데이트 설치)" -ForegroundColor Green
}
Write-Host ""

if ($DryRun) {
    Write-Host "  [DryRun] 빌드 없이 종료합니다." -ForegroundColor DarkYellow
    exit 0
}

# ── build.gradle versionCode 업데이트 ────────────────────────
Write-Host "  [1/5] versionCode $currentCode → $newCode 업데이트..." -ForegroundColor Yellow
$gradleContent = $gradleContent -replace "versionCode\s+\d+", "versionCode $newCode"
Set-Content $GRADLE $gradleContent -NoNewline
Write-Host "  ✅ build.gradle 업데이트 완료" -ForegroundColor Green

# ── FORCE_LOCAL=false 설정 ────────────────────────────────────
Write-Host ""
Write-Host "  [2/5] FORCE_LOCAL=false 설정 (실기기용)..." -ForegroundColor Yellow
$clientRaw = [System.IO.File]::ReadAllText($CLIENT_JS, [System.Text.UTF8Encoding]::new($false))
$clientRaw = $clientRaw -replace 'const FORCE_LOCAL = true', 'const FORCE_LOCAL = false'
[System.IO.File]::WriteAllText($CLIENT_JS, $clientRaw, [System.Text.UTF8Encoding]::new($false))
Write-Host "  ✅ client.js 업데이트 완료" -ForegroundColor Green

# ── JS 번들 생성 ──────────────────────────────────────────────
Write-Host ""
Write-Host "  [3/5] JS 번들 생성 중..." -ForegroundColor Yellow
$env:PATH = "$VOLTA;$env:PATH"
Set-Location $APP_DIR
& $EXPO export:embed `
    --platform android `
    --entry-file index.js `
    --bundle-output android/app/src/main/assets/index.android.bundle `
    --assets-dest android/app/src/main/res
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ❌ 번들 생성 실패" -ForegroundColor Red
    # FORCE_LOCAL 원복
    $clientRaw = [System.IO.File]::ReadAllText($CLIENT_JS, [System.Text.UTF8Encoding]::new($false))
    $clientRaw = $clientRaw -replace 'const FORCE_LOCAL = false', 'const FORCE_LOCAL = true'
    [System.IO.File]::WriteAllText($CLIENT_JS, $clientRaw, [System.Text.UTF8Encoding]::new($false))
    exit 1
}
Write-Host "  ✅ 번들 생성 완료" -ForegroundColor Green

# ── Gradle 빌드 ───────────────────────────────────────────────
Write-Host ""
Write-Host "  [4/5] Gradle 빌드 중 (약 2~4분)..." -ForegroundColor Yellow
Set-Location $ANDROID
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ❌ Gradle 빌드 실패" -ForegroundColor Red
    $clientRaw = [System.IO.File]::ReadAllText($CLIENT_JS, [System.Text.UTF8Encoding]::new($false))
    $clientRaw = $clientRaw -replace 'const FORCE_LOCAL = false', 'const FORCE_LOCAL = true'
    [System.IO.File]::WriteAllText($CLIENT_JS, $clientRaw, [System.Text.UTF8Encoding]::new($false))
    exit 1
}
Write-Host "  ✅ Gradle 빌드 완료" -ForegroundColor Green

# ── APK 복사 + 원복 ───────────────────────────────────────────
Write-Host ""
Write-Host "  [5/5] APK 복사 및 정리..." -ForegroundColor Yellow

if (-not (Test-Path $RELEASES)) { New-Item -ItemType Directory $RELEASES | Out-Null }
$apkDst = "$RELEASES\$apkName"
Copy-Item $APK_SRC $apkDst -Force
Write-Host "  ✅ APK 저장: $apkName" -ForegroundColor Green

# FORCE_LOCAL 원복
$clientRaw = [System.IO.File]::ReadAllText($CLIENT_JS, [System.Text.UTF8Encoding]::new($false))
$clientRaw = $clientRaw -replace 'const FORCE_LOCAL = false', 'const FORCE_LOCAL = true'
[System.IO.File]::WriteAllText($CLIENT_JS, $clientRaw, [System.Text.UTF8Encoding]::new($false))
Write-Host "  ✅ FORCE_LOCAL=true 원복 완료" -ForegroundColor Green

# ── 완료 ──────────────────────────────────────────────────────
Write-Host ""
Write-Host "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host "  ✅ 빌드 완료!" -ForegroundColor Green
Write-Host ""
Write-Host "  📦 $apkName" -ForegroundColor Cyan
Write-Host "  🌐 다운로드: http://123.215.44.172:8200/apk"    -ForegroundColor Cyan
Write-Host ""
Write-Host "  📱 ADB 직접 설치:" -ForegroundColor DarkGray
Write-Host "     adb -s R3CTB0PR0AL install -r `"$apkDst`"" -ForegroundColor DarkGray
Write-Host ""
