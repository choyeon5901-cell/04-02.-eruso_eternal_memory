"""
whisper-server.py
faster-whisper 기반 로컬 STT 서버 (포트 1230)
봉안당 도메인 특화 — 한국어 고령층/방언 최적화

[변경 이력]
- v1: 초기 버전 (beam_size=3, VAD, DOMAIN_PROMPT)
- v2: speech/ 패키지 통합 (2026-05-27)
  + load_audio() 전처리 (stereo→mono, 16kHz, normalize)
  + split_audio_fixed() 긴 오디오 chunking (--long-audio 옵션)
  + apply_glossary() 도메인 용어 후처리 (dialect-map.json + voice_glossary.csv)
  + merge_to_paragraphs() 다중 세그먼트 병합 개선
  + device=auto / compute_type=auto (CUDA 자동 감지)
  + FasterWhisperTranscriber 클래스 사용으로 파라미터 일관성 확보

실행:
  python whisper-server.py
  python whisper-server.py --model large-v3
  python whisper-server.py --port 1230 --device auto
  python whisper-server.py --long-audio   (청킹 활성화, 긴 파일용)
"""

import sys, os, argparse, json, time, tempfile, threading, logging
sys.stdout.reconfigure(encoding="utf-8")


# ── nvidia CUDA DLL PATH 자동 주입 (cublas64_12.dll 등) ──────────────────────
# pip install nvidia-cublas-cu12 로 설치된 DLL이 site-packages/nvidia/*/bin 에 있음
# ctranslate2가 system PATH에서 찾으므로 미리 추가
import os as _os, sys as _sys
def _add_nvidia_dll_paths():
    _sp = _os.path.join(_os.path.dirname(_sys.executable), "Lib", "site-packages", "nvidia")
    if not _os.path.exists(_sp):
        return
    for _pkg in _os.listdir(_sp):
        _bin = _os.path.join(_sp, _pkg, "bin")
        if _os.path.isdir(_bin) and _bin not in _os.environ.get("PATH", ""):
            _os.environ["PATH"] = _bin + ";" + _os.environ.get("PATH", "")
_add_nvidia_dll_paths()

# ── pydub에 ffmpeg 경로 명시 (서버 환경에서 PATH 미등록 대비) ────────────────
try:
    from pydub import AudioSegment
    import shutil as _shutil
    _ffmpeg  = _shutil.which("ffmpeg")  or r"C:fmpegfmpeg-master-latest-win64-gplinfmpeg.exe"
    _ffprobe = _shutil.which("ffprobe") or r"C:fmpegfmpeg-master-latest-win64-gplinfprobe.exe"
    if _ffmpeg:
        AudioSegment.converter = _ffmpeg
    if _ffprobe:
        AudioSegment.ffprobe   = _ffprobe
except Exception:
    pass
# ─────────────────────────────────────────────────────────────────────────────

# ─────────────────────────────────────────────────────────────────────────────

from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse
# import cgi

logging.basicConfig(
    level=logging.INFO,
    stream=sys.stdout,
    format="[whisper-server] %(message)s",
)
logger = logging.getLogger("whisper-server")

# ── 인자 파싱 ────────────────────────────────────────────────────────────────
parser = argparse.ArgumentParser()
parser.add_argument("--model",      default="large-v3",  help="tiny/base/small/medium/large-v3")
parser.add_argument("--port",       default=1230, type=int)
parser.add_argument("--device",     default="auto",    help="auto/cpu/cuda")
parser.add_argument("--lang",       default="ko")
parser.add_argument("--long-audio", action="store_true",
                    help="긴 오디오 청킹 활성화 (키오스크 단문 발화는 불필요)")
args = parser.parse_args()
_SERVER_STATE = {"model": "?", "switch": "?"}  # health 핸들러용 전역 state


# ── 모델 스위치 (.env.kiosk WHISPER_MODEL=A|B) ───────────────────────────────
#
#   A (기본) : Systran/faster-whisper-large-v3  — 캐시 있음, 추가 다운로드 없음
#   B        : SungBeom/faster-whisper-large-v3-ko — 한국어 특화, HF_TOKEN 필요
#
_WHISPER_MODELS = {
    "A": "Systran/faster-whisper-large-v3",
    "B": "ghost613/faster-whisper-large-v3-turbo-korean",
    "C": r"C:\Users\user\.cache\huggingface\hub\imTak-whisper-large-v3-turbo-Korean2-ct2",   # imTak/whisper_large_v3_turbo_Korean2 — AI-Hub+Zeroth CT2 변환, WER 5.27%
}

def _resolve_model_from_env(cli_model: str) -> str:
    """
    CLI --model 인자가 large-v3 기본값일 때 .env.kiosk WHISPER_MODEL 스위치 우선 적용.
    --model 을 명시적으로 다른 값으로 지정한 경우에는 그 값을 그대로 사용.
    """
    switch = os.environ.get("WHISPER_MODEL", "A").strip().upper()
    # CLI에서 모델을 명시적으로 지정한 경우 그대로 사용
    # 단, "large-v3" 또는 기본값이면 WHISPER_MODEL 스위치 우선 적용
    default_models = {"large-v3", "medium", "small", "base", "tiny"}
    if cli_model in default_models:   # Systran 표준 모델명 → 스위치 적용
        model_id = _WHISPER_MODELS.get(switch, _WHISPER_MODELS["A"])
    else:
        model_id = cli_model           # HF 모델 ID 등 명시적 지정 → 그대로
    return model_id, switch

def _maybe_set_hf_token():
    """HF_TOKEN 환경변수가 있으면 huggingface_hub 인증에 적용."""
    token = os.environ.get("HF_TOKEN", "").strip()
    if token:
        try:
            from huggingface_hub import login
            login(token=token, add_to_git_credential=False)
            logger.info(f"HuggingFace 토큰 인증 완료 (token=hf_***{token[-4:]})")
        except Exception as e:
            logger.warning(f"HF 토큰 로그인 실패: {e}")

# ── 경로 설정 ─────────────────────────────────────────────────────────────────
_BASE_DIR       = os.path.dirname(os.path.abspath(__file__))
_BACKEND_DIR    = os.path.dirname(_BASE_DIR)
_DIALECT_MAP    = os.path.join(_BASE_DIR, "dialect-map.json")
_VOICE_GLOSSARY = os.path.join(_BASE_DIR, "voice_glossary.csv")

# speech/ 패키지 경로 등록
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)


# ── 모델 스위치 적용 (.env.kiosk WHISPER_MODEL=A|B) ──────────────────────────────
_maybe_set_hf_token()
args.model, _MODEL_SWITCH = _resolve_model_from_env(args.model)
_SERVER_STATE["model"] = args.model
_SERVER_STATE["switch"] = _MODEL_SWITCH
logger.info("모델 스위치: %s -> %s", _MODEL_SWITCH, args.model)

# ── 봉안당 도메인 핫워드 프롬프트 ────────────────────────────────────────────
DOMAIN_PROMPT = (
    "이름: 홍길동 김영희 이순자 박상철 최갑순. "
    "봉안당 봉안함 위패 유골함 기일 제삿날 참배 예약 안치 추모관 이루소. "
    "봉안함 위치 찾아 알려줘 어디 있어요. "
    "기일이 언제예요. 참배 예약하고 싶어요. "
    "직원 좀 불러주세요. 화장실 어디예요. "
    "할머니 할아버지 어머니 아버지."
)

# dialect-map.json의 initial_prompt_hint로 프롬프트 강화
def _load_enhanced_prompt() -> str:
    """
    initial_prompt: 단순 도메인 예시 문장만 (명령형 지시 사용 금지 — Whisper 오작동 유발)
    """
    try:
        with open(_DIALECT_MAP, encoding="utf-8") as f:
            dm = json.load(f)
        hint = dm.get("initial_prompt_hint", "")
        if hint:
            # hint가 이미 자연스러운 한국어 문장이면 그대로 반환
            # DOMAIN_PROMPT는 핫워드 나열이라 앞에 붙이면 오히려 방해됨
            return hint
    except Exception:
        pass
    return DOMAIN_PROMPT

ENHANCED_PROMPT = _load_enhanced_prompt()

# ── DB 이름 목록을 initial_prompt에 동적 포함 ──────────────────────────────
def _build_name_prompt() -> str:
    """db-sample.json에서 고인 이름을 읽어 Whisper initial_prompt에 삽입.
    이름이 핫워드로 등록되면 짧은 이름 단독 발화 인식률이 크게 향상됨."""
    try:
        db_path = os.path.join(os.path.dirname(__file__), "db-sample.json")
        if not os.path.exists(db_path):
            return ENHANCED_PROMPT
        with open(db_path, encoding="utf-8") as f:
            db = json.load(f)
        names = [d.get("name", "") for d in db.get("deceased", []) if d.get("name")]
        if not names:
            return ENHANCED_PROMPT
        name_str = " ".join(names)
        prompt = (
            f"이름: {name_str}. "
            "봉안당 봉안함 위패 유골함 기일 제삿날 참배 예약 안치 추모관 이루소. "
            "봉안함 위치 찾아 알려줘 어디 있어요. "
            "기일이 언제예요. 참배 예약하고 싶어요. "
            "직원 좀 불러주세요. 화장실 어디예요. "
            "할머니 할아버지 어머니 아버지."
        )
        logger.info(f"[prompt] DB 이름 {len(names)}명 포함: {name_str}")
        return prompt
    except Exception as e:
        logger.warning(f"[prompt] DB 이름 로드 실패: {e}")
        return ENHANCED_PROMPT

ACTIVE_PROMPT = _build_name_prompt()

# ── 용어 교정 사전 로드 ───────────────────────────────────────────────────────
def _load_glossary() -> dict:
    try:
        from speech.glossary import load_combined_glossary
        gl = load_combined_glossary(
            dialect_map_path=_DIALECT_MAP if os.path.exists(_DIALECT_MAP) else None,
            csv_path=_VOICE_GLOSSARY if os.path.exists(_VOICE_GLOSSARY) else None,
        )
        logger.info(f"용어 교정 사전 로드: {len(gl)}개")
        return gl
    except ImportError:
        logger.warning("speech/ 패키지 미설치 — 용어 교정 스킵")
        return {}
    except Exception as e:
        logger.warning(f"glossary 로드 실패: {e}")
        return {}

GLOSSARY = _load_glossary()

# ── speech/ 패키지 함수 로드 (선택적) ─────────────────────────────────────────
try:
    from speech.audio_preprocess import load_audio, split_audio_fixed
    from speech.vad import split_by_silence
    from speech.postprocess import postprocess_transcript, clean_transcript
    from speech.glossary import apply_glossary
    _HAS_SPEECH_PKG = True
    logger.info("speech/ 패키지 로드 완료 (오디오 전처리 + 후처리 활성화)")
except ImportError as e:
    _HAS_SPEECH_PKG = False
    logger.warning(f"speech/ 패키지 없음 ({e}) — 기본 모드로 동작")

# ── FasterWhisperTranscriber 로드 ─────────────────────────────────────────────
try:
    from speech.whisper_transcriber import FasterWhisperTranscriber
    _USE_TRANSCRIBER_CLASS = False  # vad_parameters 직접 전달을 위해 강제 비활성
except ImportError:
    _USE_TRANSCRIBER_CLASS = False

# ── 모델 로드 (서버 시작 시 1회) ─────────────────────────────────────────────
logger.info(f"모델 로드 중: {args.model} / {args.device} ...")
t0 = time.time()

if _USE_TRANSCRIBER_CLASS:
    # speech/ 패키지의 FasterWhisperTranscriber 사용
    _transcriber = FasterWhisperTranscriber(
        model_size=args.model,
        device=args.device,          # auto → CUDA 감지
        compute_type="auto",         # auto → int8(cpu)/float16(cuda)
        language=args.lang,
        beam_size=3,
        best_of=3,
        temperature=[0.0, 0.2, 0.4],
        condition_on_previous_text=False,
        initial_prompt=None,
        vad_filter=True,
        no_speech_threshold=0.4,
        vad_parameters={
            "min_silence_duration_ms": 800,
            "speech_pad_ms": 1200,
            "threshold": 0.3,
            "min_speech_duration_ms": 100,
        },
        num_workers=2,
    )
    _model = _transcriber.model
else:
    # 폴백: 직접 WhisperModel 로드 (ctranslate2로 CUDA 감지)
    from faster_whisper import WhisperModel
    if args.device == "auto":
        try:
            import ctranslate2 as _ct2
            _device_resolved = "cuda" if _ct2.get_cuda_device_count() > 0 else "cpu"
        except Exception:
            _device_resolved = "cpu"
    else:
        _device_resolved = args.device
    _compute = "int8" if _device_resolved == "cpu" else "float16"
    _model = WhisperModel(
        args.model,
        device=_device_resolved,
        compute_type=_compute,
        num_workers=2,
    )
    _transcriber = None

logger.info(f"모델 로드 완료 ({time.time()-t0:.1f}s)")

_lock = threading.Lock()  # 동시 요청 직렬화


# ── 오디오 전처리 헬퍼 ────────────────────────────────────────────────────────
def _preprocess_audio(audio_path: str, use_long_audio: bool = False):
    """
    speech/ 패키지 전처리 파이프라인.
    - 단문 발화 (키오스크 기본): 정규화만 (load_audio)
    - 긴 오디오 (--long-audio): 청킹 + VAD 분할
    반환: 처리된 오디오 파일 경로 리스트
    """
    if not _HAS_SPEECH_PKG:
        return [audio_path]

    try:
        if use_long_audio:
            # 긴 오디오: 청킹 → VAD 분할
            import tempfile, pathlib
            work = pathlib.Path(tempfile.mkdtemp()) / "chunks"
            chunks = split_audio_fixed(audio_path, work, chunk_seconds=60, overlap_seconds=2)
            vad_paths = []
            vad_dir = work / "vad"
            for chunk in chunks:
                vad_paths.extend(split_by_silence(chunk.path, vad_dir))
            return [str(p) for p in vad_paths]
        else:
            # 단문 발화: load_audio로 정규화만 (stereo→mono, 16kHz, normalize)
            import tempfile, pathlib
            # ffmpeg 직접 변환: 16비트 16kHz mono WAV (pydub 32비트 문제 우회)
            import subprocess
            tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".wav")
            tmp.close()
            ffmpeg_bin = r"C:\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe"
            import shutil
            ffmpeg_cmd = shutil.which("ffmpeg") or ffmpeg_bin
            subprocess.run([
                ffmpeg_cmd, "-y", "-i", audio_path,
                "-ar", "16000", "-ac", "1", "-sample_fmt", "s16",
                tmp.name
            ], capture_output=True, check=True)
            return [tmp.name]
    except Exception as e:
        logger.warning(f"전처리 실패 ({type(e).__name__}: {e}), 원본 사용 — ffmpeg PATH 확인 필요")
        return [audio_path]


# ── STT 함수 ─────────────────────────────────────────────────────────────────
def transcribe(audio_path: str) -> dict:
    t_start = time.time()
    preprocessed_files = _preprocess_audio(audio_path, use_long_audio=args.long_audio)
    tmp_created = preprocessed_files != [audio_path]

    texts = []
    confidences = []

    try:
        with _lock:
            if _USE_TRANSCRIBER_CLASS:
                # speech/whisper_transcriber.py 사용
                segments = _transcriber.transcribe_files(preprocessed_files)
                for seg in segments:
                    if seg.text:
                        texts.append(seg.text)
                        confidences.append(seg.confidence)
            else:
                # 폴백: 직접 model.transcribe
                for fpath in preprocessed_files:
                    logger.info(f"전처리 파일: {fpath} ({os.path.getsize(fpath)//1024}KB)")
                    segs, info = _model.transcribe(
                        fpath,
                        language=args.lang,
                        beam_size=5,
                        condition_on_previous_text=False,
                        initial_prompt=ACTIVE_PROMPT,   # DB 이름 핫워드 포함 프롬프트
                        vad_filter=False,
                        word_timestamps=False,
                        no_speech_threshold=0.6,        # 높일수록 무발화 판정 엄격 (할루시네이션 감소)
                        repetition_penalty=1.3,
                        compression_ratio_threshold=2.0,
                    )
                    segs_list = list(segs)  # generator → list 변환 (중요!)
                    logger.info(f"transcribe info: duration={info.duration:.1f}s lang={info.language}({info.language_probability:.2f}) segs={len(segs_list)}")
                    logger.info(f"세그먼트 수: {len(segs_list)}개")
                    for _s in segs_list:
                        logger.info(f"  seg: '{_s.text}' no_speech={_s.no_speech_prob:.3f} logprob={_s.avg_logprob:.3f}")

                    # ── 할루시네이션 필터 (다중 조건) ─────────────────────────────
                    filtered = []
                    for s in segs_list:
                        lp = getattr(s, "avg_logprob", 0.0)
                        cr = getattr(s, "compression_ratio", 0.0)
                        ns = getattr(s, "no_speech_prob", 0.0)
                        # 1) logprob < -0.8 → 신뢰도 극히 낮음 (할루시네이션 의심)
                        if lp < -0.8:
                            logger.info(f"  [필터] logprob={lp:.3f} < -0.8 → 제거: '{s.text[:30]}'")
                            continue
                        # 2) compression_ratio > 2.4 → 반복 텍스트 (할루시네이션)
                        if cr > 2.4:
                            logger.info(f"  [필터] compression_ratio={cr:.2f} > 2.4 → 제거: '{s.text[:30]}'")
                            continue
                        # 3) no_speech_prob > 0.7 → 무발화 구간
                        if ns > 0.7:
                            logger.info(f"  [필터] no_speech={ns:.3f} > 0.7 → 제거: '{s.text[:30]}'")
                            continue
                        filtered.append(s)

                    if not filtered and segs_list:
                        logger.info('모든 세그먼트가 할루시네이션 필터에서 제거됨')

                    for seg in filtered:
                        t = seg.text.strip()
                        if t:
                            texts.append(t)
                            lp = getattr(seg, "avg_logprob", None)
                            confidences.append(max(0.0, min(1.0, 1.0 + lp)) if lp else 0.0)

    finally:
        # 전처리로 생성된 임시 WAV 파일 정리
        if tmp_created:
            for fp in preprocessed_files:
                if fp != audio_path:
                    try: os.unlink(fp)
                    except: pass

    # 후처리: 세그먼트 병합 + 용어 교정
    if _HAS_SPEECH_PKG and texts:
        full_text = postprocess_transcript(texts, glossary=GLOSSARY, max_paragraph_chars=200)
        full_text = clean_transcript(full_text)
    else:
        # 폴백: 단순 join + apply_glossary
        full_text = " ".join(texts)
        if GLOSSARY:
            from speech.glossary import apply_glossary as _apply_gl
            try:
                full_text = _apply_gl(full_text, GLOSSARY)
            except:
                pass

    avg_conf = sum(confidences) / len(confidences) if confidences else 0.0
    elapsed  = time.time() - t_start

    # 신뢰도 0.1 미만 = 신뢰할 수 없는 결과 → 빈 텍스트 반환
    # (logprob < -0.8 세그먼트 필터 후에도 남은 결과가 이 수준이면 무발화로 처리)
    if avg_conf < 0.1:
        logger.info(f"신뢰도 너무 낮음 (conf={avg_conf:.3f} < 0.1) → 빈 텍스트 반환")
        full_text = ""

    return {
        "text":       full_text,
        "language":   args.lang,
        "confidence": round(avg_conf, 3),
        "elapsed_ms": round(elapsed * 1000),
        "model":      args.model,
        "segments":   len(texts),
    }


# ── HTTP 핸들러 ──────────────────────────────────────────────────────────────
class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):
        pass  # 기본 access log 억제

    def send_json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type",   "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin",  "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            # 실제 로드된 device 확인
            _resolved_device = "cpu"
            try:
                import ctranslate2
                if ctranslate2.get_cuda_device_count() > 0 and args.device in ("auto","cuda"):
                    _resolved_device = "cuda"
            except: pass
            self.send_json(200, {
                "status": "ok",
                "model":  _SERVER_STATE.get("model","?"),
                "device": _resolved_device,
                "device_arg": args.device,
                "model_switch": _SERVER_STATE.get("switch","?"),
                "speech_pkg": _HAS_SPEECH_PKG,
                "glossary_entries": len(GLOSSARY),
                "long_audio": args.long_audio,
                "compute_type": "float16" if _resolved_device == "cuda" else "int8",
            })
        else:
            self.send_json(404, {"error": "not found"})

    def do_POST(self):
        path = urlparse(self.path).path
        if path != "/transcribe":
            self.send_json(404, {"error": "not found"})
            return

        ctype, pdict = cgi.parse_header(self.headers.get("Content-Type", ""))
        if "boundary" in pdict:
            pdict["boundary"] = pdict["boundary"].encode()

        form = cgi.FieldStorage(
            fp=self.rfile,
            headers=self.headers,
            environ={"REQUEST_METHOD": "POST",
                     "CONTENT_TYPE": self.headers["Content-Type"]},
        )

        if "audio" not in form:
            self.send_json(400, {"error": "audio 필드 없음"})
            return

        audio_item = form["audio"]
        audio_data = audio_item.file.read()

        if len(audio_data) < 1000:
            self.send_json(400, {"error": f"오디오 너무 짧음 ({len(audio_data)} bytes)"})
            return

        fname  = audio_item.filename or "audio.webm"
        suffix = ("." + fname.rsplit(".", 1)[-1]) if "." in fname else ".webm"

        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        try:
            tmp.write(audio_data)
            tmp.close()

            logger.info(f"인식 중: {len(audio_data)//1024}KB ({suffix})")
            result = transcribe(tmp.name)
            logger.info(
                f"결과: '{result['text']}' "
                f"({result['elapsed_ms']}ms, conf={result['confidence']}, segs={result['segments']})"
            )
            self.send_json(200, {"success": True, **result})

        except Exception as e:
            logger.error(f"오류: {e}")
            self.send_json(500, {"error": str(e)})
        finally:
            try: os.unlink(tmp.name)
            except: pass


# ── 서버 시작 ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    server = HTTPServer(("0.0.0.0", args.port), Handler)
    logger.info(f"포트 {args.port} 대기 중")
    logger.info(f"  헬스: http://localhost:{args.port}/health")
    logger.info(f"  STT:  POST http://localhost:{args.port}/transcribe  (form-data: audio=<file>)")
    logger.info(f"  기능: speech_pkg={_HAS_SPEECH_PKG}, glossary={len(GLOSSARY)}개, long_audio={args.long_audio}")
    server.serve_forever()
