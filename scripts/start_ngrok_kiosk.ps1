# ngrok HTTPS 터널 시작 (키오스크 음성 인식용)
# 프론트 3200 포트를 HTTPS로 노출
# 사용 전: ngrok authtoken 발급 필요 → https://dashboard.ngrok.com

$ngrok = "C:\Users\user\AppData\Local\ngrok\ngrok.exe"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  eruso 키오스크 HTTPS 터널 시작" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "프론트(3200)와 백엔드(8200) 터널을 각각 띄웁니다." -ForegroundColor Yellow
Write-Host "ngrok 무료 플랜은 터널 1개만 지원합니다." -ForegroundColor Yellow
Write-Host "백엔드 URL은 터널 시작 후 frontend/.env 에 업데이트 필요." -ForegroundColor Yellow
Write-Host ""

# authtoken 설정 여부 확인
$configPath = "$env:USERPROFILE\AppData\Local\ngrok\ngrok.yml"
if (-not (Test-Path $configPath)) {
    Write-Host "⚠️  ngrok authtoken이 설정되지 않았습니다." -ForegroundColor Red
    Write-Host "   1. https://dashboard.ngrok.com 에서 무료 가입" -ForegroundColor White
    Write-Host "   2. 아래 명령 실행:" -ForegroundColor White
    Write-Host "      C:\Users\user\AppData\Local\ngrok\ngrok.exe authtoken <YOUR_TOKEN>" -ForegroundColor Green
    Write-Host ""
    pause
    exit
}

Write-Host "프론트엔드 3200 포트 HTTPS 터널 시작 중..." -ForegroundColor Green
& $ngrok http 3200
