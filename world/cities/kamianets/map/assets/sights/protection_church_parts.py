"""Parts of the church of the Protection: its own plan, courses that break round corners, onion domes, drums,
painted saints, the porches on two columns.

Plan: `at(s, o)` is `s` metres from the front towards the altar and `o` metres to the right of the axis for one
who enters (south-west). Heights are metres over the ground at the altar.
"""
import math

from castle_parts import Opening
from nevsky_parts import arc, archivolt, bar, collar, offset, polar, prism
from sight_kit import DOWN, UP, Frame, annulus, circle, lathe, ring
from sky import crucifix, drawn, knit, sky

WHITE, BRIGHT, CEMENT = 'plaster_worn__e8e4dc', 'plaster_worn__f3f2ef', 'plaster_worn__bdb8ad'
RED, TENT, ZINC = 'roof_tin__8a2436', 'roof_metal_tile__8a2a3c', 'roof_tin__8d9091'
GOLD = ('metal_painted__c8ae5c', 'metal_painted__b79c4e', 'metal_painted__d3bd72')
GILT, BLUE, SKY = 'metal_painted__d0ac48', 'glass__2c58a8', 'plain__7fb0dc'
GLASS, FRAME, DOOR = 'glass__23272c', 'wood_raw__7a5238', 'wood_planks__3a2620'
STONE = 'plaster_worn__cbccce'
GREY, IRON, FLOOR = 'plaster_worn__777d84', 'metal_painted__26292b', 'floor_stone_plinth__a19d94'

# An onion dome as photograph 02 shows it: share of the widest radius, share of the height.
ONION = ((.87, 0), (.97, .1), (1, .2), (.99, .28), (.965, .35), (.89, .42), (.8, .48), (.66, .54), (.53, .6),
         (.41, .655), (.32, .71), (.22, .77), (.15, .83), (.085, .91), (.035, 1))


class Plan:
    """The axis of the church: its front middle and the direction to the altar."""

    def __init__(self, start, d):
        size = math.hypot(*d)
        self.c, self.d = start, (d[0] / size, d[1] / size)
        self.n = (-self.d[1], self.d[0])
        self.az = math.atan2(self.d[1], self.d[0])

    def at(self, s, o=0.0):
        return self.c[0] + self.d[0] * s + self.n[0] * o, self.c[1] + self.d[1] * s + self.n[1] * o

    def ring(self, *points):
        return [self.at(*p) for p in points]

    def side(self, s, o, k):
        """A frame of 2 m through (s, o) that looks to the front (0), the right (1), the altar (2) or the left (3)."""
        ds, do = ((0, 1), (1, 0), (0, -1), (-1, 0))[k]
        return Frame(self.at(s - ds, o - do), self.at(s + ds, o + do))


def sides(outline):
    """(frame, left corner stands in, right corner stands out) of every side of an outline."""
    frames = [Frame(a, b) for a, b in zip(outline, outline[1:] + outline[:1])]
    out = lambda f, g: f.d[0] * g.n[0] + f.d[1] * g.n[1] > 0
    return [(f, not out(e, f), out(f, g)) for e, f, g in zip(frames[-1:] + frames[:-1], frames, frames[1:] + frames[:1])]


def course(m, mat, side, y0, y1, o, gaps=()):
    """A moulding along one side; at its ends it meets those of the neighbours. `gaps`: (from, to) left free."""
    f, inner, outer = side
    s, end = -f.length / 2 + (o if inner else 0), f.length / 2 + (o if outer else 0)
    for a, b in sorted(gaps):
        f.block(m, mat, s, a, y0, y1, -.05, o)
        s = b
    f.block(m, mat, s, end, y0, y1, -.05, o)


def cornice(m, side, y, gaps=(), arches=(), metal=RED):
    """String, dentils and three widening courses under a metal edge; y is the height of the string.

    gaps: where all above the string gives way to gables; arches: where the string stops at an archivolt."""
    top = ((.95, 1.2, .3), (1.2, 1.45, .48), (1.45, 1.65, .64))
    for y0, y1, o in ((0, .28, .12), (.28, .42, .2), *top) if m.full else ((0, .4, .16), (.95, 1.65, .55)):
        course(m, WHITE, side, y + y0, y + y1, o, gaps if y0 > .5 else arches)
    course(m, metal, side, y + 1.65, y + 1.71, .7, gaps)
    f = side[0]
    count = int(f.length / .58) if m.full else 0
    for k in range(count):
        s = (k + .5) * f.length / count - f.length / 2
        if not any(a - .15 < s < b + .15 for a, b in gaps):
            f.block(m, WHITE, s - .15, s + .15, y + .64, y + .92, -.05, .24)


def onion(m, c, y, r, height, turn=0.0, parts=32):
    """A gilded onion of diamond plates over its drum, a ball and the cross are apart. The plates of each tone are knitted
    together: loose, those of a small dome are gone at 150 m, long before its cross."""
    had = drawn(m)
    rows = ONION if m.full else ONION[::3] + ONION[-1:]
    n = parts if m.full else 10
    step = 2 * math.pi / n

    def at(j, k):
        size, h = rows[j]
        (r0, h0), (r1, h1) = rows[max(j - 1, 0)], rows[min(j + 1, len(rows) - 1)]
        slope = ((h1 - h0) * height, (r0 - r1) * r)
        long, a = math.hypot(*slope), turn + (k + j % 2 / 2) * step
        flat = slope[0] / long
        return ((c[0] + r * size * math.cos(a), y + height * h, c[1] + r * size * math.sin(a)),
                (flat * math.cos(a), slope[1] / long, flat * math.sin(a)))

    def plate(row, column, *corners):
        pts, normals = zip(*(at(*p) for p in corners))
        mat = GOLD[(row * 5 + column * 3 + column // 4) % 3] if m.full else GOLD[0]
        m.face(mat, list(pts), normals[0], None, list(normals) if m.full else None)
    for j in range(len(rows) - 1):
        for k in range(n):
            plate(j, k, (j, k), (j, k + 1), (j + 1, k + j % 2))
            plate(j + 1, k, (j + 1, k), (j + 1, k + 1), (j, k + 1 - j % 2))
    annulus(m, GOLD[1], c, .1, r * ONION[0][0], y, n, DOWN, turn)
    knit(m, had, *GOLD)


def crowned(m, p, c, y, height):
    """A ball and a gilded cross with three bars across the church, rings at its ends."""
    lathe(m, GILT, c, y, [(.05, -.3), (height * .035, -.1), (height * .062, 0), (height * .062, .12), (height * .03, .25)], 8)
    t = sky(m, height * .042)
    put = lambda s, h: (c[0] + p.n[0] * s, y + h * height, c[1] + p.n[1] * s)
    upper = [(.87 * height, .1 * height)] if m.full else []
    crucifix(m, GILT, c, y, p.n, height, [*upper, (.74 * height, .22 * height)], height * .042)
    if m.full:
        m.beam(GILT, put(-.1 * height, .33), put(.1 * height, .21), t)
    for s, h in ((0, 1), (-.22, .74), (.22, .74)) if m.full else ():
        spots = [(s + .03 * math.cos(a), h + .03 * math.sin(a)) for a in (math.pi * k / 4 for k in range(9))]
        bar(m, GILT, [put(u * height, v) for u, v in spots], t * .5)


def main_dome(m, p, c, y):
    """Octagon with framed panels, a drum with eight windows, the great onion."""
    turn, step = p.az + math.pi / 8, math.pi / 4
    eight = circle(c, 3.75, 8, turn)
    prism(m, WHITE, eight, y - .4, y + 2.15)
    prism(m, RED, offset(eight, .1), y + 2.15, y + 2.23)
    collar(m, RED, circle(c, 3.0, 8, turn), offset(eight, .1), y + 2.23, y + 2.45, 1)
    for a, b in zip(eight, eight[1:] + eight[:1]) if m.full else ():
        f = Frame(a, b)
        for s0, s1, y0, y1 in ((-1.1, 1.1, 1.75, 1.83), (-1.1, 1.1, 1.05, 1.13), (-1.1, -1.02, 1.13, 1.75),
                               (1.02, 1.1, 1.13, 1.75)):
            f.block(m, BRIGHT, s0, s1, y + y0, y + y1, -.02, .05)
    n, r = (24 if m.full else 16), 3.2
    windows = [Opening(math.degrees(p.az + k * step), y + 2.85, .6, 2.3, .29, back=GLASS, deep=.28) for k in range(8)]
    ring(m, WHITE, c, [(r, y + 2.1), (r, y + 6.6)], n, windows, turn=p.az + math.pi / n)
    ring(m, WHITE, c, [(r, y + 6.6), (3.24, y + 6.8), (3.5, y + 7.2), (3.5, y + 7.35)], n, turn=p.az + math.pi / n)
    annulus(m, WHITE, c, 3.0, 3.5, y + 7.34, n, UP, p.az + math.pi / n)
    for k in range(8) if m.full else ():
        a = p.az + k * step
        x, z = polar(c, r - .015, a)
        f = Frame((x - math.sin(a), z + math.cos(a)), (x + math.sin(a), z - math.cos(a)))
        archivolt(m, f, BRIGHT, 0, y + 4.85, .4, .4, .13, .1)
        for s in (-.47, .47):
            f.block(m, BRIGHT, s - .1, s + .1, y + 4.66, y + 4.85, -.05, .12)
        glazing(m, f, 0, y + 2.85, y + 5.05, .6, -.24)
    onion(m, c, y + 7.35, 3.56, 7.2, p.az, 40)
    crowned(m, p, c, y + 14.75, 3.2)


def glazing(m, f, s, y0, y1, w, o, rows=6):
    """Brown bars of a window behind the face of its wall."""
    if m.full:
        f.wall(m, FRAME, s - .025, s + .025, y0, y1, o)
        for k in range(1, rows):
            y = y0 + (y1 - y0) * k / rows
            f.wall(m, FRAME, s - w / 2, s + w / 2, y - .02, y + .02, o + .015)


def hood(m, f, s, y, half):
    """The moulding over an arched window: an arch on two short shoulders, a small peak on top."""
    archivolt(m, f, BRIGHT, s, y, half, half, .24, .2)
    if m.full:
        for t in (-half - .15, half + .15):
            f.block(m, BRIGHT, s + t - .2, s + t + .2, y - .22, y, -.05, .24)
        f.shape(m, BRIGHT, [(s - .16, y + half + .2), (s + .16, y + half + .2), (s, y + half + .42)], .22, .25)


def saint(m, f, s, y, height, o, robe='plain__2f4a96', cloak='plain__9c2f34'):
    """A painted figure in a long robe before a blue sky, flat: seen in the niche of the altar wall."""
    k = height / 2.6
    for mat, pts, d in ((robe, ((-.3, 0), (.3, 0), (.36, 1.2), (.24, 2.0), (-.24, 2.0), (-.36, 1.2)), 0),
                        (cloak, ((-.4, 1.05), (0, 1.5), (.4, 1.05), (.3, 1.95), (.1, 2.12), (-.1, 2.12), (-.3, 1.95)), .03),
                        ('plain__d8b45a', [(.25 * math.cos(a), 2.3 + .25 * math.sin(a)) for a in ngon(10)], .015),
                        ('plain__d2a583', [(.11 * math.cos(a), 2.29 + .14 * math.sin(a)) for a in ngon(8)], .045)):
        f.shape(m, mat, [(s + x * k, y + h * k) for x, h in pts], o + d)


def ngon(n, turn=0.0):
    return [turn + 2 * math.pi * k / n for k in range(n)]


def octagon(m, f, s, y, blind):
    """An eight-sided window of the attic in a white frame; some are blind."""
    pts = lambda r: [(s + r * math.cos(a), y + r * math.sin(a)) for a in ngon(8, math.pi / 8)]
    f.shape(m, BRIGHT, pts(.74), .07, .1)
    if not blind:
        f.shape(m, GLASS, pts(.58), .09)
        for a in ngon(4, 0) if m.full else ():
            x, h = .54 * math.cos(a / 2), .54 * math.sin(a / 2)
            m.beam(BRIGHT, f.p(s - x, y - h, .1), f.p(s + x, y + h, .1), .05)


def porch(m, f, y, floor, foot, deep, high=.95, stone=GREY):
    """A gabled porch `deep` metres deep on two columns: a double arch with a hanging middle, scrolls, a case with an icon.

    f: the wall, y: zero height, floor: height of its floor, foot: how deep the pedestals go,
    high: their top, stone: their colour."""
    front, h = Frame(f.at(-1, deep), f.at(1, deep)), lambda v: y + v
    for s in (-2.25, 2.25):
        c = f.at(s, deep - .3)
        f.block(m, stone, s - .42, s + .42, foot, h(high), deep - .72, deep + .12)
        lathe(m, BRIGHT, c, h(high), [(.36, 0), (.36, .1), (.31, .16), (.29, 3.5 - high), (.34, 3.55 - high)], 14)
        f.block(m, BRIGHT, s - .38, s + .38, h(3.52), h(3.7), deep - .68, deep + .08)
        f.block(m, BRIGHT, s - .45, s + .45, h(3.7), h(3.92), deep - .75, deep + .15)
        f.block(m, BRIGHT, s - .4, s + .4, h(3.6), h(3.92), -.05, .2)
        m.solid(f.at(s - .4, deep - .3), f.at(s + .4, deep - .3), .4, foot, h(4))
    left = [(s - 1.0, v) for s, v in arc(.95, h(3.92), .85, 8 if m.full else 3)]
    right = [(-s, v) for s, v in reversed(left)]
    face = [(-2.6, h(3.92)), *left, (-.05, h(3.72)), (.05, h(3.72)), *right, (2.6, h(3.92)), (2.6, h(4.95)),
            (.55, h(5.98)), (-.55, h(5.98)), (-2.6, h(4.95))]
    front.shape(m, WHITE, face, 0, .4)
    for k in (-1, 1):
        a, b = f.at(k * 2.6, 0), f.at(k * 2.6, deep - .4)
        g = Frame(b, a) if k > 0 else Frame(a, b)
        half = g.length / 2
        g.shape(m, WHITE, [(-half, h(3.92)), *arc(half - .12, h(3.92), .72, 8 if m.full else 3), (half, h(3.92)),
                           (half, h(4.95)), (-half, h(4.95))], 0, .4)
        g.block(m, WHITE, -half, half + .1, h(4.85), h(5.02), -.05, .22)
        slope(m, f, k, h(4.93), deep)
        m.beam(BRIGHT, f.p(k * 2.97, h(4.79), deep + .13), f.p(k * .5, h(6.06), deep + .13), .28, .2)
        if m.full:
            scroll(m, front, k, y)
            archivolt(m, front, BRIGHT, k * 1.0, h(3.92), .95, .85, .13, .06, 10)
    archivolt(m, front, BRIGHT, 0, h(3.95), 1.97, 1.12, .12, .1, 14)
    front.shape(m, BRIGHT, [(.17 * math.cos(a), h(4.72) + .17 * math.sin(a)) for a in ngon(10)], .1, .15)
    f.block(m, WHITE, -.55, .55, h(5.25), h(6.72), deep - .4, deep + .2)
    f.block(m, BRIGHT, -.68, .68, h(6.72), h(6.86), deep - .5, deep + .34)
    front.shape(m, BRIGHT, [(s, h(6.86) + (v - h(6.86)) * .7) for s, v in arc(.42, h(6.86), .42, 8)], .1, .3)
    front.wall(m, IRON, -.32, .32, h(5.42), h(6.55), .22)
    front.wall(m, SKY, -.26, .26, h(5.48), h(6.49), .24)
    if m.full:
        saint(m, front, 0, h(5.5), 1.0, .26)
        m.beam(GILT, front.p(0, h(7.1), -.05), front.p(0, h(7.95), -.05), .05)
        m.beam(GILT, front.p(-.2, h(7.65), -.05), front.p(.2, h(7.65), -.05), .05)
    f.block(m, FLOOR, -2.72, 2.72, foot, h(floor), .02, deep + .2)
    m.deck(2.7, (*f.at(0, 0), h(floor)), (*f.at(0, deep + .2), h(floor)))


def slope(m, f, k, y, deep):
    """One side of the porch roof, a sheet over boards; before the gable it ends at the case of the icon."""
    rise, case, end = 1.54 / 2.95, .54, deep + .3
    put = lambda s, o, v=0: f.p(k * s, y + rise * (2.95 - s) - v, o)
    for mat, v, up in ((ZINC, 0, 1), (WHITE, .07, -1)):
        out = (f.d[0] * k * up, 2 * up, f.d[1] * k * up)
        m.face(mat, [put(2.95, 0, v), put(2.95, deep - .38, v), put(0, deep - .38, v), put(0, 0, v)], out)
        m.face(mat, [put(2.95, deep - .38, v), put(2.95, end, v), put(case, end, v), put(case, deep - .38, v)], out)
    m.face(ZINC, [put(2.95, 0), put(2.95, end), put(2.95, end, .07), put(2.95, 0, .07)], (f.d[0] * k, 0, f.d[1] * k))
    m.face(ZINC, [put(2.95, end), put(case, end), put(case, end, .07), put(2.95, end, .07)], f.out)
    m.face(ZINC, [put(case, deep), put(case, end), put(case, end, .07), put(case, deep, .07)], (-f.d[0] * k, 0, -f.d[1] * k))


def scroll(m, f, k, y):
    """A leaf scroll in the corner of the gable."""
    curl = [(.78 + .3 * (1 - t / 13) * math.cos(t * .75) + .1, 5.42 + .26 * (1 - t / 13) * math.sin(t * .75)) for t in range(11)]
    tail = [(1.18, 5.42), (1.35, 5.2), (1.55, 5.18), (1.72, 5.05), (1.95, 5.02)]
    for pts in (curl, tail, [(1.5, 5.19), (1.62, 5.32), (1.74, 5.24)]):
        bar(m, BRIGHT, [f.p(k * s, y + h, .03) for s, h in pts], .09)


def doorway(m, f, y0, y1, half, o=.12):
    """Two dark leaves between jambs that stand before the wall."""
    for s in (-half - .1, half + .1):
        f.block(m, WHITE, s - .12, s + .12, y0, y1 + .2, 0, o + .22)
    f.block(m, WHITE, -half, half, y1, y1 + .2, 0, o + .22)
    f.block(m, DOOR, -half, -.015, y0, y1, 0, o + .06)
    f.block(m, DOOR, .015, half, y0, y1, 0, o + .06)
    f.block(m, DOOR, -.02, .02, y0, y1, 0, o + .03)
    for s in (-half / 2, half / 2) if m.full else ():
        for a, b in ((.15, .42), (.5, .92)):
            f.block(m, DOOR, s - half * .32, s + half * .32, y0 + (y1 - y0) * a, y0 + (y1 - y0) * b, o, o + .09)


