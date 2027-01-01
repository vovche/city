"""Roof of the Armenian trade house: a tiled mansard with low eyebrow dormers, three chimneys under barrel covers and a mast.

Measured on photographs 03, 06 and 10: the lower slope rises 2.3 m over 1.7 m from the wall, the upper one 3.4 m to the ridge;
the dormers are flat arches 1.65 m wide and .55 m high, their tin narrows on the way up to the break; the mast by the western
chimney ends 19.8 m over the threshold. guess: the places of the southern dormers.
"""
import math

from sight_kit import UP, Frame, old_roofs
from armenian_trade_house_kit import BREAK, DARK_TILE, DARK_WOOD, EAVE, IRON, RIDGE, TILE

OVER, STEP, HALF = .5, 1.7, 7.3                                # overhang of the eave; where the pitch breaks; the ridge
SLOPE = (BREAK - EAVE) / (STEP + OVER)
CHIMNEY, TIN, COVER = 'plaster_worn__7d776b', 'roof_tin__b1afa8', 'roof_tin__4a4b4b'


def inset(ring_, d):
    """The corners of a convex ring `d` metres further in (seen from outside its sides run left to right)."""
    out = []
    for k, p in enumerate(ring_):
        e, f = Frame(ring_[k - 1], p), Frame(p, ring_[(k + 1) % len(ring_)])
        far = d / (1 + e.n[0] * f.n[0] + e.n[1] * f.n[1])
        out.append((p[0] - (e.n[0] + f.n[0]) * far, p[1] - (e.n[1] + f.n[1]) * far))
    return out


def belt(m, mat, low, y0, high, y1, up, sides=None):
    """Faces between two rings of corners; `up` is the vertical part of their outward side."""
    for k in sides if sides is not None else range(len(low)):
        a, b, c, d = low[k], low[(k + 1) % len(low)], high[(k + 1) % len(low)], high[k]
        n = Frame(a, b).n
        m.face(mat, [(a[0], y0, a[1]), (b[0], y0, b[1]), (c[0], y1, c[1]), (d[0], y1, d[1])], (n[0], up, n[1]))


def roof(m, frames, y):
    north, west, south, east = frames
    house = [north.a, north.b, west.b, south.b]
    eave, brim, neck = inset(house, -OVER), inset(house, STEP - .15), inset(house, STEP + .05)
    top = y + BREAK + .08
    belt(m, TILE, eave, y + EAVE, neck, y + EAVE + SLOPE * (STEP + .05 + OVER), 1)
    belt(m, TILE, eave, y + EAVE - .1, eave, y + EAVE, 0)
    belt(m, DARK_WOOD, eave, y + EAVE - .1, inset(house, .1), y + EAVE - .06, -4)
    belt(m, DARK_TILE, brim, top - .02, brim, top + .1, 0)
    belt(m, DARK_WOOD, brim, top - .02, neck, top - .08, -4)
    pitch = (RIDGE - BREAK - .18) / 5.7
    upper = old_roofs.Roof(brim, [(0, 0), (3, 3 * pitch), (9, 9 * pitch)])
    for _, face in upper.faces():
        m.face(TILE, [(x, top + .1 + h, z) for x, h, z in face], UP)
    if m.full:
        for a, b in zip(eave, neck):
            m.beam(DARK_TILE, (a[0], y + EAVE + .04, a[1]), (b[0], y + EAVE + SLOPE * (STEP + .05 + OVER) + .04, b[1]), .2, .13)
        rolls(m, upper, top + .1, brim)
    for f, places in ((north, (15.5, 6.5)), (south, (6.1, 15.5))):
        for s in places:
            eyebrow(m, f, f.length / 2 - s if f is north else s - f.length / 2, y)
    height = lambda p: top + .1 + upper.height(p)
    chimney(m, north, 15.8, 2.2, height, .8)
    chimney(m, north, 10.0, .75, height, 1.1)
    chimney(m, north, 5.2, 2.1, height, 1.45)
    if m.full:                                                 # the mast stands on the slope before the western chimney
        x, z = north.at(north.length / 2 - 4.9, -HALF + .65)
        m.beam(IRON, (x, height((x, z)) - .3, z), (x, y + 19.8, z), .05)


def rolls(m, upper, y, brim):
    """Tiles over the hips and the ridge."""
    tops = sorted({(round(x, 2), round(z, 2)) for _, face in upper.faces() for x, h, z in face if h > upper.top() - .6})
    ends = max(((a, b) for a in tops for b in tops), key=lambda e: math.dist(*e))
    high = lambda e: (e[0], y + upper.height(e) + .03, e[1])
    m.beam(DARK_TILE, high(ends[0]), high(ends[1]), .22, .14)
    for p in brim:
        e = min(ends, key=lambda q: math.dist(p, q))
        m.beam(DARK_TILE, (p[0], y + .03, p[1]), high(e), .2, .13)


def eyebrow(m, f, s, y, half=.82, high=.55):
    """A low dormer: a flat dark arch over the cornice under a sheet of tin that sweeps up the tiles and narrows to its end."""
    o, steps = -.05, 8 if m.full else 4
    base = y + EAVE + SLOPE * (OVER - o) - .04
    curve = [(half * math.cos(math.pi * k / steps), high * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    rear = [(.42 * a, .95 + .5 * h) for a, h in curve]         # where the tin meets the slope
    back = lambda h: OVER - (base + h - y - EAVE) / SLOPE - .04
    for (a, h0), (b, h1), (c, h2), (d, h3) in zip(curve, curve[1:], rear, rear[1:]):
        t0, t1 = h0 + .05, h1 + .05
        up = (f.d[0] * (a + b) / 2, .8 + h0 + h1, f.d[1] * (a + b) / 2)
        lip = [f.p(s + a * 1.06, base + t0, o + .14), f.p(s + b * 1.06, base + t1, o + .14)]
        m.face(TIN, [*lip, f.p(s + d, base + h3, back(h3))], up)
        m.face(TIN, [lip[0], f.p(s + d, base + h3, back(h3)), f.p(s + c, base + h2, back(h2))], up)
        m.face(DARK_WOOD, [f.p(s + a, base + h0, o + .13), f.p(s + b, base + h1, o + .13), f.p(s + b, base + h1, o),
                           f.p(s + a, base + h0, o)], (-f.d[0] * (a + b), -1, -f.d[1] * (a + b)))
        m.face('plain__231d19', [f.p(s, base, o), f.p(s + a, base + h0, o), f.p(s + b, base + h1, o)], f.out)
        m.face(DARK_TILE, [f.p(s + a, base + h0, o + .14), f.p(s + b, base + h1, o + .14), lip[1], lip[0]], f.out)
    if m.full:
        f.block(m, DARK_WOOD, s - half * .97, s + half * .97, base - .02, base + .06, o - .05, o + .06)
        for q in (-.27, .27):                                  # two bars of the glazing
            f.block(m, DARK_WOOD, s + q - .02, s + q + .02, base + .05, base + high * .92, o - .02, o + .03)


def chimney(m, f, s, w, height, tall, half=.42):
    """A plastered stack on the ridge under a half-round cover of dark tin, open at both ends; `s` from the western corner."""
    at = f.length / 2 - s
    o = -HALF if w > 2 else -HALF + .3
    c = f.at(at, o)
    y = height(c)
    top, steps, rise = y + tall, 6 if m.full else 2, .36
    m.box(CHIMNEY, c, f.d, w / 2, half, y - 1.2, top)
    arc = [((half + .05) * math.cos(math.pi * k / steps), rise * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    a, b = at - w / 2 - .05, at + w / 2 + .05
    for (q0, h0), (q1, h1) in zip(arc, arc[1:]):
        out = (f.n[0] * (q0 + q1), h0 + h1, f.n[1] * (q0 + q1))
        m.face(COVER, [f.p(a, top + h0, o + q0), f.p(b, top + h0, o + q0), f.p(b, top + h1, o + q1), f.p(a, top + h1, o + q1)],
               out)
        for e, sign in ((a + .06, -1), (b - .06, 1)):          # the dark mouth of the cover
            m.face('plain__231d19', [f.p(e, top + .01, o), f.p(e, top + h0 * .9 + .01, o + q0 * .9),
                                     f.p(e, top + h1 * .9 + .01, o + q1 * .9)], (f.d[0] * sign, 0, f.d[1] * sign))
            if m.full:
                rim = e + .06 * sign
                m.face(COVER, [f.p(rim, top + h0, o + q0), f.p(rim, top + h1, o + q1), f.p(rim, top + h1 * .86, o + q1 * .86),
                               f.p(rim, top + h0 * .86, o + q0 * .86)], (f.d[0] * sign, 0, f.d[1] * sign))
                m.face(COVER, [f.p(rim, top + h0 * .86, o + q0 * .86), f.p(rim, top + h1 * .86, o + q1 * .86),
                               f.p(e, top + h1 * .86, o + q1 * .86), f.p(e, top + h0 * .86, o + q0 * .86)],
                       tuple(-k for k in out))
