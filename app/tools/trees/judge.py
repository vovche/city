"""Draws a level of a tree in numpy: z-buffer, alpha test on the shipped atlas, sun shadow.

Used to match the levels with each other and for the pictures beside photographs; it needs no GPU
and no browser. The triangles are drawn by raster.ts.
"""

import json
import os
import shutil
import subprocess

import numpy as np
from PIL import Image

from colour import halve, to_linear
from judge_light import Light, display, sky_colour, smooth as ramp
from skeleton import UP, unit

SUN = (0.55, 0.62, 0.56)
LAWN = np.array([0.05, 0.09, 0.02])
WALL = np.array([0.09, 0.075, 0.065])
LEAF_RELIEF = 0.7
SHADOW_MAP_REACH = (60.0, 95.0)  # m; both as in render/forest


def tint_of(t):
    """The tint byte as a factor on the albedo; the same line stands in `tree-format.ts`."""
    k = np.asarray(t)[..., None] * 2 - 1
    return 1 + k * np.array([0.55, 0.45, 0.35])


class Atlas:
    """Leaf layers and barks with their mips, colours linear."""

    def __init__(self, folder):
        self._raster = None
        self.leaves = self._mips([f'leaves-{i}.webp' for i in range(6)], folder)
        self.barks = self._mips([f'bark-{i}.webp' for i in range(5)], folder)
        self.relief = self._mips([f'leaves-{i}-n.webp' for i in range(6)], folder, colours=False)
        with open(os.path.join(folder, 'cells.json'), encoding='utf8') as file:
            self.cells = json.load(file)

    def raster_process(self):
        if not self._raster:
            here = os.path.dirname(os.path.abspath(__file__))
            self._raster = subprocess.Popen(
                [shutil.which('bun'), os.path.join(here, 'raster.ts')], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            )
            pipe = self._raster.stdin
            pipe.write(np.uint32(len(self.leaves)).tobytes())
            for level in self.leaves:
                pipe.write(np.uint32(level.shape[1]).tobytes())
                pipe.write((level[..., 3] * 255 + 0.5).astype(np.uint8).tobytes())
        return self._raster

    @staticmethod
    def _mips(names, folder, colours=True):
        full = []
        for name in names:
            rgba = np.asarray(Image.open(os.path.join(folder, name)).convert('RGBA'), np.float32) / 255
            full.append(np.concatenate([to_linear(rgba[..., :3]) if colours else rgba[..., :3], rgba[..., 3:]], 2))
        level, out = np.stack(full), []
        while level.shape[1] >= 8:
            out.append(level.astype(np.float32))
            level = np.stack([halve(p) for p in level])
        return out


def _look_up(mips, layer, u, v, lod):
    lod = np.clip(np.round(lod), 0, len(mips) - 1).astype(int)
    out = np.empty((len(u), 4), np.float32)
    for k in np.unique(lod):
        s = lod == k
        m = mips[k]
        size = m.shape[1]
        x, y = u[s] * size - 0.5, v[s] * size - 0.5
        x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
        fx, fy = (x - x0)[:, None], (y - y0)[:, None]
        at = lambda dx, dy: m[layer[s], (y0 + dy) % size, (x0 + dx) % size]
        out[s] = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    return out


def raster(mesh, screen, inverse_w, size, atlas):
    """Nearest visible point per pixel: number of the triangle and its three weights."""
    w, h = size
    faces, uv = mesh['faces'], mesh['uv']
    a, b, c = (screen[faces[:, k]] for k in range(3))
    area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    leaf = mesh['kind'] > 0.5
    e1, e2 = uv[faces[:, 1]] - uv[faces[:, 0]], uv[faces[:, 2]] - uv[faces[:, 0]]
    texels = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) * np.where(leaf[faces[:, 0]], 1024.0, 512.0) ** 2
    lod = 0.5 * np.log2(np.maximum(texels / np.maximum(np.abs(area), 1e-9), 1e-6))
    pipe = atlas.raster_process()
    for part in (
        np.array([w, h, len(uv), len(faces)], '<u4'),
        np.column_stack([screen[:, :2], np.broadcast_to(inverse_w, len(uv))]).astype('<f8'),
        np.column_stack([uv, np.where(leaf, mesh['layer'], -1)]).astype('<f4'),
        faces.astype('<u4'), lod.astype('<f4'),
    ):
        pipe.stdin.write(part.tobytes())
    pipe.stdin.flush()
    take = lambda kind, n: np.frombuffer(pipe.stdout.read(4 * n), kind)
    return take('<f4', w * h), take('<i4', w * h), take('<f4', 3 * w * h).reshape(-1, 3), lod


class SunMap:
    """Depth seen from the sun, 768 px over the whole tree."""

    def __init__(self, mesh, atlas, direction, pixels=768):
        d = unit(np.array(direction))
        self.x = unit(np.cross(UP, d))
        self.y = np.cross(d, self.x)
        self.d = d
        p = mesh['place']
        q = np.stack([p @ self.x, p @ self.y, p @ d], 1)
        self.low = q[:, :2].min(0) - 0.2
        self.scale = pixels / (np.ptp(q[:, :2], axis=0).max() + 0.4)
        self.pixels = pixels
        self.shift = q[:, 2].min() - 1
        screen = np.concatenate([(q[:, :2] - self.low) * self.scale, q[:, 2:]], 1)
        depth, hit, _, _ = raster(mesh, screen, q[:, 2] - self.shift, (pixels, pixels), atlas)
        self.depth = depth

    def lit(self, p, bias=0.14):
        u, v = (p @ self.x - self.low[0]) * self.scale, (p @ self.y - self.low[1]) * self.scale
        z = p @ self.d - self.shift + bias
        out = np.zeros(len(p))
        for dx, dy in ((-0.7, -0.4), (0.6, -0.7), (-0.5, 0.7), (0.8, 0.5)):
            x, y = np.floor(u + dx * 1.3).astype(int), np.floor(v + dy * 1.3).astype(int)
            inside = (x >= 0) & (y >= 0) & (x < self.pixels) & (y < self.pixels)
            d = np.full(len(p), -np.inf)
            d[inside] = self.depth[y[inside] * self.pixels + x[inside]]
            out += d <= z
        return out / 4


def camera(eye, target, fov_degrees, size):
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    f = unit(target - eye)
    r = unit(np.cross(f, UP))
    u = np.cross(r, f)
    k = size[1] / 2 / np.tan(np.radians(fov_degrees) / 2)
    return eye, f, r, u, k


def draw(mesh, atlas, eye, target, fov, size, behind='sky', sun=SUN, smooth=2, ground=True, sun_map=None,
         black=False):
    """A finished sRGB picture (h, w, 3) and the mask of the tree. `behind`: sky or wall.

    `black`: exposed linear light of the tree alone over black, for measuring."""
    W, H = size[0] * smooth, size[1] * smooth
    light = Light(sun)
    eye, f, r, u, k = camera(eye, target, fov, (W, H))
    v = mesh['place'] - eye
    z = np.maximum(v @ f, 0.05)
    screen = np.stack([W / 2 + v @ r / z * k, H / 2 - v @ u / z * k, z], 1)
    depth, hit, weights, lod = raster(mesh, screen, 1 / z, (W, H), atlas)
    sun_map = sun_map or SunMap(mesh, atlas, light.dir)
    gx, gy = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    rays = unit(f + r * ((gx - W / 2) / k)[..., None] - u * ((gy - H / 2) / k)[..., None]).reshape(-1, 3)
    if black:
        colour = np.zeros((W * H, 3))
    elif behind == 'wall':
        colour = np.tile(WALL * (light.ambient(np.array([[0, 0, 1.0]]))[0] * 0.7), (W * H, 1))
    else:
        colour = sky_colour(rays, light.dir)
    if ground:
        down = np.nonzero(rays[:, 1] < -1e-3)[0]
        p = eye + rays[down] * (-eye[1] / rays[down, 1])[:, None]
        near = np.hypot(p[:, 0], p[:, 2]) < 60
        down, p = down[near], p[near]
        lit = sun_map.lit(p) * light.dir[1]
        reach = mesh['place'][:, [0, 2]].std() * 2
        shade = 1 - 0.55 * np.exp(-((np.hypot(p[:, 0], p[:, 2]) / max(reach, 0.5)) ** 2))
        colour[down] = LAWN * (light.ambient(UP[None])[0] * shade[:, None] + light.sun * lit[:, None])
    got = np.nonzero(hit >= 0)[0]
    if len(got):
        F, B = mesh['faces'][hit[got]], weights[got][..., None]
        mix = lambda name: (mesh[name][F] * (B if mesh[name].ndim > 1 else B[..., 0])).sum(1)
        P, N, uv = mix('place'), unit(mix('normal')), mix('uv')
        kind = mesh['kind'][F[:, 0]] > 0.5
        layer = mesh['layer'][F[:, 0]].astype(int)
        albedo = np.empty((len(got), 3))
        for leafy, mips in ((True, atlas.leaves), (False, atlas.barks)):
            s = kind == leafy
            if s.any():
                albedo[s] = _look_up(mips, layer[s], uv[s, 0], uv[s, 1], lod[hit[got]][s])[:, :3]
        albedo = albedo * tint_of(mix('tint'))
        sunny, open_ = sun_map.lit(P + N * 0.05), mix('open')
        s = kind
        if s.any():
            bend = _look_up(atlas.relief, layer[s], uv[s, 0], uv[s, 1], lod[hit[got]][s])[:, :2] * 2 - 1
            T = unit(np.stack([N[s, 2] + 1e-4, 0 * N[s, 0], -N[s, 0]], 1))
            bent = unit(N[s] + (T * bend[:, :1] + np.cross(N[s], T) * bend[:, 1:]) * LEAF_RELIEF)
            view = P[s] - eye
            inner = 1 - ramp(*SHADOW_MAP_REACH, np.hypot(view[:, 0], view[:, 2]))
            colour[got[s]] = light.leaf(albedo[s], bent, unit(view), open_[s], mix('through')[s], sunny[s], inner)
        s = ~kind
        colour[got[s]] = light.bark(albedo[s], N[s], open_[s], np.maximum(P[s, 1], 0), sunny[s])
    image = (colour if black else display(colour)).reshape(H, W, 3)
    mask = (hit >= 0).reshape(H, W).astype(float)
    if smooth == 2:
        image, mask = halve(image), halve(mask)
    return image if black else np.clip(image, 0, 1), mask, sun_map


def save(image, path):
    Image.fromarray((image * 255 + 0.5).astype(np.uint8)).save(path, quality=92)
