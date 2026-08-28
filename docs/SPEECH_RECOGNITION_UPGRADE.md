# 음성인식 개선 모듈 적용 매뉴얼

## 1. 목적

이 패치는 기존 프로젝트에 긴 음성 파일 인식, chunk 분할, VAD 기반 무음 구간 분리, faster-whisper 인식, 전문용어 보정 후처리 구조를 추가합니다.

## 2. 추가되는 구조

```text
src/
└─ speech/
   ├─ __init__.py
   ├─ audio_preprocess.py
   ├─ vad.py
   ├─ whisper_transcriber.py
   ├─ glossary.py
   ├─ postprocess.py
   └─ transcribe_long_audio.py

requirements-speech.txt
examples/glossary.example.csv
scripts/run_transcribe_example.ps1
```

## 3. 설치

프로젝트 루트에서 가상환경을 활성화한 뒤 실행합니다.

```powershell
pip install -r requirements-speech.txt
```

FFmpeg가 필요합니다. Windows에서 ffmpeg가 없다면 먼저 설치하고 PATH에 추가하세요.

확인:

```powershell
ffmpeg -version
```

## 4. 실행 예시

```powershell
python -m src.speech.transcribe_long_audio `
  --audio-path "C:\path\to\audio.wav" `
  --output-dir "outputs/transcripts" `
  --model-size "medium" `
  --language "ko" `
  --chunk-seconds 60 `
  --overlap-seconds 2 `
  --glossary-path "examples/glossary.example.csv"
```

또는:

```powershell
.\scripts\run_transcribe_example.ps1 -AudioPath "C:\path\to\audio.wav" -ModelSize "medium"
```

## 5. 모델 크기 선택

- `base`: 빠르지만 정확도 낮음
- `small`: 가벼운 테스트용
- `medium`: 기본 추천
- `large-v3`: 정확도 우선, GPU/메모리 요구량 큼

## 6. 전문용어 보정

`examples/glossary.example.csv`를 프로젝트에 맞게 수정합니다.

```csv
잘못인식,올바른용어
이터널 메모리,eruso eternal memory
패스트 위스퍼,faster-whisper
```

## 7. 출력 결과

```text
outputs/transcripts/
├─ 파일명.transcript.txt
└─ 파일명.segments.json
```

## 8. 기존 코드에 붙이는 방법

Python 코드에서 직접 호출할 수 있습니다.

```python
from src.speech.transcribe_long_audio import transcribe_long_audio

result = transcribe_long_audio(
    audio_path="C:/path/to/audio.wav",
    output_dir="outputs/transcripts",
    model_size="medium",
    language="ko",
    glossary_path="examples/glossary.example.csv",
)

print(result["text"])
```

## 9. 주의사항

- 긴 음성은 시간이 오래 걸릴 수 있습니다.
- `large-v3`는 PC 사양에 따라 느릴 수 있습니다.
- pydub 사용을 위해 ffmpeg 설치가 필요합니다.
- 민감한 음성 데이터는 외부 API가 아닌 로컬 처리 환경에서 관리하세요.
