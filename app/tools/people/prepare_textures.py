#!/usr/bin/env python3
"""Neutralizes CC0 MakeHuman textures into small tintable WebP detail maps.

Run: python3 tools/people/prepare_textures.py <mh_system_dir> <out_dir>
- skin: global-luminance detail, multiplied by the protocol skin colour;
- cloth: local-contrast detail (flattens garment colours, keeps folds/seams);
- hair: luminance detail with alpha, multiplied by the hair colour;
- eye: original brown eye texture (kept coloured).
All outputs are <= 512 px WebP.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from variants import HAIR_ASSETS, VARIANTS  # noqa: E402

SKIN_SOURCES = {
    "young": "skins/young_caucasian_female/young_lightskinned_female_diffuse.png",
    "middle": "skins/middleage_caucasian_male/middleage_lightskinned_male_diffuse.png",
    "old": "skins/old_caucasian_male/old_lightskinned_male_diffuse.png",
}
HAIR_FILES = {
    "short04": ("hair", "hair/short04/short04_diffuse.png"),
    "short01": ("hair", "hair/short01/short01_diffuse.png"),
    "long01": ("hair", "hair/long01/long01_diffuse.png"),
    "fedora": ("hair", "clothes/fedora01/fedora_diffuse.png"),
    "bob02": ("hair", "hair/bob02/bob02_diffuse.png"),
    "ponytail01": ("hair", "hair/ponytail01/ponytail01_diffuse.png"),
    "braid01": ("hair", "hair/braid01/braid01_diffuse.png"),
}


def srgb_to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.clip(x, 0, None), 1 / 2.4) - 0.055)


def load_rgba(path, size):
    im = Image.open(path).convert("RGBA").resize((size, size), Image.LANCZOS)
    arr = np.asarray(im).astype(np.float32) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3]
    lin = srgb_to_lin(rgb)
    lum = (lin * np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)).sum(-1)
    return lum, alpha


def save_gray(lum_srgb, alpha, path, keep_alpha):
    rgb = np.repeat(lum_srgb[..., None], 3, axis=-1)
    if keep_alpha:
        out = np.concatenate([rgb, alpha[..., None]], axis=-1)
        im = Image.fromarray(np.clip(out * 255.0 + 0.5, 0, 255).astype(np.uint8), "RGBA")
    else:
        im = Image.fromarray(np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8), "RGB")
    im.save(path, "WEBP", quality=82, method=6)


def skin_detail(src, dst):
    lum, alpha = load_rgba(src, 512)
    p = float(np.percentile(lum, 85)) or 1.0
    det = np.clip(lum / p, 0.0, 1.0) * 0.96
    save_gray(lin_to_srgb(det), alpha, dst, False)


def cloth_detail(src, dst):
    lum, alpha = load_rgba(src, 512)
    # Local contrast: divide by a heavy blur so colour blocks flatten while folds stay.
    blur_img = Image.fromarray(np.clip(lum * 255.0, 0, 255).astype(np.uint8), "L")
    blur = np.asarray(blur_img.filter(ImageFilter.GaussianBlur(radius=22))).astype(np.float32) / 255.0
    rel = np.clip(lum / np.maximum(blur, 1e-3), 0.68, 1.32)
    det = np.clip(0.92 * (0.72 + 0.28 * rel), 0.0, 1.0)
    save_gray(lin_to_srgb(det), alpha, dst, False)


def hair_detail(src, dst):
    lum, alpha = load_rgba(src, 512)
    p = float(np.percentile(lum[alpha > 0.05], 90)) if (alpha > 0.05).any() else 1.0
    det = np.clip(lum / max(p, 1e-3), 0.0, 1.0) * 0.95
    # Keep alpha crisp enough for alpha-tested hair cards.
    save_gray(lin_to_srgb(det), alpha, dst, True)


def main():
    here = Path(__file__).resolve().parents[2]
    assets = Path(sys.argv[1]) if len(sys.argv) > 1 else here / "../originals/people/mh_system"
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else here / "public/people/tex"
    if not (assets / "hair").is_dir():
        raise SystemExit(f"MakeHuman system assets not found at {assets}")
    out.mkdir(parents=True, exist_ok=True)
    for group, rel in SKIN_SOURCES.items():
        skin_detail(assets / rel, out / f"skin-{group}.webp")
    outfits = sorted({v["outfit"] for v in VARIANTS})
    for outfit in outfits:
        src = assets / "clothes" / outfit / f"{outfit}_diffuse.png"
        cloth_detail(src, out / f"cloth-{outfit}.webp")
    for name, _, _mhclo in HAIR_ASSETS:
        if name is None:
            continue
        _, rel = HAIR_FILES[name]
        hair_detail(assets / rel, out / f"hair-{name}.webp")
    eye = Image.open(assets / "eyes/materials/brown_eye.png").convert("RGB")
    eye.resize((256, 256), Image.LANCZOS).save(out / "eye.webp", "WEBP", quality=85, method=6)
    total = sum(p.stat().st_size for p in out.glob("*.webp"))
    print(f"textures: {len(list(out.glob('*.webp')))} files, {total} bytes")


if __name__ == "__main__":
    main()
