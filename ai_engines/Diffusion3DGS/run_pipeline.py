from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path


def load_project_env() -> None:
    project_root = Path(__file__).resolve().parents[2]
    env_path = project_root / "backend" / ".env"
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def resolve_binary(env_name: str, binary_name: str) -> str | None:
    configured = os.getenv(env_name, "").strip()
    if configured and Path(configured).exists():
        return configured
    return shutil.which(configured or binary_name)


def audio_duration_seconds(audio_path: Path, ffprobe_binary: str | None) -> float | None:
    if not ffprobe_binary or not audio_path.exists():
        return None

    command = [
        ffprobe_binary,
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    completed = subprocess.run(
        command,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if completed.returncode != 0:
        return None

    try:
        return float(completed.stdout.strip())
    except ValueError:
        return None


def load_manifest(path: Path | None) -> dict:
    if not path or not path.exists():
        return {}
    with path.open("r", encoding="utf-8") as manifest_file:
        return json.load(manifest_file)


def write_spatial_manifest(args: argparse.Namespace, manifest: dict, output_dir: Path, duration: float) -> Path:
    payload = {
        "provider": "diffusion_3dgs",
        "mode": "local_motion_preview",
        "note": (
            "This runner is a local motion preview, not a trained diffusion/3DGS model. "
            "It keeps the backend contract, renders visible frame-level motion, and writes "
            "3DGS-compatible placeholder artifacts until a real model is installed."
        ),
        "source_image": str(args.source_image),
        "reference_images": [str(path) for path in args.reference_image],
        "driven_audio": str(args.driven_audio),
        "duration_seconds": duration,
        "renderer": args.renderer,
        "spatial_consistency": args.spatial_consistency,
        "camera_path": args.camera_path,
        "diffusion_steps": args.diffusion_steps,
        "guidance_scale": args.guidance_scale,
        "identity_lock": args.identity_lock,
        "full_body_motion": args.full_body_motion,
        "upstream_manifest": manifest,
        "quality_gates": [
            "identity_lock",
            "temporal_depth_pose_consistency",
            "full_body_or_upper_body_motion",
            "family_review_required",
        ],
    }
    output_path = output_dir / "avatar_scene_metadata.json"
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return output_path


def fit_cover_size(width: int, height: int, target_width: int, target_height: int) -> tuple[int, int]:
    scale = max(target_width / width, target_height / height)
    return max(1, int(width * scale)), max(1, int(height * scale))


def fit_contain_size(width: int, height: int, target_width: int, target_height: int) -> tuple[int, int]:
    scale = min(target_width / width, target_height / height)
    return max(1, int(width * scale)), max(1, int(height * scale))


def wave_warp(image, phase: float, amplitude: float):
    from PIL import Image

    width, height = image.size
    warped = Image.new("RGBA", image.size, (0, 0, 0, 0))
    band_height = 8
    for y in range(0, height, band_height):
        band = image.crop((0, y, width, min(y + band_height, height)))
        weight = 0.35 + 0.65 * (y / max(height - 1, 1))
        shift = int(math.sin(phase + y / max(height, 1) * math.pi * 2.2) * amplitude * weight)
        warped.alpha_composite(band, (shift, y))
    return warped


def render_motion_preview_frames(source_image: Path, output_dir: Path, duration: float, fps: int = 24) -> Path:
    from PIL import Image, ImageEnhance, ImageFilter, ImageOps

    target_width = 1280
    target_height = 720
    frame_dir = output_dir / "motion_preview_frames"
    if frame_dir.exists():
        shutil.rmtree(frame_dir)
    frame_dir.mkdir(parents=True, exist_ok=True)

    source = ImageOps.exif_transpose(Image.open(source_image)).convert("RGB")
    src_width, src_height = source.size

    bg_width, bg_height = fit_cover_size(src_width, src_height, target_width, target_height)
    background_base = source.resize((bg_width, bg_height), Image.Resampling.LANCZOS)
    bg_left = (bg_width - target_width) // 2
    bg_top = (bg_height - target_height) // 2
    background_base = background_base.crop((bg_left, bg_top, bg_left + target_width, bg_top + target_height))
    background_base = ImageEnhance.Brightness(background_base.filter(ImageFilter.GaussianBlur(18))).enhance(0.62)

    fg_width, fg_height = fit_contain_size(src_width, src_height, 940, 680)
    foreground_base = source.resize((fg_width, fg_height), Image.Resampling.LANCZOS).convert("RGBA")

    frame_count = max(int(duration * fps), fps * 4)
    for index in range(frame_count):
        t = index / fps
        phase = t * math.tau
        breath = math.sin(phase * 0.55)
        nod = math.sin(phase * 0.35 + 0.7)
        sway = math.sin(phase * 0.28)

        scale_x = 1.0 + 0.010 * breath
        scale_y = 1.0 + 0.018 * breath
        frame_width = max(1, int(fg_width * scale_x))
        frame_height = max(1, int(fg_height * scale_y))
        foreground = foreground_base.resize((frame_width, frame_height), Image.Resampling.BICUBIC)
        foreground = wave_warp(foreground, phase * 0.8, amplitude=5.0)
        foreground = foreground.rotate(0.9 * sway + 0.25 * nod, resample=Image.Resampling.BICUBIC, expand=True)

        canvas = background_base.copy().convert("RGBA")
        x = (target_width - foreground.width) // 2 + int(18 * sway)
        y = (target_height - foreground.height) // 2 + int(8 * nod)
        canvas.alpha_composite(foreground, (x, y))
        canvas.convert("RGB").save(frame_dir / f"frame_{index:05d}.png", quality=92)

    return frame_dir


def encode_frames_to_video(frame_dir: Path, audio_path: Path, output_path: Path, duration: float, fps: int) -> Path:
    ffmpeg_binary = resolve_binary("FFMPEG_BINARY", "ffmpeg")
    if not ffmpeg_binary:
        raise RuntimeError("ffmpeg executable not found. Set FFMPEG_BINARY before running Diffusion3DGS.")

    command = [
        ffmpeg_binary,
        "-y",
        "-framerate",
        str(fps),
        "-i",
        str(frame_dir / "frame_%05d.png"),
    ]
    if audio_path and audio_path.exists():
        command.extend(["-i", str(audio_path)])

    command.extend(["-t", f"{duration:.3f}", "-c:v", "libx264", "-r", "30", "-pix_fmt", "yuv420p"])
    if audio_path and audio_path.exists():
        command.extend(["-af", "apad", "-c:a", "aac", "-shortest"])
    command.extend(["-movflags", "+faststart", str(output_path)])

    completed = subprocess.run(
        command,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if completed.returncode != 0:
        raise RuntimeError(completed.stderr[-2000:] or completed.stdout[-2000:] or "ffmpeg failed")
    return output_path


def generate_point_cloud(source_image: Path, output_dir: Path) -> Path:
    output_path = output_dir / "avatar_scene.ply"

    points: list[tuple[float, float, float, int, int, int]] = []
    try:
        from PIL import Image

        image = Image.open(source_image).convert("RGB")
        width, height = image.size
        sample_x = max(1, width // 42)
        sample_y = max(1, height // 42)
        for y in range(0, height, sample_y):
            for x in range(0, width, sample_x):
                red, green, blue = image.getpixel((x, y))
                nx = (x / max(width - 1, 1) - 0.5) * 2.0
                ny = (0.5 - y / max(height - 1, 1)) * 2.0
                luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255.0
                z = (luminance - 0.5) * 0.22
                points.append((nx, ny, z, red, green, blue))
    except Exception:
        for index in range(240):
            angle = index * 0.35
            radius = 0.18 + (index % 24) * 0.018
            x = math.cos(angle) * radius
            y = math.sin(angle) * radius
            z = (index % 12) * 0.018 - 0.1
            points.append((x, y, z, 198, 184, 165))

    with output_path.open("w", encoding="utf-8", newline="\n") as ply_file:
        ply_file.write("ply\n")
        ply_file.write("format ascii 1.0\n")
        ply_file.write("comment eruso diffusion_3dgs local point-cloud artifact\n")
        ply_file.write(f"element vertex {len(points)}\n")
        ply_file.write("property float x\n")
        ply_file.write("property float y\n")
        ply_file.write("property float z\n")
        ply_file.write("property uchar red\n")
        ply_file.write("property uchar green\n")
        ply_file.write("property uchar blue\n")
        ply_file.write("end_header\n")
        for x, y, z, red, green, blue in points:
            ply_file.write(f"{x:.6f} {y:.6f} {z:.6f} {red} {green} {blue}\n")

    return output_path


def generate_video(args: argparse.Namespace, output_dir: Path, duration: float) -> Path:
    output_path = output_dir / "avatar_diffusion_3dgs.mp4"
    try:
        frame_dir = render_motion_preview_frames(args.source_image, output_dir, duration, fps=24)
        return encode_frames_to_video(frame_dir, args.driven_audio, output_path, duration, fps=24)
    except Exception as error:
        print(f"frame motion preview failed, falling back to ffmpeg zoompan: {error}", file=sys.stderr)

    ffmpeg_binary = resolve_binary("FFMPEG_BINARY", "ffmpeg")
    if not ffmpeg_binary:
        raise RuntimeError("ffmpeg executable not found. Set FFMPEG_BINARY before running Diffusion3DGS.")

    motion_filter = (
        "scale=1280:720:force_original_aspect_ratio=decrease,"
        "pad=1280:720:(ow-iw)/2:(oh-ih)/2,"
        "zoompan=z='1.018+0.006*sin(on/30)':"
        "x='iw/2-(iw/zoom/2)+14*sin(on/45)':"
        "y='ih/2-(ih/zoom/2)+8*cos(on/38)':"
        "d=1:s=1280x720:fps=30,"
        "format=yuv420p"
    )

    command = [
        ffmpeg_binary,
        "-y",
        "-loop",
        "1",
        "-framerate",
        "30",
        "-t",
        f"{duration:.3f}",
        "-i",
        str(args.source_image),
    ]
    if args.driven_audio and args.driven_audio.exists():
        command.extend(["-i", str(args.driven_audio)])

    command.extend(["-vf", motion_filter, "-c:v", "libx264", "-r", "30", "-pix_fmt", "yuv420p"])
    if args.driven_audio and args.driven_audio.exists():
        command.extend(["-af", "apad", "-c:a", "aac", "-shortest"])
    command.extend(["-movflags", "+faststart", str(output_path)])

    completed = subprocess.run(
        command,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if completed.returncode != 0:
        raise RuntimeError(completed.stderr[-2000:] or completed.stdout[-2000:] or "ffmpeg failed")
    return output_path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Eruso diffusion spatial consistency + 3DGS avatar runner")
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--source-image", type=Path, required=True)
    parser.add_argument("--reference-image", type=Path, action="append", default=[])
    parser.add_argument("--driven-audio", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--renderer", default="3d_gaussian_splatting")
    parser.add_argument("--spatial-consistency", default="depth_pose_temporal")
    parser.add_argument("--camera-path", default="gentle_orbit")
    parser.add_argument("--diffusion-steps", default="28")
    parser.add_argument("--guidance-scale", default="4.5")
    parser.add_argument("--identity-lock", default="high")
    parser.add_argument("--full-body-motion", action="store_true")
    return parser.parse_args()


def main() -> int:
    load_project_env()
    args = parse_args()
    if not args.source_image.exists():
        print(f"source image not found: {args.source_image}", file=sys.stderr)
        return 2
    if not args.driven_audio.exists():
        print(f"driven audio not found: {args.driven_audio}", file=sys.stderr)
        return 2

    args.output_dir.mkdir(parents=True, exist_ok=True)
    manifest = load_manifest(args.manifest)
    ffprobe_binary = resolve_binary("FFPROBE_BINARY", "ffprobe")
    audio_duration = audio_duration_seconds(args.driven_audio, ffprobe_binary)
    duration = min(max(audio_duration or 7.0, 4.0), 45.0)

    write_spatial_manifest(args, manifest, args.output_dir, duration)
    generate_point_cloud(args.source_image, args.output_dir)
    video_path = generate_video(args, args.output_dir, duration)

    summary = {
        "status": "completed",
        "mode": "local_motion_preview",
        "model_status": "placeholder_until_real_diffusion_3dgs_model_is_installed",
        "video": str(video_path),
        "duration_seconds": duration,
        "renderer": args.renderer,
        "spatial_consistency": args.spatial_consistency,
        "full_body_motion": args.full_body_motion,
    }
    (args.output_dir / "avatar_pipeline_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
