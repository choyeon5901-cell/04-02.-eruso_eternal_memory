# Cloudflare Worker 배포 (점검 페이지)
# 사전: npx wrangler login (브라우저 로그인 1회)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "Deploying eruso-maintenance Worker..."
npx --yes wrangler deploy

Write-Host ""
Write-Host "다음: Cloudflare Dashboard → Workers → eruso-maintenance → Domains & Routes"
Write-Host "  추가: erum2026.co.kr/*"
Write-Host "  추가: www.erum2026.co.kr/*"
Write-Host ""
Write-Host "강제 점검: Variables 에서 MAINTENANCE=1"
