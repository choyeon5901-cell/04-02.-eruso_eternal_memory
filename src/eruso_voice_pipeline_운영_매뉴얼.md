# eruso Voice Pipeline 운영 매뉴얼

## 1. 개요

이 문서는 `eruso_eternal_memory` 프로젝트에 추가한 음성 처리 모듈의 운영 매뉴얼입니다.

현재 모듈은 단순 STT가 아니라 아래 4단계 흐름으로 동작합니다.

```text
STT
→ 발언교정
→ 의도분류
→ TTS
```

목표는 사용자의 음성/사투리/부정확한 발화를 텍스트로 변환한 뒤, 텍스트를 정리하고, 의미를 분류하고, 최종 응답 음성을 생성하는 것입니다.

---

## 2. 전체 처리 흐름

```text
음성 파일 입력
    ↓
1단계 STT
    - faster-whisper로 음성을 텍스트로 변환
    - 긴 음성 파일은 chunk 단위로 분할
    - VAD/무음 구간 처리 연동 가능
    ↓
2단계 발언교정
    - 자주 틀리는 인식 결과 보정
    - 사투리/발음 차이/프로젝트 고유명사 보정
    - examples/voice_glossary.csv 사용
    ↓
3단계 의도분류
    - 정리된 텍스트를 6개 의도로 분류
    - examples/intent_rules.json 사용
    ↓
4단계 TTS
    - 분류된 의도에 맞는 응답 문장 생성
    - pyttsx3 기반 로컬 음성 출력
```

---

## 3. 추가된 주요 파일

프로젝트 기준 경로:

```text
C:\GitHub\04-02. eruso_eternal_memory
```

추가된 구조:

```text
src/
├─ speech/
│  ├─ audio_preprocess.py
│  ├─ vad.py
│  ├─ whisper_transcriber.py
│  ├─ glossary.py
│  ├─ postprocess.py
│  └─ transcribe_long_audio.py
│
└─ voice_pipeline/
   ├─ __init__.py
   ├─ config.py
   ├─ models.py
   ├─ stt.py
   ├─ normalizer.py
   ├─ intent_classifier.py
   ├─ tts.py
   ├─ pipeline.py
   └─ run_voice_pipeline.py

examples/
├─ glossary.example.csv
├─ voice_glossary.csv
└─ intent_rules.json

scripts/
├─ run_transcribe_example.ps1
└─ run_voice_pipeline.ps1

docs/
├─ SPEECH_RECOGNITION_UPGRADE.md
└─ VOICE_PIPELINE_UPGRADE.md

requirements-speech.txt
requirements-voice-pipeline.txt
```

---

## 4. 사전 준비

### 4.1 Python 확인

현재 PC에서는 Python 3.14 전역 환경에 패키지가 설치되어 있습니다.

확인:

```powershell
python --version
```

또는:

```powershell
py -0p
```

권장 운영 방식은 프로젝트 전용 가상환경입니다.

```powershell
cd 'C:\GitHub\04-02. eruso_eternal_memory'

py -3.10 -m venv .venv
. .\.venv\Scripts\Activate.ps1

python -m pip install --upgrade pip
pip install -r requirements-speech.txt
pip install -r requirements-voice-pipeline.txt
```

이미 전역 Python에 설치되어 있고 테스트가 정상이라면 당장 필수는 아닙니다.

---

### 4.2 ffmpeg 확인

`pydub`가 오디오 파일을 읽고 변환하려면 ffmpeg가 필요합니다.

확인:

```powershell
ffmpeg -version
```

정상 예시:

```text
ffmpeg version 8.1.1-full_build-www.gyan.dev
```

ffmpeg가 인식되지 않으면 PATH를 확인해야 합니다.

---

## 5. 설치 명령

프로젝트 루트에서 실행합니다.

```powershell
cd 'C:\GitHub\04-02. eruso_eternal_memory'
pip install -r requirements-speech.txt
pip install -r requirements-voice-pipeline.txt
```

PowerShell 스크립트 실행이 막히는 경우:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

---

## 6. 1단계: STT 단독 실행

STT만 테스트하려면 `src.speech.transcribe_long_audio`를 실행합니다.

### 6.1 기본 실행

```powershell
python -m src.speech.transcribe_long_audio `
  --audio-path 'C:\GitHub\04-02. eruso_eternal_memory\sample.wav' `
  --output-dir 'outputs/transcripts' `
  --model-size 'base' `
  --language 'ko' `
  --device 'cpu' `
  --compute-type 'int8' `
  --chunk-seconds 60 `
  --overlap-seconds 2 `
  --glossary-path 'examples/glossary.example.csv'
```

### 6.2 결과 파일

```text
outputs/transcripts/
├─ sample.transcript.txt
└─ sample.segments.json
```

확인:

```powershell
dir .\outputs\transcripts
Get-Content .\outputs\transcripts\sample.transcript.txt -Encoding UTF8
```

파일명이 `laugh.wav`라면 결과는 다음처럼 생성됩니다.

```text
laugh.transcript.txt
laugh.segments.json
```

확인 명령:

```powershell
Get-Content .\outputs\transcripts\laugh.transcript.txt -Encoding UTF8
```

---

## 7. 4단계 Voice Pipeline 실행

그림의 흐름처럼 전체 파이프라인을 실행하려면 `src.voice_pipeline.run_voice_pipeline`을 사용합니다.

### 7.1 기본 실행

```powershell
python -m src.voice_pipeline.run_voice_pipeline `
  --audio-path 'C:\GitHub\04-02. eruso_eternal_memory\sample.wav' `
  --output-dir 'outputs/voice_pipeline' `
  --model-size 'base' `
  --language 'ko' `
  --device 'cpu' `
  --compute-type 'int8' `
  --glossary-path 'examples/voice_glossary.csv' `
  --intent-rules-path 'examples/intent_rules.json'
```

### 7.2 PowerShell 스크립트 실행

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\run_voice_pipeline.ps1 -AudioPath 'C:\GitHub\04-02. eruso_eternal_memory\sample.wav' -ModelSize 'base'
```

---

## 8. Voice Pipeline 결과 파일

전체 파이프라인 실행 후 결과는 아래에 생성됩니다.

```text
outputs/voice_pipeline/
├─ sample.voice_pipeline.json
├─ sample.normalized.txt
├─ sample.intent.txt
└─ sample.<의도>.tts.wav
```

예시:

```text
outputs/voice_pipeline/
├─ sample.voice_pipeline.json
├─ sample.normalized.txt
├─ sample.intent.txt
└─ sample.memory_save.tts.wav
```

확인 명령:

```powershell
dir .\outputs\voice_pipeline
Get-Content .\outputs\voice_pipeline\sample.normalized.txt -Encoding UTF8
Get-Content .\outputs\voice_pipeline\sample.intent.txt -Encoding UTF8
```

전체 JSON 확인:

```powershell
Get-Content .\outputs\voice_pipeline\sample.voice_pipeline.json -Encoding UTF8
```

---

## 9. 설정 파일

### 9.1 발언교정 파일

파일:

```text
examples/voice_glossary.csv
```

용도:

- STT가 잘못 인식한 단어를 올바른 단어로 교정
- 사투리/발음 차이 보정
- 프로젝트 고유명사 보정
- 전문용어 보정

예시:

```csv
잘못인식,올바른용어
이터널 메모리,eruso eternal memory
이루소,eruso
에루소,eruso
패스트 위스퍼,faster-whisper
위스퍼,Whisper
음성 인식,음성인식
메모리 저장,기억 저장
```

운영 팁:

```text
STT 결과가 틀릴 때마다 voice_glossary.csv에 추가합니다.
자주 틀리는 고유명사, 이름, 지명, 앱 이름을 먼저 넣는 것이 좋습니다.
```

---

### 9.2 의도분류 규칙 파일

파일:

```text
examples/intent_rules.json
```

기본 의도:

```text
memory_save
memory_search
voice_command
conversation
schedule
unknown
```

예시:

```json
{
  "memory_save": {
    "description": "사용자가 기억 저장, 메모리 저장, 기록을 요청함",
    "keywords": ["기억해", "저장해", "기록해", "메모해", "잊지마"],
    "response": "알겠습니다. 말씀하신 내용을 기억 저장 대상으로 정리하겠습니다."
  }
}
```

운영 팁:

```text
의도분류가 틀리면 해당 intent의 keywords를 늘립니다.
응답 음성 문장을 바꾸고 싶으면 response 값을 수정합니다.
```

---

## 10. 의도분류 기준

현재 기본 분류 기준은 다음과 같습니다.

| 의도 | 설명 | 예시 발화 |
|---|---|---|
| memory_save | 기억 저장 요청 | “이거 기억해”, “이 내용 저장해” |
| memory_search | 기억/자료 검색 요청 | “전에 말한 거 찾아줘”, “기억나?” |
| voice_command | 실행/제어 명령 | “분석해”, “시작해”, “열어줘” |
| conversation | 일반 대화 | “안녕”, “설명해줘”, “고마워” |
| schedule | 일정/알림 | “내일 알림”, “3시에 회의” |
| unknown | 분류 실패 | 의도를 알 수 없는 발화 |

---

## 11. 정확도 개선 방법

### 11.1 STT 정확도 개선

처음에는 `base` 모델로 테스트합니다.

```powershell
--model-size base
```

정상 동작이 확인되면 정확도를 올립니다.

```powershell
--model-size small
```

더 높은 정확도:

```powershell
--model-size medium
```

가장 높은 정확도 계열:

```powershell
--model-size large-v3
```

주의:

```text
large-v3는 다운로드 용량과 처리 시간이 큽니다.
CPU 환경에서는 매우 느릴 수 있습니다.
```

---

### 11.2 CUDA 오류 방지

다음 오류가 발생할 수 있습니다.

```text
RuntimeError: Library cublas64_12.dll is not found or cannot be loaded
```

원인:

```text
faster-whisper가 GPU/CUDA 모드로 실행하려고 했으나 CUDA DLL을 찾지 못함
```

해결:

```powershell
--device 'cpu' --compute-type 'int8'
```

항상 Windows 기본 테스트는 아래 옵션으로 실행합니다.

```powershell
--device 'cpu'
--compute-type 'int8'
```

---

### 11.3 짧은 소리/웃음소리 인식 한계

`laugh.wav`처럼 웃음소리나 짧은 감탄사 중심 파일은 텍스트 결과가 짧거나 부정확할 수 있습니다.

권장 테스트 음성:

```text
5초 이상
사람 말소리가 명확함
배경소음 적음
문장이 포함됨
```

예시 발화:

```text
이 내용 기억해. 오늘 아침에 병원 예약을 확인했고, 내일 오전 10시에 다시 알려줘.
```

---

### 11.4 발언교정 강화

STT 결과가 아래처럼 나왔다고 가정합니다.

```text
에루소 이터널 메모리에 저장해줘
```

원하는 결과:

```text
eruso eternal memory에 저장해줘
```

`examples/voice_glossary.csv`에 추가:

```csv
에루소,eruso
이터널 메모리,eruso eternal memory
```

---

### 11.5 의도분류 강화

음성이 “기억 저장” 의도인데 `conversation`으로 분류된다면:

`examples/intent_rules.json`에서 `memory_save.keywords`에 단어를 추가합니다.

예:

```json
"keywords": [
  "기억해",
  "저장해",
  "기록해",
  "메모해",
  "잊지마",
  "이 내용 저장",
  "메모리에 넣어",
  "기억 저장해"
]
```

---

## 12. TTS 운영

TTS는 `pyttsx3`를 사용합니다.

출력 파일 예:

```text
outputs/voice_pipeline/sample.memory_save.tts.wav
```

TTS를 끄고 싶으면 실행 시 옵션을 추가합니다.

```powershell
--no-tts
```

예:

```powershell
python -m src.voice_pipeline.run_voice_pipeline `
  --audio-path 'C:\GitHub\04-02. eruso_eternal_memory\sample.wav' `
  --output-dir 'outputs/voice_pipeline' `
  --model-size 'base' `
  --language 'ko' `
  --device 'cpu' `
  --compute-type 'int8' `
  --no-tts
```

TTS 속도는 기본값 170입니다.

```powershell
--tts-rate 160
```

---

## 13. 자주 발생하는 오류와 해결

### 13.1 ffmpeg 인식 실패

오류:

```text
ffmpeg : 'ffmpeg' 용어가 cmdlet으로 인식되지 않습니다.
```

해결:

```powershell
ffmpeg -version
```

정상 설치 후에도 인식되지 않으면 PATH에 ffmpeg `bin` 폴더를 추가합니다.

현재 창 임시 등록 예:

```powershell
$ffmpeg = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -First 1

if ($ffmpeg) {
    $bin = $ffmpeg.DirectoryName
    $env:Path += ";$bin"
    ffmpeg -version
}
```

---

### 13.2 CUDA DLL 오류

오류:

```text
RuntimeError: Library cublas64_12.dll is not found or cannot be loaded
```

해결:

```powershell
--device 'cpu' --compute-type 'int8'
```

---

### 13.3 Hugging Face symlink 경고

경고:

```text
huggingface_hub cache-system uses symlinks by default...
```

이 메시지는 오류가 아닙니다. 모델 캐시가 조금 더 많은 디스크 공간을 사용할 수 있다는 경고입니다.

현재 PowerShell에서 경고 숨기기:

```powershell
$env:HF_HUB_DISABLE_SYMLINKS_WARNING = "1"
```

---

### 13.4 결과 파일명을 잘못 확인하는 경우

입력 파일이 `laugh.wav`이면 결과 파일은 다음과 같습니다.

```text
laugh.transcript.txt
laugh.segments.json
```

따라서 아래 명령은 실패합니다.

```powershell
Get-Content .\outputs\transcripts\test_audio.transcript.txt -Encoding UTF8
```

올바른 명령:

```powershell
Get-Content .\outputs\transcripts\laugh.transcript.txt -Encoding UTF8
```

---

### 13.5 PowerShell 스크립트 실행 차단

오류:

```text
파일이 디지털 서명되지 않았습니다.
```

해결:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

그다음 스크립트 실행:

```powershell
.\scripts\run_voice_pipeline.ps1 -AudioPath 'C:\path\to\audio.wav'
```

---

## 14. 운영 체크리스트

### 14.1 최초 구성 체크리스트

- [ ] `src\speech` 폴더 존재 확인
- [ ] `src\voice_pipeline` 폴더 존재 확인
- [ ] `requirements-speech.txt` 존재 확인
- [ ] `requirements-voice-pipeline.txt` 존재 확인
- [ ] `examples\voice_glossary.csv` 존재 확인
- [ ] `examples\intent_rules.json` 존재 확인
- [ ] `ffmpeg -version` 정상 확인
- [ ] `pip install -r requirements-speech.txt` 성공
- [ ] `pip install -r requirements-voice-pipeline.txt` 성공
- [ ] `--device cpu --compute-type int8`로 테스트 성공

---

### 14.2 일일 운영 체크리스트

- [ ] 가상환경 활성화 여부 확인
- [ ] 음성 파일 경로 확인
- [ ] STT 단독 테스트 필요 여부 확인
- [ ] Voice Pipeline 전체 실행
- [ ] `normalized.txt` 확인
- [ ] `intent.txt` 확인
- [ ] 필요 시 `voice_glossary.csv` 보강
- [ ] 필요 시 `intent_rules.json` 보강

---

### 14.3 정확도 개선 체크리스트

- [ ] 음성 품질 확인
- [ ] 배경소음 여부 확인
- [ ] `base`에서 `small` 또는 `medium`으로 모델 변경
- [ ] 자주 틀리는 단어를 `voice_glossary.csv`에 추가
- [ ] 의도분류 키워드를 `intent_rules.json`에 추가
- [ ] 테스트 음성 길이를 5초 이상으로 확보
- [ ] 웃음소리/감탄사만 있는 파일은 테스트 기준에서 제외

---

## 15. 권장 테스트 시나리오

### 15.1 기억 저장 테스트

발화:

```text
이 내용 기억해. 오늘 병원 예약을 확인했고 내일 오전 열 시에 다시 알려줘.
```

예상:

```text
intent=memory_save
```

### 15.2 기억 검색 테스트

발화:

```text
전에 내가 병원 예약 얘기한 거 찾아줘.
```

예상:

```text
intent=memory_search
```

### 15.3 명령 실행 테스트

발화:

```text
이 파일 분석해.
```

예상:

```text
intent=voice_command
```

### 15.4 일정 테스트

발화:

```text
내일 오후 세 시에 알림 설정해줘.
```

예상:

```text
intent=schedule
```

---

## 16. 빠른 실행 명령 모음

### STT 단독

```powershell
python -m src.speech.transcribe_long_audio `
  --audio-path 'C:\GitHub\04-02. eruso_eternal_memory\sample.wav' `
  --output-dir 'outputs/transcripts' `
  --model-size 'base' `
  --language 'ko' `
  --device 'cpu' `
  --compute-type 'int8' `
  --chunk-seconds 60 `
  --overlap-seconds 2 `
  --glossary-path 'examples/glossary.example.csv'
```

### Voice Pipeline 전체

```powershell
python -m src.voice_pipeline.run_voice_pipeline `
  --audio-path 'C:\GitHub\04-02. eruso_eternal_memory\sample.wav' `
  --output-dir 'outputs/voice_pipeline' `
  --model-size 'base' `
  --language 'ko' `
  --device 'cpu' `
  --compute-type 'int8' `
  --glossary-path 'examples/voice_glossary.csv' `
  --intent-rules-path 'examples/intent_rules.json'
```

### 결과 확인

```powershell
dir .\outputs\voice_pipeline
Get-Content .\outputs\voice_pipeline\sample.normalized.txt -Encoding UTF8
Get-Content .\outputs\voice_pipeline\sample.intent.txt -Encoding UTF8
```

---

## 17. 향후 개선 항목

현재 모듈은 규칙 기반 보정과 키워드 기반 의도분류를 사용합니다. 운영 안정화 후 다음 기능을 추가할 수 있습니다.

```text
1. LLM 기반 발언교정
2. RAG 기반 전문용어 보정
3. Whisper initial_prompt 자동 생성 고도화
4. Silero VAD 또는 WebRTC VAD 적용
5. 6개 의도 외 사용자 정의 의도 추가 UI
6. 음성 파일 업로드 웹 UI
7. 실시간 마이크 입력
8. TTS 음색 선택
9. 실제 사람 같은 음성 합성 모델 연동
10. 의도별 후속 액션 실행
```

---

## 18. 최종 요약

현재 음성 처리 모듈의 핵심은 다음입니다.

```text
음성 파일
→ faster-whisper STT
→ voice_glossary.csv로 발언교정
→ intent_rules.json으로 의도분류
→ pyttsx3로 TTS 응답 생성
```

문제가 생기면 먼저 확인할 것:

```text
1. ffmpeg -version 정상 여부
2. device=cpu, compute_type=int8 사용 여부
3. 입력 파일명과 결과 파일명 일치 여부
4. voice_glossary.csv 보정 규칙 여부
5. intent_rules.json 키워드 여부
6. outputs 폴더에 결과 생성 여부
```
