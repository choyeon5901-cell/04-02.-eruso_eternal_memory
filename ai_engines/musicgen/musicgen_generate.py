"""
MusicGen 음악 생성 스크립트 — PyCharm/독립 실행용
=====================================================
완전 무료 (Meta AudioCraft / MusicGen-small, Apache 2.0)

설치 방법 (PyCharm 터미널):
    pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu
    pip install audiocraft scipy soundfile

실행:
    python musicgen_generate.py \
        --prompt "calm piano memorial music" \
        --duration 30 \
        --out_path "output.wav" \
        --model small

서버 모드 (FastAPI subprocess):
    python musicgen_generate.py --server --port 9200
"""

import argparse
import json
import os
import sys
import traceback

# ────────────────────────────────────────────────────────────
# CLI 모드
# ────────────────────────────────────────────────────────────

def generate_music(prompt: str, duration: int = 20, model_name: str = "small", out_path: str = "output.wav"):
    """
    MusicGen으로 음악 생성 후 WAV 파일로 저장.

    Parameters
    ----------
    prompt      : 텍스트 프롬프트 (영문 권장)
    duration    : 초 단위 (최대 30초 권장, small 모델)
    model_name  : "small" | "medium" | "melody" (small=300MB, CPU 가능)
    out_path    : 저장 경로 (.wav)
    """
    try:
        from audiocraft.models import MusicGen
        import torch
        import soundfile as sf
        import numpy as np
    except ImportError as e:
        print(json.dumps({"error": f"패키지 미설치: {e}. pip install audiocraft soundfile"}))
        sys.exit(1)

    print(json.dumps({"status": "loading", "model": model_name}), flush=True)
    model = MusicGen.get_pretrained(f"facebook/musicgen-{model_name}")
    model.set_generation_params(duration=min(duration, 30))

    print(json.dumps({"status": "generating", "prompt": prompt}), flush=True)
    with torch.no_grad():
        wav = model.generate([prompt])  # shape: (batch, channels, samples)

    # CPU tensor → numpy
    audio_np = wav[0].squeeze().cpu().numpy()
    sample_rate = model.sample_rate

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    sf.write(out_path, audio_np, sample_rate)

    size_kb = os.path.getsize(out_path) // 1024
    print(json.dumps({
        "status": "done",
        "out_path": out_path,
        "size_kb": size_kb,
        "duration_sec": duration,
        "sample_rate": sample_rate,
        "model": model_name,
    }), flush=True)
    return out_path


# ────────────────────────────────────────────────────────────
# 서버 모드 (FastAPI subprocess가 HTTP로 호출)
# ────────────────────────────────────────────────────────────

def run_server(port: int = 9200):
    """경량 HTTP 서버 — FastAPI 백엔드에서 subprocess로 실행"""
    from http.server import BaseHTTPRequestHandler, HTTPServer
    import urllib.parse

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass  # 조용히

        def do_POST(self):
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length).decode("utf-8"))

            prompt   = body.get("prompt", "peaceful memorial piano music")
            duration = int(body.get("duration", 20))
            model    = body.get("model", "small")
            out_path = body.get("out_path", "output.wav")

            try:
                result_path = generate_music(prompt, duration, model, out_path)
                resp = json.dumps({"status": "ok", "out_path": result_path})
                code = 200
            except Exception:
                resp = json.dumps({"status": "error", "detail": traceback.format_exc()})
                code = 500

            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(resp.encode("utf-8"))

    print(json.dumps({"status": "server_ready", "port": port}), flush=True)
    HTTPServer(("0.0.0.0", port), Handler).serve_forever()


# ────────────────────────────────────────────────────────────
# 추모 분위기별 프롬프트 매핑
# ────────────────────────────────────────────────────────────

MOOD_PROMPTS = {
    "warm":   "peaceful warm piano memorial music, slow tempo, gentle, nostalgic",
    "calm":   "calm ambient meditation music, soft strings, peaceful, healing",
    "formal": "solemn ceremonial music, classical piano, dignified, respectful",
    "bright": "gentle acoustic guitar, hopeful, warm memories, peaceful day",
    "nature": "nature sounds with soft flute, birds, peaceful garden",
}


def mood_to_prompt(mood: str, title: str = "") -> str:
    base = MOOD_PROMPTS.get(mood, MOOD_PROMPTS["warm"])
    if title:
        return f"{base}, dedicated to {title}"
    return base


# ────────────────────────────────────────────────────────────
# 엔트리포인트
# ────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="MusicGen 음악 생성 (무료)")
    parser.add_argument("--prompt",   default="peaceful memorial piano music")
    parser.add_argument("--duration", type=int, default=20)
    parser.add_argument("--model",    default="small", choices=["small", "medium", "melody"])
    parser.add_argument("--out_path", default="output.wav")
    parser.add_argument("--mood",     default="", help="warm/calm/formal/bright/nature")
    parser.add_argument("--title",    default="", help="추모관 이름 (프롬프트에 포함)")
    parser.add_argument("--server",   action="store_true", help="HTTP 서버 모드")
    parser.add_argument("--port",     type=int, default=9200)
    args = parser.parse_args()

    if args.server:
        run_server(args.port)
    else:
        prompt = mood_to_prompt(args.mood, args.title) if args.mood else args.prompt
        generate_music(prompt, args.duration, args.model, args.out_path)
