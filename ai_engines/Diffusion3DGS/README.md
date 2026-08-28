# Diffusion3DGS Engine Slot

This directory is the local integration point for the full-body memorial avatar engine.

`run_pipeline.py` is included as a runnable local contract runner. It accepts the same
arguments expected by the backend, creates a spatial-consistency metadata manifest,
generates a lightweight `.ply` point-cloud artifact, and renders a full-frame MP4 with
gentle camera/body motion from the source image and audio. Replace the frame synthesis
and point-cloud sections with a trained diffusion + 3DGS model when the real engine is
installed.

The backend expects an entrypoint configured by:

```env
AVATAR_ENGINE_PROVIDER=diffusion_3dgs
DIFFUSION_3DGS_DIR=C:\GitHub\04-01. eruso_eternal_memory\ai_engines\Diffusion3DGS
DIFFUSION_3DGS_PYTHON=py
DIFFUSION_3DGS_SCRIPT=run_pipeline.py
```

`run_pipeline.py` should accept:

- `--manifest`
- `--source-image`
- `--reference-image` repeated for additional photos
- `--driven-audio`
- `--output-dir`
- `--renderer`
- `--spatial-consistency`
- `--camera-path`
- `--diffusion-steps`
- `--guidance-scale`
- `--identity-lock`
- `--full-body-motion`

The newest `.mp4` written under `--output-dir` is registered as the final avatar video. Optional `.ply`, `.splat`, `.ksplat`, `.glb`, and `.gltf` files are copied back as 3DGS artifacts.
