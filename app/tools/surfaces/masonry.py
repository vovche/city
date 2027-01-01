# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==13.0.0"]
# ///
"""Draws three surfaces nobody scanned for us and adds them to the packed set: the rubble limestone of
old fortress walls, roofs of split wooden shingles and streets of squared setts. Made by formula, so there is no licence to keep.

usage: uv run app/tools/surfaces/masonry.py <empty work dir> [out dir]

Every other surface keeps its files; the pictures shared by all (previews.webp, surfaces.json,
CREDITS.txt) get a row for each of the three at their end, or have it replaced."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import pack

SIDE = pack.SIDE
RECIPES = {
    "stone_rubble": {"mean": [0.36, 0.325, 0.26], "even": 0.35},
    "wood_shingle": {"mean": [0.17, 0.152, 0.132], "even": 0.3},
    "stone_setts": {"mean": [0.20, 0.205, 0.215], "even": 0.35},
}
SIZE_M = {"stone_rubble": 2.6, "wood_shingle": 1.6, "stone_setts": 2.0}


def noise(rng: np.random.Generator, wide: float, tall: float | None = None) -> np.ndarray:
    """Tiling noise, mean 0 and deviation 1; `wide`, `tall`: size of its spots as a share of the tile."""
    f = np.fft.fftfreq(SIDE) * SIDE
    fall = np.exp(-((f[None, :] * wide) ** 2 + (f[:, None] * (tall or wide)) ** 2) * 2)
    out = np.fft.ifft2(np.fft.fft2(rng.standard_normal((SIDE, SIDE))) * fall).real
    return (out - out.mean()) / out.std()


def cuts(rng: np.random.Generator, count: int, spread: float) -> np.ndarray:
    """Borders 0..1 of `count` pieces of unequal size."""
    size = rng.uniform(1 - spread, 1 + spread, count)
    return np.concatenate(([0.0], np.cumsum(size) / size.sum()))


def pieces(rng, u, v, rows, per_row, spread_rows, spread, split=0.0):
    """For each pixel: number of its piece, distance to the border in tiles, place inside 0..1."""
    number, border = np.zeros(u.shape, int), np.zeros(u.shape)
    inside = np.zeros((*u.shape, 2))
    level = cuts(rng, rows, spread_rows)
    row = np.clip(np.searchsorted(level, v % 1, side="right") - 1, 0, rows - 1)
    serial = 0
    for r in range(rows):
        mask = row == r
        edges = cuts(rng, int(rng.integers(per_row[0], per_row[1] + 1)), spread)
        along = (u[mask] + rng.random()) % 1
        k = np.clip(np.searchsorted(edges, along, side="right") - 1, 0, len(edges) - 2)
        low, high = np.full(k.shape, level[r]), np.full(k.shape, level[r + 1])
        # Some stones lie two flat ones high.
        double = (rng.random(len(edges)) < split)[k]
        middle = (level[r] + (level[r + 1] - level[r]) * rng.uniform(0.35, 0.65, len(edges)))[k]
        upper = double & (v[mask] % 1 > middle)
        low, high = np.where(upper, middle, low), np.where(double & ~upper, middle, high)
        at = v[mask] % 1
        border[mask] = np.minimum.reduce([along - edges[k], edges[k + 1] - along, at - low, high - at])
        inside[mask] = np.column_stack(((along - edges[k]) / (edges[k + 1] - edges[k]), (at - low) / (high - low)))
        number[mask] = serial + 2 * k + upper
        serial += 2 * len(edges)
    return number, border, inside


def ramp(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def stone_rubble(rng):
    """Flat limestone in uneven courses; the joints are washed out and lie in the shade."""
    v, u = np.mgrid[0:SIDE, 0:SIDE] / SIDE
    u = u + noise(rng, 0.05) * 0.0045 + noise(rng, 0.012) * 0.0018
    v = v + noise(rng, 0.09, 0.05) * 0.006 + noise(rng, 0.014) * 0.0018
    number, border, _ = pieces(rng, u, v, 21, (7, 12), 0.5, 0.6, split=0.22)
    most = number.max() + 1
    joint = 0.0020 + 0.0014 * (noise(rng, 0.03) * 0.5 + 0.5).clip(0, 2)
    stone = ramp((border - joint * 0.4) / 0.0042)
    grain = noise(rng, 0.004) * 0.5 + noise(rng, 0.03, 0.006) * 0.7 + noise(rng, 0.0018) * 0.3
    out = rng.uniform(0.55, 1.0, most)[number]
    height = stone * (0.010 * out + 0.0012 * grain) + noise(rng, 0.02) * 0.0006
    tone = rng.normal(1.0, 0.17, most).clip(0.6, 1.45)[number]
    warm = rng.normal(0.02, 0.038, most)[number] + 0.02 * noise(rng, 0.12)
    light = tone * (1 + 0.075 * grain) * (1 + 0.05 * noise(rng, 0.1))
    mortar = 0.42 * (1 + 0.10 * noise(rng, 0.004))
    light = mortar * (1 - stone) + light * stone
    ochre = (noise(rng, 0.045) - 1.5).clip(0, 1) * 0.16
    colour = light[..., None] * np.stack([1 + warm + ochre, np.ones_like(warm), 1 - warm * 1.5 - ochre], -1)
    return colour * 0.36, height * SIZE_M["stone_rubble"], 0.62 + 0.38 * stone, 0.93


def wood_shingle(rng):
    """Split shingles in rows of 16 cm: each stands on the row below and leaves a shadow under its foot."""
    v, u = np.mgrid[0:SIDE, 0:SIDE] / SIDE
    u = u + noise(rng, 0.05, 0.2) * 0.0012
    rows = 10
    foot = noise(rng, 0.02, 0.4) * 0.004
    number, border, inside = pieces(rng, u, v + foot, rows, (13, 17), 0.05, 0.35)
    most = number.max() + 1
    gap = ramp(np.minimum(inside[..., 0], 1 - inside[..., 0]) / 0.07)
    down = inside[..., 1]                     # 0 at the top of what is seen, 1 at the foot
    grain = noise(rng, 0.0022, 0.05)
    height = (0.35 + 0.65 * down) * 0.013 * gap * rng.uniform(0.8, 1.2, most)[number] + 0.0009 * grain
    shade = 1 - 0.55 * np.exp(-down * rows * 0.55)
    tone = rng.normal(1.0, 0.16, most).clip(0.6, 1.45)[number]
    light = tone * shade * (1 + 0.09 * grain) * (0.45 + 0.55 * gap) * (1 + 0.08 * noise(rng, 0.13))
    warm = rng.normal(0.0, 0.04, most)[number]
    colour = light[..., None] * np.stack([1 + warm, np.ones_like(warm), 1 - warm], -1)
    return colour * 0.17, height, 0.55 + 0.45 * shade * gap, 0.9


def stone_setts(rng):
    """Squared setts of 18 by 22 cm in courses, grass in the joints. Floors are laid by the place in the
    world, so the courses are turned here: across a way that runs two metres west to one south, as the
    climb to the Old Castle of Kamianets does. That turn is the one that still tiles on a square."""
    v, u = np.mgrid[0:SIDE, 0:SIDE] / SIDE
    u = u + noise(rng, 0.05) * 0.0022 + noise(rng, 0.014) * 0.0011
    v = v + noise(rng, 0.05) * 0.0022 + noise(rng, 0.014) * 0.0011
    root, deep, wide = 5 ** 0.5, 5, 4
    way, across = (v - 2 * u) / root * root * deep, (u + 2 * v) / root * root * wide
    course = np.floor(way).astype(int)
    shift = np.array([0.0, 0.46, 0.13, 0.62, 0.31])[course % 5]
    k = np.floor(across + shift).astype(int)
    middle_way, middle_across = (course + 0.5) / deep / root, (k + 0.5 - shift) / wide / root
    x, y = (middle_across - 2 * middle_way) / root % 1, (middle_way + 2 * middle_across) / root % 1
    place = np.round(x * 8192).astype(int) % 8192 * 8192 + np.round(y * 8192).astype(int) % 8192
    number = np.unique(place, return_inverse=True)[1].reshape(u.shape)
    most = number.max() + 1
    # Distance to the edge in metres, round at the corners.
    side = lambda t, size: (0.5 - np.abs(t % 1 - 0.5)) * size
    a, b = side(way, 0.179), side(across + shift, 0.224)
    border = 0.03 - np.hypot((0.03 - a).clip(0), (0.03 - b).clip(0))
    joint = 0.008 + 0.0022 * noise(rng, 0.03)
    stone = ramp((border - joint * 0.6) / 0.012)
    grain = noise(rng, 0.004) * 0.6 + noise(rng, 0.0018) * 0.4
    tone = rng.normal(1.0, 0.15, most).clip(0.62, 1.4)[number]
    warm = rng.normal(0.0, 0.035, most)[number]
    height = stone * (0.010 * rng.uniform(0.7, 1.0, most)[number] + 0.0008 * grain)
    light = tone * (1 + 0.08 * grain) * (1 + 0.06 * noise(rng, 0.12))
    grass = ramp(noise(rng, 0.09) * 0.8 + 0.5)[..., None]
    earth = np.array([0.42, 0.40, 0.36]) * (1 - grass) + np.array([0.42, 0.56, 0.22]) * grass
    colour = light[..., None] * np.stack([1 + warm, np.ones_like(warm), 1.04 - warm], -1)
    colour = colour * stone[..., None] + earth * (1 + 0.15 * grain[..., None]) * (1 - stone[..., None])
    return colour * 0.205, height, 0.55 + 0.45 * stone, 0.86


def write(folder: Path, name: str, drawn) -> None:
    colour, height, pores, rough = drawn
    folder.mkdir(parents=True, exist_ok=True)
    pixel = SIZE_M[name] / SIDE
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * pixel)
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * pixel)
    normal = np.stack([-dx, dy, np.ones_like(dx)], -1)       # OpenGL: green looks up the picture
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    grey = lambda v: np.round(np.clip(v, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(pack.bytes_of_linear(colour)).save(folder / "albedo.png")
    Image.fromarray(grey(normal * 0.5 + 0.5)).save(folder / "normal.png")
    Image.fromarray(grey(pores)).save(folder / "ao.png")
    Image.fromarray(grey(np.full((SIDE, SIDE), rough))).save(folder / "rough.png")
    (folder / "meta.json").write_text(json.dumps({"sizeM": SIZE_M[name]}), "utf-8")


DRAWN = {"stone_rubble": stone_rubble, "wood_shingle": wood_shingle, "stone_setts": stone_setts}


def main() -> None:
    work = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else pack.OUT
    manifest = json.loads((out / "surfaces.json").read_text("utf-8"))
    kept = [k for k, facts in enumerate(manifest["surfaces"]) if facts["name"] not in RECIPES]
    sheet = np.asarray(Image.open(out / "previews.webp").convert("RGB"))
    tile = pack.PREVIEW_SIDE
    rows, facts = [sheet[k * tile:(k + 1) * tile] for k in kept], [manifest["surfaces"][k] for k in kept]
    for seed, (name, draw) in enumerate(DRAWN.items()):
        write(work / name, name, draw(np.random.default_rng(676 + seed)))
        fact, preview, _ = pack.pack(work, out, name, RECIPES[name])
        rows.append(preview)
        facts.append(fact)
    pack.save(np.vstack(rows), out / "previews.webp", 92)
    manifest["surfaces"] = facts
    (out / "surfaces.json").write_text(json.dumps(manifest, indent=1) + "\n", "utf-8", newline="\n")
    lines = (out / "CREDITS.txt").read_text("utf-8").splitlines()
    lines = [line for line in lines if line.split(":")[0] not in RECIPES]
    lines += [f"{name}: drawn by formula for this game (app/tools/surfaces/masonry.py), licence of the game" for name in RECIPES]
    (out / "CREDITS.txt").write_text("\n".join(lines) + "\n", "utf-8", newline="\n")


if __name__ == "__main__":
    main()
