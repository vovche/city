"""What colours a vertex: a palette slot, a second slot mixed into it, and how light it is.

The numbers are REGION in src/render/avatars/crowd-format.ts.
"""

from functools import cache

import numpy as np
from PIL import Image

SKIN, SHIRT, PANTS, SHOES, HAIR, ACCENT, PROP, TRIM, OUTER, IRIS, LIPS, EXTRA = range(12)
WHITE, DARK, METAL, LEAF, PAPER, STRAW = range(12, 18)

# material -> slot, second slot, share of the second one, light
FLAT = {
    "skin_body": (SKIN, SKIN, 0, 0.97),
    "top_a": (SHIRT, SHIRT, 0, 1),
    "top_b": (SHIRT, PAPER, 0.55, 1),
    "outer_a": (OUTER, OUTER, 0, 1),
    "outer_b": (OUTER, DARK, 0.35, 1),
    "bottom_a": (PANTS, PANTS, 0, 1),
    "bottom_b": (PANTS, DARK, 0.3, 1),
    "base_a": (PANTS, PANTS, 0, 0.9),
    "shoes_a": (SHOES, SHOES, 0, 1),
    "shoes_b": (SHOES, PAPER, 0.6, 1),
    "shoes_sole": (PAPER, PAPER, 0, 0.95),
    "shoes_lace": (PAPER, PAPER, 0, 1),
    "hair": (HAIR, HAIR, 0, 1),
    "hair_tie": (ACCENT, ACCENT, 0, 1),
    "hat_a": (ACCENT, ACCENT, 0, 1),
    "hat_b": (ACCENT, DARK, 0.25, 1),
    "hat_c": (PAPER, PAPER, 0, 1),
    "glasses_frame": (DARK, DARK, 0, 1),
    "glasses_temple": (DARK, DARK, 0, 1),
    "back_a": (PROP, PROP, 0, 1),
    "back_b": (TRIM, TRIM, 0, 1),
    "back_c": (STRAW, STRAW, 0, 1),
    "neck_a": (EXTRA, EXTRA, 0, 1),
    "neck_b": (EXTRA, PAPER, 0.7, 1),
}
DARK_SOLE = {"boots", "shoes"}
# Radius in the eye texture: pupil, iris.
PUPIL_UV, IRIS_UV = 0.095, 0.245


@cache
def mask(repo, name):
    return np.asarray(Image.open(f"{repo}/textures/{name}.png").convert("L"), float) / 255


def at(repo, name, uv):
    image = mask(repo, name)
    h, w = image.shape
    x = np.clip((uv[:, 0] % 1) * w, 0, w - 1).astype(int)
    y = np.clip(uv[:, 1] * h, 0, h - 1).astype(int)
    return image[y, x]


def head(repo, uv, face):
    """Skin with the strongest of lips, brows, the shade of hair on the scalp and a beard."""
    layers = [(LIPS, at(repo, "lips", uv) * 0.75), (HAIR, at(repo, f"brow_{face.get('brows', 'natural')}", uv))]
    if not face.get("bald"):
        layers.append((HAIR, np.minimum(1, at(repo, "scalp", uv) * 1.6)))
    if face.get("beard"):
        layers.append((HAIR, at(repo, face["beard"], uv) * face.get("beardAmount", 0.6)))
    amount = np.stack([a for _, a in layers])
    best = amount.argmax(0)
    tint = np.array([slot for slot, _ in layers])[best]
    share = np.take_along_axis(amount, best[None], 0)[0]
    line = at(repo, "eyeliner", uv) * 0.45
    tint = np.where(line > share, DARK, tint)
    return np.full(len(uv), SKIN), tint, np.maximum(share, line)


def paint(mesh, repo, wear, face):
    n, material, uv = len(mesh["v"]), mesh["material"], mesh["uv"]
    if material == "skin_head":
        region, tint, share = head(repo, uv, face)
        return dict(region=region, tint=tint, mix=share, shade=np.ones(n))
    if material == "eye":
        r = np.linalg.norm(uv - 0.5, axis=1)
        region = np.where(r < PUPIL_UV, DARK, np.where(r < IRIS_UV, IRIS, WHITE))
        return dict(region=region, tint=region, mix=np.zeros(n), shade=np.ones(n))
    slot, second, share, shade = FLAT[material.removesuffix("_metal")]
    if material == "shoes_sole" and wear.get("shoes") in DARK_SOLE:
        slot = second = DARK
    return dict(
        region=np.full(n, slot), tint=np.full(n, second), mix=np.full(n, share), shade=np.full(n, shade)
    )
