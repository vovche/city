"""Town and court faces of the gate. The game hangs the moving leaves on the inner face."""
import math
import random

import plan as P
from castle_kit import DARK, IRON, SHINGLE_DARK, SLAB, STONE, STONE_DARK, WOOD, Hole, Mesh, lerp, unit
from castle_walls import Wall, crest, lean_roof

A, B = P.EAST[:2]
LENGTH = math.dist(A, B)
SOUTH = unit((B[0] - A[0], B[1] - A[1]))
OUT = SOUTH[1], -SOUTH[0]
PALE = 'stone_plinth__a9a294'
BOARD, INK = 'plain__f1f0e9', 'plain__303238'
BRONZE = 'metal_painted__4a4d50'


def at(s, o):
    """Metres south of the gate centre and out towards the town."""
    return tuple(a + d * (P.GATE_S + s) + n * o for a, d, n in zip(A, SOUTH, OUT))


def point(s, o, h):
    x, z = at(s, o)
    return x, P.GATE + h, z


def block(m, mat, s, o, bottom, width, depth, height):
    m.box(mat, at(s, o), SOUTH, width / 2, depth / 2, P.GATE + bottom, P.GATE + bottom + height, bottom=True)


class Arch(Hole):
    def top(self, grow=0.0, steps=12):
        return super().top(grow, steps)


def entrance(m, loopholes):
    # Keep the tunnel open even at a distance, where panel normally paints holes shut.
    shell = m if m.full else Mesh()
    middle = P.GATE_S - LENGTH / 2
    arch = Arch(0, P.GATE, 2 * P.GATE_HALF, P.GATE_HEIGHT, P.GATE_RISE, 'open', 0)
    port = Hole(LENGTH / 2 - 20.6, 39.7, 0.95, 0.68, 0.36, deep=0.55)

    def outer(k, length):
        if k:
            return loopholes(k, length) if m.full else []
        return [Hole(-middle, P.GATE - 0.1, 3.3, 5.1, back='open', deep=0.2), port]

    def inner(k, length):
        return [] if k else [Arch(middle, arch.y, arch.w, arch.h, arch.arch, 'open', 0)]

    # Leave room for centimetre rounding of the solid corners.
    tops = [45.4, 45.8, 47.6, 49.4]
    wall = Wall(P.EAST, 2, P.DEEP, tops, foot=0.5, foot_y=37.5, coping=STONE_DARK)
    wall.build(shell, outer, inner, gaps=[(0, middle, arch.w + 0.02, arch.y + arch.h)])
    shell.panel(STONE, at(1.65, 0.8), at(-1.65, 0.8), P.GATE - 0.1, P.GATE + 5, [arch])
    if shell is not m:
        for mat, rows in shell.groups.items():
            m.groups.setdefault(mat, []).extend(rows)
        m.solids.extend(shell.solids)

    curve = [(P.GATE_HALF, P.GATE)] + arch.top() + [(-P.GATE_HALF, P.GATE)]
    for (s, y), (t, h) in zip(curve, curve[1:]):
        normal = (-SOUTH[0] * (h - y), t - s, -SOUTH[1] * (h - y))
        m.face(STONE_DARK, [point(u, o, v - P.GATE) for u, v, o in
                            ((s, y, -1), (t, h, -1), (t, h, 0.8), (s, y, 0.8))], normal)
    m.box(STONE_DARK, at(1.465, -0.1), OUT, 0.9, 0.045, P.GATE - 0.1, P.GATE + 0.95, top=SLAB)
    crest(m, P.EAST, tops, 1.0, 1544, turf=True)
    masonry(m, arch, port)
    court_side(m, arch)
    sign(m)
    flags(m)


def facing(m, mat, ring, back, front, joints=True):
    """A block in the plane of the wall, given its outline in (south, height)."""
    xyz = lambda p, o: point(p[0], o, p[1] - P.GATE)
    uv = [(s * .32, -y * .32) for s, y in ring] if joints else None
    m.face(mat, [xyz(p, front) for p in ring], (OUT[0] * front, 0, OUT[1] * front), uv)
    for k, (p, q) in enumerate(zip(ring, ring[1:] + ring[:1])):
        if not joints and k % 2 == 0:
            continue
        ds, dy = q[0] - p[0], q[1] - p[1]
        m.face(mat, [xyz(p, back), xyz(q, back), xyz(q, front), xyz(p, front)],
               (SOUTH[0] * dy, -ds, SOUTH[1] * dy))


def band(m, mat, inner, outer, back, front, joints=False):
    """Arch stones or curved timber, with a reveal on both edges."""
    for i, (a, b, c, d) in enumerate(zip(inner, inner[1:], outer, outer[1:])):
        if joints:
            a, b, c, d = lerp(a, b, .025), lerp(b, a, .025), lerp(c, d, .025), lerp(d, c, .025)
        face = front + (0.009 * math.sin(5 * i) if joints else 0)
        facing(m, mat, [a, c, d, b], back, face, joints)


def masonry(m, arch, port):
    rng = random.Random(274746016)
    block(m, DARK, 0, 0.91, 4.955, 3.31, 0.19, 0.045)
    band(m, PALE, arch.top(), arch.top(.35), .80, .82, True)
    for side in (-1, 1):
        bottom = P.GATE - .08
        for i in range(9):
            top = P.GATE + (i + 1) * 3.4 / 9 + (rng.uniform(-.03, .03) if i < 8 else 0)
            width = (.4 if i % 2 else .8) + rng.uniform(-.055, .055)
            proud = rng.uniform(.01, .03)
            for start, end, depth in ((1.5, 1.65, .8), (1.65, 1.5 + width, 1)):
                a, b = sorted((side * start, side * end))
                ring = [(a, bottom), (b, bottom), (b, top - .015), (a, top - .015)]
                facing(m, PALE, ring, depth, depth + proud)
            bottom = top

    s = 20.6 - P.GATE_S
    cap = Hole(s, port.y, port.w, port.h, port.arch)
    band(m, PALE, cap.top(), cap.top(.24), 1, 1.055, True)
    for side in (-1, 1):
        block(m, PALE, s + side * .61, 1.025, .7, .27, .05, .34)
    block(m, PALE, s, 1.04, .54, 1.5, .08, .16)


def court_side(m, arch):
    for side, end in ((-1, 4 - P.GATE_S), (1, 22.7 - P.GATE_S)):
        start = side * 2
        m.box(STONE, at((start + end) / 2, -1.395), SOUTH, abs(end - start) / 2, .405, P.DEEP, 45.65, top=SLAB)
        m.solid(at(side * 2.01, -1.4), at(end, -1.4), .4, P.DEEP, 45.65)
    block(m, STONE, 0, -1.4, 5.3, 4, .8, .26)
    low = [at(s, -1.8) for s in (-2.23, 2.23)]
    high = [at(s, -1) for s in (-2.23, 2.23)]
    lean_roof(m, SHINGLE_DARK, low, high, P.GATE + 5.5, 45.38)
    # The backs of the closed leaves are just 1 cm off the masonry.
    band(m, WOOD, arch.top(), arch.top(.14), -1, -1.008)
    for side in (-1, 1):
        block(m, WOOD, side * 1.57, -1.004, 0, .14, .008, 3.4)


# Stroke paths on a 6 by 10 grid, from the bottom left.
LETTERS = {
    'С': [[(6, 9), (5, 10), (1, 10), (0, 8), (0, 2), (1, 0), (5, 0), (6, 1)]],
    'Т': [[(0, 10), (6, 10)], [(3, 10), (3, 0)]],
    'А': [[(0, 0), (3, 10), (6, 0)], [(1, 3.5), (5, 3.5)]],
    'Р': [[(0, 0), (0, 10), (5, 10), (6, 9), (6, 6), (5, 5), (0, 5)]],
    'И': [[(0, 10), (0, 0), (6, 10), (6, 0)]],
    'З': [[(0, 9), (1, 10), (5, 10), (6, 9), (6, 6), (4, 5), (6, 4), (6, 1), (5, 0), (1, 0), (0, 1)],
          [(2, 5), (4, 5)]],
    'М': [[(0, 0), (0, 10), (3, 4), (6, 10), (6, 0)]],
    'О': [[(0, 8), (1, 10), (5, 10), (6, 8), (6, 2), (5, 0), (1, 0), (0, 2), (0, 8)]],
    'К': [[(0, 0), (0, 10)], [(6, 10), (0, 5), (6, 0)]],
}
LETTERS['Й'] = LETTERS['И'] + [[(1, 13), (2, 12), (4, 12), (5, 13)]]


def sign(m):
    block(m, INK, 0, .817, 4.32, 3.1, .055, .42)
    block(m, BOARD, -.20, .846, 4.34, 2.66, .008, .38)
    block(m, BOARD, 1.34, .85, 4.445, .32, .012, .10)
    for s, h in ((1.21, .15), (1.34, .21), (1.47, .15)):
        block(m, BOARD, s, .85, 4.445, .065, .012, h)
    for i, letter in enumerate('СТАРИЙ ЗАМОК'):
        for path in LETTERS.get(letter, []):
            for (x, y), (u, v) in zip(path, path[1:]):
                s, h = 1.046 - .216 * i - .022 * x, 4.415 + .0205 * y
                ds, dh = .022 * (x - u), .0205 * (v - y)
                if not ds:
                    block(m, INK, s, .859, h + min(0, dh) - .0175, .035, .018, abs(dh) + .035)
                else:
                    # Extend the strokes slightly to close the joins.
                    e = .009 / math.hypot(ds, dh)
                    m.beam(INK, point(s - e * ds, .859, h - e * dh),
                           point(s + (1 + e) * ds, .859, h + (1 + e) * dh), .018, .035)
    if not m.full:                                         # phones show only this light model
        return
    block(m, BRONZE, 2.45, 1.035, 2.1, .62, .07, .55)
    crown = [(2.45 + .22 * math.cos(i * math.pi / 10), 2.65 + .10 * math.sin(i * math.pi / 10))
             for i in range(11)]
    m.face(BRONZE, [point(s, 1.07, y) for s, y in crown], (OUT[0], 0, OUT[1]))
    for (s, y), (t, h) in zip(crown, crown[1:]):
        m.face(BRONZE, [point(s, 1, y), point(s, 1.07, y), point(t, 1.07, h), point(t, 1, h)], (0, 1, 0))
    block(m, BRONZE, -2, 1.035, 2, .60, .07, .60)
    block(m, 'plain__2f3a46', -2, 1.04, .85, .4, .08, .6)
    block(m, 'plain__97a4ad', -2, 1.085, 1.34, .36, .012, .06)


def flags(m):
    """One pole at the right shoulder of the arch, as on the newest photographs. It leans out over the way."""
    foot, tip = (-1.72, 1.04, 2.95), (-1.42, 2.0, 4.2)
    block(m, IRON, foot[0], 1.06, 2.86, .15, .12, .23)
    m.beam(IRON, point(*foot), point(*tip), .045)

    def cloth(t, drop):
        """`t` along the fly, `drop` down the pole. The heavy cloth hangs from it."""
        s, o, h = (a + (b - a) * (1 - .62 * drop) for a, b in zip(foot, tip))
        fold = .09 * math.sin(8 * t + 2 * drop) * t
        return point(s - .52 * t + fold, o - .12 * t + fold, h - .82 * t * (1 - .15 * t))

    count = 10 if m.full else 4
    for i in range(count):
        for j, mat in enumerate(('plain__2f7fd0', 'plain__e8cf3a')):
            face = [cloth((i + a) / count, (j + b) / 2) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
            for side in (-1, 1):
                for tri in (face[:3], [face[0], face[2], face[3]]):
                    m.face(mat, tri, (side * OUT[0], 0, side * OUT[1]))
