"""Analytic relief maps for the facade atlases (OKH-W3-B1).

The atlas generators know where every window, joint, sill and trim band is, because they draw
them. They draw the same layout a second time into a height layer, and this module turns that
layer into the `-nha` companion of the atlas: RGBA8 = (normal.x, normal.y, height, AO). Nothing
is read back from the colour picture, so the maps cannot drift from the layout.

    height  0..1, 1 = most outward. Wall face 0.60, trim 0.72, sill 0.80, joints 0.50,
            window frame bars 0.45, glass 0.15. `GLASS_HEIGHT_MAX` splits openings from the rest.
    normal  tangent space of the atlas image: x to the right, y UP the wall (image rows go down).
    AO      multi-scale cavity occlusion of the height layer, 0.25..1.

The client reads `height < GLASS_HEIGHT_MAX` as "glass" (window-plugin.ts, same constant).
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

H_WALL = 0.60
H_JOINT = 0.50
H_PLINTH = 0.70
H_TRIM = 0.72
H_SILL = 0.80
H_PROUD = 0.76
H_FRAME = 0.45
H_GLASS = 0.15
GLASS_HEIGHT_MAX = 0.35

AO_FLOOR = 0.25
NHA_SUFFIX = '-nha.webp'


def nha_path(atlas_path):
    """`<dir>/<stem>-nha.webp` next to an atlas image."""
    path = Path(atlas_path)
    return path.with_name(path.stem + NHA_SUFFIX)


class LayerDraw:
    """ImageDraw over a colour image that mirrors every shape into a float height layer.

    `h=None` draws colour only (grain, highlights); otherwise the same shape is drawn into the
    height layer with that value, so layout code states each feature once.
    """

    def __init__(self, image, base=H_WALL):
        self.image = image
        self.color = ImageDraw.Draw(image)
        self.height = Image.new('F', image.size, base)
        self._h = ImageDraw.Draw(self.height)

    def rectangle(self, box, fill=None, outline=None, width=1, h=None):
        self.color.rectangle(box, fill=fill, outline=outline, width=width)
        if h is not None:
            self._h.rectangle(box, fill=h, outline=h if outline is not None else None, width=width)

    def line(self, xy, fill=None, width=1, h=None):
        self.color.line(xy, fill=fill, width=width)
        if h is not None:
            self._h.line(xy, fill=h, width=width)

    def point(self, xy, fill=None):
        self.color.point(xy, fill=fill)

    def set_base(self, height):
        """Replaces the height layer (float HxW array), e.g. a wall face with micro detail."""
        self.height = Image.fromarray(np.asarray(height, np.float32), 'F')
        self._h = ImageDraw.Draw(self.height)

    def heights(self):
        return np.asarray(self.height, dtype=np.float32)


def _box_blur(a, radius, axis):
    if radius <= 0:
        return a
    pad = [(0, 0)] * a.ndim
    pad[axis] = (radius + 1, radius)
    cum = np.cumsum(np.pad(a, pad, mode='edge').astype(np.float64), axis=axis)
    n = a.shape[axis]
    hi = np.take(cum, np.arange(2 * radius + 1, 2 * radius + 1 + n), axis=axis)
    lo = np.take(cum, np.arange(n), axis=axis)
    return ((hi - lo) / (2 * radius + 1)).astype(np.float32)


def blur(a, sigma):
    """Three box passes per axis: a gaussian of std `sigma` (px) within a few percent, O(n)."""
    if sigma <= 0:
        return a
    radius = max(1, int(round((np.sqrt(4 * sigma * sigma + 1) - 1) / 2)))
    for axis in (0, 1):
        for _ in range(3):
            a = _box_blur(a, radius, axis)
    return a


def relief(height, radii=(1.0, 3.0, 8.0), gains=(1.6, 1.2, 0.9), strength=3.0):
    """RGBA8 (n.x, n.y, height, AO) for a float height layer in 0..1 (HxW)."""
    h = np.clip(height.astype(np.float32), 0.0, 1.0)
    ao = np.ones_like(h)
    for sigma, gain in zip(radii, gains):
        ao -= gain * np.maximum(blur(h, sigma) - h, 0.0)
    ao = np.clip(ao, AO_FLOOR, 1.0)
    smooth = blur(h, 0.8)
    d_row, d_col = np.gradient(smooth)          # rows go down
    nx = -d_col * strength
    ny = d_row * strength                       # = -d/d(up)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + 1.0)
    out = np.empty(h.shape + (4,), np.uint8)
    out[..., 0] = np.round((nx * inv * 0.5 + 0.5) * 255.0)
    out[..., 1] = np.round((ny * inv * 0.5 + 0.5) * 255.0)
    out[..., 2] = np.round(h * 255.0)
    out[..., 3] = np.round(ao * 255.0)
    return out


def opening_mask(nha):
    """Boolean mask of glass openings in an nha array: the rule the client applies."""
    return nha[..., 2].astype(np.float32) / 255.0 < GLASS_HEIGHT_MAX


def mask_iou(a, b):
    union = np.logical_or(a, b).sum()
    return 1.0 if union == 0 else float(np.logical_and(a, b).sum()) / float(union)


def colour_mask(rgb, colours):
    """Pixels of `rgb` (HxWx3 uint8) equal to one of `colours`; the base-colour view of the glass."""
    mask = np.zeros(rgb.shape[:2], bool)
    for colour in colours:
        mask |= np.all(rgb == np.array(colour, np.uint8), axis=-1)
    return mask


def write_nha(path, nha):
    """Lossless WebP: the three data channels and AO must come back bit-exact."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(nha, 'RGBA').save(path, 'WEBP', lossless=True, exact=True, quality=100, method=6)


def read_nha(path):
    return np.asarray(Image.open(path).convert('RGBA'))
