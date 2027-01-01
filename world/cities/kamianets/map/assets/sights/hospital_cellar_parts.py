"""Masonry of the hospital cellar: the white arch, the tunnel, the grille and the two walls of the passage.

Places are metres (s, o) of the Mound in hospital_cellar.py: along the south wall of the house and out of it. Colours
from photograph a-ohi-20a/02 (2016).
"""
import math

from sight_kit import UP, Hole, shade

GRASS, FLOOR = 'green_lawn', 'floor_stone_plinth__7b7e71'
WHITE, LIME, RUBBLE = 'stone_plinth__c3c8bc', 'plaster_worn__a9ab9b', 'stone_rubble__8b8a76'
STONE, DARKER, BOULDER = 'limestone_slab__8a8878', 'stone_rubble__57564b', 'limestone_rock__b3a287'
PINK, REDDISH, SLATE = 'plaster_worn__d3c7c2', 'plaster_worn__99796a', 'roof_slate__7b7872'
FRAME, IRON, BLACK = 'wood_planks__8d8c80', 'metal_painted__3a3c3a', 'plain__15161a'
GLASS, SASH = 'glass__33404a', 'wood_planks__6a4336'
RISE, STONES, DEEP = 1.0, 17, 2.0                           # the arch is a half circle, a little flattened


class Vault(Hole):
    """An opening whose head has a side for every wedge stone."""

    def top(self, grow=0.0, steps=6):
        return super().top(grow, STONES if steps == 6 else steps)


def noise(k, seed=0):
    return (k * .618 + seed * .377) % 1


def curve(half, spring, rise, steps):
    """Points (s, y) of the arch from the right springing to the left."""
    return [(half * math.cos(math.pi * k / steps),
             spring + rise * math.sin(math.pi * k / steps)) for k in range(steps + 1)]


def arch(m, h, middle, half, wall, face, top):
    """The front of the vault: thin wedge stones, whitewashed courses over them, dark flat slabs on top."""
    f, low = h.f, h.ground(middle, face) + .03
    spring, reach = low + 1.2, half + wall
    count = STONES if m.full else 5
    inner, outer = curve(half, spring, RISE, count), curve(half + .46, spring, RISE + .46, count)
    outer = [(max(-reach, min(reach, s)), min(y, top - .1)) for s, y in outer]
    for k in range(count):
        a, b, c, d = inner[k], outer[k], outer[k + 1], inner[k + 1]
        lift = .02 + .025 * noise(k) if m.full else .03
        mat = shade(WHITE, .9 + .14 * noise(k, 1))
        gap = lambda p, q: tuple(p[i] + (q[i] - p[i]) * (.06 if m.full else 0) for i in (0, 1))
        ring = [gap(a, d), gap(b, c), gap(c, b), gap(d, a)]
        m.face(mat, [f.p(middle + s, y, face + lift) for s, y in ring], f.out)
        for (p, q) in ((ring[0], ring[1]), (ring[2], ring[3])) if m.full else ():
            m.face(shade(WHITE, .7), [f.p(middle + p[0], p[1], face + lift), f.p(middle + q[0], q[1], face + lift),
                                      f.p(middle + q[0], q[1], face - .02), f.p(middle + p[0], p[1], face - .02)],
                   tuple(v * (1 if p is ring[2] else -1) for v in (f.d[0], 0, f.d[1])))
    m.panel(WHITE, f.at(middle - reach, face), f.at(middle + reach, face), low - .8, top - .04,
            [Vault(0, low - .1, 2 * half, 1.3 + RISE, RISE, back='open', deep=.02)] if m.full else [])
    for s0, s1 in ((-reach, -half), (half, reach)):         # the vault stands on the walls of the passage
        f.block(m, LIME, middle + s0, middle + s1, low - .8, spring, face - .3, face + .012)
    for r in range(3) if m.full else ():                    # courses over the wedges
        y = top - .13 - .13 * r
        for k in range(7):
            s = -reach + 2 * reach * (k + .35 * noise(r, 2)) / 7
            wide = 2 * reach / 7 - .03
            if math.hypot(s + wide / 2, (y - spring) * (half + .46) / (RISE + .46)) > half + .56:
                f.block(m, shade(WHITE, .84 + .16 * noise(k + 3 * r)), middle + s,
                        min(middle + s + wide, middle + reach),
                        y - .1, y, face - .02, face + .015 + .02 * noise(k, r))
    for k in range(6 if m.full else 1):                     # the slabs under the turf
        n = 6 if m.full else 1
        a, b = (-reach - .1 + (2 * reach + .2) * q / n for q in (k, k + 1))
        f.block(m, shade(STONE, .7 + .2 * noise(k)), middle + a, middle + b - .02, top - .06,
                top + .03 + .04 * noise(k, 1),
                face - .5, face + .1 + .07 * noise(k, 2))


def tunnel(m, h, middle, half, face):
    """Dark rubble inside: two sides, the vault and the wall that holds the grille."""
    f, low, deep = h.f, h.ground(middle, face) + .03, DEEP
    pts = [(half, low - .5), *curve(half, low + 1.2, RISE, STONES if m.full else 5), (-half, low - .5)]
    for (s0, y0), (s1, y1) in zip(pts, pts[1:]):
        inward = (-(s0 + s1) / 2, low + 1.0 - (y0 + y1) / 2)
        out = (f.d[0] * inward[0], inward[1], f.d[1] * inward[0])
        mat = RUBBLE if (y0 + y1) / 2 < low + 1.2 else shade(RUBBLE, .85)
        m.face(mat, [f.p(middle + s, y, o) for s, y, o in ((s0, y0, face), (s1, y1, face), (s1, y1, face - deep),
                                                          (s0, y0, face - deep))], out)
    wall = [(middle + s, y) for s, y in pts]
    f.shape(m, DARKER, wall, face - deep)
    for k in range(24) if m.full else ():                   # a few courses that stand out of the back wall
        s, y = -.8 + 1.6 * noise(k), low + 1.68 + .1 * (k % 5)
        if abs(s) + .2 < half * math.sqrt(max(0, 1 - ((y - low - 1.2) / RISE) ** 2)) - .05:
            f.block(m, shade(RUBBLE, .75 + .2 * noise(k, 1)), middle + s - .17, middle + s + .17, y - .08, y,
                    face - deep - .02, face - deep + .03)


def grille(m, h, middle, back):
    """A pale frame with two leaves of iron bars before the dark."""
    f, low = h.f, h.ground(middle, back) + .03
    y1, w = low + 1.45, .74
    f.shape(m, BLACK, [(middle - w, low), (middle + w, low), (middle + w, y1), (middle - w, y1)], back + .02)
    for a, b, u, v in ((-w - .12, -w, low - .1, y1 + .12), (w, w + .12, low - .1, y1 + .12), (-w, w, y1, y1 + .12)):
        f.block(m, FRAME, middle + a, middle + b, u, v, back - .02, back + .1)
    if not m.full:
        return
    f.block(m, RUBBLE, middle - w, middle + w, low - .3, low + .05, back - .02, back + .12)
    for k in (-1, 1):
        a, b = sorted((middle + k * .02, middle + k * (w - .02)))
        for s0, s1, u, v in ((a, a + .05, low + .07, y1 - .02), (b - .05, b, low + .07, y1 - .02),
                             (a, b, low + .07, low + .12), (a, b, y1 - .07, y1 - .02)):
            f.block(m, FRAME, s0, s1, u, v, back + .05, back + .09)
        for q in range(1, 5):
            s = a + (b - a) * q / 5
            f.block(m, IRON, s - .008, s + .008, low + .12, y1 - .07, back + .055, back + .072)
        for q in range(1, 8):
            y = low + .1 + (y1 - low - .16) * q / 8
            f.block(m, IRON, a + .05, b - .05, y - .008, y + .008, back + .06, back + .077)
    f.block(m, BLACK, middle - .05, middle + .07, low + .78, low + .9, back + .08, back + .12)


def side_wall(m, h, s0, s1, face, end, mat, extra):
    """The body of a wall of the passage under the line of the bank; `extra`: metres over it at a place."""
    f, n = h.f, 8 if m.full else 3
    for k in range(n):
        o0, o1 = (face + (end - face) * q / n for q in (k, k + 1))
        t0, t1 = (h.height((s0 + s1) / 2, o) + extra(o) for o in (o0, o1))
        foot = min(h.ground(s0, o0), h.ground(s0, o1)) - .8
        q = lambda s, y, o: f.p(s, y, o)
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [q(s, foot, o0), q(s, foot, o1), q(s, t1, o1), q(s, t0, o0)], (f.d[0] * sign, 0, f.d[1] * sign))
        m.face(mat, [q(s0, t0, o0), q(s1, t0, o0), q(s1, t1, o1), q(s0, t1, o1)], UP)
        if k == n - 1:
            m.face(mat, [q(s0, foot, o1), q(s1, foot, o1), q(s1, t1, o1), q(s0, t1, o1)], f.out)


def slab(m, h, mat, s, o, y, long, wide, thick, turn):
    """A flat stone laid roughly level, `turn` radians from the line of the passage."""
    f = h.f
    d = (f.n[0] * math.cos(turn) + f.d[0] * math.sin(turn), f.n[1] * math.cos(turn) + f.d[1] * math.sin(turn))
    m.box(mat, f.at(s, o), d, long / 2, wide / 2, y, y + thick, bottom=True)


def left_wall(m, h, edge, wall, face):
    """The whole one: rubble under a stepped coping, whitewashed plaster for 1.3 m next to the arch."""
    end = h.end
    side_wall(m, h, edge - wall, edge, face, end, RUBBLE, lambda o: .06)
    f = h.f
    if not m.full:
        return
    n = 4
    for k in range(n):
        o0, o1 = face + 1.3 * k / n, face + 1.3 * (k + 1) / n
        low, y0, y1 = h.ground(edge, face) - .3, h.height(edge, o0) - .06, h.height(edge, o1) - .06
        m.face(LIME, [f.p(edge + .025, low, o0), f.p(edge + .025, low, o1), f.p(edge + .025, y1, o1),
                      f.p(edge + .025, y0, o0)],
               (f.d[0], 0, f.d[1]))
    o, k = face + .12, 0
    while o < end - .15:                                    # flat slabs that lie on the slope, two abreast in places
        long = .3 + .3 * noise(k, 1)
        parts = ((-.5, .5),) if k % 3 else ((-.5, -.04), (.02, .52))
        for a, b in parts:
            s = edge - wall / 2 + (a + b) / 2 * (wall + .1)
            y = [h.height(s, q) + .075 + .03 * noise(k, 2 + (a > 0)) for q in (o, o + long)]
            m.beam(shade(STONE, .8 + .4 * noise(k, a)), f.p(s, y[0], o), f.p(s, y[1] + .02 * noise(k, 5), o + long),
                   (b - a) * (wall + .1) + .05 * noise(k, 6), .1)
        o, k = o + long + .015, k + 1
    faces(m, h, edge, 1, face + 1.35, end, 0)


def faces(m, h, edge, sign, start, end, seed):
    """Stones that stand out of the inner side of a wall, in courses."""
    for r in range(11):
        o = start + .1 * noise(r, seed)
        k = 0
        while o < end - .2:
            long = .28 + .34 * noise(r * 7 + k, seed)
            y = h.ground(edge, o) + .06 + .235 * r
            if y + .2 < h.height(edge, o + long) - .02 and o + long < end:
                a, b = sorted((edge - sign * .05, edge + sign * (.02 + .035 * noise(k + r, seed + 1))))
                h.f.block(m, shade(RUBBLE, .82 + .34 * noise(k * 3 + r, seed)), a, b, y, y + .19 + .03 * noise(k), o,
                          o + long)
            o += long + .035
            k += 1


def right_wall(m, h, edge, wall, face):
    """The ruined one: broken steps of loose slabs over a low core, a boulder at its end."""
    end = h.end
    side_wall(m, h, edge, edge + wall, face, end, shade(RUBBLE, .85), lambda o: -.12 - .16 * (math.sin(o * 5) > 0))
    f = h.f
    if not m.full:
        return
    m.face(LIME, [f.p(edge - .025, h.ground(edge, face) - .3, face),
                  f.p(edge - .025, h.ground(edge, face) - .3, face + .9),
                  f.p(edge - .025, h.height(edge, face + .9) - .5, face + .9), f.p(edge - .025,
                                                                                   h.height(edge, face) - .4, face)],
           (-f.d[0], 0, -f.d[1]))
    faces(m, h, edge, -1, face + .95, end, 2)
    s, n = edge + wall - .08, 8                             # the cut edge of the turf behind the low core
    for o0, o1 in ((face + (end - face) * q / n, face + (end - face) * (q + 1) / n) for q in range(n)):
        m.face(DARKER, [f.p(s, h.height(s, o) - down, o) for o, down in ((o0, .6), (o1, .6), (o1, .0), (o0, .0))],
               (-f.d[0], 0, -f.d[1]))
    for k in range(48):
        o = face + .2 + (end - face - .3) * (k // 2 + .5) / 24
        y = h.height(edge, o) - .2 + .11 * (k % 2) + .05 * noise(k)
        slab(m, h, shade(STONE, .74 + .46 * noise(k, 1)), edge + .16 + .34 * noise(k, 2), o, y, .22 + .26 * noise(k, 4),
             .26 + .26 * noise(k, 5), .06 + .06 * noise(k, 6), 2.4 * (noise(k, 3) - .5))
    for k in range(9):                                      # slabs that slid down the bank
        s, o = edge + wall + .15 + .7 * noise(k, 1), face + .5 + (end - face - .6) * noise(k)
        slab(m, h, shade(STONE, .85 + .3 * noise(k, 1)), s, o, h.height(s, o) - .08, .42, .3, .1, 3 * noise(k, 3))
    boulder(m, h, edge + wall + .6, end - 1.0)


def boulder(m, h, s, o):
    """The big pale stone at the right, .6 m long."""
    x, z = h.f.at(s, o)
    y, rows = h.height(s, o) - .15, []
    for q, (r, lift) in enumerate(((.28, 0), (.31, .2), (.27, .42), (.13, .5))):
        rows.append([(x + r * (.8 + .4 * noise(k, q)) * math.cos(math.tau * k / 7) * 1.15, y + lift + .05 * noise(k, 3),
                      z + r * (.8 + .4 * noise(k, q)) * math.sin(math.tau * k / 7) * .85) for k in range(7)])
    for low, high in zip(rows, rows[1:]):
        for k in range(7):
            a, b, c, d = low[k], low[(k + 1) % 7], high[(k + 1) % 7], high[k]
            for tri in ((a, b, c), (a, c, d)):
                m.face(BOULDER, list(tri), (sum(p[0] for p in tri) / 3 - x, .25, sum(p[2] for p in tri) / 3 - z))
    top = (x, y + .55, z)
    for a, b in zip(rows[-1], rows[-1][1:] + rows[-1][:1]):
        m.face(BOULDER, [a, b, top], UP)


def window(m, f, s, y, wide, high):
    """A plain sunk window with a cross of bars and a sill. guess"""
    if not m.full:
        f.shape(m, GLASS, [(s - wide / 2, y), (s + wide / 2, y), (s + wide / 2, y + high), (s - wide / 2, y + high)],
                .04)
        return None
    f.block(m, REDDISH, s - wide / 2 - .08, s + wide / 2 + .08, y - .1, y - .005, -.02, .1)
    a, b = s - wide / 2, s + wide / 2
    for s0, s1, u, v in ((a, a + .07, y, y + high), (b - .07, b, y, y + high), (a + .07, b - .07, y, y + .07),
                         (a + .07, b - .07, y + high - .07, y + high), (a + .07, b - .07, y + high * .68,
                                                                        y + high * .68 + .07),
                         (s - .035, s + .035, y + .07, y + high * .68)):
        f.block(m, SASH, s0, s1, u, v, -.17, -.1)
    return Hole(s, y, wide, high, back=GLASS, deep=.18)
