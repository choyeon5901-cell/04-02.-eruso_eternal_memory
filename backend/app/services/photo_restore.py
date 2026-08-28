# app/services/photo_restore.py
"""
Replicate 기반 추모 사진 복원 서비스 v3
파이프라인:
  enhance : GFPGAN(얼굴복원) → Real-ESRGAN x4 (Clarity/CodeFormer fallback)
  color   : GFPGAN → DDColor → 휘도/크로마 합성 → Clarity Upscaler
  vintage : 로컬 세피아 + PIL 선명화
  bw      : 로컬 고대비 흑백

REPLICATE_API_TOKEN 환경변수 필수 (enhance/color).
"""
import io
import os
import logging
import threading
import time
from enum import Enum

import requests
from PIL import Image, ImageEnhance, ImageFilter

logger = logging.getLogger("eruso.photo_restore")

# ── 모델 버전 (64자리 full ID 필수) ────────────────────────────────────────

# GFPGAN: 1억+ runs, 얼굴복원+스크래치제거
GFPGAN_VERSION = (
    "tencentarc/gfpgan"
    ":0fbacf7afc6c144e5be9767cff80f25aff23e52b0708f17e20f9879b2f21516c"
)

# Clarity Upscaler: SD 기반 고품질 업스케일+디테일 재생성 (얼굴 유지)
CLARITY_VERSION = (
    "philz1337x/clarity-upscaler"
    ":dfad41707589d68ecdccd1dfa600d55a208f9310748e44bfe35b4a6291453d5e"
)

# DDColor: 최신 컬러화 AI (자연스러운 색감)
DDCOLOR_VERSION = (
    "piddnad/ddcolor"
    ":ca494ba129e44e45f661d6ece83c4c98a9a7c774309beca01429b58fce8aa695"
)

# Real-ESRGAN: 배경 포함 전체 업스케일 (fallback)
REAL_ESRGAN_VERSION = (
    "nightmareai/real-esrgan"
    ":b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8"
)

# CodeFormer: GFPGAN fallback
CODEFORMER_VERSION = (
    "sczhou/codeformer"
    ":cc4956dd26fa5a7185d5660cc9100fab1b8070a1d1654a8bb5eb6d443b020bb2"
)

# DeOldify: DDColor fallback
DEOLDIFY_VERSION = (
    "arielreplicate/deoldify_image"
    ":0da600fab0c45a66211339f1c16b71345d22f26ef5fea3dca1bb90bb5711e950"
)

MAX_PIXELS = 2_000_000  # 1400×1400 이상 가능


class RestoreMode(str, Enum):
    enhance = "enhance"   # GFPGAN + Clarity Upscaler (흑백 손상 → 선명 복원)
    color   = "color"     # GFPGAN + DDColor + luma blend + Clarity (흑백 → 자연 컬러)
    vintage = "vintage"   # 세피아 필터 (로컬)
    bw      = "bw"        # 고대비 흑백 (로컬)


# ── 내부 유틸 ────────────────────────────────────────────────────────────

_ENV_LOADED = False


def _ensure_env_loaded() -> None:
    """uvicorn/워커가 .env 없이 기동돼도 토큰을 찾을 수 있게 보강 로드."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    _ENV_LOADED = True
    try:
        from dotenv import load_dotenv
        here = os.path.dirname(os.path.abspath(__file__))
        backend_root = os.path.abspath(os.path.join(here, "..", ".."))
        for name in (".env", ".env.local", ".env.social"):
            path = os.path.join(backend_root, name)
            if os.path.isfile(path):
                load_dotenv(dotenv_path=path, override=False)
    except Exception:
        logger.debug("[replicate] dotenv load skipped", exc_info=True)


def _get_token() -> str:
    _ensure_env_loaded()
    token = (
        os.environ.get("REPLICATE_API_TOKEN")
        or os.environ.get("REPLICATE_TOKEN")
        or os.environ.get("REPLICATE_API_KEY")
        or ""
    ).strip()
    if not token:
        raise RuntimeError(
            "REPLICATE_API_TOKEN 환경변수가 설정되지 않았습니다. "
            "대시보드 잔액과 무관합니다 — 백엔드 프로세스에 토큰이 주입돼야 합니다. "
            "backend/.env 에 REPLICATE_API_TOKEN=r8_... 추가 후 서버를 재시작하세요."
        )
    return token


def _get_client():
    try:
        import replicate
        token = _get_token()
        logger.info(f"[replicate] token=...{token[-8:]}")
        return replicate.Client(api_token=token)
    except ImportError:
        raise RuntimeError("replicate 패키지가 설치되지 않았습니다. pip install replicate")


def _upload_image(img_bytes: bytes) -> str:
    """
    Replicate Files API에 이미지 업로드 → URL 반환.
    BytesIO 직접 전달 시 내부 rate-limit 우회.
    """
    token = _get_token()
    resp = requests.post(
        "https://api.replicate.com/v1/files",
        headers={"Authorization": f"Bearer {token}"},
        files={"content": ("image.jpg", img_bytes, "image/jpeg")},
        timeout=60,
    )
    if resp.status_code not in (200, 201):
        raise RuntimeError(f"Replicate 파일 업로드 실패: {resp.status_code} {resp.text[:200]}")
    url = resp.json().get("urls", {}).get("get") or resp.json().get("url")
    logger.info(f"[upload] {str(url)[:70]}")
    return str(url)


def _download(out) -> bytes:
    """Replicate output(FileOutput list / FileOutput / URL str) → bytes"""
    if isinstance(out, list):
        out = out[0]
    # FileOutput 객체는 read()로 직접 읽기
    try:
        raw = out.read()
        if isinstance(raw, bytes) and len(raw) > 100:
            logger.info(f"[download] FileOutput.read(): {len(raw)} bytes")
            return raw
    except Exception:
        pass
    url = str(out)
    logger.info(f"[download] GET {url[:80]}")
    r = requests.get(url, timeout=120)
    r.raise_for_status()
    return r.content


def _resize_to_bytes(file_bytes: bytes, max_pixels: int = MAX_PIXELS) -> io.BytesIO:
    """OOM 방지용 리사이즈 → BytesIO 반환"""
    img = Image.open(io.BytesIO(file_bytes))
    if img.mode not in ("RGB",):
        img = img.convert("RGB")
    w, h = img.size
    total = w * h
    if total > max_pixels:
        scale = (max_pixels / total) ** 0.5
        nw, nh = int(w * scale), int(h * scale)
        logger.info(f"[resize] {w}x{h} -> {nw}x{nh}")
        resample = getattr(Image, "Resampling", Image).LANCZOS
        img = img.resize((nw, nh), resample)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=96)
    buf.seek(0)
    return buf


def _post_sharpen(img_bytes: bytes, amount: float = 1.3) -> bytes:
    """최종 후처리: 약한 선명화 + 색감 보정"""
    img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    img = ImageEnhance.Sharpness(img).enhance(amount)
    img = ImageEnhance.Color(img).enhance(1.05)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=96)
    return buf.getvalue()


def _finish_color(img_bytes: bytes) -> bytes:
    """컬러 복원 마무리 — 과포화 없이 따뜻한 추모 톤만 살짝."""
    img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    # 과도한 Color(1.38)은 페인트감·피부 번쩍임을 만듦
    img = ImageEnhance.Color(img).enhance(1.10)
    img = ImageEnhance.Contrast(img).enhance(1.06)
    img = ImageEnhance.Brightness(img).enhance(1.02)
    img = ImageEnhance.Sharpness(img).enhance(1.12)
    img = img.filter(ImageFilter.UnsharpMask(radius=1.0, percent=70, threshold=3))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=97)
    return buf.getvalue()


def _blend_luma_chroma(detail_bytes: bytes, color_bytes: bytes, chroma: float = 0.88) -> bytes:
    """
    복원본의 휘도(디테일) + 컬러본의 색을 합침.
    DDColor가 뭉갠 스크래치/결을 GFPGAN 결과로 되살리고, 색만 자연스럽게 입힘.
    """
    chroma = max(0.0, min(1.0, float(chroma)))
    detail = Image.open(io.BytesIO(detail_bytes)).convert("RGB")
    color = Image.open(io.BytesIO(color_bytes)).convert("RGB")
    if color.size != detail.size:
        resample = getattr(Image, "Resampling", Image).LANCZOS
        color = color.resize(detail.size, resample)

    d_y, _, _ = detail.convert("YCbCr").split()
    c_y, c_cb, c_cr = color.convert("YCbCr").split()

    if chroma >= 0.999:
        merged = Image.merge("YCbCr", (d_y, c_cb, c_cr)).convert("RGB")
    else:
        # 원본(회색) Cb/Cr=128 쪽으로 살짝 완화 — 과한 AI 색 억제
        neut = Image.new("L", detail.size, 128)
        cb = Image.blend(neut, c_cb, chroma)
        cr = Image.blend(neut, c_cr, chroma)
        merged = Image.merge("YCbCr", (d_y, cb, cr)).convert("RGB")

    buf = io.BytesIO()
    merged.save(buf, format="JPEG", quality=97)
    return buf.getvalue()


class _ProgressPulse:
    """Replicate 등 긴 블로킹 호출 동안 진행률을 미세하게 올려 UI가 멈추지 않게 함."""

    def __init__(self, on_progress, lo: int, hi: int, duration_sec: float = 70.0):
        self._on_progress = on_progress
        self._lo = int(lo)
        self._hi = int(hi)
        self._duration = max(5.0, float(duration_sec))
        self._stop = threading.Event()
        self._thread = None

    def __enter__(self):
        if self._on_progress is None:
            return self

        def run():
            t0 = time.time()
            last = self._lo - 1
            while not self._stop.wait(0.65):
                elapsed = time.time() - t0
                t = min(1.0, elapsed / self._duration)
                eased = 1.0 - (1.0 - t) ** 1.6
                pct = int(self._lo + (self._hi - self._lo) * eased)
                if pct != last:
                    last = pct
                    try:
                        self._on_progress(pct)
                    except Exception:
                        pass

        self._thread = threading.Thread(target=run, daemon=True, name="restore-progress-pulse")
        self._thread.start()
        return self

    def __exit__(self, *exc):
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=1.0)
        return False


def _apply_vintage(file_bytes: bytes) -> bytes:
    """세피아 (빈티지) 필터 + 선명화"""
    img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
    img = ImageEnhance.Sharpness(img).enhance(2.0)
    img = img.filter(ImageFilter.UnsharpMask(radius=1.5, percent=120, threshold=2))
    pixels = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b = img.getpixel((x, y))
            tr = min(int(0.393 * r + 0.769 * g + 0.189 * b), 255)
            tg = min(int(0.349 * r + 0.686 * g + 0.168 * b), 255)
            tb = min(int(0.272 * r + 0.534 * g + 0.131 * b), 255)
            pixels[x, y] = (tr, tg, tb)
    img = ImageEnhance.Contrast(img).enhance(1.15)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=96)
    return buf.getvalue()


def _apply_bw(file_bytes: bytes) -> bytes:
    """고대비 선명 흑백"""
    img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
    img = ImageEnhance.Sharpness(img).enhance(2.0)
    img = img.filter(ImageFilter.UnsharpMask(radius=1.5, percent=130, threshold=2))
    img = img.convert("L")
    img = ImageEnhance.Contrast(img).enhance(1.3)
    img = ImageEnhance.Brightness(img).enhance(1.05)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=96)
    return buf.getvalue()


def _run_gfpgan(client, image_url: str) -> bytes:
    """GFPGAN 얼굴복원+스크래치제거"""
    try:
        out = client.run(GFPGAN_VERSION, input={"img": image_url, "scale": 2, "version": "v1.4"})
        result = _download(out)
        logger.info(f"[GFPGAN] OK: {len(result)} bytes")
        return result
    except Exception as e:
        logger.warning(f"[GFPGAN] 실패, CodeFormer fallback: {e}")
        try:
            out = client.run(
                CODEFORMER_VERSION,
                input={"image": image_url, "codeformer_fidelity": 0.7,
                       "background_enhance": True, "face_upsample": True, "upscale": 2},
            )
            result = _download(out)
            logger.info(f"[CodeFormer fallback] OK: {len(result)} bytes")
            return result
        except Exception as e2:
            logger.warning(f"[CodeFormer] 실패, Real-ESRGAN fallback: {e2}")
            out = client.run(REAL_ESRGAN_VERSION, input={"image": image_url, "face_enhance": True, "scale": 2})
            return _download(out)


def _run_restore_for_color(client, image_url: str) -> bytes:
    """
    컬러 복원 전처리 — 오래된 사진 전면 스크래치/노이즈 제거.
    CodeFormer(background_enhance)를 우선해 배경 균열까지 지운 뒤 색을 입힘.
    """
    try:
        out = client.run(
            CODEFORMER_VERSION,
            input={
                "image": image_url,
                # 낮을수록 복원 강도↑ (원본 충실보다 손상 제거 우선)
                "codeformer_fidelity": 0.55,
                "background_enhance": True,
                "face_upsample": True,
                "upscale": 2,
            },
        )
        result = _download(out)
        logger.info(f"[CodeFormer color-prep] OK: {len(result)} bytes")
        return result
    except Exception as e:
        logger.warning(f"[CodeFormer color-prep] 실패, GFPGAN 경로: {e}")
        return _run_gfpgan(client, image_url)


def _run_clarity(client, image_url: str, is_color: bool = False) -> bytes:
    """
    Clarity Upscaler: SD 기반 고품질 업스케일 + 디테일 재생성
    - resemblance 높게: 얼굴/한복 문양 유지
    - creativity 낮게: 환각·페인트감 억제
    """
    prompt = (
        "masterpiece, best quality, ultra detailed photograph, "
        "natural skin texture, realistic Korean family portrait, "
        "warm natural colors, soft daylight, photorealistic, film photo"
        if is_color else
        "masterpiece, best quality, ultra detailed photograph, "
        "natural skin texture, realistic Korean family portrait, "
        "photorealistic, film photo"
    )
    try:
        out = client.run(
            CLARITY_VERSION,
            input={
                "image":               image_url,
                "scale_factor":        2,
                "resemblance":         0.90 if is_color else 0.85,
                "creativity":          0.20 if is_color else 0.25,
                "dynamic":             6,
                "prompt":              prompt,
                "negative_prompt": (
                    "(worst quality, low quality, normal quality:2) "
                    "blurry, deformed, cartoon, painting, oversaturated, "
                    "plastic skin, wax figure, neon colors, watercolor"
                ),
                "num_inference_steps": 22,
                "output_format":       "jpg",
            },
        )
        result = _download(out)
        logger.info(f"[Clarity] OK: {len(result)} bytes")
        return result
    except Exception as e:
        logger.warning(f"[Clarity] 실패, Real-ESRGAN fallback: {e}")
        out = client.run(REAL_ESRGAN_VERSION, input={"image": image_url, "face_enhance": True, "scale": 2})
        return _download(out)


# ── 메인 복원 함수 ──────────────────────────────────────────────────────

def restore_photo(
    file_bytes: bytes,
    mode: RestoreMode = RestoreMode.enhance,
    face_enhance: bool = True,
    scale: int = 2,
    on_progress=None,
) -> bytes:
    """
    사진 복원 메인 함수.
    반환: 처리된 JPEG bytes
    on_progress: optional callable(int 0~100)
    """
    def prog(pct: int):
        if on_progress is None:
            return
        try:
            on_progress(max(0, min(99, int(pct))))
        except Exception:
            logger.debug("[restore_photo] on_progress ignored", exc_info=True)

    logger.info(f"[restore_photo] mode={mode}, size={len(file_bytes)} bytes")
    prog(18)

    # ── 로컬 처리 ──────────────────────────────────────────────────────
    if mode == RestoreMode.vintage:
        prog(60)
        out = _apply_vintage(_resize_to_bytes(file_bytes).getvalue())
        prog(90)
        return out

    if mode == RestoreMode.bw:
        prog(60)
        out = _apply_bw(_resize_to_bytes(file_bytes).getvalue())
        prog(90)
        return out

    # ── Replicate AI 파이프라인 ────────────────────────────────────────
    client = _get_client()
    resized_bytes = _resize_to_bytes(file_bytes).getvalue()
    prog(22)

    # 공통 Step 1: 이미지 업로드 → 손상 복원
    logger.info("[restore_photo] Step1: upload + restore...")
    image_url = _upload_image(resized_bytes)
    prog(28)
    with _ProgressPulse(prog, 29, 46, duration_sec=50):
        if mode == RestoreMode.color:
            gfpgan_bytes = _run_restore_for_color(client, image_url)
        else:
            gfpgan_bytes = _run_gfpgan(client, image_url)
    prog(48)

    if mode == RestoreMode.enhance:
        # Step 2: Real-ESRGAN x4 — 색상 변형 없이 순수 업스케일
        logger.info("[restore_photo] Step2: Real-ESRGAN x4 upscale...")
        prog(52)
        try:
            esrgan_url = _upload_image(gfpgan_bytes)
            prog(55)
            with _ProgressPulse(prog, 56, 84, duration_sec=70):
                esrgan_out = client.run(
                    REAL_ESRGAN_VERSION,
                    input={"image": esrgan_url, "face_enhance": True, "scale": 4},
                )
            prog(86)
            final_bytes = _download(esrgan_out)
            logger.info(f"[Real-ESRGAN] OK: {len(final_bytes)} bytes")
        except Exception as e:
            logger.warning(f"[Real-ESRGAN] 실패, GFPGAN 결과 사용: {e}")
            final_bytes = gfpgan_bytes
        prog(92)
        return _post_sharpen(final_bytes, amount=1.2)

    if mode == RestoreMode.color:
        # Step 2: DDColor 우선 → DeOldify Artistic fallback
        logger.info("[restore_photo] Step2: DDColor colorize...")
        prog(50)
        color_bytes = None
        color_err = None
        try:
            color_url = _upload_image(gfpgan_bytes)
            prog(54)
            with _ProgressPulse(prog, 55, 68, duration_sec=80):
                color_out = client.run(
                    DDCOLOR_VERSION,
                    input={"image": color_url, "model_size": "large"},
                )
            color_bytes = _download(color_out)
            logger.info(f"[DDColor] OK: {len(color_bytes)} bytes")
        except Exception as e:
            color_err = e
            logger.warning(f"[DDColor] 실패, DeOldify fallback: {e}")

        if color_bytes is None:
            logger.info("[restore_photo] Step2b: DeOldify Artistic colorize...")
            try:
                color_url = _upload_image(gfpgan_bytes)
                prog(56)
                with _ProgressPulse(prog, 57, 68, duration_sec=80):
                    color_out = client.run(
                        DEOLDIFY_VERSION,
                        input={
                            "input_image": color_url,
                            "model_name": "Artistic",
                            # 오래된 한지/한복 사진: 중간 render_factor 가 자연스러움
                            "render_factor": 35,
                        },
                    )
                color_bytes = _download(color_out)
                logger.info(f"[DeOldify Artistic] OK: {len(color_bytes)} bytes")
            except Exception as e2:
                logger.warning(f"[DeOldify] 실패: {e2}")
                raise RuntimeError(
                    f"컬러 복원에 실패했습니다. DDColor/DeOldify 모두 실패: {color_err or e2}"
                ) from e2

        prog(70)
        # Step 2c: 복원 휘도 + 컬러 크로마 합성 (디테일 보존, 자연 색)
        logger.info("[restore_photo] Step2c: luma/chroma blend...")
        blended = _blend_luma_chroma(gfpgan_bytes, color_bytes, chroma=0.88)
        prog(74)

        # Step 3: Clarity Upscaler — 참조급 디테일/피부/직물 복원
        logger.info("[restore_photo] Step3: Clarity Upscaler (color)...")
        try:
            clarity_url = _upload_image(blended)
            prog(76)
            with _ProgressPulse(prog, 77, 90, duration_sec=90):
                final_bytes = _run_clarity(client, clarity_url, is_color=True)
            prog(91)
            logger.info(f"[Clarity color] OK: {len(final_bytes)} bytes")
        except Exception as e:
            logger.warning(f"[Clarity color] 실패, blend 결과 사용: {e}")
            final_bytes = blended
        prog(94)
        return _finish_color(final_bytes)

    raise ValueError(f"알 수 없는 모드: {mode}")
