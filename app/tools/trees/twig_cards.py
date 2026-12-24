"""Paints the twigs of every kind: real leaves on a real twig, six to twenty big ones or a spray of small ones.

Lengths in metres, angles in radians, 0 = up. Every painter returns (picture, metres wide, pivot).
`frame` = (metres wide, pivot) of the cell; without it the painter's own guess is used.
"""

import numpy as np

from canvas import Canvas

TWIG = {
    'green': (0.055, 0.060, 0.026),
    'brown': (0.060, 0.045, 0.032),
    'red': (0.055, 0.036, 0.030),
    'grey': (0.085, 0.075, 0.062),
    'straw': (0.100, 0.085, 0.040),
}
PINE_NEEDLE = (0.055, 0.0026)  # length and width in the picture, m
# leaf: length with stalk; nodes: leaves on one twig; wide: metres across the 256 px cell.
BROAD = {
    'linden': dict(wide=0.56, leaf=0.094, nodes=11, fan=1.05, twig='brown', side=4),
    'maple': dict(wide=0.60, leaf=0.160, nodes=6, fan=0.95, twig='brown', pairs=True, side=3),
    'oak': dict(wide=0.54, leaf=0.112, nodes=9, fan=0.95, twig='grey', tuft=True, side=4),
    'birch': dict(wide=0.48, leaf=0.060, nodes=14, fan=0.95, twig='red', side=5),
    'poplar': dict(wide=0.50, leaf=0.080, nodes=11, fan=0.85, twig='grey', side=4),
    'willow': dict(wide=0.52, leaf=0.110, nodes=14, fan=0.62, twig='straw', side=4),
    'fruit': dict(wide=0.46, leaf=0.072, nodes=11, fan=0.9, twig='brown', tuft=True, side=4),
    'lilac': dict(wide=0.44, leaf=0.086, nodes=8, fan=1.0, twig='grey', pairs=True, side=2),
}


def _curve(rng, length, bend, start=(0.0, 0.0), angle=0.0, steps=8):
    """A twig that bends evenly to one side. Returns points and directions."""
    points, angles = [np.array(start, float)], [angle]
    for _ in range(steps):
        a = angles[-1] + bend / steps + rng.normal(0, 0.03)
        points.append(points[-1] + np.array([np.sin(a), np.cos(a)]) * length / steps)
        angles.append(a)
    return np.array(points), np.array(angles)


def _at(points, angles, t):
    k = np.clip(t, 0, 1) * (len(points) - 1)
    i = min(int(k), len(points) - 2)
    return points[i] + (points[i + 1] - points[i]) * (k - i), angles[i]


def _put_leaf(canvas, rng, leaves, base, angle, length, light=1.0):
    """One leaf as it hangs in space: turned a little away, so shorter and narrower than it is."""
    turned, lifted = rng.uniform(0.62, 1.0), rng.uniform(0.75, 1.0)
    lean = rng.choice([-1, 1]) * np.sqrt(1 - turned**2) * 1.2
    side, up = np.array([np.cos(angle), -np.sin(angle)]), np.array([np.sin(angle), np.cos(angle)])
    tilt = side * lean + up * rng.choice([-1, 1]) * np.sqrt(1 - lifted**2) * 1.0
    size = length * lifted
    canvas.leaf(
        leaves[rng.integers(len(leaves))], base, angle, size, turned / lifted, tilt,
        light * rng.uniform(0.62, 1.38),
    )


def broad_twig(kind, leaves, rng, frame):
    p = BROAD[kind]
    wide, leaf = p['wide'], p['leaf']
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.03))))
    reach = wide * 0.95 - leaf * 0.95
    points, angles = _curve(rng, reach, rng.uniform(-0.35, 0.35))
    colour = TWIG[p['twig']]
    jobs = []
    twigs = [(points, angles, 0.30, 1.0, p['nodes'])]
    for k in range(p.get('side', 2)):
        t = 0.12 + 0.5 * (k + rng.uniform(0, 0.6)) / p.get('side', 2)
        base, a = _at(points, angles, t)
        side = 1 if k % 2 else -1
        length = reach * rng.uniform(0.42, 0.6) * (1 - 0.4 * t)
        twigs.append(
            (*_curve(rng, length, -side * 0.4, base, a + side * rng.uniform(0.7, 1.0), 5), 0.3, 0.7,
             max(2, round(p['nodes'] * 0.5)))
        )
    for pts, ang, first, thick, nodes in twigs:
        canvas.twig(pts, np.linspace(0.0052, 0.0022, len(pts)) * thick, colour)
        for i in range(nodes):
            t = i / max(nodes - 1, 1)
            t = first + (1 - first) * (t**0.55 if p.get('tuft') else t)
            base, a = _at(pts, ang, t)
            sides = (-1, 1) if p.get('pairs') and i < nodes - 1 else ((1 if i % 2 else -1),)
            for side in sides:
                turn = 0 if i == nodes - 1 else side * p['fan'] * rng.uniform(0.6, 1.25) * (1.15 - 0.45 * t)
                jobs.append((t + rng.normal(0, 0.18), base, a + turn, leaf * rng.uniform(0.74, 1.06)))
    for _, base, a, length in sorted(jobs, key=lambda j: j[0]):
        _put_leaf(canvas, rng, leaves, base, a, length)
    return canvas.finish(), canvas.wide, canvas.pivot


def strand(kind, leaves, rng, frame):
    """A long hanging twig in a cell of 128 x 512; the pivot is at its top."""
    birch = kind == 'birch'
    wide = 0.27 if birch else 0.31
    tall = wide * 4
    canvas = Canvas(128, 512, *(frame or (wide, (0.5, 0.985))))
    colour = TWIG[BROAD[kind]['twig']]
    leaf = 0.056 if birch else 0.112
    lines = [(0.0, 0.96), (rng.uniform(-0.05, -0.02), 0.7), (rng.uniform(0.02, 0.05), 0.55)]
    jobs = []
    for k, (offset, share) in enumerate(lines):
        length = (tall - leaf) * share
        steps = 14
        y = -np.linspace(0, 1, steps) * length
        x = offset * np.linspace(0, 1, steps) ** 0.6
        x = x + 0.012 * np.sin(np.linspace(0, rng.uniform(3, 6), steps) + rng.uniform(0, 6))
        pts = np.stack([x, y], 1)
        canvas.twig(pts, np.linspace(0.0036, 0.0014, steps), colour)
        nodes = int(length / (0.021 if birch else 0.026))
        for i in range(nodes):
            t = 0.04 + 0.96 * i / nodes
            j = min(int(t * (steps - 1)), steps - 2)
            base = pts[j] + (pts[j + 1] - pts[j]) * (t * (steps - 1) - j)
            side = 1 if i % 2 else -1
            turn = np.pi - side * rng.uniform(0.25, 0.95 if birch else 0.6)
            jobs.append((rng.uniform(), base, turn, leaf * rng.uniform(0.7, 1.08) * (1 - 0.25 * t)))
    for _, base, a, length in sorted(jobs, key=lambda j: j[0]):
        _put_leaf(canvas, rng, leaves, base, a, length)
    return canvas.finish(), canvas.wide, canvas.pivot


def chestnut_twig(leaves, rng, frame):
    """Horse chestnut: big hands of five to seven leaflets."""
    wide = 0.62
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.03))))
    points, angles = _curve(rng, wide * 0.42, rng.uniform(-0.3, 0.3))
    canvas.twig(points, np.linspace(0.009, 0.005, len(points)), TWIG['brown'])
    hands = [(0.45, -1.15), (0.55, 1.1), (0.85, -0.55), (0.92, 0.6), (1.0, rng.uniform(-0.15, 0.15))]
    for t, turn in hands:
        base, a = _at(points, angles, t)
        a += turn * rng.uniform(0.85, 1.15)
        stalk = 0.10 * rng.uniform(0.7, 1.1)
        middle = base + np.array([np.sin(a), np.cos(a)]) * stalk
        canvas.twig([base, middle], [0.0035, 0.0028], TWIG['green'])
        count = rng.choice([5, 6, 7])
        size = 0.175 * rng.uniform(0.85, 1.1)
        droop = rng.uniform(0.75, 1.0)
        for i in sorted(range(count), key=lambda i: -abs(i - (count - 1) / 2)):
            s = (i - (count - 1) / 2) / ((count - 1) / 2)
            _put_leaf(canvas, rng, leaves, middle, a + s * 1.75, size * (1 - 0.38 * abs(s)) * droop)
    return canvas.finish(), canvas.wide, canvas.pivot


def feather_twig(leaves, rng, frame, walnut):
    """Feathered leaves: black locust (many small round leaflets) and walnut (seven big ones)."""
    wide = 0.62 if walnut else 0.46
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.03))))
    points, angles = _curve(rng, wide * 0.42, rng.uniform(-0.3, 0.3))
    canvas.twig(points, np.linspace(0.008, 0.004, len(points)), TWIG['grey'])
    count = 5 if walnut else 6
    for k in range(count):
        base, a = _at(points, angles, 0.3 + 0.7 * k / (count - 1))
        side = 1 if k % 2 else -1
        a += 0 if k == count - 1 else side * rng.uniform(0.7, 1.25)
        length = (0.27 if walnut else 0.20) * rng.uniform(0.8, 1.1)
        stem, bent = _curve(rng, length, side * rng.uniform(0.1, 0.6), base, a, 7)
        canvas.twig(stem, np.linspace(0.003, 0.0016, len(stem)), TWIG['green'])
        pairs = 3 if walnut else 6
        leaf = 0.115 if walnut else 0.046
        for i in range(pairs):
            at, ang = _at(stem, bent, 0.3 + 0.62 * i / (pairs - 1))
            for s in (-1, 1):
                _put_leaf(canvas, rng, leaves, at, ang + s * rng.uniform(1.0, 1.35), leaf * rng.uniform(0.85, 1.1))
        _put_leaf(canvas, rng, leaves, stem[-1], bent[-1], leaf * 1.15)
    return canvas.finish(), canvas.wide, canvas.pivot


def needle_twig(kind, leaves, rng, frame):
    """Spruce and thuja: scanned sprigs set along a twig."""
    wide = {'spruce': 0.52, 'spruce_blue': 0.52, 'thuja': 0.42}[kind]
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.03))))
    thuja = kind == 'thuja'
    points, angles = _curve(rng, wide * 0.72, rng.uniform(-0.2, 0.2))
    canvas.twig(points, np.linspace(0.007, 0.003, len(points)), TWIG['brown'])
    count = 12 if thuja else 17
    sprig = 0.20 if thuja else 0.25
    for k in range(count):
        t = 0.02 + 0.92 * k / (count - 1)
        base, a = _at(points, angles, t)
        side = 1 if k % 2 else -1
        turn = side * (rng.uniform(0.45, 0.75) if thuja else rng.uniform(0.75, 1.1)) * (1 - 0.25 * t)
        size = sprig * (1.05 - 0.4 * t) * rng.uniform(0.9, 1.1)
        _put_leaf(canvas, rng, leaves, base, a + turn, size)
    _put_leaf(canvas, rng, leaves, points[-1] * 0.92, angles[-1], sprig * 0.9)
    return canvas.finish(), canvas.wide, canvas.pivot


def pine_twig(rng, frame):
    """Shoots set all round with long needles, like bottle brushes."""
    wide = 0.42
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.03))))
    points, angles = _curve(rng, wide * 0.80, rng.uniform(-0.3, 0.3))
    shoots = [(points, angles, 0.14)]
    for t, side in ((0.28, -1), (0.36, 1), (0.52, -1), (0.6, 1)):
        base, a = _at(points, angles, t)
        length = wide * rng.uniform(0.32, 0.46) * (1.2 - 0.5 * t)
        shoots.append((*_curve(rng, length, -side * 0.6, base, a + side * rng.uniform(0.75, 1.0), 5), 0.15))
    for k, (pts, ang, bare) in enumerate(shoots):
        canvas.twig(pts, np.linspace(0.008, 0.005, len(pts)) * (1 if k == 0 else 0.7), TWIG['brown'])
        long = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum()
        for i in range(int(long * (1 - bare) / 0.0016)):
            t = bare + (1 - bare) * rng.uniform()
            base, a = _at(pts, ang, t)
            a += rng.choice([-1, 1]) * rng.uniform(0.15, 1.05) * (1.1 - 0.5 * t)
            tip = base + np.array([np.sin(a), np.cos(a)]) * PINE_NEEDLE[0] * rng.uniform(0.75, 1.15)
            green = np.array([0.036, 0.053, 0.022]) * rng.uniform(0.45, 1.55)
            canvas.twig([base, tip], [PINE_NEEDLE[1], PINE_NEEDLE[1] * 0.6], tuple(green))
    return canvas.finish(), canvas.wide, canvas.pivot


def twig_card(kind, name, leaves, rng, frame=None):
    if name.startswith('strand'):
        return strand(kind, leaves, rng, frame)
    if kind in BROAD:
        return broad_twig(kind, leaves, rng, frame)
    if kind == 'chestnut':
        return chestnut_twig(leaves, rng, frame)
    if kind in ('locust', 'walnut'):
        return feather_twig(leaves, rng, frame, kind == 'walnut')
    if kind == 'pine':
        return pine_twig(rng, frame)
    return needle_twig(kind, leaves, rng, frame)
