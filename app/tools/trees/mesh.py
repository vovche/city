"""The vertex list of one level: what the file holds, as arrays of floats, and tubes for the wood."""

import numpy as np

from records import PER_METRE, RADIUS, RING, TUBE, byte
from skeleton import UP, unit

BARKS = ('rough', 'pine', 'birch', 'birch_old', 'whitewash')
BARK_METRES = (1.6, 1.8, 1.4, 1.2, 1.6)
UV_LIMIT = 15.9  # u, v of bark are stored in 1/4096 of a repeat in 16 bits
FIELDS = {
    'place': 3, 'sway': 1, 'phase': 1, 'normal': 3, 'open': 1, 'uv': 2, 'layer': 1, 'kind': 1,
    'tint': 1, 'through': 1,
}


class Mesh:
    def __init__(self):
        self.parts = {name: [] for name in FIELDS}
        self.faces = []
        self.count = 0
        self.tubes, self.rings, self.cards = [], [], []  # the compact form, see records.py

    def add(self, faces, **fields):
        n = len(fields['place'])
        for name, wide in FIELDS.items():
            value = np.asarray(fields.get(name, 0.0), float)
            shape = (n, wide) if wide > 1 else (n,)
            self.parts[name].append(np.broadcast_to(value, shape))
        self.faces.append(np.asarray(faces, int).reshape(-1, 3) + self.count)
        self.count += n

    def finish(self):
        out = {name: np.concatenate(parts) for name, parts in self.parts.items()}
        out['faces'] = np.concatenate(self.faces)
        out['records'] = [np.concatenate(r) for r in (self.tubes, self.rings, self.cards)]
        return out


def chains(wood, least):
    """Splits the wood into runs that follow the thickest child; only nodes thicker than `least`."""
    n = len(wood.P)
    heir = np.full(n, -1)
    for i in range(n):
        p = wood.up[i]
        if p >= 0 and (heir[p] < 0 or wood.r[i] > wood.r[heir[p]]):
            heir[p] = i
    out = []
    for i in range(n):
        p = wood.up[i]
        if wood.r[i] < least or (p >= 0 and heir[p] == i):
            continue
        run = [p] if p >= 0 else []
        k = i
        while k >= 0 and wood.r[k] >= least * 0.6:
            run.append(k)
            k = heir[k]
        if len(run) > 1:
            out.append((run, p >= 0))
    return out


def thin_out(points, radii, tolerance):
    """Which points of a run are needed to keep it within `tolerance` of its radius."""
    keep = {0, len(points) - 1}
    todo = [(0, len(points) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        t = np.linspace(0, 1, b - a + 1)[1:-1, None]
        line = points[a] + (points[b] - points[a]) * t
        off = np.linalg.norm(points[a + 1:b] - line, axis=1)
        k = int(off.argmax())
        if off[k] > tolerance * (0.02 + radii[a + 1 + k]):
            todo += [(a, a + 1 + k), (a + 1 + k, b)]
            keep.add(a + 1 + k)
    return sorted(keep)


def tube(mesh, points, radii, sides, bark, sway, phase, open_, tint, flare=0.0, seed=0.0, start=0.0):
    """A round limb with a frame that never twists; `flare`: roots swelling at the foot."""
    head = np.zeros(1, TUBE)
    head['rings'], head['sides'], head['bark'] = len(points), sides, bark
    head['tint'], head['phase'], head['flare'] = byte(tint), byte(phase), byte(flare / 2)
    head['seed'], head['start'] = byte(seed % 1), byte(start)
    rings = np.zeros(len(points), RING)
    rings['place'], rings['radius'] = np.round(points * PER_METRE), np.round(radii * RADIUS)
    rings['sway'], rings['open'] = byte(sway), byte(open_)
    mesh.tubes.append(head)
    mesh.rings.append(rings)
    points, radii = rings['place'] / PER_METRE, rings['radius'] / RADIUS
    flare, seed, start = head['flare'][0] / 255 * 2, head['seed'][0] / 255 * 2 * np.pi, head['start'][0] / 255
    metres = BARK_METRES[bark]
    d = np.zeros_like(points)
    d[1:-1] = points[2:] - points[:-2]
    d[0], d[-1] = points[1] - points[0], points[-1] - points[-2]
    d = unit(d)
    x = unit(np.cross(d[0], [0.31, 0.12, 0.94]))
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    round_ = max(1, int(2 * np.pi * radii[0] / metres + 0.5))
    ring = np.arange(sides + 1) / sides * 2 * np.pi
    places, normals, uvs = [], [], []
    for i, p in enumerate(points):
        x = unit(x - d[i] * (x @ d[i]))
        z = np.cross(x, d[i])
        out = np.cos(ring)[:, None] * x + np.sin(ring)[:, None] * z
        r = np.full(sides + 1, radii[i])
        if flare:
            foot = np.exp(-max(p[1], 0) / 0.22) * flare
            r = r * (1 + foot * (0.55 + 0.45 * np.cos(ring * 4 + seed) + 0.2 * np.cos(ring * 3 + 2 * seed)))
        places.append(p + out * r[:, None])
        normals.append(out)
        uvs.append(np.stack([ring / (2 * np.pi) * round_, np.full(sides + 1, start + way[i] / metres)], 1))
    n = len(points)
    a = (np.arange(n - 1)[:, None] * (sides + 1) + np.arange(sides)[None]).ravel()
    b = a + sides + 1
    faces = np.stack([a, b, a + 1, a + 1, b, b + 1], 1).reshape(-1, 3)
    each = lambda v: np.repeat(np.broadcast_to(v, n), sides + 1)
    mesh.add(
        faces, place=np.concatenate(places), normal=np.concatenate(normals),
        uv=np.minimum(np.concatenate(uvs), UV_LIMIT), sway=each(sway), phase=phase, open=each(open_),
        layer=bark, kind=0, tint=tint,
    )


def wood_mesh(mesh, wood, look, open_at, least, sides, tolerance, sway_at, phase_of, foot=0.0):
    """All limbs thicker than `least`. `sides(radius)`: corners of a limb."""
    for run, joined in chains(wood, least):
        points, radii = wood.P[run].copy(), wood.r[run].copy()
        if joined:
            radii[0] = min(radii[0], radii[1] * 1.25)  # a branch, not the trunk, leaves the trunk
        trunk = not joined
        painted = trunk and look.get('whitewash', 0) > 0
        keep = thin_out(points, radii, tolerance)
        if trunk and look.get('flare', 0) and least < 0.05:
            keep = sorted(set(keep) | set(range(min(3, len(run)))))
        points, radii = points[keep], radii[keep]
        if trunk and foot:
            extra = [y for y in ((0.0, 0.12, 0.35) if least < 0.05 else (0.0,)) if y < points[1][1] * 0.8]
            head = points[0], points[1], radii[0], radii[1]
            rows = [(head[0] + (head[1] - head[0]) * y / head[1][1], head[2]) for y in extra]
            points = np.concatenate([[head[0] - UP * foot], [r[0] for r in rows], points[1:]])
            radii = np.concatenate([[radii[0]], [r[1] for r in rows], radii[1:]])
        n = sides(radii[1 if len(radii) > 1 else 0])
        phase, seed = phase_of(wood.limbs[run[-1]]), run[0] * 0.27
        cuts = [(points, radii, look['bark'], 0.0)]
        flare = look.get('flare', 0) if trunk else 0
        if painted:
            cuts = cut_at(points, radii, look['whitewash'], look['bark'])
        for pts, rad, bark, start in cuts:
            tube(
                mesh, pts, rad, n, bark, sway_at(pts, rad), phase, open_at(pts),
                look.get('bark_tint', 0.5), flare, seed, start,
            )


def cut_at(points, radii, height, bark):
    """The trunk in two pieces with a sharp edge: painted white below, bark above."""
    k = int(np.argmax(points[:, 1] > height))
    if k == 0:
        return [(points, radii, BARKS.index('whitewash'), 0.0)]
    t = (height - points[k - 1][1]) / (points[k][1] - points[k - 1][1])
    p, r = points[k - 1] + (points[k] - points[k - 1]) * t, radii[k - 1] + (radii[k] - radii[k - 1]) * t
    low = np.concatenate([points[:k], [p]]), np.concatenate([radii[:k], [r]])
    high = np.concatenate([[p], points[k:]]), np.concatenate([[r], radii[k:]])
    return [(*low, BARKS.index('whitewash'), 0.0), (*high, bark, 0.3)]
