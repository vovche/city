"""The light of the game (`render/light`) for the pictures that judge the trees: same sky, same
ambient light, same leaf formula, same tone curve."""

import numpy as np

DAY = dict(
    sun=(6.7, 6.3, 5.63), zenith=(0.4, 0.78, 1.5), horizon=(1.7, 1.88, 2.05), halo=(1.5, 1.25, 0.85),
    exposure=0.32,
)
HORIZON_POWER = 2.38
GROUND, GROUND_IN_SUN = np.array([0.17, 0.19, 0.12]), 0.75


def sky_colour(d, sun_dir, hour=DAY):
    band = (1 - np.maximum(d[..., 1], 0)) ** HORIZON_POWER
    near = np.maximum(d @ sun_dir, 0)
    glow = (0.35 * near**6 + 0.65 * near**48) * (0.35 + 0.65 * band)
    z, h, g = (np.array(hour[k]) for k in ('zenith', 'horizon', 'halo'))
    return (z * (1 - band)[..., None] + h * band[..., None] + g * glow[..., None]) * hour['exposure']


class Light:
    def __init__(self, sun_dir, hour=DAY):
        self.dir = np.asarray(sun_dir, float) / np.linalg.norm(sun_dir)
        self.sun = np.array(hour['sun']) * hour['exposure']
        n = 2048
        y = 1 - 2 * (np.arange(n) + 0.5) / n
        r, turn = np.sqrt(1 - y * y), np.arange(n) * 2.399963
        d = np.stack([r * np.cos(turn), y, r * np.sin(turn)], 1)
        sky = sky_colour(d, self.dir, hour)
        up = d[:, 1] > 0
        from_sky = (sky[up] * d[up, 1:2]).sum(0) * 4 / n
        ground = GROUND * (from_sky + GROUND_IN_SUN * self.sun * max(self.dir[1], 0))
        sky[~up] = ground
        self.rays, self.field = d, sky

    def ambient(self, normals):
        """Light of sky and ground on surfaces of these directions, over pi. A table of 512."""
        if not hasattr(self, 'table'):
            k = 512
            y = 1 - 2 * (np.arange(k) + 0.5) / k
            r, turn = np.sqrt(1 - y * y), np.arange(k) * 2.399963
            self.dirs = np.stack([r * np.cos(turn), y, r * np.sin(turn)], 1)
            facing = np.maximum(self.dirs @ self.rays.T, 0)
            self.table = facing @ self.field * 4 / len(self.rays)
        flat = normals.reshape(-1, 3)
        out = np.empty_like(flat)
        for i in range(0, len(flat), 60000):
            out[i:i + 60000] = self.table[(flat[i:i + 60000] @ self.dirs.T).argmax(1)]
        return out.reshape(normals.shape)

    def leaf(self, albedo, n, view, open_, through, sunny, inner):
        """`litCrown` of render/forest/leaf-light.ts under an open sky. `view`: from the eye to the
        leaf; `inner`: 1 where a shadow map reaches, 0 where the crown shades its inside by itself."""
        some = lambda v: v[..., None]
        light = self.ambient(n) * some(open_) + self.sun * np.array([1.15, 1.2, 0.6]) * some(0.3 * through * open_)
        side = n @ self.dir
        lit = np.clip((side + 0.25) / 1.25, 0, 1) * (inner + (1 - inner) * smooth(0.05, 0.6, open_))
        against = np.maximum(view @ self.dir, 0)
        glow = through * (0.25 * np.maximum(-side, 0) + 0.7 * against**3) * open_
        return albedo * (light + self.sun * some(sunny) * (some(lit) + some(glow) * np.array([1.25, 1.2, 0.45])))

    def bark(self, albedo, n, open_, height, sunny):
        """The matte part of `litSurface` with the shade of tree-shaders.ts."""
        shade = (0.25 + 0.75 * open_) * (0.55 + 0.45 * smooth(0, 0.5, height))
        return albedo * (self.ambient(n) * shade[..., None] + self.sun * (np.maximum(n @ self.dir, 0) * sunny)[..., None])


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def display(light):
    x = 0.18 * (np.maximum(light, 0) / 0.18) ** 1.08
    press = lambda v: np.where(v > 0.45, 0.45 + 0.55 * (1 - np.exp(-(v - 0.45) / 0.55)), v)
    top = x.max(-1, keepdims=True)
    c = 0.7 * press(x) + 0.3 * x * (press(top) / np.maximum(top, 1e-4))
    return np.where(c > 0.0031308, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055, 12.92 * c)
