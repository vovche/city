"""Parts of the house on Hunska street 10: tiled skins, broken-tile mosaic, rhombic tiles, windows, fish-scale grilles.

Heights are metres over the top of the plinth. Colours: photograph a-hun-10/00 (2015), whose north front lies in shade,
scaled by its white frames.
"""
import math
import random

from lesi_38_parts import Wall, sheet  # noqa: F401
from sight_kit import shade

BRICK, STRIP, JOINT = 'brick_silicate__cfb29b', 'plaster_worn__c6ab95', 'plaster_worn__6a5d53'
STONES = 'plaster_worn__d0bba8', 'plaster_worn__c3ab96', 'plaster_worn__dac8b8'
TILE, SPOT, GROUT = 'plaster_worn__d2b69f', 'plain__6b5548', 'plaster_worn__8c7665'
WHITE, FRAME, REVEAL = 'plaster_worn__dddcd7', 'plain__e6e9ec', 'plaster_worn__d5d8d9'
GLASS, GRILLE, ZINC = 'glass__333f47', 'metal_painted__d6d5cf', 'metal_painted__9a9fa3'
REDS = tuple(shade('stone_plinth__7d4742', k) for k in (.87, .94, 1, 1.06, 1.13))
RED, RED_JOINT, GREY = 'stone_plinth__7d4742', 'stone_plinth__4a2b29', 'stone_plinth__8b8078'
WALL = -.12                                                 # the tiled field lies behind the pilasters


def skin(m, f, mat, s0, s1, y0, y1, o, holes=(), edge=None):
    """A wall field `o` metres before the mapped line."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes, edge=edge)


# --- tiles ---
def cut(poly, a, b, c):
    """The part of a convex polygon where a * s + b * y <= c."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        u, v = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if u <= 0:
            out.append(p)
        if u * v < 0:
            t = u / (u - v)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def area(poly):
    return abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(poly, poly[1:] + poly[:1]))) / 2


def inside(poly, s0, s1, y0, y1):
    for a, b, c in ((-1, 0, -s0), (1, 0, s1), (0, -1, -y0), (0, 1, y1)):
        poly = cut(poly, a, b, c) if poly else poly
    return poly


def plate(m, f, mat, poly, o):
    if len(poly) > 2:
        m.face(mat, [f.p(s, y, o) for s, y in poly], f.f.out)


def mosaic(m, f, s0, s1, y0, y1, o, size=.123, over=None):
    """Broken tiles with dark joints between them: cells round scattered points. `over`: a lower edge by s."""
    if not m.full:
        return
    rng = random.Random(round(s0 * 100) + round(y0 * 1000))
    cols, rows = math.ceil((s1 - s0) / size), math.ceil((y1 - y0) / size)
    pts = {(i, j): (s0 + (i + .5 + rng.uniform(-.42, .42)) * size, y0 + (j + .5 + rng.uniform(-.42, .42)) * size)
           for i in range(-3, cols + 3) for j in range(-3, rows + 3)}
    for j in range(-1, rows + 1):
        for i in range(-1, cols + 1):
            p, tone = pts[i, j], rng.choice(STONES)
            poly = [(s0, y0), (s1, y0), (s1, y1), (s0, y1)]
            for q in (pts.get((i + a, j + b)) for a in range(-2, 3) for b in range(-2, 3) if a or b):
                if q and poly:
                    d = math.dist(p, q)
                    a, b = (q[0] - p[0]) / d, (q[1] - p[1]) / d
                    poly = cut(poly, a, b, (a * (p[0] + q[0]) + b * (p[1] + q[1])) / 2 - .007)
            if over:
                poly = [(s, max(y, over(s) + .01)) for s, y in poly]
                k = poly.index(max(poly, key=lambda e: e[1])) if poly else 0
                poly = poly[k:] + poly[:k]                  # fanned from its top, for the arch is hollow
            if len(poly) > 2 and area(poly) > 2e-5:
                plate(m, f, tone, poly, o)


def pilaster(m, f, s0, s1, top, left=True, right=True):
    """A flat pilaster of broken tiles between two smooth strips."""
    if not m.full:
        f.block(m, STONES[1], s0, s1, 0, top, WALL - .02, 0)
        return
    f.block(m, JOINT, s0 + .02, s1 - .02, 0, top, WALL - .02, -.02)
    for a, b, on in ((s0, s0 + .08, left), (s1 - .08, s1, right)):
        if on:
            f.block(m, STRIP, a, b, 0, top, -.08 if a < .01 or b > f.length - .01 else WALL - .02, 0)
    mosaic(m, f, s0 + .08 * left, s1 - .08 * right, 0, top, 0)


def rhombs(m, f, s0, s1, y0, y1, o=WALL):
    """A field of rhombic tiles, every second one with a small dark tile in it, in a narrow frame."""
    f.block(m, GROUT if m.full else TILE, s0, s1, y0, y1, o - .02, o + .02)
    if not m.full:
        return
    for a, b, c, d in ((s0 - .03, s1 + .03, y1, y1 + .05), (s0 - .03, s1 + .03, y0 - .05, y0),
                       (s0 - .03, s0, y0, y1), (s1, s1 + .03, y0, y1)):
        f.block(m, STRIP, a, b, c, d, o - .02, o + .06)
    cols, rows = max(2, round((s1 - s0) / .22)), max(2, round((y1 - y0) / .25))
    w, h = (s1 - s0) / cols / 2, (y1 - y0) / rows / 2
    for j in range(2 * rows + 1):
        for i in range(2 * cols + 1):
            if (i + j) % 2:
                continue
            c, e = s0 + i * w, y0 + j * h
            for mat, k, out in ((TILE, .94, .04), (SPOT, .2, .055))[:2 if j % 2 else 1]:
                plate(m, f, mat, inside([(c - w * k, e), (c, e - h * k), (c + w * k, e), (c, e + h * k)],
                                        s0, s1, y0, y1), o + out)


def strips(m, f, s0, s1, y0, y1):
    """Three upright ribs beside the ornament of an end bay."""
    wide = (s1 - s0) / 3
    for k in range(3) if m.full else ():
        f.block(m, STRIP, s0 + wide * k + .01, s0 + wide * (k + 1) - .01, y0, y1, WALL - .02, WALL + .025)


def rough(m, f, s0, s1, y0, y1, o=.04):
    """The foot of rough red blocks of many sizes, joints sunk between them."""
    f.block(m, RED_JOINT if m.full else RED, s0, s1, y0, y1 - .008 * m.full, -.2, o)
    if not m.full:
        return
    rng, s = random.Random(round(s0 * 10)), s0
    while s < s1 - .02:
        wide = rng.uniform(.3, .62)
        wide = s1 - s if s1 - s - wide < .28 else wide
        y = y1
        while y > y0 + .02:
            high = min(rng.choice((.16, .22, .3, .36)), y - y0)
            parts = (0, rng.uniform(.4, .6), 1) if high < .25 and wide > .42 else (0, 1)
            for a, b in zip(parts, parts[1:]):
                f.block(m, rng.choice(REDS), s + a * wide + .01, s + b * wide - .01,
                        y - high + .02, y, o - .02, o + rng.uniform(.025, .06))
            y -= high
        s += wide


# --- windows ---
def bars(m, f, back, thick, rows):
    for s0, s1, y0, y1 in rows:
        f.block(m, FRAME, s0, s1, y0, y1, back - .01, back + thick)


def curve(m, f, points, o, width=.035):
    f.tube(m, FRAME, [(s, y, o) for s, y in points], width)


def sill(m, f, points, back):
    """A sheet-metal sill along the lower edge of an opening."""
    for (s0, y0), (s1, y1) in zip(points, points[1:]):
        sheet(m, 'metal_painted__c9cdd0', [f.p(s, y + .015 * (o < 0), o) for s, y, o in
                                           ((s0, y0, back), (s1, y1, back), (s1, y1, .01), (s0, y0, .01))], .045)


def window(m, f, s0, s1, y0, y1, wall=WALL, deep=.3, drop=.7, foot=True, solid_foot=0.0, post=.043):
    """Two sashes under a transom of four panes, `drop` below the head; white frame deep in a white reveal."""
    back, mid, bar = wall - deep + .01, (s0 + s1) / 2, y1 - drop
    if foot:
        sill(m, f, [(s0 - .05, y0), (s1 + .05, y0)], back)
    if not m.full:
        f.block(m, FRAME, mid - .05, mid + .05, y0, bar, wall - .02, wall + .06)
        f.block(m, FRAME, s0, s1, bar - .05, bar + .05, wall - .02, wall + .07)
        return f.hole(s0, s1, y0, y1)
    a, b = s0 + .055, s1 - .055
    bars(m, f, back, .08, ((s0, a, y0, y1), (b, s1, y0, y1), (a, b, y1 - .055, y1), (a, b, y0, y0 + .07 + solid_foot)))
    bars(m, f, back, .1, ((a, b, bar - .042, bar + .042), (mid - post, mid + post, y0 + .07, bar - .042)))
    bars(m, f, back, .05, [(c - .012, c + .012, bar + .042, y1 - .055)
                           for c in (a + (b - a) * k / 4 for k in (1, 2, 3))])
    return f.hole(s0, s1, y0, y1, GLASS, deep)


def grille(m, f, s0, s1, y0, y1, low=None, o=WALL - .13):
    """White iron scales in an iron frame. `low`: the lower edge as function of s, if it is not level."""
    if not m.full:
        return
    low = low or (lambda s: y0)
    cols = round((s1 - s0) / .185)
    r, step, half = (s1 - s0) / cols / 2, .135, .008
    for s in (s0, s1):
        f.block(m, GRILLE, s - .012, s + .012, low(s), y1, o - .02, o + .012)
    f.block(m, GRILLE, s0, s1, y1 - .012, y1 + .012, o - .02, o + .012)
    turn = [math.pi * k / 5 for k in range(6)]
    for j in range(math.ceil((y1 - y0) / step)):
        y = y0 + step * j
        for i in range(cols + j % 2):
            c = s0 + r * (2 * i + 1 - j % 2)
            for a, b in zip(turn, turn[1:]):
                ring = [(c + (r + q) * math.cos(t), y + (r + q) * 1.25 * math.sin(t))
                        for t, q in ((a, -half), (a, half), (b, half), (b, -half))]
                if all(s0 - .01 < s < s1 + .01 and low(s) < e < y1 for s, e in ring):
                    plate(m, f, GRILLE, ring, o + .004 * (j % 2))
