"""
voice_pipeline/tts.py
봉안당 키오스크 TTS
- 기반: eruso_voice_pipeline_upgrade/tts.py
- 주의: 키오스크는 TTS 제거 결정 (브라우저 내장 speechSynthesis 사용)
  → 이 모듈은 관리자 도구 / 오프라인 테스트 전용
  → enabled=False 기본값
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

from .models import TtsResult

logger = logging.getLogger("eruso.tts")


class TtsEngine:
    def __init__(self, enabled: bool = False, rate: int = 150) -> None:
        self.enabled = enabled
        self.rate = rate

    def synthesize(self, text: str, output_path: str | Path) -> TtsResult:
        if not self.enabled:
            logger.debug("[TTS] 비활성화 상태 (키오스크 TTS 제거 결정)")
            return TtsResult(text=text, audio_path=None)

        try:
            import pyttsx3
            engine = pyttsx3.init()
            engine.setProperty("rate", self.rate)

            # 한국어 음성 선택 시도
            voices = engine.getProperty("voices")
            for v in voices:
                if "korean" in v.name.lower() or "ko" in (v.languages[0] if v.languages else "").lower():
                    engine.setProperty("voice", v.id)
                    break

            output_path = str(Path(output_path).with_suffix(".wav"))
            engine.save_to_file(text, output_path)
            engine.runAndWait()
            logger.info(f"[TTS] 생성: {output_path}")
            return TtsResult(text=text, audio_path=output_path)

        except ImportError:
            logger.warning("[TTS] pyttsx3 미설치. pip install pyttsx3")
            return TtsResult(text=text, audio_path=None)
        except Exception as e:
            logger.error(f"[TTS] 오류: {e}")
            return TtsResult(text=text, audio_path=None)
