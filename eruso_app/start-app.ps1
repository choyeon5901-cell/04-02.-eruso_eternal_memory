param([switch]$Android, [switch]$Install)

$NODE = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0\node.exe"
$NPM  = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0\node_modules\npm\bin\npm-cli.js"
$EXPO = ".\node_modules\.bin\expo"
$appPath = "C:\GitHub\04-02. eruso_eternal_memory\eruso_app"

Set-Location $appPath

if ($Install -or !(Test-Path "node_modules\expo")) {
    Write-Host "패키지 설치 중..." -ForegroundColor Cyan
    & $NODE $NPM install
}

Write-Host "Expo 앱 시작..." -ForegroundColor Green
if ($Android) {
    & $NODE $EXPO start --android
} else {
    & $NODE $EXPO start
}
