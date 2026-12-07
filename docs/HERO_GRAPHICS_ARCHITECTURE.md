# Skyfall responsive 5K artwork pipeline

## Architecture

The original assets/office-hero.webp is preserved. Offline FSRCNN x3 neural enhancement
(OpenCV DNN, pinned upstream model blob and revision) produces a 5016×2823 intermediate.
A small Lanczos resize creates the exact 5120×2880 master. A restrained unsharp mask
is applied. This is inferred detail, not original native 5K photography.
The model source is Saafke/FSRCNN_Tensorflow (Apache-2.0), used only at build time;
weights are not served by the website.

Landscape WebP variants: 1280, 1920, 2560, 3840, 5120 pixels wide.
Portrait crops: 540, 900, 1440 pixels wide, anchored near the existing 66% mobile crop.
The manifest records exact dimensions, byte budgets, quality, hashes and model provenance.
The browser selects candidates by source size, viewport aspect ratio and device pixel ratio.
The HTML img src is the original fallback. No API, database or Cloudflare configuration changes.

## Reproduce

Use Python 3.12 and an isolated environment:
```sh
python -m venv .hero-venv
. .hero-venv/bin/activate
python -m pip install opencv-contrib-python-headless==4.11.0.86 numpy==2.2.6 Pillow==11.3.0
python scripts/build-hero-assets.py
python scripts/build-hero-assets.py --verify
```

The build fails if model integrity, output resolution, file budgets or image decoding fail.
Verify the original fallback remains present, inspect face and branding at 100%,
test desktop at 1920/3840/5120 CSS pixels and Retina at 2560 CSS pixels with DPR 2,
test phone portrait at 390 CSS pixels with DPR 3, check network currentSrc and chat/form
behavior. Automated image checks do not establish perceived sharpness or real-device QA.
Roll back by reverting the graphics commit(s) on main, without modifying the backend.
