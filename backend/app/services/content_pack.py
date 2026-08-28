from __future__ import annotations

import hashlib
import json
import os
import textwrap
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

try:
    import qrcode
except ImportError:  # pragma: no cover - qrcode is installed in the target dev env.
    qrcode = None


MOOD_LABELS = {
    "warm": "따뜻하게",
    "calm": "차분하게",
    "formal": "정중하게",
}

MOOD_STYLES = {
    "warm": {
        "palette": [(246, 226, 190), (137, 178, 154), (42, 75, 74)],
        "genre": "acoustic memorial ballad instrumental",
        "tempo": "72 BPM",
        "instruments": ["soft piano", "nylon guitar", "warm strings", "light brush percussion"],
        "track_titles": ["따뜻한 식탁의 오후", "가족 앨범 위의 빛", "다시 건네는 안부"],
    },
    "calm": {
        "palette": [(226, 235, 232), (125, 161, 174), (41, 63, 79)],
        "genre": "ambient piano and cello memorial piece",
        "tempo": "60 BPM",
        "instruments": ["felt piano", "cello", "soft pad", "distant bells"],
        "track_titles": ["고요한 안부", "기억이 머무는 방", "천천히 부르는 이름"],
    },
    "formal": {
        "palette": [(231, 224, 210), (95, 121, 128), (35, 49, 58)],
        "genre": "chamber strings remembrance theme",
        "tempo": "68 BPM",
        "instruments": ["grand piano", "string quartet", "oboe", "low choir pad"],
        "track_titles": ["품위 있는 작별", "오래 남은 감사", "헌화의 시간"],
    },
}


def _font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\NotoSerifKR-VF.ttf",   # Noto Serif KR Variable (우선)
        r"C:\Windows\Fonts\NotoSansKR-VF.ttf",    # Noto Sans KR Variable
        r"C:\Windows\Fonts\malgunbd.ttf" if bold else r"C:\Windows\Fonts\malgun.ttf",
        r"C:\Windows\Fonts\malgun.ttf",
        r"C:\Windows\Fonts\gulim.ttc",
        r"C:\Windows\Fonts\batang.ttc",
    ]
    for font_path in candidates:
        if font_path and os.path.exists(font_path):
            try:
                return ImageFont.truetype(font_path, size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def _fit_cover(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    image = ImageOps.exif_transpose(image.convert("RGB"))
    source_ratio = image.width / image.height
    target_ratio = size[0] / size[1]
    if source_ratio > target_ratio:
        new_height = size[1]
        new_width = int(new_height * source_ratio)
    else:
        new_width = size[0]
        new_height = int(new_width / source_ratio)
    resized = image.resize((new_width, new_height), Image.Resampling.LANCZOS)
    left = (new_width - size[0]) // 2
    top = (new_height - size[1]) // 2
    return resized.crop((left, top, left + size[0], top + size[1]))


def _gradient_background(size: tuple[int, int], colors: list[tuple[int, int, int]]) -> Image.Image:
    width, height = size
    top, mid, bottom = colors
    image = Image.new("RGB", size, top)
    pixels = image.load()
    for y in range(height):
        ratio = y / max(1, height - 1)
        if ratio < 0.55:
            local = ratio / 0.55
            start, end = top, mid
        else:
            local = (ratio - 0.55) / 0.45
            start, end = mid, bottom
        color = tuple(int(start[i] + (end[i] - start[i]) * local) for i in range(3))
        for x in range(width):
            pixels[x, y] = color
    return image


def _wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int) -> list[str]:
    words = (text or "").split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if draw.textbbox((0, 0), candidate, font=font)[2] <= max_width:
            current = candidate
            continue
        if current:
            lines.append(current)
        if draw.textbbox((0, 0), word, font=font)[2] <= max_width:
            current = word
        else:
            chunk = ""
            for char in word:
                candidate = f"{chunk}{char}"
                if draw.textbbox((0, 0), candidate, font=font)[2] <= max_width:
                    chunk = candidate
                else:
                    if chunk:
                        lines.append(chunk)
                    chunk = char
            current = chunk
    if current:
        lines.append(current)
    return lines


def _draw_centered_lines(
    draw: ImageDraw.ImageDraw,
    lines: list[str],
    font: ImageFont.ImageFont,
    center_x: int,
    start_y: int,
    fill: tuple[int, int, int],
    line_gap: int = 12,
) -> int:
    y = start_y
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font)
        draw.text((center_x - (bbox[2] - bbox[0]) / 2, y), line, font=font, fill=fill)
        y += bbox[3] - bbox[1] + line_gap
    return y


def _shorten_ko(text: str, limit: int) -> str:
    source = " ".join((text or "").split())
    if len(source) <= limit:
        return source
    return f"{source[: max(0, limit - 3)].rstrip()}..."


def _clip_ko(text: str, limit: int) -> str:
    source = " ".join((text or "").split())
    if len(source) <= limit:
        return source
    return source[:limit].rstrip()


def _render_card_image(
    title: str,
    mood: str,
    poem_lines: list[str],
    memory_text: str,
    photo_path: str | None,
    output_path: str,
) -> None:
    size = (1080, 1350)
    style = MOOD_STYLES.get(mood, MOOD_STYLES["warm"])
    if photo_path and os.path.exists(photo_path):
        try:
            base = _fit_cover(Image.open(photo_path), size).filter(ImageFilter.GaussianBlur(radius=14))
            base = ImageEnhance.Brightness(base).enhance(0.72)
            overlay = Image.new("RGB", size, style["palette"][2])
            base = Image.blend(base, overlay, 0.28)
        except OSError:
            base = _gradient_background(size, style["palette"])
    else:
        base = _gradient_background(size, style["palette"])

    draw = ImageDraw.Draw(base, "RGBA")
    draw.rounded_rectangle((72, 92, 1008, 1258), radius=36, fill=(255, 255, 255, 42), outline=(255, 255, 255, 88), width=2)
    draw.rectangle((112, 148, 968, 150), fill=(255, 255, 255, 142))

    eyebrow_font = _font(34, bold=True)
    title_font = _font(66, bold=True)
    body_font = _font(48)
    small_font = _font(30)

    draw.text((128, 190), "AI Memorial Card", font=eyebrow_font, fill=(255, 255, 255, 218))
    title_lines = _wrap_text(draw, f"{title}님을 기억하며", title_font, 824)[:2]
    y = _draw_centered_lines(draw, title_lines, title_font, 540, 285, (255, 255, 255, 246), 10)
    y += 54

    for line in poem_lines[:3]:
        wrapped = _wrap_text(draw, line, body_font, 820)
        y = _draw_centered_lines(draw, wrapped, body_font, 540, y, (255, 255, 255, 232), 12)
        y += 24

    memory = _shorten_ko(memory_text, 62)
    draw.rounded_rectangle((142, 1080, 938, 1174), radius=24, fill=(0, 0, 0, 72))
    draw.text((176, 1100), f"기억 키워드: {memory}", font=small_font, fill=(255, 255, 255, 224))
    draw.text((128, 1208), "ERUSO Eternal Memory", font=small_font, fill=(255, 255, 255, 190))
    base.save(output_path, "PNG", optimize=True)


def _render_qr_image(payload: str, output_path: str) -> None:
    if qrcode is not None:
        qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=3)
        qr.add_data(payload)
        qr.make(fit=True)
        image = qr.make_image(fill_color="#1f3f3a", back_color="white").convert("RGB")
        image.save(output_path, "PNG")
        return

    digest = hashlib.sha256(payload.encode("utf-8")).digest()
    cell = 14
    grid = 29
    image = Image.new("RGB", (grid * cell, grid * cell), "white")
    draw = ImageDraw.Draw(image)
    for y in range(grid):
        for x in range(grid):
            index = (x + y * grid) % len(digest)
            if digest[index] & (1 << ((x + y) % 8)):
                draw.rectangle((x * cell, y * cell, (x + 1) * cell, (y + 1) * cell), fill="#1f3f3a")
    image.save(output_path, "PNG")


def _build_ollama_prompt(title: str, memories: str, mood_label: str) -> str:
    return (
        "너는 유저의 그리운 마음을 위로하는 전문 추모 문장가야. "
        "유저가 제공한 키워드를 바탕으로, 지나치게 신파적이지 않으면서도 "
        "가슴을 울리는 정제된 추모 서사시를 3줄 이내로 작성해 줘. "
        "각 줄은 36자 안팎으로 짧고 품위 있게 써. "
        f"대상: {title}님. 무드: {mood_label}. 기억: {memories}"
    )


def _try_ollama_poem(prompt: str) -> tuple[list[str], dict]:
    if os.getenv("OLLAMA_CONTENT_PACK_ENABLED", "false").strip().lower() not in {"1", "true", "yes"}:
        return [], {"provider": "local_template", "enabled": False}

    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip().rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "gemma2:2b").strip() or "gemma2:2b"
    payload = {"model": model, "prompt": prompt, "stream": False, "options": {"temperature": 0.55, "num_predict": 180}}
    request = urllib.request.Request(
        f"{base_url}/api/generate",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            body = json.loads(response.read().decode("utf-8"))
    except (OSError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        return [], {"provider": "ollama", "model": model, "enabled": True, "status": "fallback", "error": str(error)}

    lines = [line.strip(" -\t") for line in (body.get("response") or "").splitlines() if line.strip()]
    return lines[:3], {"provider": "ollama", "model": model, "enabled": True, "status": "completed"}


def _fallback_poem(title: str, memories: str, mood: str) -> list[str]:
    memory = memories.strip() or "함께 나눈 소중한 시간"
    shortened = _clip_ko(memory, 16)
    if mood == "calm":
        return [
            f"{title}님과 함께한 기억은",
            f"{shortened} 그 온기처럼 조용히 머뭅니다.",
            "오늘도 서두르지 않고 그 이름을 기억합니다.",
        ]
    if mood == "formal":
        return [
            f"{title}님께서 남기신 마음을",
            f"{shortened} 그 기억과 함께 이어 갑니다.",
            "깊은 감사와 존경으로 오래 기억하겠습니다.",
        ]
    return [
        f"{title}님과 함께 웃던 그 순간은",
        f"{shortened} 그 온기처럼 가족 곁에 남아 있습니다.",
        "오늘도 그 사랑을 나누며 안부를 챙깁니다.",
    ]


def _build_playlist(title: str, memories: str, mood: str) -> dict:
    style = MOOD_STYLES.get(mood, MOOD_STYLES["warm"])
    memory = memories.strip() or "가족이 함께 기억하는 시간"
    instruments = list(style["instruments"])
    if any(keyword in memory for keyword in ["여행", "식사", "웃음", "가족"]):
        instruments = list(dict.fromkeys([*instruments, "soft acoustic guitar", "subtle room ambience"]))

    tracks = [
        {
            "title": track_title,
            "duration": "0:30",
            "role": role,
        }
        for track_title, role in zip(
            style["track_titles"],
            ["카드뉴스 배경", "모바일 추모 앨범", "QR 공유 미니 페이지"],
        )
    ]
    return {
        "summary": f"{title}님과의 기억을 {MOOD_LABELS.get(mood, '따뜻하게')} 담는 {style['genre']} 구성입니다.",
        "genre": style["genre"],
        "tempo": style["tempo"],
        "instruments": instruments,
        "tracks": tracks,
        "generation_prompt": (
            f"Create a 30 to 60 second instrumental memorial theme for {title}. "
            f"Mood: {MOOD_LABELS.get(mood, 'warm')}. Memory context: {memory}. "
            f"Genre: {style['genre']}. Tempo: {style['tempo']}. Instruments: {', '.join(instruments)}. "
            "No vocals, no dramatic climax, warm and respectful ending."
        ),
        "future_api": "Lyria 등 음악 생성 API 연동 시 이 프롬프트로 고유 추모 연주곡을 생성한다.",
    }


def build_multimedia_memorial_pack(
    room_title: str,
    memories: str,
    mood: str,
    share_url: str,
    output_dir: str,
    public_url_prefix: str,
    photos: list[dict] | None = None,
    room_id: int | None = None,
) -> dict:
    title = room_title.strip() or "고인"
    memory_text = memories.strip() or "가족이 함께 기억하는 소중한 시간"
    mood_key = mood if mood in MOOD_STYLES else "warm"
    mood_label = MOOD_LABELS.get(mood_key, "따뜻하게")
    os.makedirs(output_dir, exist_ok=True)

    if not share_url.strip():
        origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3100").strip().rstrip("/")
        share_url = f"{origin}/memorial/{room_id}" if room_id else origin

    prompt = _build_ollama_prompt(title, memory_text, mood_label)
    ollama_lines, llm_status = _try_ollama_poem(prompt)
    poem_lines = ollama_lines or _fallback_poem(title, memory_text, mood_key)

    stem = f"content_pack_{uuid4().hex}"
    card_filename = f"{stem}_card.png"
    qr_filename = f"{stem}_qr.png"
    summary_filename = f"{stem}_summary.json"
    card_path = os.path.join(output_dir, card_filename)
    qr_path = os.path.join(output_dir, qr_filename)
    summary_path = os.path.join(output_dir, summary_filename)

    first_photo_path = None
    gallery = []
    for index, photo in enumerate(photos or []):
        if photo.get("filepath") and not first_photo_path:
            first_photo_path = photo["filepath"]
        if photo.get("url"):
            gallery.append(
                {
                    "role": "uploaded_memory_photo",
                    "order": index + 1,
                    "filename": photo.get("stored_filename") or Path(photo.get("filepath", "")).name,
                    "url": photo["url"],
                }
            )

    _render_card_image(title, mood_key, poem_lines, memory_text, first_photo_path, card_path)
    _render_qr_image(share_url, qr_path)
    playlist = _build_playlist(title, memory_text, mood_key)

    result = {
        "status": "completed",
        "package_type": "ai_multimedia_memorial_pack",
        "title": f"{title} AI 추모 콘텐츠 팩",
        "room_title": title,
        "mood": mood_key,
        "mood_label": mood_label,
        "memories": memory_text,
        "llm": {
            **llm_status,
            "prompt": prompt,
            "guardrail": "3줄 이내, 과한 신파 금지, 품위 있는 추모 문장",
        },
        "poem_lines": poem_lines,
        "cardnews": {
            "title": "AI 추모 캘리그래피 카드",
            "image_url": f"{public_url_prefix}/{card_filename}",
            "download_filename": card_filename,
            "format": "png",
            "size": "1080x1350",
        },
        "playlist": playlist,
        "share": {
            "page_url": share_url,
            "qr_url": f"{public_url_prefix}/{qr_filename}",
            "qr_payload": share_url,
            "kakao_share_url": f"https://sharer.kakao.com/talk/friends/picker/link?url={urllib.parse.quote(share_url)}",
            "kakao_share_text": f"{title}님을 기억하는 디지털 추모 앨범입니다. {share_url}",
        },
        "gallery": gallery,
        "storage": {
            "mode": "local_uploads",
            "output_dir": output_dir,
            "summary_path": summary_path,
            "commercial_note": "상용화 시 S3 또는 네이버 클라우드 Object Storage로 미디어 파일을 분리한다.",
        },
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
    }
    with open(summary_path, "w", encoding="utf-8") as summary_file:
        json.dump(result, summary_file, ensure_ascii=False, indent=2)
    result["summary_url"] = f"{public_url_prefix}/{summary_filename}"
    return result

