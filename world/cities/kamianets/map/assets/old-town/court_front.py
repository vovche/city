"""The district court, Armenian Market 5: the ashlar front of 3 + 11 + 3 bays, its round corner and the side to the lane.

Photographs: st 13, 49, 50, 70, 111 (2012 to 2026); the ochre foot is that of 2025 and 2026.
A guess: the north end of the side to the lane, the low parapet over the yard sides, the roof behind it, the closed door.
The memorial plaques and boards by the entrance are left out.
"""
import math

from cleopatra_roof import meet
from front_kit import course
from front_kit import shifted as moved
from pink_parts import Arch, band, framed, shifted, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, PALE, UP, Frame, wall_to

STONE, JOINT, TRIM = 'plaster_worn__e9e3d2', 'plaster_worn__bdb5a2', 'plaster_worn__f1eee6'
SHADE = 'plaster_worn__c9c4b4'
FOOT, FOOT_DARK, SASH = 'plaster_worn__b8a27c', 'plaster_worn__9c8866', 'wood_planks__8a5a3e'
PIPE, ZINC, GREEN = 'metal_painted__d8d3c4', 'roof_tin__9ea2a3', 'metal_painted__25302b'
JOIN, OUT, BEND = 18.0, .12, 1.25                       # half of the middle part, how far the ends stand out, the round corner
MIDDLE = [3.24 * k for k in range(-5, 6)]
ENDS = (20.9, 24.3, 27.7)
PIPES = (-17.85, -11.34, -4.86, 4.86, 11.34, 17.85)
ROWS = ((.6, 1.35, 2.5), (5.5, 1.4, 2.75), (10.2, 1.15, 2.0))   # sill, width, height of the three storeys


def ashlar(m, f, mat, l, r, y0, y1, holes, step=.44, brick=1.25, out=.035):
    """Flat stones a little proud of the wall, whose own colour shows as the joints; they follow round heads."""
    n = round((y1 - y0) / step)
    step = (y1 - y0) / n
    for k in range(n) if m.full else ():
        low, high, cuts = y0 + step * k + .015, y0 + step * (k + 1) - .015, []
        for h in holes:
            if h.y < high and h.y + h.h > low:
                up = max(0.0, low - (h.y + h.h - h.arch))
                half = h.w / 2 * math.sqrt(max(0.0, 1 - (up / h.arch) ** 2)) if h.arch else h.w / 2
                cuts.append((h.s - half - .07, h.s + half + .07))
                for u, v in ((low, h.y - .03), (h.y + h.h + .15, high)):       # the rest of the course over or under it
                    if v - u > .05:
                        a, b = cuts[-1]
                        m.face(mat, [f.p(a, u, out), f.p(b, u, out), f.p(b, v, out), f.p(a, v, out)], f.out)
        s = l
        for a, b in sorted(cuts) + [(r, r)]:
            stops = [s, a]
            if brick:
                first = math.ceil((s - k % 2 * brick / 2) / brick)
                stops[1:1] = [u for u in (brick * (first + j) + k % 2 * brick / 2 for j in range(60)) if s + .2 < u < a - .2]
            for u, v in zip(stops, stops[1:]):
                if v - u > .08:
                    u += .03 if u > s else 0
                    m.face(mat, [f.p(u, low, out), f.p(v, low, out), f.p(v, high, out), f.p(u, high, out)], f.out)
            s = max(s, b)


def quoins(m, f, l, r, y0, y1, mat=TRIM, out=.08, step=.44):
    """A strip of long stones up the wall."""
    f.block(m, SHADE if m.full else mat, l, r, y0, y1, -.1, out)
    n = round((y1 - y0) / step)
    for k in range(n) if m.full else ():
        y = y0 + (y1 - y0) * k / n
        f.block(m, mat, l + .04, r - .04, y + .025, y + (y1 - y0) / n - .025, 0, out + .05)


def pipe(m, f, s, low, eave, mat=PIPE, out=0.0, reach=.62):
    """A downpipe with a knee under the cornice, a funnel at the gutter and a shoe over the pavement."""
    o = out + .2
    m.beam(mat, f.p(s, low + .3, o), f.p(s, eave - 1.0, o), .12)
    if m.full:
        m.beam(mat, f.p(s, eave - 1.02, o), f.p(s, eave - .42, out + reach), .11)
        m.beam(mat, f.p(s, low + .34, o), f.p(s, low + .14, o + .2), .11)
        f.block(m, mat, s - .14, s + .14, eave - .45, eave - .1, out + reach - .12, out + reach + .14)
        for k in range(int((eave - low - 1.5) / 2.2) + 1):
            f.block(m, mat, s - .09, s + .09, low + .8 + 2.2 * k, low + .87 + 2.2 * k, out, o + .08)


def dressing(m, f, rows, floor):
    """White surrounds: a round one with a panelled apron, one framed by strips and a hood, a plain round one."""
    low, main, high = rows
    for h in low:
        band(m, f, h, 0, .28, floor + .02, .08)
        f.block(m, TRIM, h.s - 1.05, h.s + 1.05, h.y - .12, h.y, -.03, .13)
        framed(m, f, h.s - .55, h.s + .55, floor + .1, h.y - .16, .05, .07)
    for h in main:
        band(m, f, h, 0, .24, h.y, .1)
        for u in (-1, 1) if m.full else ():
            c = h.s + u * 1.12
            f.block(m, TRIM, c - .13, c + .13, floor + 4.8, floor + 8.75, -.03, .09)
            f.block(m, TRIM, h.s + u * .85 - .22, h.s + u * .85 + .22, h.y + h.h - h.arch - .1, h.y + h.h - h.arch + .02, 0, .14)
        f.block(m, TRIM, h.s - 1.25, h.s + 1.25, floor + 8.7, floor + 8.86, -.03, .1)
        f.block(m, TRIM, h.s - 1.42, h.s + 1.42, floor + 8.86, floor + 9.0, -.03, .3)
        framed(m, f, h.s - .5, h.s + .5, floor + 4.9, h.y - .2, .05, .07)
    for h in high:
        band(m, f, h, 0, .22, h.y, .07)
    for h in low + main + high if m.full else ():
        f.block(m, 'metal_painted__6a4a3a', h.s - h.w / 2, h.s + h.w / 2, h.y - .01, h.y + .03, -.2, .05)


def stretch(m, f, l, r, bays, floor, eave, door=None):
    rows = [[Arch(s, floor + y, w, h, w / 2, GLASS, .24) for s in bays if s or not door or y > 1] for y, w, h in ROWS]
    holes = [h for row in rows for h in row] + ([door] if door else [])
    wall(m, f, JOINT if m.full else STONE, l, r, floor - .1, eave, holes, SASH)
    for y0, y1 in ((0, 4.4), (5.55, 9.95), (10.2, 12.95)):
        solid = [*holes, Arch(0, floor + 3.2, 2.2, 1.1, 0)] if door else holes
        ashlar(m, f, STONE, l, r, floor + y0, floor + y1, solid)
    f.wall(m, TRIM, l, r, floor + 13.0, eave, .04)
    f.wall(m, TRIM, l, r, floor + 4.8, floor + 5.42, .035)
    dressing(m, f, rows, floor)


def round_corner(f, g, bend, n):
    """Points of an arc from the wall `f` to the next one `g`, and its centre."""
    p = meet(f, g, 0, 0)
    a = (p[0] - f.d[0] * bend, p[1] - f.d[1] * bend)
    turn = math.acos(f.n[0] * g.n[0] + f.n[1] * g.n[1])
    r = bend / math.tan(turn / 2)
    c = (a[0] - f.n[0] * r, a[1] - f.n[1] * r)
    r = math.dist(a, c)
    first = math.atan2(f.n[1], f.n[0])
    sign = 1 if f.n[0] * g.n[1] - f.n[1] * g.n[0] > 0 else -1
    return [(c[0] + r * math.cos(first + sign * turn * k / n), c[1] + r * math.sin(first + sign * turn * k / n))
            for k in range(n + 1)], c


def cornice(m, line, eave):
    course(m, TRIM, line, (eave - 1.45, eave - 1.33, .1))
    course(m, TRIM, line, (eave - .95, eave - .82, .13))
    course(m, TRIM, line, (eave - .5, eave - .32, .42), (eave - .32, eave - .14, .54), (eave - .14, eave + .02, .66))
    for a, b in zip(line, line[1:]) if m.full else ():
        if math.dist(a, b) > .3:
            f = Frame(a, b)
            n = max(1, round(f.length / .56))
            for k in range(n):
                s = f.length * ((k + .5) / n - .5)
                f.block(m, TRIM, s - .11, s + .11, eave - .82, eave - .49, 0, .36)


def parapet(m, line, eave, high=.78):
    """The blocking course that hides the roof; `line` is closed."""
    front, back = moved(line, .1), moved(line, -.35)
    for a, b, p, q in zip(front, front[1:], back, back[1:]):
        m.panel(TRIM, a, b, eave, eave + high)
        m.panel(TRIM, q, p, eave - .05, eave + high)
        m.face(ZINC, [(x, eave + high, z) for x, z in (a, b, q, p)], UP)


def porch(m, f, floor, grade):
    """A door with a transom under a cornice of its own, and the iron canopy on two thin columns before it."""
    o, deep, ground = .02, 2.0, grade(*f.at(0, 1.9))
    wood, dark = 'wood_planks__7a4630', 'wood_planks__5c3324'
    f.block(m, wood, -.85, .85, floor - .06, floor + 2.3, -.33, -.24)
    f.block(m, dark, -.85, .85, floor + 2.3, floor + 2.42, -.33, -.18)
    if not m.full:
        f.wall(m, wood, -.85, .85, floor - .05, floor + 2.35, .08)
    for u in (-1, 1) if m.full else ():
        for y0, y1 in ((.15, .75), (.9, 2.1)):
            f.block(m, dark, u * .43 - .28, u * .43 + .28, floor + y0, floor + y1, -.25, -.2)
        f.block(m, dark, u * .43 - .02, u * .43 + .02, floor + 2.42, floor + 3.1, -.33, -.25)
    for u in (-1, 1):
        f.block(m, TRIM, u * 1.0 - .15, u * 1.0 + .15, floor - .05, floor + 3.4, -.03, .1)
    f.block(m, TRIM, -.85, .85, floor + 3.14, floor + 3.4, -.03, .1)
    f.block(m, TRIM, -1.15, 1.15, floor + 3.4, floor + 4.0, -.03, .08)
    f.block(m, TRIM, -1.4, 1.4, floor + 4.0, floor + 4.14, -.03, .3)
    y = floor + 2.3
    for l, r, o0, o1 in ((-1.45, 1.45, deep - .06, deep), (-1.45, -1.39, o, deep - .06), (1.39, 1.45, o, deep - .06)):
        f.block(m, GREEN, l, r, y, y + .42, o0, o1)
    f.block(m, GREEN, -1.55, 1.55, y + .42, y + .5, o, deep + .1)
    f.shape(m, GREEN, [(-1.1, y + .5), (1.1, y + .5), (0, y + .92)], deep + .02, .06)
    for u in (-1, 1):
        m.face('roof_seam__5d4038', [f.p(u * 1.55, y + .52, o), f.p(u * 1.55, y + .52, deep), f.p(0, y + .9, deep),
                                     f.p(0, y + .9, o)], (f.d[0] * u, 2, f.d[1] * u))
        m.beam(GREEN, f.p(u * 1.35, ground - .3, deep - .1), f.p(u * 1.35, y, deep - .1), .1)
        m.round_solid(f.at(u * 1.35, deep - .1), .1, ground - .5, y)
        if m.full:
            f.block(m, GREEN, u * 1.35 - .11, u * 1.35 + .11, ground - .3, ground + .45, deep - .21, deep + .01)
            f.block(m, GREEN, u * 1.35 - .1, u * 1.35 + .1, y - .32, y - .22, deep - .2, deep)
            m.beam(IRON, f.p(u * 1.35, y - .45, deep - .1), f.p(u * .95, y, deep - .1), .05)
            m.beam(IRON, f.p(u * 1.35, y - .45, deep - .1), f.p(u * 1.35, y, deep - .55), .05)
    for k in range(19) if m.full else ():          # the cut edge of the valance
        s = -1.4 + 2.8 * k / 18
        f.shape(m, GREEN, [(s - .07, y + .02), (s, y - .12), (s + .07, y + .02)], deep - .01, .04)
    n = max(1, round((floor - ground) / .17))
    for k in range(n):
        f.block(m, PALE, -1.2, 1.2, ground - .6, floor - .06 - .17 * k, .02, .75 + .3 * k)


def court(m, ring, foot, floor, eave, top, grade):
    south, west, east = wall_to(ring, (-.53, .85)), wall_to(ring, (-.9, -.4)), wall_to(ring, (.84, .54))
    for f in (south, west):
        clear_wall(m, f, floor, eave)
    front, half, side = shifted(south, OUT), south.length / 2, west.length / 2
    arc, centre = round_corner(west, front, BEND, 6 if m.full else 3)
    near = side - math.dist(arc[0], west.b)                      # where the straight walls end at the round corner
    far = (arc[-1][0] - front.c[0]) * front.d[0] + (arc[-1][1] - front.c[1]) * front.d[1]
    last = meet(front, east, 0, 0)
    line = [west.a, *arc, front.at(-JOIN), south.at(-JOIN), south.at(JOIN), front.at(JOIN), last]
    door = Arch(0, floor - .05, 1.7, 3.2, 0, GLASS, .35)
    stretch(m, south, -JOIN, JOIN, MIDDLE, floor, eave, door)
    stretch(m, front, far, -JOIN, [-s for s in ENDS], floor, eave)
    stretch(m, front, JOIN, half, ENDS, floor, eave)
    stretch(m, west, -side, near, [side - 2.4 - 3.3 * k for k in range(10)], floor, eave)
    for a, b in zip(arc, arc[1:]):
        m.panel(SHADE if m.full else TRIM, a, b, floor - .1, eave, axis=centre)
        p, q = moved([a, b], .04)
        m.panel(TRIM, p, q, eave - 1.4, eave - .9, axis=centre)
        rows = round((eave - 1.45 - floor) / .44)
        for k in range(rows) if m.full else ():
            y = floor + (eave - 1.45 - floor) * k / rows
            m.panel(TRIM, p, q, y + .02, y + .42, axis=centre)
    for f, l, r in ((front, -JOIN - 1.35, -JOIN), (front, JOIN, JOIN + 1.35), (front, half - .75, half)):
        quoins(m, f, l, r, floor, eave - 1.45)
    turn = line + [east.at(-east.length / 2 + 1.0)]
    course(m, FOOT, line, (foot - .05, floor - .14, .1), (floor - .14, floor + .02, .15))
    course(m, TRIM, turn, (floor + 4.42, floor + 4.62, .1), (floor + 4.62, floor + 4.72, .18), (floor + 4.72, floor + 4.84, .28))
    course(m, TRIM, turn, (floor + 5.38, floor + 5.5, .15))
    course(m, TRIM, turn, (floor + 9.98, floor + 10.08, .1), (floor + 10.08, floor + 10.19, .18))
    cornice(m, turn, eave)
    at = [tuple(p) for p in ring]
    k = min(range(len(at)), key=lambda i: math.dist(at[i], south.b))
    rest = [at[(k + j) % len(at)] for j in range(1, len(at) - 1)]
    parapet(m, [*line[1:], *rest, arc[0]], eave)
    m.lid(ZINC, ring, eave + .03)
    for s in PIPES:
        pipe(m, south, s, grade(*south.at(s, .3)), eave)
    for s in (near - .1, side - 2.4 - 3.3 * 3.5, side - 2.4 - 3.3 * 7.5):
        pipe(m, west, s, grade(*west.at(s, .3)), eave)
    pipe(m, front, half - .3, grade(*front.at(half - .3, .3)), eave, out=.06)
    for f, bays in ((south, MIDDLE), (front, [u * s for u in (-1, 1) for s in ENDS])) if m.full else ():
        for s in bays:
            if s:
                f.block(m, FOOT_DARK, s - .5, s + .5, floor - .62, floor - .27, .05, .135)
    porch(m, south, floor, grade)
