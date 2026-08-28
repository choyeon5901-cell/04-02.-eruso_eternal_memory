# 시스템 점검 모드 토글 (nginx 임시 안내 페이지)
# 사용: .\maintenance.ps1 on   /  .\maintenance.ps1 off

param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("on", "off", "status")]
  [string]$Mode
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$flag = Join-Path $here "static\maintenance.on"
$html = Join-Path $here "static\maintenance.html"

if (-not (Test-Path $html)) {
  Write-Error "maintenance.html 이 없습니다: $html"
}

function Reload-Nginx {
  docker compose -f (Join-Path $here "docker-compose.yml") exec -T nginx nginx -s reload
}

switch ($Mode) {
  "on" {
    New-Item -ItemType File -Path $flag -Force | Out-Null
    Reload-Nginx
    Write-Host "점검 모드 ON — 방문자는 임시 안내 페이지만 봅니다."
  }
  "off" {
    if (Test-Path $flag) { Remove-Item $flag -Force }
    Reload-Nginx
    Write-Host "점검 모드 OFF — 정상 서비스로 복귀했습니다."
  }
  "status" {
    if (Test-Path $flag) {
      Write-Host "현재: 점검 모드 ON ($flag)"
    } else {
      Write-Host "현재: 정상 서비스 (maintenance.on 없음)"
    }
  }
}
