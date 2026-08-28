param(
  [string]$EngineRoot = "C:\GitHub\ai_engines"
)

$ErrorActionPreference = "Stop"

New-Item -ItemType Directory -Force -Path $EngineRoot | Out-Null

$repos = @(
  @{
    Name = "SadTalker"
    Url = "https://github.com/OpenTalker/SadTalker.git"
  },
  @{
    Name = "GFPGAN"
    Url = "https://github.com/TencentARC/GFPGAN.git"
  },
  @{
    Name = "Wav2Lip"
    Url = "https://github.com/Rudrabha/Wav2Lip.git"
  },
  @{
    Name = "LivePortrait"
    Url = "https://github.com/KwaiVGI/LivePortrait.git"
  }
)

foreach ($repo in $repos) {
  $target = Join-Path $EngineRoot $repo.Name
  if (Test-Path $target) {
    Write-Host "Updating $($repo.Name) ..."
    git -C $target pull --ff-only
  } else {
    Write-Host "Cloning $($repo.Name) ..."
    git clone $repo.Url $target
  }
}

Write-Host ""
Write-Host "AI engine source update completed."
Write-Host "Install each engine's Python dependencies and model weights according to its official README."
Write-Host "For this backend, set AVATAR_ENGINE_PROVIDER=sadtalker and SADTALKER_DIR=$EngineRoot\SadTalker in backend\.env."
