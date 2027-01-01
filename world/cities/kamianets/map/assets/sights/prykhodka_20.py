"""The block of flats in Viktora Prykhodka Street 20, three storeys, behind the shop Kalyna; a tin garage across its drive.

The west front and its colours follow a screenshot of Google Street View of June 2015 that the player who asked for
the street sent for reference (not in the repository);
the outline is OpenStreetMap way 350428032 (© OpenStreetMap contributors, ODbL). The ground rises by two metres along the
house, so its plinth is taller at the south end than on the photograph. The word УПА written by hand on the west wall is
drawn stroke by stroke where the photograph has it; the scribble beside it and the cars are left out.
guess: the east side, both ends, and the far north part of the front, which trees hide.
"""
import math

from sight_kit import Sight, outline
from skoro_kit import Face, Win

WAY = 350428032
ROSE, RUST, PLINTH, WHITE = 'plaster_worn__b18b78', 'plaster_worn__b0766a', 'plaster_worn__a89c94', 'plaster_worn__ece8df'
OLD_FRAME, FADED, SEAM = 'wood_planks__5d463c', 'plaster_worn__b58a7c', 'metal_painted__4d565e'
GLASS_FRAME, ROOF, CORNICE = 'metal_painted__eceae4', 'roof_slate__8b8983', 'plaster_worn__a58573'
WOOD, PIPE, SHED, TIN = 'wood_planks__4f3328', 'metal_painted__4a4441', 'wood_planks__6e3a30', 'metal_painted__7f8a95'
SILL, STOREY, HIGH = 49.6, 2.9, 1.45
EAVE = SILL + 2 * STOREY + HIGH + .8
STAIR = (12.8, 17.2, 1.1)             # from, to, how far it stands out; metres from the south end
# west windows, metres from the south end; the balconies hang at BALCONY
WEST, BALCONY = (3.15, 5.85, 8.2, 10.4, 19.6, 21.7, 24.2, 27.0, 30.4), (6.1, 23.9)


# the word on the west wall, by hand: lines of (metres from the last window, metres above the plinth), measured on the photograph
INK, PEN = 'plaster_worn__4a393a', .034
WORD = (((.83, .45), (.89, .33), (.95, .22)), ((1.03, .48), (.94, .24), (.84, .02)),
        ((1.13, .09), (1.125, .3), (1.15, .53), (1.25, .55), (1.36, .565), (1.35, .35), (1.345, .13)),
        ((1.43, .2), (1.48, .42), (1.53, .62), (1.57, .42), (1.62, .2)), ((1.455, .37), (1.6, .41)))


def word(m, f):
    """УПА in thin dark paint; only near by, from afar the lines are thinner than a pixel."""
    s0, h0 = f.length / 2 - WEST[0] + .475, SILL - .75
    for line in WORD if m.full else ():
        for (a, b), (c, d) in zip(line, line[1:]):
            k = PEN / 2 / math.hypot(c - a, d - b)
            x, y = (c - a) * k, (d - b) * k                          # half a pen along the stroke, so that corners close
            m.face(INK, [f.p(s0 + s, h0 + h, .024) for s, h in (
                (a - x + y, b - y - x), (c + x + y, d + y - x), (c + x - y, d + y + x), (a - x - y, b - y + x))], f.out)


def wall(m, a, b, places, grade, stout=()):
    """One wall: rust-red below, rose above, white surrounds; `places` are metres from its right end."""
    f = Face(a, b, 0)
    e, wins = f.length / 2, []
    for k in range(3):
        for s in places:
            x = e - s
            low = SILL + STOREY * k
            sill = max(low, grade(*f.at(x)) + .3)
            wins.append(Win(x, sill, .95, low + HIGH - sill, panes=2, bars=1))
    foot = min(grade(*f.at(s)) for s in (-e, 0, e)) - .8
    band = SILL + HIGH + .75
    f.sheet(m, RUST, -e, e, foot, band, [w for w in wins if w.h < band])
    f.sheet(m, ROSE, -e, e, band, EAVE, [w for w in wins if w.h > band])
    f.slab(m, PLINTH, -e, e, foot, SILL - .75, .05)
    f.slab(m, CORNICE, -e, e, EAVE - .3, EAVE, .22)
    f.slab(m, CORNICE, -e, e, EAVE - .45, EAVE - .3, .1)
    for w in wins:
        old = w.h < SILL + 1                                         # the ground floor keeps its brown frames
        f.glaze(m, w, OLD_FRAME if old else GLASS_FRAME)
        if not m.full:
            continue
        if old:
            f.slab(m, WHITE, w.s - w.w / 2 - .06, w.s - w.w / 2, w.h, w.h + w.high, .02)
            f.sill(m, OLD_FRAME, w)
            continue
        grow = .3 if w.h > SILL + 5 and round(e - w.s, 2) in stout else .1
        inner, outer = w.curve(), w.curve(grow)
        outer[0], outer[-1] = (outer[0][0], w.h - grow), (outer[-1][0], w.h - grow)
        f.ribbon(m, WHITE, inner, outer, .035)
        f.slab(m, WHITE, w.s - w.w / 2 - grow, w.s + w.w / 2 + grow, w.h - grow, w.h, .06)
    if m.full:
        faded(m, f, wins, band)
        m.beam(PIPE, f.p(-e + .2, band + .05, .08), f.p(e - .2, band + .05, .08), .06)
    m.solid(f.at(-e, -.25), f.at(e, -.25), .25, foot, EAVE)
    return f


def faded(m, f, wins, band):
    """Paint washed out in upright patches between the windows of the ground floor, as on the photograph."""
    e = f.length / 2
    marks = sorted([-e + .1, e - .1, *(w.s for w in wins if w.h < SILL + 1)])
    for k, (a, b) in enumerate(zip(marks, marks[1:])):
        if b - a > 1.6 and k % 2 == len(marks) % 2:
            f.quad(m, FADED, a + .62, b - .62 if b < e - 1 else b, SILL - .72, band - .1 - .35 * (k % 3), .012)


def railing(m, f, a, b, out, y):
    """An open iron railing."""
    for o0, o1, s0, s1 in ((out, out, a, b), (0, out, a, a), (0, out, b, b)):
        for h in (.12, .95):
            m.beam(PIPE, f.p(s0, y + h, o0), f.p(s1, y + h, o1), .04)
    for k in range(13 if m.full else 5):
        s = a + (b - a) * k / (12 if m.full else 4)
        m.beam(PIPE, f.p(s, y, out), f.p(s, y + .95, out), .025)


def balcony(m, f, s, floor, glazed):
    """A balcony on a slab; glazed ones are rooms of white frames on a white or plaster breast."""
    x = f.length / 2 - s
    a, b, out, y = x - 1.45, x + 1.45, 1.05, floor
    f.block(m, 'stone_plinth__8f8780', a - .05, b + .05, y - .16, y, 0, out + .05)
    if not glazed and floor > SILL + STOREY + 1:
        railing(m, f, a, b, out, y)
        return
    breast = 'metal_painted__e9e9e6' if glazed == 1 else 'plaster_worn__cfc4b8'
    f.slab(m, breast, a, b, y, y + 1.0, out)
    if not glazed:
        return
    f.slab(m, GLASS_FRAME, a, b, y + 1.0, y + 2.45, out)
    n, wide = 4, (b - a) / 4
    for k in range(n):
        f.quad(m, 'glass__3a444d', a + wide * k + .06, a + wide * (k + 1) - .06, y + 1.07, y + 2.36, out + .012)
        if m.full:
            f.quad(m, GLASS_FRAME, a + wide * k + .06, a + wide * (k + 1) - .06, y + 1.92, y + 1.98, out + .02)
    for u, k in ((a, -1), (b, 1)):
        for o0, o1 in ((.08, .5), (.58, 1.0)):
            pts = [f.p(u + k * .012, y + h, o) for h, o in ((1.07, o0), (1.07, o1), (2.36, o1), (2.36, o0))]
            m.face('glass__3a444d', pts, (f.d[0] * k, 0, f.d[1] * k))
    f.slab(m, 'metal_painted__9aa0a2', a - .1, b + .1, y + 2.45, y + 2.52, out + .12)


def stairs(m, f, grade):
    """The stairwell stands out from the front: two tall strips of small panes over the entrance."""
    e = f.length / 2
    s0, s1, out = e - STAIR[1], e - STAIR[0], STAIR[2]
    foot = min(grade(*f.at(s, out)) for s in (s0, s1)) - .8
    top = EAVE + .35
    front = Face(f.at(s0, out), f.at(s1, out), 0)
    w = front.length / 2
    y = grade(*front.at(.9, .3)) + .15
    tall = [Win(-.75, SILL + 1.9, .95, 2.4, panes=2, bars=5), Win(-.75, SILL + 4.7, .95, 2.5, panes=2, bars=5)]
    way = Win(.95, y, 1.2, 2.15, back='wood_planks__4a2f26')
    front.sheet(m, ROSE, -w, w, foot, top, [*tall, way])
    for win in tall:
        front.glaze(m, win, 'metal_painted__5b4a42')
    for a, b in ((f.at(s0), f.at(s0, out)), (f.at(s1, out), f.at(s1))):
        side = Face(a, b, 0)
        side.sheet(m, ROSE, -side.length / 2, side.length / 2, foot, top)
        side.slab(m, CORNICE, -side.length / 2, side.length / 2, top - .3, top, .2)
        m.solid(side.at(-side.length / 2, -.25), side.at(side.length / 2, -.25), .25, foot, top)
    front.slab(m, CORNICE, -w - .2, w + .2, top - .3, top, .22)
    m.solid(front.at(-w, -.25), front.at(w, -.25), .25, foot, top)
    m.face(ROOF, [front.p(-w - .3, top, .3), front.p(w + .3, top, .3), front.p(w + .3, top + 1.1, -out - 1.6),
                  front.p(-w - .3, top + 1.1, -out - 1.6)], (0, 1, 0))
    for k in (-1, 1):
        m.face(ROSE, [front.p(k * (w + .02), top, .1), front.p(k * (w + .02), top, -out - 1.6), front.p(k * (w + .02),
               top + 1.1, -out - 1.6)],
               (f.d[0] * k, 0, f.d[1] * k))
    m.beam(PIPE, front.p(w + .15, top - .2, .1), front.p(w + .15, grade(*front.at(w, .1)) + .1, .1), .11)
    # a boarded porch and, against the wall beside it, the slate lean-to over the cellar
    p = grade(*front.at(.95, .8))
    for s in (.2, 1.75):
        front.block(m, WOOD, s - .06, s + .06, p - .5, y + 2.35, 0, 1.3)
        m.solid(front.at(s, 0), front.at(s, 1.3), .26, p - .5, y + 2.3)
    m.face('roof_slate__5a5450', [front.p(0, y + 2.25, 1.5), front.p(2.0, y + 2.25, 1.5), front.p(2.0, y + 2.75, 0),
           front.p(0, y + 2.75, 0)],
           (0, 1, 0))
    lean(m, f, e - 12.4, e - 8.3, grade)


def lean(m, f, s0, s1, grade):
    deep, y = 1.9, max(grade(*f.at(s, 1)) for s in (s0, s1))
    foot = min(grade(*f.at(s, o)) for s in (s0, s1) for o in (0, deep)) - .4
    f.block(m, PLINTH, s0 + .15, s1 - .15, foot, y + .35, 0, deep)
    f.block(m, SHED, s0 + .2, s1 - .2, y + .35, y + 1.35, 0, deep - .05)
    f.block(m, WOOD, s0 + .5, s0 + 1.4, y + .3, y + 1.3, deep - .05, deep)
    m.face('roof_slate__a3a5a3', [f.p(s0, y + 1.38, deep + .3), f.p(s1, y + 1.38, deep + .3), f.p(s1, y + 2.0, 0), f.p(s0,
           y + 2.0, 0)], (0, 1, 0))
    m.face('roof_slate__7d7f7d', [f.p(s0, y + 1.36, deep + .3), f.p(s1, y + 1.36, deep + .3), f.p(s1, y + 1.98, 0), f.p(s0,
           y + 1.98, 0)], (0, -1, 0))
    m.solid(f.at(s0 + .2, deep / 2), f.at(s1 - .2, deep / 2), deep / 2, foot, y + 1.5)


def roof(m, nw, sw, jog, deep_n, deep_s):
    """A low hipped roof of slate with brick chimneys; the south part is two metres deeper, so its ridge is higher."""
    grow, pitch, y = .45, .42, EAVE + .02
    f = Face(nw, sw, 0)
    e, out = f.length / 2, f.out
    at = lambda s, o, h: f.p(s, h, o)
    for s0, s1, deep, end in ((-e - grow, jog, deep_n, -1), (jog, e + grow, deep_s, 1)):
        rise = (deep / 2 + grow) * pitch
        r0 = at(s0 + deep / 2 + grow if end < 0 else s0, -deep / 2, y + rise)
        r1 = at(s1 - deep / 2 - grow if end > 0 else s1, -deep / 2, y + rise)
        c = [at(s0, grow, y), at(s1, grow, y), at(s1, -deep - grow, y), at(s0, -deep - grow, y)]
        m.face(ROOF, [c[0], c[1], r1, r0], (out[0], 1.5, out[2]))
        m.face(ROOF, [c[2], c[3], r0, r1], (-out[0], 1.5, -out[2]))
        m.face(ROOF, [c[1], c[2], r1] if end > 0 else [c[3], c[0], r0], (f.d[0] * end, 1.5, f.d[1] * end))
        if end > 0:                         # what shows over the lower part
            m.face(ROSE, [c[3], c[0], r0], (-f.d[0], 0, -f.d[1]))
        m.face(CORNICE, c, (0, -1, 0))
    for s, o in ((e - 5.5, 2.6), (e - 11, 2.6), (e - 13.5, 7), (0, 4.4), (-e + 11, 2.6), (-e + 6, 6.6)):
        x = f.at(s, -o)
        m.box('brick_old__8e6f61', x, f.d, .45, .3, y + .6, y + 3.1)
        m.box('brick_old__7c6157', x, f.d, .52, .37, y + 3.1, y + 3.25, bottom=True)


def garage(m, grade):
    """The painted tin garage across the drive, its gate towards the street."""
    along = (-.148, -.989)                  # as the house lies
    side = (-along[1], along[0])
    corner = (-421.0, -488.2)
    ring = [tuple(corner[k] + along[k] * a - side[k] * b for k in (0, 1)) for a, b in ((0, 3.2), (0, 0), (5.6, 0), (5.6, 3.2))]
    low, y = min(grade(*p) for p in ring) - .3, max(grade(*p) for p in ring)
    high = (y + 1.95, y + 2.15)
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        f = Face(a, b, 0)
        e = f.length / 2
        f.sheet(m, TIN, -e, e, low, high[0])
        if m.full:
            n = round(f.length / .8)
            for i in range(n + 1):
                f.slab(m, 'metal_painted__727c86', -e + 2 * e * i / n - .025, -e + 2 * e * i / n + .025, low, high[0], .025)
        if k == 0:
            f.slab(m, 'metal_painted__838f9b', -e + .2, e - .2, low, high[0] - .42, .05)
            f.slab(m, SEAM, -e + .15, e - .15, high[0] - .42, high[0] - .37, .07)
            for s in (-e + .85, e - .85):
                f.slab(m, SEAM, s - .012, s + .012, low, high[0] - .42, .055)
            f.slab(m, SEAM, -.03, .03, low, high[0] - .42, .07)
            f.slab(m, SEAM, -.2, .2, y + .95, y + 1.03, .1)
    m.box('metal_painted__98a1a9', tuple(sum(p[k] for p in ring) / 4 for k in (0, 1)), along, 2.95, 1.75, high[0], high[1],
          bottom=True)
    m.lid('floor_stone_plinth__6f6c62', ring, low - .5)      # no tree of the generator inside
    a, b = (tuple((ring[i][k] + ring[j][k]) / 2 for k in (0, 1)) for i, j in ((0, 1), (3, 2)))
    m.solid(a, b, 1.6, low, high[1])


def block(m, grade):
    ne, turn, back, se, sw, nw = outline(WAY)
    front = wall(m, nw, sw, WEST, grade, stout=(3.15, 8.2, 10.4))
    wall(m, sw, se, (3.2, 9.0), grade, stout=(3.2, 9.0))
    south = wall(m, se, back, (2.4, 5.4, 8.6, 11.4), grade)
    wall(m, back, turn, (), grade)
    north = wall(m, turn, ne, (2.4, 5.6, 8.8, 12.0, 15.2), grade)
    wall(m, ne, nw, (3.2, 7.4), grade)
    jog = sum((turn[k] - front.c[k]) * front.d[k] for k in (0, 1))
    roof(m, nw, sw, jog, math.dist(ne, nw), math.dist(sw, se))
    word(m, front)
    stairs(m, front, grade)
    for s in BALCONY:
        for k in (1, 2):
            balcony(m, front, s, SILL + STOREY * k - .85, 0 if s > 20 else k)
    for f, s in ((south, 5.4), (south, 11.4), (north, 5.6), (north, 12.0)):
        for k in (1, 2):
            balcony(m, f, s, SILL + STOREY * k - .85, (int(s) + k) % 3)
    x = front.length / 2 - .12
    m.beam(PIPE, front.p(x, EAVE - .3, .12), front.p(x, grade(*front.at(x, .12)) + .1, .12), .12)
    garage(m, grade)


SIGHTS = {'prykhodka-20': Sight('Viktora Prykhodka Street 20', WAY, block, replaces=(WAY,), reach=45.0)}
