"""
voice_pipeline/run_voice_pipeline.py
봉안당 키오스크 음성 파이프라인 CLI
- 기반: eruso_voice_pipeline_upgrade/run_voice_pipeline.py
- 통합: --text 옵션 (STT 우회), action 출력, dialect-map.json 연동 (2026-05-27)
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

logging.basicConfig(level=logging.INFO, stream=sys.stderr, format="[%(name)s] %(message)s")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="봉안당 키오스크 음성 파이프라인: STT → 방언교정 → 의도분류 → action"
    )

    # 입력 (음성 파일 or 텍스트 직접 입력)
    input_grp = parser.add_mutually_exclusive_group(required=True)
    input_grp.add_argument("--audio-path", help="음성 파일 경로")
    input_grp.add_argument("--text",       help="텍스트 직접 입력 (STT 우회, 테스트용)")

    parser.add_argument("--output-dir",       default="outputs/voice_pipeline")
    parser.add_argument("--model-size",       default="medium")
    parser.add_argument("--language",         default="ko")
    parser.add_argument("--device",           default="cpu")
    parser.add_argument("--compute-type",     default="int8")
    parser.add_argument("--beam-size",        type=int, default=5)
    parser.add_argument("--best-of",          type=int, default=5)
    parser.add_argument("--no-vad",           action="store_true")
    parser.add_argument("--glossary-path",    default=None)
    parser.add_argument("--intent-rules-path", default=None)
    parser.add_argument("--dialect-map-path", default=None)
    parser.add_argument("--remove-filler",    action="store_true")
    parser.add_argument("--verbose",          action="store_true")
    parser.add_argument("--test",             action="store_true", help="내장 테스트 실행")

    args = parser.parse_args()

    if args.verbose:
        logging.getLogger().setLevel(logging.DEBUG)

    # config 생성
    from .config import VoicePipelineConfig
    config = VoicePipelineConfig(
        model_size=args.model_size,
        language=args.language or None,
        device=args.device,
        compute_type=args.compute_type,
        beam_size=args.beam_size,
        best_of=args.best_of,
        use_vad=not args.no_vad,
        output_dir=args.output_dir,
        enable_tts=False,  # 키오스크 TTS 제거
    )
    if args.glossary_path:
        config.glossary_path = args.glossary_path
    if args.intent_rules_path:
        config.intent_rules_path = args.intent_rules_path
    if args.dialect_map_path:
        config.dialect_map_path = args.dialect_map_path

    from .pipeline import VoicePipeline
    pipeline = VoicePipeline(config)

    if args.test:
        _run_tests(pipeline)
        return

    # 실행
    if args.text:
        result = pipeline.run_text(args.text)
    else:
        result = pipeline.run(args.audio_path)

    print(json.dumps(result.to_dict(), ensure_ascii=False, indent=2))


def _run_tests(pipeline) -> None:
    """내장 테스트 (nlp-intent.js TEST_CASES 이식)."""
    TEST_CASES = [
        ("어무이 봉안함이 어데 있는교?",       "location_query"),
        ("아버지 유골함 위치 알려주세요",        "location_query"),
        ("위패가 어디 있어요?",                 "location_query"),
        ("다음 주 참배 예약하고 싶어요",         "reservation"),
        ("어머니 기일이 언제예요?",             "anniversary"),
        ("49재 날짜 확인하고 싶어요",           "anniversary"),
        ("화장실이 어디 있어요?",               "facility_info"),
        ("주차는 어디에 하면 되나요",            "facility_info"),
        ("직원 좀 불러주세요",                  "staff_call"),
        ("안녕하세요",                          "greeting"),
    ]

    print("\n🧪 봉안당 키오스크 파이프라인 의도 분류 테스트")
    print("=" * 55)
    passed = failed = 0

    for text, expected in TEST_CASES:
        result = pipeline.run_text(text)
        intent = result.intent.intent
        ok = intent == expected
        if ok:
            passed += 1
        else:
            failed += 1
        icon = "✅" if ok else "❌"
        conf = int(result.intent.confidence * 100)
        print(f"{icon} \"{text}\"")
        print(f"   예상: {expected} / 결과: {intent} ({conf}%) / action: {result.action.type}")
        if result.normalized.corrections_applied:
            n = len(result.normalized.corrections_applied)
            print(f"   교정 {n}건: {[f'{c['from']}→{c['to']}' for c in result.normalized.corrections_applied[:3]]}")

    print("=" * 55)
    print(f"\n📊 결과: {passed}/{len(TEST_CASES)} 통과 ({failed} 실패)\n")
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
