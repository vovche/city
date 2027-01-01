"""The main door of the villa at Sitsynskoho street 2, its stairs, the paved way, the kerb wall and the lawn behind it;
the iron railings of the roof.

The ground of the way is a pad of the terrain (prev/sitsynskoho-2/pads.json); the turf between the kerb wall and the
natural slope belongs to the model. Seen in sic/01 of 2013: twelve steps between pink cheeks with two posts, three small
steps beside them up to the lawn, slabs of the way, the wall of split stone.
"""
import math

from lesi_38_parts import Wall
from sight_kit import UP, bush, shade
from sitsynskoho_2_parts import GLASS, IRON, LINE, LOW, ZERO, oval

DOOR = .66                                                  # half of the opening
LEAF, PINK, STONE = 'wood_planks__4a2523', 'plaster_worn__c98db3', 'stone_plinth__77726a'
SLABS, SPLIT, LAWN, CAP = 'floor_stone_plinth__8b877e', 'limestone_slab__98937f', 'green_lawn', 'plaster_worn__85897c'
LANDING, STEPS, RISE, TREAD, DEEP = -.5, 12, .1475, .31, 1.0
MIDDLE, HALF, CHEEK, SIDE = .3, .85, .34, 1.75                     # the stairs lie a little right of the door
KERB = ((16.8, 5.55), (17.9, 9.0), (18.75, 12.6), (19.8, 17.2), (20.3, 22.0), (20.55, 25.6))
SIDE_Y, LEVEL, FAR_X, CREST, FIRST, LAST = -1.79, -1.04, 8.6, 12.0, .3, 23.0
STREET = 28.4                                               # the slabs end at the edge of the carriageway


def door(m, f, s):
    """Two brown leaves with panels, a pale light over them."""
    o = -.37
    if not m.full:
        f.block(m, LEAF, s - DOOR, s + DOOR, -.5, 1.6, o - .1, .05)
        return
    block = lambda mat, a, b, c, d, q: f.block(m, mat, s + a, s + b, c, d, o - .005, o + q)
    for a, b, c, d in ((-DOOR, -DOOR + .09, -.5, 2.27), (DOOR - .09, DOOR, -.5, 2.27),
                       (-DOOR + .09, DOOR - .09, 2.17, 2.27), (-DOOR + .09, DOOR - .09, 1.56, 1.68)):
        block(LEAF, a, b, c, d, .12)
    block(LEAF, -DOOR, DOOR, 1.6, 1.65, .18)
    f.block(m, LINE, s - DOOR + .09, s + DOOR - .09, 1.68, 2.17, o - .005, o + .03)
    f.block(m, 'glass__6b4a3a', s - DOOR + .13, s + DOOR - .13, 1.72, 2.13, o - .005, o + .055)
    for k in (-1, 1):
        a, b = sorted((k * .012, k * (DOOR - .09)))
        block(LEAF, a, b, -.5, 1.56, .06)
        a, b = sorted((k * .1, k * (DOOR - .17)))
        for c, d in ((-.36, .1), (.2, .62), (.72, 1.44)):
            block(shade(LEAF, .7), a, b, c, d, .08)
            block(shade(LEAF, 1.15), a + .04, b - .04, c + .04, d - .04, .1)
    f.block(m, 'metal_painted__a58a55', s + .04, s + .06, .42, .62, o + .05, o + .1)
    f.block(m, STONE, s - DOOR, s + DOOR, -.9, -.47, o - .02, .02)


def lantern_over(m, f, s):
    if m.full:
        f.tube(m, IRON, [(s, 2.62, 0), (s, 2.62, .3), (s, 2.55, .3)], .03)
        f.block(m, IRON, s - .1, s + .1, 2.5, 2.55, .2, .4)
        f.block(m, GLASS, s - .07, s + .07, 2.3, 2.5, .23, .37)
        for a in (-.07, .07):
            for b in (.23, .37):
                f.tube(m, IRON, [(s + a, 2.28, b), (s + a, 2.52, b)], .018)
        f.block(m, IRON, s - .08, s + .08, 2.27, 2.3, .22, .38)


def stairs(m, f, grade):
    """Twelve steps straight out of the door between sloping cheeks, the three side steps and their landing."""
    s = f.length / 2 + MIDDLE
    count = STEPS - 1 if m.full else 4
    f.block(m, STONE, s - HALF, s + HALF, LOW, LANDING, .01, DEEP)
    rise, tread = RISE * (STEPS - 1) / count, TREAD * (STEPS - 1) / count
    for k in range(1, count + 1):
        y, o = LANDING - rise * k, DEEP + tread * (k - 1)
        f.block(m, STONE, s - HALF, s + HALF, LOW, y - .05, o, o + tread)
        f.block(m, shade(STONE, .86), s - HALF, s + HALF, y - .05, y, o - .02, o + tread + .02)
    end = DEEP + TREAD * (STEPS - 1)
    low = LANDING - RISE * STEPS
    spot = lambda o, y: (*f.at(s, o), ZERO + y)
    m.deck(HALF - .04, spot(-.2, LANDING), spot(DEEP, LANDING), spot(end, LANDING - RISE * (STEPS - 1)),
           spot(end + .3, low))
    for side in (-1, 1):
        a = s + side * (HALF + CHEEK / 2)
        cheek(m, f, a, end, low)
        post(m, f, a + side * .06, end + .2, low)
        m.solid(f.at(a, .1), f.at(a, end + .45), CHEEK / 2 + .02, ZERO + LOW, ZERO + LANDING + .5)
    left = s - HALF - CHEEK
    for k, o in enumerate((3.05, 2.7, 2.35)):
        f.block(m, STONE, left - SIDE, left, LOW, low + .16 * (k + 1), -.1 if k == 2 else o - .36, o)
    m.deck(SIDE / 2 - .04, *((*f.at(left - SIDE / 2, o), ZERO + y)
                                 for o, y in ((.15, SIDE_Y), (2.35, SIDE_Y), (3.3, low))))
    if m.full:
        f.block(m, STONE, left - 1.5, left - .9, low - .5, low + .1, 3.12, 3.5)
        f.block(m, shade(PINK, .85), left - .3, left - .06, SIDE_Y - .1, SIDE_Y + .42, 1.7, 1.94)


def cheek(m, f, s, end, low):
    """A pink wall that follows the steps, a dark strip along its back."""
    g = Wall(f.at(s, 0), f.at(s, end + .1), ZERO)
    line = [(.02, LANDING + .08), (DEEP + .15, LANDING + .08), (end + .1, low + .62)]
    g.shape(m, PINK, [(.02, LOW), (end + .1, LOW), *line[::-1]], CHEEK / 2, CHEEK)
    if m.full:
        strip = [(a, y - .1) for a, y in line] + [(a, y + .025) for a, y in line[::-1]]
        g.shape(m, CAP, strip, .08, .16)


def post(m, f, s, o, low):
    """The waisted post at the foot of a cheek."""
    for half, y0, y1 in ((.27, low - .6, low + .22), (.22, low + .22, low + .55), (.28, low + .55, low + .74),
                         (.2, low + .74, low + .8)):
        f.block(m, PINK, s - half, s + half, y0, y1, o - half, o + half)
    f.solid(m, s - .28, s + .28, low - .6, low + .9, o, .28)


# --- the garden ---
def along(line, d):
    for (x0, d0), (x1, d1) in zip(line, line[1:]):
        if d <= d1:
            return x0 + (x1 - x0) * max(0, d - d0) / (d1 - d0)
    return line[-1][0]


class Turf:
    """Heights (over the foot of the house) of the way, of the kerb wall and of the lawn behind it."""

    def __init__(self, plan, grade):
        self.plan, self.grade = plan, grade

    def ground(self, x, d):
        return self.grade(*self.plan(x, d)) - ZERO

    def edge(self, d):
        """Where the lawn ends on the right: at the walls, at the landing of the side steps, behind the kerb wall."""
        if d < 3.23:
            return 13.18 + max(0, d - .56) if d < 2.25 else 14.87 - .224 * (d - 2.25)
        return d + 11.42 if d < KERB[0][1] else along(KERB, d) - .12

    def kerb(self, d):
        """Top of the wall: half a metre over the ground, running out before the street."""
        fade, high = min(1, max(0, (d - KERB[0][1]) / 5)), .08 + .44 * min(1, max(0, (KERB[-1][1] - d) / 5))
        return (SIDE_Y + .05) * (1 - fade) + (self.ground(along(KERB, d) + .6, d) + high) * fade

    def lawn(self, x, d):
        """Level along the front, a short slope to the landing; further out an even slope from the kerb wall."""
        base = self.ground(FAR_X, d) - .02
        t = min(1, max(0, (self.edge(d) - x) / (self.edge(d) - FAR_X)))
        away = math.hypot(max(0, (11.42 + d if d < 3.23 else self.edge(d)) - x), max(0, 17.89 - x - d)) * math.sqrt(.5)
        near = SIDE_Y - .02 + (LEVEL * (1 - t) + base * t - SIDE_Y + .02) * min(1, away / 1.5)
        far = (self.kerb(d) - .07) * (1 - t) + base * t
        mix = min(1, max(0, (d - KERB[0][1]) / 4))
        return max(near * (1 - mix) + far * mix, self.ground(x, d) + .05)


def yard(m, plan, grade):
    turf = Turf(plan, grade)
    lawn(m, plan, turf)
    way(m, plan, turf)
    kerb(m, plan, turf)
    for x, d, high in ((22.9, 2.9, 1.5), (24.2, 3.7, 1.5), (23.7, 1.6, 1.6), (13.7, 4.6, 2.3)):
        bush(m, plan(x, d), high)


def lawn(m, plan, turf):
    rows = 16 if m.full else 5
    depths = sorted({FIRST, .56, 1.4, 2.25, 3.23, 4.4, *(KERB[0][1] + (LAST - KERB[0][1]) * k / rows
                                                               for k in range(rows + 1))})
    spot = {}
    for j, d in enumerate(depths):
        right, crest = turf.edge(d), CREST + .065 * d       # the terrain bends at the crest: a row of points there
        short = min(1.5, (right - crest) * .7)
        xs = [right, right - short, crest, FAR_X]
        if m.full:
            xs = [right, right - short / 2, right - short, (right - short + crest) / 2, crest, 11.0, 9.8, FAR_X]
        for k, x in enumerate(xs):
            last = k == len(xs) - 1 or j == len(depths) - 1
            spot[j, k] = plan.p(x, d, turf.ground(x, d) - .06 if last else turf.lawn(x, d))
    for j in range(len(depths) - 1):
        for k in range(len(xs) - 1):
            a, b, c, e = (spot[q] for q in ((j, k), (j, k + 1), (j + 1, k + 1), (j + 1, k)))
            m.face(LAWN, [a, b, c], UP)
            m.face(LAWN, [a, c, e], UP)
    corner = [(turf.edge(2.25), 2.25), (15.64, 2.25), (turf.edge(3.23), 3.23)]     # between the tower and the landing
    m.face(LAWN, [plan.p(x, d, turf.lawn(x, d)) for x, d in corner], UP)
    for d in (.95, 1.9, *(3.1 + 1.15 * k for k in range(17))):
        right = turf.edge(d) - (.6 if d < 2.29 else .3)
        xs = [right, right - .6, right - 1.2, *(right - 1.2 + (FAR_X + 1.8 - right) * k / 4 for k in range(1, 5))]
        m.deck(.6, *((*plan(x, d), ZERO + turf.lawn(x, d)) for x in xs))


def way(m, plan, turf):
    """Worn slabs from the street to the steps, on the ground."""
    rows, cols = (20, 4) if m.full else (6, 1)

    def p(j, k):
        d = 5.2 + (STREET - 5.2) * j / rows
        x = along(KERB, d) + .1 + 4.3 * k / cols
        return plan.p(x, d, turf.ground(x, d) + .04)
    for j in range(rows):
        for k in range(cols):
            m.face(SLABS, [p(j, k), p(j, k + 1), p(j + 1, k + 1)], UP)
            m.face(SLABS, [p(j, k), p(j + 1, k + 1), p(j + 1, k)], UP)


def kerb(m, plan, turf):
    """The low wall of split stone: a sloping core, stones of uneven length in its face, long flat stones on top."""
    for n, ((x0, d0), (x1, d1)) in enumerate(zip(KERB, KERB[1:])):
        f = plan.wall((x1, d1), (x0, d0))                   # seen from the way: the street on the left
        top = lambda s: turf.kerb(d1 + (d0 - d1) * min(1, max(0, s / f.length)))
        cuts = [f.length * k / 6 for k in range(7)]
        f.shape(m, shade(SPLIT, .72), [(0, top(0) - 1.4), (f.length, top(f.length) - 1.4),
                                       *((s, top(s) - .06) for s in cuts[::-1])], .17, .34)
        stones(m, f, top, 7 * n + 1)
        m.solid(plan(x0, d0), plan(x1, d1), .27, ZERO + turf.kerb((d0 + d1) / 2) - 1.2,
                ZERO + turf.kerb((d0 + d1) / 2) + .05)


def stones(m, f, top, seed):
    """Split stones of uneven size: flat ones on top, below them heaps of one to four that never line up."""
    chance = lambda k: (seed * .37 + k * .618 + .31 * math.sin(k * 2.7 + seed)) % 1

    def stone(k, a, b, high, low, face, deep):
        lean = .025 * (chance(k + 5) - .5) if high else 0
        f.shape(m, shade(SPLIT, (1, .9, 1.07, .96)[k % 4]),
                [(a, top(a) - low), (b, top(b) - low - lean), (b, top(b) - high - lean), (a, top(a) - high)],
                face, deep)
    for flat in (True, False) if m.full else (True,):
        s, k = 0.0, 0 if flat else 50
        while s < f.length - .01:
            end = s + ((.35 if flat else .2) + .4 * chance(k) if m.full else 9)
            end = f.length if end > f.length - .25 else end
            a, b, k = s + .006, end - .006, k + 1
            if flat:
                stone(k, a, b, 0, .075 + .04 * chance(k + 9), .22 + .04 * chance(k + 2), .46)
            high = .13
            while not flat and high < .95:
                k += 1
                tall = .12 + .24 * chance(k + 3)
                stone(k, a, b, high, high + tall, .2 + .045 * chance(k), .1)
                high += tall + .025
            s = end


def rail(m, plan, a, b, y, high, step, arches=False):
    """An iron railing along the plan from a to b; its arches cross each other like in the photographs."""
    f = plan.wall(a, b)
    rods = ((0, .025), (high, .025)) if arches else ((.06, .025), (high - .06, .025))
    for h, w in rods if m.full else ((high * .5, .06),):
        f.tube(m, IRON, [(0, y + h, 0), (f.length, y + h, 0)], w)
    count = max(1, round(f.length / step))
    for k in range(count + 1) if m.full else ():
        s = f.length * k / count
        tall = high + (.12 if arches or k % 3 == 0 else -.06)
        f.tube(m, IRON, [(s, y - .12, 0), (s, y + tall, 0)], .022)
        f.block(m, IRON, s - .03, s + .03, y + tall - .03, y + tall + .03, -.03, .03)
        if arches and k < count:
            wide = f.length / count
            pts = [(s + wide * q / 4, y + .02 + (high - .04) * math.sin(math.pi * q / 4) ** .7, .012)
                   for q in range(5)]
            f.tube(m, IRON, pts, .016)
        elif k < count:
            f.shape(m, IRON, oval(s + f.length / count / 2, y + high / 2, .05, .1, 6), .01, .02)
