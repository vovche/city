# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==13.0.0"]
# ///
"""Packs the scanned materials for the game (app/public/assets/surfaces).

usage: uv run app/tools/surfaces/pack.py [--town <id>] <materials dir> [out dir] [role ...]

--town reads <id>.json beside this script instead of recipe.json and defaults to surfaces/<id>.
<materials dir> has one folder per role of the recipe: albedo.png, normal.png (OpenGL), rough.png,
ao.png, all square and tiling, and meta.json (sizeM, source, page, author, licence). Written are
  <role>.webp        1024 px colour, sRGB
  <role>-small.webp   512 px colour for phones
  <role>-r.webp       512 px relief: normal x, normal y, open pores as grey pictures in a column
  previews.webp        64 px of everything, a row per role: colour, normal x, normal y, pores
  surfaces.json       order of the layers, metres per repeat, mean linear colour and roughness
  CREDITS.txt         who made what, under which licence
The same input gives the same bytes. With roles only their pictures are written anew; the other
three files always cover the whole set.

recipe.json, per role in the order of importance (the game loads them in this order):
  mean      mean linear colour the surface has in reality; null keeps the scan's
  contrast  power on the brightness of the scan around its mean, default 1
  even      0..1: takes away blotches of colour, slope and pores wider than an eighth of the tile,
            which show the repeat
  colourful 0..1: share of the scan's differences in hue that stays, default 1
  relief    factor on the slopes of the normals, default 1
  open      how open the pores picture shows the face of a stone: from there up it counts as fully
            open, so that only the joints stay dark, default 1
  rough     mean roughness instead of the scan's
  sizeM     metres per repeat instead of the scan's
"""

import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parent
OUT = HERE.parents[1] / "public" / "assets" / "surfaces"
SIDE, SMALL_SIDE, RELIEF_SIDE, PREVIEW_SIDE = 1024, 512, 512, 64
COLOUR_QUALITY, SMALL_QUALITY, RELIEF_QUALITY, PREVIEW_QUALITY = 82, 82, 80, 84
BLOTCH_TILE_SHARE = 1 / 8
LUMA = np.array([0.2126, 0.7152, 0.0722])


def linear(srgb: np.ndarray) -> np.ndarray:
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


def bytes_of_linear(light: np.ndarray) -> np.ndarray:
    v = np.clip(light, 0, 1)
    srgb = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)
    return np.round(srgb * 255).astype(np.uint8)


def read(path: Path, channels: int, default: float) -> np.ndarray:
    """A picture as floats 0..1, height x width x channels."""
    if not path.exists():
        return np.full((SIDE, SIDE, channels), default)
    picture = Image.open(path)
    if picture.mode.startswith("I"):
        values = np.asarray(picture, np.float64) / 65535
        return np.repeat(values[..., None], channels, 2)
    values = np.asarray(picture.convert("RGB" if channels == 3 else "L"), np.float64) / 255
    return values.reshape(*values.shape[:2], channels)


def shrink(values: np.ndarray, side: int) -> np.ndarray:
    """Box filter to a smaller power of two; keeps the tile seamless."""
    step = values.shape[0] // side
    if step <= 1:
        return values
    return values.reshape(side, step, side, step, -1).mean((1, 3))


def wide(values: np.ndarray, share: float) -> np.ndarray:
    """The part of a tiling picture that is wider than `share` of the tile."""
    side = values.shape[0]
    frequency = np.fft.fftfreq(side) * side
    distance2 = frequency[:, None] ** 2 + np.fft.rfftfreq(side)[None, :] ** 2 * side**2
    keep = np.exp(-distance2 * (share**2) * 2)
    spectrum = np.fft.rfft2(values, axes=(0, 1)) * keep[..., None]
    return np.fft.irfft2(spectrum, values.shape[:2], axes=(0, 1))


def evened(values: np.ndarray, even: float) -> np.ndarray:
    """Brings wide light and dark places closer to the mean, channel by channel."""
    if not even:
        return values
    blotches = np.maximum(wide(values, BLOTCH_TILE_SHARE), 1e-3)
    return values * (values.mean((0, 1)) / blotches) ** even


def treat_colour(light: np.ndarray, recipe: dict) -> np.ndarray:
    mean = light.reshape(-1, 3).mean(0)
    light = evened(light, recipe.get("even", 0))
    colourful = recipe.get("colourful", 1)
    contrast = recipe.get("contrast", 1)
    if contrast != 1 or colourful != 1:
        ratio = light / mean
        grey = (ratio @ LUMA)[..., None]
        light = mean * np.maximum(grey, 1e-4) ** contrast * (1 + (ratio / np.maximum(grey, 1e-4) - 1) * colourful)
    wanted = np.array(recipe.get("mean") or mean)
    # Clipping bright grains moves the mean a little: a few rounds bring it back.
    factor = wanted / light.reshape(-1, 3).mean(0)
    for _ in range(4):
        now = np.clip(light * factor, 0, 1).reshape(-1, 3).mean(0)
        factor *= wanted / now
    return np.clip(light * factor, 0, 1)


def treat_normal(normal: np.ndarray, factor: float, even: float) -> np.ndarray:
    """Normal x, y 0..1 with steeper or gentler slopes and no tilt of the whole tile."""
    n = normal * 2 - 1
    slope = n[..., :2] / np.maximum(n[..., 2:], 0.1)
    slope = (slope - wide(slope, BLOTCH_TILE_SHARE) * even) if even else slope
    slope = (slope - slope.mean((0, 1))) * factor
    return slope / np.sqrt(1 + (slope**2).sum(2, keepdims=True)) * 0.5 + 0.5


def save(grey_or_rgb: np.ndarray, path: Path, quality: int) -> None:
    Image.fromarray(grey_or_rgb).convert("RGB").save(path, quality=quality, method=6)


def pack(source: Path, out: Path | None, role: str, recipe: dict) -> tuple[dict, np.ndarray, dict]:
    here = source / recipe.get("folder", role)
    meta = json.loads((here / "meta.json").read_text("utf-8"))
    colour = treat_colour(linear(read(here / "albedo.png", 3, 0.5)), recipe)
    normal = treat_normal(
        read(here / "normal.png", 3, 0.5), recipe.get("relief", 1), recipe.get("even", 0))
    rough = read(here / "rough.png", 1, 0.9)
    pores = evened(read(here / "ao.png", 1, 1), recipe.get("even", 0))
    pores = np.clip(pores / recipe.get("open", 1), 0, 1)
    relief = [np.round(shrink(v, RELIEF_SIDE)[..., 0] * 255).astype(np.uint8) for v in
              (normal[..., :1], normal[..., 1:], pores)]
    if out:
        save(bytes_of_linear(shrink(colour, SIDE)), out / f"{role}.webp", COLOUR_QUALITY)
        save(bytes_of_linear(shrink(colour, SMALL_SIDE)), out / f"{role}-small.webp", SMALL_QUALITY)
        save(np.vstack(relief), out / f"{role}-r.webp", RELIEF_QUALITY)
    greys = [np.repeat(np.round(shrink(v, PREVIEW_SIDE) * 255).astype(np.uint8), 3, 2) for v in
             (normal[..., :1], normal[..., 1:], pores)]
    preview = np.hstack([bytes_of_linear(shrink(colour, PREVIEW_SIDE)), *greys])
    facts = {
        "name": role,
        "sizeM": recipe.get("sizeM", meta["sizeM"]),
        "mean": [round(float(v), 4) for v in colour.reshape(-1, 3).mean(0)],
        "rough": round(recipe.get("rough", float(rough.mean())), 2),
    }
    return facts, preview, meta


def credits(metas: list[tuple[str, dict]], recipe: str) -> str:
    lines = [
        "Scanned surfaces of the game: source, author, licence. Changed by us: size, tone, blotches,",
        f"strength of the relief (app/tools/surfaces/{recipe}).",
        "",
    ]
    for role, meta in metas:
        line = f"{role}: {meta['source']} by {meta['author']}, {meta['licence']}, {meta['page']}"
        if "changed" in meta:
            line += f"; changed: {meta['changed']}"
        lines.append(line)
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument("--town")
    options, args = parser.parse_known_args()
    town = options.town
    if town is not None and (not town or Path(town).name != town or town == ".."):
        parser.error("expected a town id")
    recipe = f"{town}.json" if town else "recipe.json"
    recipes: dict[str, dict] = json.loads((HERE / recipe).read_text("utf-8"))
    source = Path(args.pop(0))
    default = OUT / town if town else OUT
    out = Path(args.pop(0)) if args and args[0] not in recipes else default
    out.mkdir(parents=True, exist_ok=True)
    if unknown := [role for role in args if role not in recipes]:
        sys.exit(f"not in {recipe}: {', '.join(unknown)}")
    with ThreadPoolExecutor(6) as pool:
        packed = list(pool.map(
            lambda item: pack(source, out if not args or item[0] in args else None, *item), recipes.items()))
    save(np.vstack([preview for _, preview, _ in packed]), out / "previews.webp", PREVIEW_QUALITY)
    manifest = {
        "previewSide": PREVIEW_SIDE,
        "smallSide": SMALL_SIDE,
        "surfaces": [facts for facts, _, _ in packed],
    }
    (out / "surfaces.json").write_text(json.dumps(manifest, indent=1) + "\n", "utf-8", newline="\n")
    (out / "CREDITS.txt").write_text(
        credits([(facts["name"], meta) for facts, _, meta in packed], recipe), "utf-8", newline="\n")
    print(f"{len(packed)} surfaces, {sum(p.stat().st_size for p in out.iterdir()) // 1024} kB")


if __name__ == "__main__":
    main()
