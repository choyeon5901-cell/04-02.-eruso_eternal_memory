"""
voice_pipeline/pipeline.py
봉안당 키오스크 음성 파이프라인
- 기반: eruso_voice_pipeline_upgrade/pipeline.py
- 통합: action 기반 응답 구조 (TTS 제거, 2026-05-27)
- 개선: normalizer가 dialect-map.json 2,008개 phonetic + 83개 mishearing 전체 적용
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

from .config import VoicePipelineConfig
from .intent_classifier import IntentClassifier
from .models import ActionResult, VoicePipelineResult
from .normalizer import UtteranceNormalizer
from .stt import SttEngine

logger = logging.getLogger("eruso.pipeline")


class VoicePipeline:
    """
    STT → 방언/오인식 교정 → 의도 분류 → action 반환
    TTS는 제거 (브라우저 내장 speechSynthesis로 처리)
    """

    def __init__(self, config: VoicePipelineConfig) -> None:
        self.config = config
        self.stt = SttEngine(config)
        self.normalizer = UtteranceNormalizer(
            glossary_path=config.glossary_path,
            dialect_map_path=config.dialect_map_path,
            remove_filler=False,
        )
        self.intent_classifier = IntentClassifier(config.intent_rules_path)

    def run(self, audio_path: str | Path) -> VoicePipelineResult:
        audio_path = Path(audio_path)
        output_dir = Path(self.config.output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        # 1) STT
        stt_result = self.stt.transcribe(audio_path)

        # 2) 발화 정규화 (방언/오인식 교정)
        normalized = self.normalizer.normalize(stt_result.raw_text)

        # 3) 의도 분류
        intent = self.intent_classifier.classify(normalized.normalized_text)

        # 4) action 객체 생성
        action_info = self.intent_classifier.action_for_intent(intent.intent)
        response_text = self.intent_classifier.response_for_intent(intent.intent)
        intent_rule = self.intent_classifier.rules.get(intent.intent, {})

        action = ActionResult(
            type=action_info["type"],
            url=action_info["url"],
            params={},
            display={
                "title": intent_rule.get("label", intent.intent),
                "content": response_text,
                "icon": intent_rule.get("emoji", "❓"),
            },
            speak=response_text,
        )

        # 5) 결과 저장
        result = VoicePipelineResult(
            audio_path=str(audio_path),
            stt=stt_result,
            normalized=normalized,
            intent=intent,
            action=action,
            tts=None,  # TTS 제거
        )

        stem = audio_path.stem
        (output_dir / f"{stem}.voice_pipeline.json").write_text(
            json.dumps(result.to_dict(), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        (output_dir / f"{stem}.normalized.txt").write_text(
            normalized.normalized_text, encoding="utf-8"
        )
        (output_dir / f"{stem}.intent.txt").write_text(
            f"intent={intent.intent}\nconfidence={intent.confidence}\nreason={intent.reason}\n",
            encoding="utf-8",
        )
        (output_dir / f"{stem}.action.json").write_text(
            json.dumps(action.__dict__, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        logger.info(
            f"[pipeline] 완료: intent={intent.intent} conf={intent.confidence:.2f} "
            f"action={action.type} corrections={len(normalized.corrections_applied)}건"
        )
        return result

    def run_text(self, text: str) -> VoicePipelineResult:
        """
        STT 우회 — 텍스트 직접 입력 (키보드 입력 / /api/text-pipeline 엔드포인트 연동).
        """
        from .models import SttResult

        stt_result = SttResult(
            audio_path="<text-input>",
            language="ko",
            raw_text=text,
            segments=[],
            model_used="text-override",
            confidence=1.0,
        )

        normalized = self.normalizer.normalize(text)
        intent = self.intent_classifier.classify(normalized.normalized_text)

        action_info = self.intent_classifier.action_for_intent(intent.intent)
        response_text = self.intent_classifier.response_for_intent(intent.intent)
        intent_rule = self.intent_classifier.rules.get(intent.intent, {})

        action = ActionResult(
            type=action_info["type"],
            url=action_info["url"],
            params={},
            display={
                "title": intent_rule.get("label", intent.intent),
                "content": response_text,
                "icon": intent_rule.get("emoji", "❓"),
            },
            speak=response_text,
        )

        return VoicePipelineResult(
            audio_path="<text-input>",
            stt=stt_result,
            normalized=normalized,
            intent=intent,
            action=action,
            tts=None,
        )
