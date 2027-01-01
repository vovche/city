"""What hangs on the city library and stands beside it: balcony, canopy, lamps, pipes, the gate of the yard."""
import math

from boys_gymnasium_kit import quad, spans
from city_library_parts import BASE, WHITE
from commercial_bank_parts import Side, slab
from sight_kit import Hole, shade

STONE, COPING = 'stone_plinth__9d978b', 'stone_plinth__aca698'
IRON, VERT, BROWN = 'metal_painted__1d1f20', 'metal_painted__1f5b4a', 'wood_planks__6b3a22'
SHEET, HUT, DOOR, STEP = 'metal_painted__191a1c', 'plaster_worn__dcdbd4', 'metal_painted__8b8c88', 'stone_plinth__9d978b'
BRASS, PIPE = 'metal_painted__9a7a3c', 'metal_painted__b3b7b9'
PIERS = ((-1.15, -.15, -3.35), (-3.05, -2.05, -3.3), (-9.2, -8.2, -4.4), (-14.2, -13.2, -4.6))


def spiral(c, r, start, turn, steps=9, wind=1.35):
    """Points of a curl in a plane, from its rim inwards."""
    return [(c[0] + r * (1 - .8 * k / steps) * math.cos(start + turn * wind * 2 * math.pi * k / steps),
             c[1] + r * (1 - .8 * k / steps) * math.sin(start + turn * wind * 2 * math.pi * k / steps)) for k in range(steps + 1)]


def wire(m, mat, at, points, wide=.016):
    for a, b in zip(points, points[1:]):
        m.beam(mat, at(*a), at(*b), wide)


def balcony(m, f, s0=8.36, s1=11.5, out=1.0, y=-.82):
    """A slab on three beams, green wrought iron with curls, a brown handrail."""
    top = y + 1.14
    f.block(m, BROWN, s0, s1, y - .1, y, .02, out)
    f.block(m, VERT, s0 - .02, s1 + .02, y - .03, y + .03, out - .02, out + .03)
    for s in (s0 + .32, (s0 + s1) / 2, s1 - .32) if m.full else ():
        f.block(m, BROWN, s - .06, s + .06, y - .24, y - .101, -.05, out - .12)
    sides = [((lambda u, h: f.p(u, h, out - .03)), s0 + .03, s1 - .03, 6),
             ((lambda u, h: f.p(s0 + .03, h, u)), .03, out - .03, 2), ((lambda u, h: f.p(s1 - .03, h, u)), .03, out - .03, 2)]
    for at, a, b, count in sides:
        m.beam('metal_painted__5a3527', at(a - .02, top), at(b + .02, top), .06, .035)
        if not m.full:
            for h in (y + .3, y + .6, y + .9):
                m.beam(VERT, at(a, h), at(b, h), .05)
            continue
        for h in (y + .17, top - .17):
            m.beam(VERT, at(a, h), at(b, h), .022)
        step = (b - a) / count
        for k in range(count + 1):
            m.beam(VERT, at(a + step * k, y), at(a + step * k, top), .034 if k in (0, count) else .024)
        for k in range(count):
            c, r = a + step * (k + .5), step * .235
            for side in (-1, 1):
                x = c + side * step * .24
                start = 0 if side < 0 else math.pi
                wire(m, VERT, at, spiral((x, y + .39), r, start, side))
                wire(m, VERT, at, spiral((x, top - .37), r, start, -side))
                wire(m, VERT, at, [(x - side * r, top - .37), (c + side * step * .1, y + .57), (x - side * r, y + .39)])
                wire(m, VERT, at, spiral((x, y + .085), .065, start, 1, 6, .9), .012)
                wire(m, VERT, at, spiral((x, top - .085), .065, start, 1, 6, .9), .012)


def canopy(m, f, s, y=-1.5, half=1.15, out=.85):
    """A brass sheet with a lace edge over the door, on two brackets of curled iron."""
    f.block(m, BRASS, s - half, s + half, y, y + .035, .02, out)
    if not m.full:
        return
    count = 23
    for k in range(count):                                # the pierced edge
        u = s - half + .06 + (2 * half - .12) * k / (count - 1)
        f.block(m, BRASS, u - .022, u + .022, y - .1 - .03 * (k % 2), y + .001, out - .05, out - .03)
    f.block(m, BRASS, s - half + .02, s + half - .02, y - .05, y - .02, out - .055, out - .025)
    for u in (s - half + .22, s + half - .22):
        at = lambda o, h, u=u: f.p(u, h, o)
        wire(m, IRON, at, [(.05, y), (.05, y - 1.4)], .03)
        wire(m, IRON, at, [(.05, y - .03), (out - .08, y - .03)], .03)
        sweep = [(.06 + .66 * math.sin(q) ** 1.4, y - 1.35 + 1.25 * (1 - math.cos(q))) for q in (0, .3, .6, .9, 1.2, 1.5)]
        wire(m, IRON, at, sweep, .024)
        curls = ((.24, .3, .19, 1), (.56, .2, .15, -1), (.2, .68, .15, -1), (.15, .98, .1, 1), (.68, .47, .12, 1),
                 (.1, 1.2, .05, -1), (.42, .56, .08, -1))
        for o, down, r, turn in curls:
            wire(m, IRON, at, spiral((o, y - down), r, math.pi, turn), .018)


def lamps(m, f, places, y=8.0):
    """Flood lights on short arms under the cornice."""
    for s in places if m.full else ():
        f.block(m, PIPE, s - .05, s + .05, y - .12, y, .0, .05)
        m.beam(PIPE, f.p(s, y - .06, .05), f.p(s - .06, y + .02, .42), .025)
        f.block(m, 'metal_painted__c4c6c4', s - .25, s + .15, y + .02, y + .09, .32, .5)


def rain_pipe(m, f, s, low, side):
    """Zinc: a wide head at the gutter, straight down, out round the lower belt, on to the ground."""
    wide = .13 if m.full else .16
    points = [(s, 8.45, .68), (s, 7.75, .35), (s, .1, .35), (s, -.4, .46), (s, -1.3, .46), (s, -1.65, .26), (s, low + .25, .26),
              (s, low + .12, .38)]
    for (u, h, o), (v, k, q) in zip(points, points[1:]):
        m.beam(PIPE, f.p(u, h, o), f.p(v, k, q), wide)
    if m.full:
        m.beam(PIPE, f.p(s, 8.6, .68), f.p(s, 8.2, .53), .2)
        for h in (6.6, 4.4, 2.2, .7, -2.6, -4.2):
            m.beam(IRON, f.p(s + side * .02, h, 0), f.p(s, h, .33 if h > 0 else .25), .025)
            m.beam(PIPE, f.p(s, h - .03, .35 if h > 0 else .26), f.p(s, h + .03, .35 if h > 0 else .26), .155)


def pier(m, f, s0, s1, top, low):
    """A pier of pale grey blocks with a coping."""
    f.block(m, STONE, s0, s1, low, top - .16, -.72, .0)
    f.block(m, COPING, s0 - .06, s1 + .06, top - .16, top, -.78, .06)
    y, k = top - .16 - .3, 0
    while y > low + .5 and m.full:                        # every second course stands a little out
        if k % 2 == 0:
            f.block(m, shade(STONE, 1.06), s0 - .022, s1 + .022, y - .02, y + .24, -.742, .022)
        y, k = y - .29, k + 1
    m.solid(f.at(s0, -.36), f.at(s1, -.36), .36, low, top)


def bars(m, at, a, b, low, high, step=.14):
    """An iron grating between two uprights."""
    for h in (low + .08, high - .08):
        m.beam(IRON, at(a, h), at(b, h), .035)
    count = max(2, round((b - a) / step)) if m.full else 0
    for k in range(count + 1) if count else ():
        s = a + (b - a) * k / count
        m.beam(IRON, at(s, low), at(s, high), .05 if k in (0, count) else .02)


def fence(m, f, ground):
    """The yard west of the house: a wicket, a grating on a low wall and a sheet-metal gate between four piers. The ground of
    the terrain is followed; `ground(x, z)` in metres of the house."""
    level = lambda s: ground(s, -.36)
    for s0, s1, top in PIERS:
        pier(m, f, s0, s1, top, min(level(s0), level(s1)) - .9)
    a, b = PIERS[1][0], PIERS[2][1]
    f.block(m, STONE, b, a, min(level(a), level(b)) - .8, level((a + b) / 2) + .32, -.5, -.22)
    line = lambda s, h: f.p(s, h, -.36)
    count = 3
    for k in range(count):
        s0, s1 = b + (a - b) * k / count, b + (a - b) * (k + 1) / count
        bars(m, line, s0 + .03, s1 - .03, level((a + b) / 2) + .3, -5.5)
    m.solid(f.at(b, -.36), f.at(a, -.36), .15, level(a) - 1, -5.3)
    s0, s1 = PIERS[1][1], PIERS[0][0]                      # the wicket is shut
    foot = max(level(s0), level(s1)) + .06
    bars(m, line, s0 + .03, s1 - .03, foot, foot + 1.75, .12)
    if m.full:
        mid, r = (s0 + s1) / 2, (s1 - s0) / 2 - .05
        turn = [math.pi * k / 8 for k in range(9)]
        wire(m, IRON, line, [(mid + r * math.cos(q), foot + 1.72 + r * .8 * math.sin(q)) for q in turn], .035)
        wire(m, IRON, line, spiral((mid, foot + .95), .27, 0, 1, 12, 2), .02)
    m.solid(f.at(s0, -.36), f.at(s1, -.36), .06, foot - .5, foot + 2)
    gate(m, f, PIERS[3][1], PIERS[2][0], level)


def gate(m, f, s0, s1, level, top=-5.45):
    """Two shut leaves of nearly black sheet metal between the western piers (06, 2016); a stiffened frame outside."""
    mid = (s0 + s1) / 2
    for a, b in ((s0 + .02, mid - .012), (mid + .012, s1 - .02)):
        low = min(level(a), level(b)) - .05               # the sheet meets the sloping drive without a gap
        f.block(m, SHEET, a, b, low, top, -.39, -.35)
        for y0, y1 in ((top - .07, top), (top - .78, top - .72)) if m.full else ():
            slab(m, f, IRON, a + .06, b - .06, y0 + .01, y1 - .01, -.325, -.35)
        for s in (a, b - .06) if m.full else ():
            slab(m, f, IRON, s + .002, s + .058, low + .01, top - .01, -.32, -.35)
        for k in range(1, 9) if m.full else ():               # folds of the sheet
            s = a + (b - a) * k / 9
            slab(m, f, SHEET, s - .012, s + .012, low + .08, top - .08, -.335, -.35)
    if m.full:
        f.block(m, PIPE, mid - .1, mid - .07, top - .7, top - .52, -.32, -.28)
    m.solid(f.at(s0, -.37), f.at(s1, -.37), .08, level(s0) - .6, top + .2)


def hut(m, f, ground, s0=-17.85, s1=-14.3, near=-1.7, far=-3.9, top=-4.93):
    """The small white hut with a flat roof beside the bank (06, 2016): a grey door on the left, a framed window on the right,
    closed to the western pier by a short grating. Its depth is a guess."""
    low = min(ground(s, o) for s in (s0, s1) for o in (near, far)) - .8
    foot = max(ground(s, near) for s in (s0, s1)) + .08
    door, pane = Hole(-17.18, foot, 1.16, 2.0, back=DOOR, deep=.1), Hole(-15.24, -6.42, .84, .95, back='glass__3b444c', deep=.14)
    sides = [((s0, near), (s1, near), [door, pane]), ((s1, near), (s1, far), []), ((s1, far), (s0, far), []),
             ((s0, far), (s0, near), [])]
    for a, b, holes in sides:
        Side(f.at(*a), f.at(*b)).panel(m, HUT, 0, math.dist(a, b), low, top - .1, [moved(h, s0) for h in holes], edge=HUT)
    f.block(m, HUT, s0 - .12, s1 + .12, top - .12, top, far - .12, near + .14)
    f.block(m, 'roof_tin__9a9c9a', s0 - .06, s1 + .06, top - .01, top + .03, far - .06, near + .08)
    for a, b in (((s0, near), (s1, near)), ((s1, near), (s1, far)), ((s1, far), (s0, far)), ((s0, far), (s0, near))):
        m.solid(f.at(*a), f.at(*b), .08, low, top)
    line = lambda s, h: f.p(s1 - .04 + (PIERS[3][0] - s1 + .1) * s, h, near + .02 + (-.7 - near) * s)
    base = max(ground(s1, near), ground(PIERS[3][0], -.7)) + .06
    if m.full:
        front = Side(f.at(s0, near), f.at(s1, near))
        at = lambda s: s - s0
        for y in (.5, 1.0, 1.5):
            slab(m, front, shade(DOOR, .8), at(-17.18) - .56, at(-17.18) + .56, foot + y - .015, foot + y + .015, -.08, -.1)
        slab(m, front, shade(DOOR, .7), at(-17.18) - .012, at(-17.18) + .012, foot + .02, foot + 1.98, -.075, -.1)
        for a, b, y0, y1 in ((-15.8, -14.68, -5.47, -5.33), (-15.8, -14.68, -6.54, -6.42), (-15.8, -15.66, -6.42, -5.47),
                             (-14.82, -14.68, -6.42, -5.47)):
            slab(m, front, WHITE, at(a), at(b), y0, y1, .05)
        slab(m, front, 'wood_planks__5a4a3c', at(-15.24) - .03, at(-15.24) + .03, -6.42, -5.47, -.09, -.14)
        f.block(m, STEP, -17.8, -16.56, foot - .9, foot - .03, near, near + .45)
        for h in (base + .08, base + 1.52):
            m.beam(IRON, line(0, h), line(1, h), .035)
        for k in range(10):
            m.beam(IRON, line(k / 9, base), line(k / 9, base + 1.6), .05 if k in (0, 9) else .02)
    m.solid(f.at(s1, near), f.at(PIERS[3][0] + .1, -.7), .06, base - .6, base + 1.8)


def moved(hole, s0):
    """A hole counted from the left end of its own wall."""
    hole.s -= s0
    return hole


def plinth(m, f, low, taken=(), panels=None, ends=(0, 0)):
    """The foot of a wall: rough stone below, a white band with raised panels, a moulding under the rustic work."""
    a, b = -ends[0], f.length + ends[1]
    for s0, s1 in spans(a, b, taken):
        slab(m, f, BASE, s0 - .02 * bool(ends[0]), s1 + .02 * bool(ends[1]), low, -5.02, .12)
        slab(m, f, WHITE, s0, s1, -5.02, -4.3, .1)
        slab(m, f, WHITE, s0, s1, -4.3, -4.2, .15)
        slab(m, f, WHITE, s0, s1, -4.2, -4.1, .11)
        if panels and not m.full:                         # from afar one band
            quad(m, f, panels, s0 + .07, s1 - .07, -4.92, -4.46, .13)
        if panels and m.full:
            count = max(1, round((s1 - s0) / .82))
            for k in range(count):
                c, half = s0 + (s1 - s0) * (k + .5) / count, (s1 - s0) / count / 2 - .07
                quad(m, f, panels, c - half, c + half, -4.92, -4.46, .122)
