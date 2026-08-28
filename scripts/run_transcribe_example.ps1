param(
  [Parameter(Mandatory=$true)]
  [string]$AudioPath,

  [string]$ModelSize = "medium"
)

$ErrorActionPreference = "Stop"

Write-Host "Running long audio transcription..."
python -m src.speech.transcribe_long_audio `
  --audio-path "$AudioPath" `
  --output-dir "outputs/transcripts" `
  --model-size "$ModelSize" `
  --language "ko" `
  --chunk-seconds 60 `
  --overlap-seconds 2 `
  --glossary-path "examples/glossary.example.csv"
