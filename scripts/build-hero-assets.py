#!/usr/bin/env python3
"""Build responsive, neural-enhanced hero assets from the unchanged original."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen, Request

import cv2
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/office-hero.webp"
OUT = ROOT / "assets/hero"
MODEL_URL = "https://raw.githubusercontent.com/Saafke/FSRCNN_Tensorflow/6a4812c4ef1c4f5947d79beafa32a05a6eb4a94d/models/FSRCNN_x3.pb"
MODEL_GIT_SHA = "e9c7815014804a0336960a013a592232d3222c8b"
LANDSCAPE = [(1280,720,180000),(1920,1080,320000),(2560,1440,500000),(3840,2160,950000),(5120,2880,1500000)]
PORTRAIT = [(540,960,120000),(900,1600,240000),(1440,2560,500000)]

def git_sha(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def save_variant(image, name, width, height, budget):
    target = OUT / name
    resized = image.resize((width,height), Image.Resampling.LANCZOS)
    for quality in (88, 84, 80, 76, 72):
        resized.save(target, "WEBP", quality=quality, method=6)
        if target.stat().st_size <= budget:
            break
    else:
        raise RuntimeError(f"{name} exceeds budget at minimum quality")
    with Image.open(target) as check:
        check.load()
        if check.size != (width,height) or check.format != "WEBP":
            raise RuntimeError(f"Invalid encoded asset {name}")
    return {"file": name, "width":width, "height":height, "bytes":target.stat().st_size,
            "quality":quality, "sha256":hashlib.sha256(target.read_bytes()).hexdigest()}

def verify():
    manifest = json.loads((OUT / "manifest.json").read_text())
    assert manifest["source_sha256"] == hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    assert manifest["model_git_sha"] == MODEL_GIT_SHA
    expected = {f"office-{w}.webp":(w,h,b) for w,h,b in LANDSCAPE}
    expected.update({f"office-portrait-{w}.webp":(w,h,b) for w,h,b in PORTRAIT})
    assert set(expected) == {x["file"] for x in manifest["assets"]}
    assert len(manifest["assets"]) == len(expected)
    for record in manifest["assets"]:
        name = record["file"]
        w,h,budget = expected[name]
        p = OUT/name
        assert p.stat().st_size == record["bytes"] <= budget
        assert (record["width"],record["height"]) == (w,h)
        assert hashlib.sha256(p.read_bytes()).hexdigest() == record["sha256"]
        with Image.open(p) as im:
            im.load()
            assert im.size == (w,h) and im.format == "WEBP"
    # Check composition and color preservation using the decoded 5K output.
    with Image.open(SOURCE) as original, Image.open(OUT/"office-5120.webp") as result:
        source = np.asarray(original.convert("RGB"),dtype=np.float32)
        reduced = np.asarray(result.convert("RGB").resize(original.size, Image.Resampling.LANCZOS),dtype=np.float32)
        mae = float(np.mean(np.abs(source-reduced)))
        if mae > 8:
            raise RuntimeError(f"Enhanced image differs substantially from source: MAE {mae}")
    print(f"Verified {len(expected)} WebP assets; 5K source-comparison MAE={mae:.3f}")
    print(json.dumps(manifest,indent=2))

def build(model_path):
    if git_sha(model_path.read_bytes()) != MODEL_GIT_SHA:
        raise RuntimeError("Model digest mismatch")
    OUT.mkdir(parents=True,exist_ok=True)
    bgr = cv2.imread(str(SOURCE),cv2.IMREAD_COLOR)
    if bgr is None or bgr.shape[:2] != (941,1672):
        raise RuntimeError("Unexpected source dimensions")
    cv2.setNumThreads(2)
    sr = cv2.dnn_superres.DnnSuperResImpl_create()
    sr.readModel(str(model_path))
    sr.setModel("fsrcnn",3)
    enhanced = sr.upsample(bgr)
    if enhanced.shape[:2] != (2823,5016):
        raise RuntimeError("Unexpected neural output dimensions")
    master = Image.fromarray(cv2.cvtColor(enhanced,cv2.COLOR_BGR2RGB))
    # Small final resampling step from 5016x2823 to exact 5120x2880.
    master = master.resize((5120,2880),Image.Resampling.LANCZOS)
    # A restrained sharpening pass; no alteration of people or branding.
    master = master.filter(ImageFilter.UnsharpMask(radius=1.0,percent=35,threshold=3))
    portrait_width = 1620
    left = round((master.width-portrait_width)*0.66)
    portrait = master.crop((left,0,left+portrait_width,master.height))
    records = [save_variant(master,f"office-{w}.webp",w,h,b) for w,h,b in LANDSCAPE]
    records += [save_variant(portrait,f"office-portrait-{w}.webp",w,h,b) for w,h,b in PORTRAIT]
    manifest = {"method":"FSRCNN x3 neural enhancement with final Lanczos resampling",
                "source_dimensions":[1672,941],"source_sha256":hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                "model_url":MODEL_URL,"model_git_sha":MODEL_GIT_SHA,
                "opencv_version":cv2.__version__,"assets":records}
    (OUT/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    verify()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify",action="store_true")
    parser.add_argument("--model",type=Path,default=Path("/tmp/skyfall-fsrcnn-x3.pb"))
    args = parser.parse_args()
    if args.verify:
        verify()
    else:
        if not args.model.exists():
            with urlopen(Request(MODEL_URL,headers={"User-Agent":"Skyfall-hero-build/1"}),timeout=60) as response:
                data=response.read(1000000)
            if git_sha(data) != MODEL_GIT_SHA:
                raise RuntimeError("Downloaded model digest mismatch")
            args.model.write_bytes(data)
        build(args.model)
