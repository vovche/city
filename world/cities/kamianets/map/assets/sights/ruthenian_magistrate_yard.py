"""Round the Ruthenian magistrate: both gates with their little roofs, the yard wall with two niches, the railing
of the cellar hatch, the vaulted passage and the lanterns. `f` counts metres from the left end of the wall."""
import math

from sight_kit import DOWN, UP, Frame, Hole, ball, lathe

IRON, DOOR = 'metal_painted__1d1e20', 'wood_planks__3a2a22'
PALE, YELLOW, RUBBLE = 'plaster_worn__e4e2dc', 'plaster_worn__e6c98a', 'stone_rubble__8b8577'
SHINGLE, TIN, LAMP = 'wood_shingle__4b453f', 'roof_seam__6f7577', 'plain__f1ead0'
ZINC = 'metal_painted__7f8689'
WEST = -2.04                                              # where the yard wall meets the northern gate


def little_roof(m, mat, f, s0, s1, y):
    """The saddle roof over a gate: eave 0.5 m before the wall, ridge behind it."""
    line = [(.5, y), (-.3, y + .66), (-1.0, y + .1)]
    for (o0, h0), (o1, h1) in zip(line, line[1:]):
        rows = 4 if m.full else 1
        for k in range(rows):
            a, b = ((o0 + (o1 - o0) * q / rows, h0 + (h1 - h0) * q / rows) for q in (k, k + 1))
            step = .035 if m.full else 0
            low, high = (a, b) if h1 > h0 else (b, a)
            out = tuple(v * (1 if h1 > h0 else -1) for v in f.out)
            quad = [f.p(s, o[1] + h, o[0]) for s, o, h in ((s0, low, step), (s1, low, step), (s1, high, 0), (s0, high, 0))]
            m.face(mat, quad, (out[0], 1.2, out[2]))
            if step:
                m.face(mat, [f.p(s, low[1] + h, low[0]) for s, h in ((s0, -.03), (s1, -.03), (s1, step), (s0, step))], out)
    base = [f.p(s, y - .03 + (.1 if o < 0 else 0), o) for s, o in ((s0, .5), (s1, .5), (s1, -1.0), (s0, -1.0))]
    m.face('wood_raw__5b4838', base, DOWN)
    for s, sign in ((s0, -1), (s1, 1)):
        end = [f.p(s, h - (.03 if o > 0 else 0), o) for o, h in line]
        m.face('wood_raw__5b4838', end, tuple(sign * k for k in (f.d[0], 0, f.d[1])))


def gate(m, f, base, low, s0, s1, left, right, tile):
    """White surround with banded piers, a flat arch, a cornice and its little roof."""
    foot, mid = base - .5, (s0 + s1) / 2
    hole = lambda s: Hole(s, low + .05, right - left, base + 2.76 - low - .05, .13, back='open', deep=.5)
    if m.full:
        m.panel(PALE, f.at(s0, .1), f.at(s1, .1), low, base + 3.75, [hole((left + right) / 2 - mid)])
        m.panel(PALE, f.at(s1, -.4), f.at(s0, -.4), low, base + 3.75, [hole(mid - (left + right) / 2)])
    for a, b, y in () if m.full else ((s0, left, low), (right, s1, low), (left, right, base + 2.72)):
        f.block(m, PALE, a, b, y, base + 3.75, -.4, .1)    # from afar too one looks through
    for s, sign in ((s0, -1), (s1, 1)) if m.full else ():
        m.face(PALE, [f.p(s, y, o) for o, y in ((.1, low), (-.4, low), (-.4, base + 3.75), (.1, base + 3.75))],
               tuple(sign * k for k in (f.d[0], 0, f.d[1])))
    for y0, y1, o in ((3.2, 3.36, .2), (3.36, 3.6, .3), (3.6, 3.8, .42)) if m.full else ((3.25, 3.8, .35),):
        f.block(m, PALE, s0 - .1, s1 + .05, base + y0, base + y1, -.38, o)
    for k in range(6 if m.full else 0):
        for a, b in ((max(s0 + .02, left - .56), left - .06), (right + .06, min(s1 - .02, right + .56))):
            if b - a > .15:
                f.block(m, PALE, a, b, foot + .1 + k * .56, foot + .62 + k * .56, .05, .15)
    little_roof(m, tile, f, s0 - .2, s1 + .1, base + 3.86)


def leaf(m, f, a, b, low, top):
    """A door leaf from (s, o) a to b: planks below, upright bars above."""
    p, q = f.at(*a), f.at(*b)
    d = Frame(p, q)
    h = d.length / 2
    mid = low + (top - low) * .42
    bar = low + (top - low) * .66
    d.block(m, DOOR, -h, h, low, mid, -.03, .03)
    if not m.full:
        d.block(m, DOOR, -h, h, mid, top, -.02, .02)
        return
    for y0, y1 in ((top - .14, top), (bar - .06, bar + .06), (mid - .01, mid + .1)):
        d.block(m, DOOR, -h, h, y0, y1, -.035, .035)
    for s in (-h, h - .12):
        d.block(m, DOOR, s, s + .12, mid + .1, top - .14, -.04, .04)
    count = max(2, round(d.length / .17))
    for k in range(1, count):
        d.block(m, DOOR, -h + d.length * k / count - .016, -h + d.length * k / count + .016, mid, top - .1, -.015, .015)
    d.block(m, DOOR, -h + .14, h - .14, low + .2, mid - .14, -.045, .045)


def bracket(m, f, s, y, lamp):
    """An iron arm on the lintel; `lamp`: the wall lantern hangs on it."""
    if not m.full:
        return
    m.beam(IRON, f.p(s, y, .1), f.p(s, y, .85), .035)
    m.beam(IRON, f.p(s, y - .3, .16), f.p(s, y - .02, .5), .025)
    m.beam(IRON, f.p(s, y - .34, .16), f.p(s, y + .12, .16), .035)
    m.beam(IRON, f.p(s, y, .85), f.p(s, y + .1, .92), .025)
    if lamp:
        hang(m, f.at(s, .68), y)


def hang(m, c, y):
    """A six-sided lantern 0.86 m long that hangs from y."""
    if m.full:
        m.beam(IRON, (c[0], y, c[1]), (c[0], y - .24, c[1]), .015)
        lathe(m, IRON, c, y - .42, [(.17, 0), (.14, .05), (.05, .13), (.02, .2)], 6)
        lathe(m, LAMP, c, y - .78, [(.09, 0), (.14, .36)], 6)
        lathe(m, IRON, c, y - .86, [(.03, 0), (.1, .05), (.1, .09)], 6)
        for k in range(6):
            t = math.pi * k / 3
            r = lambda q: (c[0] + q * math.cos(t), c[1] + q * math.sin(t))
            (x0, z0), (x1, z1) = r(.098), r(.148)
            m.beam(IRON, (x0, y - .78, z0), (x1, y - .42, z1), .016)


def north_gate(m, f, base, low, grade):
    """The closed gate of the north yard; the yard wall with two niches; the railing of the cellar hatch."""
    gate(m, f, base, low, WEST, .12, -1.66, -.16, TIN)
    leaf(m, f, (-1.64, -.1), (-.92, -.1), base - .4, base + 2.62)
    leaf(m, f, (-.9, -.1), (-.18, -.1), base - .4, base + 2.62)
    bracket(m, f, -.9, base + 3.08, False)
    end = -8.3                                             # the corner of the next house
    niches = [(-5.84, -5.12), (-4.1, -3.44)]
    holes = [Hole((a + b) / 2 - (end + WEST) / 2, base + 1.26, b - a, 1.48, back='wood_planks__7b3f2c', deep=.22)
             for a, b in niches]
    m.panel(YELLOW, f.at(end), f.at(WEST), low, base + 3.5, holes)
    m.panel(YELLOW, f.at(WEST, -.4), f.at(end, -.4), low, base + 3.5)
    m.panel(YELLOW, f.at(end, -.4), f.at(end), low, base + 3.5)
    tops = [(end, -6.9, 3.74), (-6.9, -5.6, 3.62), (-5.6, -4.7, 3.7), (-4.7, -3.5, 4.36), (-3.5, WEST, 4.2)]
    for s0, s1, y in tops:                                 # the broken edge, rubble in sight
        f.block(m, YELLOW, s0, s1, base + 3.5, base + y - .1, -.4, 0)
        f.block(m, RUBBLE, s0 - .03, s1 + .03, base + y - .1, base + y, -.45, .06)
    f.block(m, RUBBLE, end - .03, WEST, low, base + .25, -.1, .07)
    m.solid(f.at(end, -.2), f.at(.1, -.2), .25, low, base + 4)
    for a, b in niches if m.full else ():
        f.block(m, 'stone_plinth__8d897d', a - .06, b + .06, base + 1.18, base + 1.255, -.15, .1)
        f.block(m, 'plain__4f6d92', a + .09, b - .09, base + 1.36, base + 2.6, -.215, -.19)
    hoods(m, f, base + 2.6)
    railing(m, f, base, low, grade)


def hoods(m, f, y):
    """Two bent tin hoods that meet over the pillar between the niches, a scalloped edge in front, on three
    scrolled brackets. Springing at y."""
    tin, half, deep = 'metal_painted__4b2a27', .855, .6
    curl = [(.42, -.17), (.49, -.11), (.55, -.17), (.5, -.29), (.35, -.4), (.21, -.5), (.12, -.64), (.11, -.8), (.19, -.92),
            (.29, -.89), (.28, -.79)]
    for s in (-5.48, -3.77) if m.full else ():
        curve = [(s - half * math.cos(t), y + .55 * math.sin(t)) for t in (math.pi * k / 12 for k in range(13))]
        for (s0, y0), (s1, y1) in zip(curve, curve[1:]):
            side = (s0 + s1) / 2 - s
            out = (f.d[0] * side, .6, f.d[1] * side)
            quad = [f.p(s0, y0, .02), f.p(s1, y1, .02), f.p(s1, y1 - .06, deep), f.p(s0, y0 - .06, deep)]
            m.face(tin, quad, out)
            m.face(tin, [(x - out[0] * .02, h - .02, z - out[2] * .02) for x, h, z in quad], tuple(-k for k in out))
            tip = ((s0 + s1) / 2 - side * .07, (y0 + y1) / 2 - .125)
            tooth = [f.p(s0, y0 - .06, deep), f.p(s1, y1 - .06, deep), f.p(*tip, deep)]
            for sign, o in ((1, .003), (-1, -.003)):
                m.face(tin, [(p[0] + f.n[0] * o, p[1], p[2] + f.n[1] * o) for p in tooth], tuple(sign * k for k in f.out))
    for s in (-5.48 - half, -4.625, -3.77 + half) if m.full else ():
        for (o0, h0), (o1, h1) in zip(curl, curl[1:]):
            m.beam(IRON, f.p(s, y + h0, o0), f.p(s, y + h1, o1), .028)
        m.beam(IRON, f.p(s, y - .05, .57), f.p(s, y - .19, .54), .028)
        m.beam(IRON, f.p(s, y - .03, .03), f.p(s, y - .8, .03), .028)
        m.beam(IRON, f.p(s, y - .8, .03), f.p(s, y - .8, .11), .028)
        m.beam(IRON, f.p(s, y - .06, .03), f.p(s, y - .1, .56), .024)


def railing(m, f, base, low, grade):
    """Iron railing round the hatch, a rubble stand with a white vase at its end."""
    s0, s1, o = -8.0, -5.0, 1.2
    y = base - .42
    f.block(m, RUBBLE, s0, s1, low, y + .14, .08, o - .1)
    f.block(m, DOOR, s0 + .5, s1 - .5, y + .14, y + .22, .2, o - .2)
    for a, b in (((s0, o), (s1, o)), ((s1, o), (s1, .1))):
        d = Frame(f.at(*a), f.at(*b))
        h = d.length / 2
        for v in (.12, .8, .97):
            d.block(m, IRON, -h, h, y + v, y + v + .03, -.015, .015)
        count = max(1, round(d.length / .15))
        for k in range(count + 1 if m.full else 0):
            q = -h + d.length * k / count
            w = .02 if k % 8 == 0 else .009
            d.block(m, IRON, q - w, q + w, y - (.3 if k % 8 == 0 else -.05), y + (1.05 if k % 8 == 0 else .98), -w, w)
        m.solid(f.at(*a), f.at(*b), .08, y - .5, y + 1)
    f.block(m, RUBBLE, -4.75, -4.05, low, y + .5, .05, .6)
    f.block(m, 'stone_plinth__8d897d', -4.8, -4.0, y + .5, y + .57, .05, .66)
    m.solid(f.at(-4.75, .3), f.at(-4.05, .3), .3, y - .5, y + .6)
    if m.full:
        c = f.at(-4.4, .33)
        lathe(m, PALE, c, y + .57, [(.12, 0), (.06, .08), (.17, .25), (.19, .36), (.05, .35)], 8)
        ball(m, 'plain__d9d6d0', (c[0], y + 1.0, c[1]), .17, 6)


def south_gate(m, f, base, low):
    """The gate of the reserve, up to the corner of the next house: one leaf stands open, the lantern hangs over it."""
    left, right, end = 16.5, 19.2, 20.85
    gate(m, f, base, low, 15.86, end, left, right, SHINGLE)
    leaf(m, f, (left + .08, -.45), (left + .25, -1.6), base - .38, base + 2.6)
    bracket(m, f, (left + right) / 2 - .1, base + 3.05, True)
    m.solid(f.at(15.9, -.15), f.at(left, -.15), .25, low, base + 4)
    m.solid(f.at(right, -.15), f.at(end, -.15), .25, low, base + 4)
    for s in (left - .32, right + .32) if m.full else ():  # holders for flags
        m.beam(IRON, f.p(s, base + 2.55, .12), f.p(s, base + 2.95, .12), .06)
        m.beam(IRON, f.p(s, base + 2.62, .12), f.p(s, base + 2.98, .36), .05)


def side_door(m, f, left, right, low, top):
    """The house door in the passage with three steps along the wall."""
    f.block(m, PALE, left - .16, right + .16, low - .1, top + .14, -.05, .05)
    f.block(m, DOOR, left, right, low, top, -.02, .08)
    for k in range(3):
        f.block(m, 'stone_plinth__77736a', left - .25 - .3 * k, right + .15, low - 1.2, low - .02 - .17 * k, -.02, .75 + .3 * k)
    mid = (left + right) / 2
    m.deck(.65, (*f.at(mid, .1), low - .02), (*f.at(mid, .75), low - .02), (*f.at(mid, 1.6), low - .5))


def arch(m, f, d, wide, base, sign):
    """One face of an arch across the passage at `d`, turned along the wall by `sign`; it springs from both walls."""
    steps, spring, crown, top = 14 if m.full else 4, base + 1.68, base + 2.86, base + 3.4
    curve = [((wide + .1) / 2 * (1 - math.cos(math.pi * k / steps)) - .05,
              spring + (crown - spring) * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    for (o0, y0), (o1, y1) in zip(curve, curve[1:]):
        m.face(YELLOW, [f.p(d, y0, o0), f.p(d, y1, o1), f.p(d, top, o1), f.p(d, top, o0)],
               tuple(sign * k for k in (f.d[0], 0, f.d[1])))
    return curve


def passage(m, f, base, low, grade):
    """Two broad arches with a boarded ceiling between the house and its southern neighbour, a lantern in the middle."""
    d0, d1, thick = 5.2, 9.9, .35
    gap = lambda d: 4.98 - .068 * d
    for d in (d0, d1 - thick):
        near, far = arch(m, f, d, gap(d), base, -1), arch(m, f, d + thick, gap(d + thick), base, 1)
        for k in range(len(near) - 1):
            (o0, y0), (o1, y1) = near[k:k + 2]
            (p0, h0), (p1, h1) = far[k:k + 2]
            side = gap(d) / 2 - (o0 + o1) / 2
            m.face(PALE, [f.p(d, y0, o0), f.p(d, y1, o1), f.p(d + thick, h1, p1), f.p(d + thick, h0, p0)],
                   (f.n[0] * side, -.8, f.n[1] * side))
    ring = lambda p, q, e: [f.at(p, 0), f.at(q, 0), f.at(q, gap(q) + e), f.at(p, gap(p) + e)]
    m.lid('wood_planks__4a2f27', ring(d0 + .3, d1 - .3, 0), base + 3.0, DOWN)
    m.lid(SHINGLE, ring(d0 - .15, d1 + .15, 0), base + 3.5, UP)
    m.lid(SHINGLE, ring(d0 - .15, d1 + .15, 0), base + 3.39, DOWN)
    for d, sign in ((d0 - .15, -1), (d1 + .15, 1)):
        m.face(SHINGLE, [f.p(d, base + h, o) for o, h in ((0, 3.39), (gap(d), 3.39), (gap(d), 3.5), (0, 3.5))],
               tuple(sign * k for k in (f.d[0], 0, f.d[1])))
    if m.full:
        hang(m, f.at((d0 + d1) / 2, 2.3), base + 3.0)
        s, c = d0 - .24, f.at(d0 - .24, .16)               # gutter and downpipe before the first arch
        m.beam(ZINC, f.p(s, base + 3.42, .02), f.p(s, base + 3.44, gap(s)), .13, .1)
        lathe(m, ZINC, c, base - .1, [(.055, 0), (.055, 3.12), (.1, 3.2), (.1, 3.45)], 8)
        m.beam(ZINC, (c[0], base - .04, c[1]), f.p(s + .02, base - .24, .5), .11)
    for d in range(0, 16, 2) if m.full else ():
        p = [f.p(q, 0, o) for q, o in ((d, .05), (d + 2, .05), (d + 2, gap(d + 2) - .1), (d, gap(d) - .1))]
        m.face('floor_limestone_slab__9b9689', [(x, grade(x, z) + .03, z) for x, _, z in p], UP)


def street_lamp(m, c, grade):
    """The single black lantern on the pavement before the front."""
    y = grade(*c)
    lathe(m, IRON, c, y - .3, [(.17, 0), (.16, .4), (.13, 1.3), (.09, 1.36), (.06, 1.5), (.045, 3.5), (.1, 3.56), (.05, 3.62)], 8)
    lathe(m, LAMP, c, y + 3.34, [(.09, 0), (.19, .5)], 6)
    lathe(m, IRON, c, y + 3.84, [(.27, 0), (.2, .08), (.08, .24), (.05, .32), (.01, .42)], 6)
    m.beam(IRON, (c[0] - .3, y + 3.1, c[1]), (c[0] + .3, y + 3.1, c[1]), .03)
    for k in range(6 if m.full else 0):
        t = math.pi * k / 3
        a, b = ((c[0] + r * math.cos(t), c[1] + r * math.sin(t)) for r in (.095, .2))
        m.beam(IRON, (a[0], y + 3.34, a[1]), (b[0], y + 3.84, b[1]), .02)
    m.round_solid(c, .17, y - .5, y + 3)
