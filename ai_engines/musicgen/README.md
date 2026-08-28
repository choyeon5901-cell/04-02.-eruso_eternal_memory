# MusicGen — 완전 무료 AI 음악 생성

Meta AudioCraft의 MusicGen-small 기반 (Apache 2.0 라이선스, 완전 무료).

## PyCharm 설치 방법

```bash
# 1. PyCharm 터미널에서 실행
pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu
pip install audiocraft scipy soundfile

# Windows av 빌드 오류 시 (audiocraft 의존성 우회)
pip install av --find-links https://github.com/PyAV-Org/PyAV/releases
# 또는 conda 사용
conda install av -c conda-forge
```

## 독립 실행 (CLI)

```bash
# 기본 사용
python musicgen_generate.py --prompt "peaceful piano memorial music" --duration 20 --out_path output.wav

# 분위기(mood) 기반
python musicgen_generate.py --mood warm --title "홍길동" --duration 25 --out_path memorial.wav

# 모델 선택 (small=300MB, medium=1.5GB)
python musicgen_generate.py --model small --duration 30 --out_path output.wav
```

## 서버 모드 (백엔드 연동)

```bash
# 백엔드 subprocess가 자동 실행 — 수동 실행 시:
python musicgen_generate.py --server --port 9200
```

## 분위기 프롬프트 매핑

| mood   | 설명 |
|--------|------|
| warm   | 따뜻한 피아노, 노스탤직 |
| calm   | 차분한 앰비언트, 소프트 스트링 |
| formal | 장중한 클래식 피아노 |
| bright | 통기타, 희망적 |
| nature | 자연 소리 + 플루트 |

## 모델 다운로드 위치

첫 실행 시 자동 다운로드:
- `facebook/musicgen-small` → `~/.cache/huggingface/hub/` (~300MB)
- `facebook/musicgen-medium` → (~1.5GB, GPU 권장)
