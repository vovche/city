"""Portals of the cathedral of Alexander Nevsky: columns, icons, carved doors and stairs."""
import math

from nevsky_parts import (DOOR, GILT, GRANITE, IRON, POLISHED, SEAM, STEP, WHITE, arc, archivolt, strip)
from sight_kit import DOWN, Frame, lathe

CARVED = 'wood_planks__82562f'


def stairs(m, grade, f, y, inner, outer, half, spread=1.0, rise=.16, run=.32):
    """A landing at height y before a door, steps down to the ground: on three sides, or ahead only (spread 0)."""
    n = 0
    while y - n * rise > grade(*f.at(0, outer + n * run)) + .05 and n < 40:
        n += 1
    low = min(grade(*f.at(s, outer + n * run)) for s in (-half - n * run * spread, 0, half + n * run * spread)) - .8
    for k in range(n + 1) if m.full else (0, n // 3, 2 * n // 3):
        wide, far = half + k * max(run * spread, .02), outer + k * run
        f.block(m, STEP, -wide, wide, low - k * .03, y - k * rise, inner - .3, far)
    end = f.at(0, outer + n * run)
    m.deck(half, (*f.at(0, inner), y), (*f.at(0, outer), y), (*end, max(grade(*end), y - n * rise)))
    for sign in (-1, 1) if n and spread == 1 else ():
        side, mid = f.at(sign * (half + n * run), (inner + outer) / 2 + .3), f.at(sign * half, (inner + outer) / 2 + .3)
        m.deck((outer - inner) / 2 - .3, (*mid, y), (*side, max(grade(*side), y - n * rise)))
        inside, corner = f.at(sign * (half - .2), outer - .2), f.at(sign * (half + n * run), outer + n * run)
        m.deck(n * run * .4, (*inside, y), (*corner, max(grade(*corner), y - n * rise)))
    if n and spread < 1 and n > 5:                             # flanks of a long flight
        for k in range(0, n, 3):
            for sign in (-1, 1):
                s = sign * (half - .1)
                m.solid(f.at(s, (inner if not k else outer + (k - 3) * run)), f.at(s, outer + k * run), .1, low,
                        y - k * rise - .1)


def terrace(m, grade, f, y, low, inner, outer, half):
    """The west door: six steps on three sides, as in reality, down to a wide landing on a granite wall; from there a
    flight ahead to the ground, which lies lower on the map. It ends before the service road."""
    rise, run, count = .16, .3, 6
    level, wide, far = y - count * rise, 6.62, outer + (count - 1) * run + 1.0
    for k in range(count) if m.full else (0, 3):
        o = k * run
        f.block(m, STEP, -half - o, half + o, level - .1, y - k * rise, inner - .3, outer + o)
    f.block(m, GRANITE, -wide, wide, low, level - .12, inner - .8, far - .05)
    f.block(m, STEP, -wide - .05, wide + .05, level - .12, level, inner - .8, far)
    m.deck(half, (*f.at(0, inner), y), (*f.at(0, outer), y), (*f.at(0, outer + count * run), level))
    for s in (-1, 1):
        mid = (inner + outer) / 2
        m.deck((outer - inner) / 2, (*f.at(s * half, mid), y), (*f.at(s * (half + count * run), mid), level))
        m.deck(run * 2.4, (*f.at(s * (half - .2), outer - .2), y), (*f.at(s * (half + count * run), outer + count * run), level))
    m.deck((far - outer - 1.4) / 2, (*f.at(-wide, (far + outer + 1.4) / 2), level), (*f.at(wide, (far + outer + 1.4) / 2), level))
    stairs(m, grade, f, level, far - .3, far, half, 0, .165, .25)
    for s in (-1, 1):                                        # the wall of the landing beside the flight
        m.solid(f.at(s * half, far - .2), f.at(s * wide, far - .2), .15, low, level - .3)
        m.solid(f.at(s * (wide - .15), inner), f.at(s * (wide - .15), far), .15, low, level - .3)


def oval(m, f, s, y, w, h, o):
    """An icon in a white frame: gold ground, a dark robe and a face."""
    ring = lambda k, dy=0.0, tall=1.0: [(s + w * k * math.cos(math.pi * i / 8), y + dy + h * k * tall * math.sin(math.pi * i / 8))
                                        for i in range(16)]
    if m.full:
        f.shape(m, WHITE, ring(1.22), o + .06, .1)
    f.shape(m, GILT, ring(1), o + .09)
    if m.full:
        f.shape(m, 'plain__6d3a35', ring(.62, -h * .28, .95), o + .115)
        f.shape(m, 'plain__caa27c', ring(.3, h * .38), o + .115)


def door(m, f, floor, top, half, o):
    """Two dark carved leaves under a round head: three panels each, the middle one with a medallion."""
    leaf = [(half, floor)] + arc(half, top - half, half, 10)[::-1] + [(-half, floor)]
    f.shape(m, DOOR, leaf, o)
    if not m.full:
        return
    spring, w = top - half, half / 2
    tall = (spring - floor) / 3
    f.block(m, IRON, -.035, .035, floor, top - .04, o - .03, o + .06)
    for h in (floor + tall, floor + 2 * tall, spring):
        f.block(m, IRON, -half + .02, half - .02, h - .035, h + .035, o - .03, o + .05)
    for s in (-w, w):
        for k in range(3):
            carving(m, f, s, floor + tall * (k + .5), w - .1, tall / 2 - .1, o, k == 1)
        side = 1 if s > 0 else -1                            # scrolls in the round head
        hoop(m, f, side * .36, spring + .36, .2, .26, o + .02)
        hoop(m, f, side * .7, spring + .2, .11, .16, o + .02)


def hoop(m, f, s, y, r0, r1, o, tall=1.0, n=8):
    rows = [[(s + r * math.cos(2 * math.pi * i / n), y + r * tall * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
            for r in (r0, r1)]
    strip(m, f, IRON, *rows, o, o, f.out)


def carving(m, f, s, y, w, h, o, medallion):
    """Forged scrolls over one panel: curls towards the corners round an oval or a round medallion."""
    r, tall = (w * .56, 1.0) if medallion else (w * .4, 1.45)
    hoop(m, f, s, y, r, r + .05, o + .03, tall)
    f.shape(m, CARVED, [(s + r * .8 * math.cos(math.pi * i / 4), y + r * .8 * tall * math.sin(math.pi * i / 4))
                        for i in range(8)], o + .02)
    for u in (-1, 1):
        for v in (-1, 1):
            curl = [[(s + u * (w - q * math.cos(math.pi * i / 6)), y + v * (h - q * 1.3 * math.sin(math.pi * i / 6)))
                     for i in range(4)] for q in (w * .62, w * .62 + .05)]
            strip(m, f, IRON, *curl, o + .02, o + .02, f.out)


def cornice(m, f, half, eave, rise, inner, outer, n):
    """Three courses, each standing out over the next, that follow the round gable, turn level at its foot and
    run back along the sides; below them a string course at the height of the one on the corner blocks."""
    courses = ((0, .26, .2, .12), (.26, .46, .12, .06), (.46, .64, .06, 0)) if m.full else ((0, .3, .2, 0),)
    line = lambda d, o: [(-half - o, eave + .1 - d)] + arc(half - .4 - d, eave + .2 - d, rise, n) + [(half + o, eave + .1 - d)]
    for d0, d1, o, below in courses:
        strip(m, f, WHITE, line(d1, o), line(d0, o), outer + o, outer + o, f.out)
        strip(m, f, WHITE, line(d1, o), line(d1, o), outer + below, outer + o, DOWN)
        for s in (-1, 1):
            f.block(m, WHITE, *sorted((s * (half - .1), s * (half + o))), eave + .1 - d1, eave + .08 - d0, inner - .1,
                    outer + o - .005)
    for s in (-1, 1) if m.full else ():
        f.block(m, WHITE, *sorted((s * 1.9, s * (half + .1))), eave - 3.1, eave - 2.96, inner - .1, outer + .1)


def portal(m, f, y, inner, outer, half, floor, low, icons):
    """A white block with a round gable on pairs of black columns; the arch is edged with rough granite.

    inner and outer are the distances of the wall and of the front, `floor` the threshold."""
    at = lambda h: y + h
    gate, spring, eave, crown = 1.35, at(3.1), at(6.7), at(8.2)
    n = 10 if m.full else 4
    gable = [(half, eave)] + arc(half - .5, eave + .1, crown - eave - .1, n)[::-1] + [(-half, eave)]
    f.shape(m, WHITE, [(-half, spring)] + arc(gate, spring, gate, n) + [(half, spring)] + gable, outer)
    strip(m, f, WHITE, arc(gate, spring, gate, n), arc(gate, spring, gate, n), inner, outer, DOWN)
    for s in (-1, 1):
        a, b = f.at(s * half, inner if s < 0 else outer), f.at(s * half, outer if s < 0 else inner)
        m.panel(WHITE, a, b, spring, eave)
        f.block(m, GRANITE, *sorted((s * gate, s * (half + .06))), at(2.4), spring + .02, inner, outer + .07)
        f.block(m, GRANITE, *sorted((s * gate, s * (half + .1))), low, at(.68), inner, outer + .14)
        for k in (gate + .4, half - .42) if m.full else ():
            c = f.at(s * k, outer - .3)
            lathe(m, POLISHED, c, at(.68), [(.3, 0), (.3, .12), (.2, .24), (.19, 1.45), (.24, 1.5), (.3, 1.62), (.3, 1.73)], 8)
        if m.full:
            pot = f.at(s * (gate + half) / 2, outer - .12)
            lathe(m, 'stone_plinth__a79c86', pot, at(.68), [(.12, 0), (.2, .2), (.24, .34)], 6)
            lathe(m, 'plain__b5324a', pot, at(1.0), [(.2, 0), (.32, .15), (.2, .36), (.02, .42)], 6)
    roof = [(-half - .2, eave + .1)] + arc(half - .4, eave + .2, crown - eave - .02, n) + [(half + .2, eave + .1)]
    for a, b in zip(roof, roof[1:]):
        m.face(SEAM, [f.p(*a, outer + .2), f.p(*b, outer + .2), f.p(*b, inner - .25), f.p(*a, inner - .25)],
               (a[1] - b[1] and 0, 1, 0))
    cornice(m, f, half, eave, crown - eave - .02, inner, outer, n)
    ring = Frame(f.at(-1, outer), f.at(1, outer))
    archivolt(m, ring, GRANITE, 0, spring, gate - .02, gate - .02, .42, .1, 12)
    archivolt(m, ring, WHITE, 0, spring, gate + .42, gate + .42, .2, .06, 12)
    deep = .1
    if len(icons) > 1:                                       # the west door stands before the wall of the tower
        deep = .56
        f.shape(m, WHITE, [(-gate, floor)] + arc(gate, spring, gate, n) + [(gate, floor)], inner + .51)
    door(m, f, floor, at(3.95), 1.05, inner + deep)
    for icon in icons:
        oval(m, ring, icon[0], at(icon[1]), icon[2], icon[2] * 1.35, 0)
    if len(icons) == 1 and m.full:                           # relief crosses beside a single icon
        for s in (-1.68, 1.68):
            relief_cross(m, ring, s, at(5.62))


def relief_cross(m, f, s, y):
    """A bold cross with short bars across its ends and a ring behind the arms."""
    f.block(m, WHITE, s - .09, s + .09, y - .6, y + .6, -.02, .12)
    f.block(m, WHITE, s - .5, s + .5, y - .09, y + .09, -.02, .11)
    for e in (-1, 1):
        f.block(m, WHITE, s - .23, s + .23, y + e * .56 - .07, y + e * .56 + .07, -.02, .13)
        f.block(m, WHITE, *sorted((s + e * .4, s + e * .54)), y - .23, y + .23, -.02, .13)
    hoop = [[(s + r * math.cos(math.pi * i / 8), y + r * math.sin(math.pi * i / 8)) for i in range(17)] for r in (.27, .37)]
    strip(m, f, WHITE, *hoop, .07, .07, f.out)
    strip(m, f, WHITE, hoop[1], hoop[1], 0, .07, (0, 0, 0))
