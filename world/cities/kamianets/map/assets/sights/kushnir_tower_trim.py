"""Small things on the walls of the Kushnirska tower: ragged brickwork, bars, weeds. See kushnir_tower.py."""
import math

from sight_kit import sprout
from castle_kit import BRICK, STONE_DARK, lerp
from kushnir_tower_parts import GREEN, IRON, MOSSY, TIMBER, TOWN, WHITE
from kushnir_tower_plan import (DRUM, FIRST, FRONT, HEADS, LAST, PATCHES, R, SIDES, chance, hole, lift, on_front, on_wall,
                                plan, polar, spot, tops)

DAMP = 'stone_rubble__8a826c'
PANELS = {-137: (.62, .5, .75), -167: (.72, .55, .95), -188.5: (.68, .5, .85)}      # brick panels with a small hole in them


def tuft(m, c, y, r):
    sprout(m, GREEN if chance(*c) > .45 else MOSSY, c, y - .03, r * 1.3, r * 1.9, 5, c[0])


def courses(m, k, s, y, foot, size, gap=(0, 0), arched=False):
    """Bricks round an opening `gap` (width, height), course by course with uneven ends, a finger before the stone.

    size: half width, height below and above the middle; `arched`: a panel with a round top."""
    half, below, above = size
    count = round((below + above) / .14)
    high = (below + above) / count
    line = [p for p, _ in plan(0, True)]
    size = lambda i: math.dist(line[i % len(line)], line[(i + 1) % len(line)])
    joints = [-s - size(k - 1), -s, size(k) - s, size(k) + size(k + 1) - s]      # corners that a course has to follow
    for n in range(count):
        v0 = n * high - below
        v1, middle = v0 + high, v0 + high / 2
        round_ = math.sqrt(max(0.05, 1 - (max(0, middle) / above) ** 3)) if arched else 1
        ends = [sign * max(gap[0] / 2 + .04, half * round_ - (.12 if arched else .26) * chance(k + s, y + n, sign + 2))
                for sign in (-1, 1)]
        cuts = [v0, *(e for e in (-gap[1] / 2, gap[1] / 2) if v0 + .01 < e < v1 - .01), v1]
        for low, top in zip(cuts, cuts[1:]):
            beside = abs(low + top) / 2 < gap[1] / 2
            for a, b in ([(ends[0], -gap[0] / 2), (gap[0] / 2, ends[1])] if beside else [ends]):
                run = [a, *(j for j in joints if a + .01 < j < b - .01), b]
                for p, q in zip(run, run[1:]):
                    pts = [on_wall(k, s + u, y + v, foot, .025) for u, v in ((p, low), (q, low), (q, top), (p, top))]
                    m.face(BRICK, pts, (pts[0][2] - pts[1][2], 0, pts[1][0] - pts[0][0]))


def brickwork(m, foot):
    """The loopholes of the drum and of the side walls, and the patches between them."""
    names = [n for _, n in plan(0, True)]
    places = [(*spot(r[0], r[2]), r) for r in DRUM]
    places += [(names.index(name), r[0], r) for name, rows in SIDES.items() if name != 'front' for r in rows]
    for k, s, (d, y, w, h, bend, trim) in places:
        if trim != BRICK:
            continue
        if d in PANELS:
            courses(m, k, s, y, foot, PANELS[d], (w, h), True)
        else:
            courses(m, k, s, y, foot, (w / 2 + .32, h / 2 + .1, h / 2 + .3), (w, h - bend * .5))
    for d, y, w, h in PATCHES:
        courses(m, *spot(d, .1), y, foot, (w / 2 + .12, h / 2, h / 2))


def weeds(m, foot):
    """The overgrown band where the drum lost its facing: damp stone, moss on it and grass close together."""
    step, first = (LAST - FIRST) / 22 / 6, FIRST + (LAST - FIRST) / 22 * 11
    middle = lambda d: 44.45 + 1.0 * min(1, max(0, (-108 - d) / 34))
    part = lambda d: max(.02, min(.98, (d - first) / (step * 30)))
    tall = lambda d: (.7 + .85 * part(d)) * math.sin(math.pi * part(d)) ** .5
    for mat, out, more in ((DAMP, .045, .3), (MOSSY, .07, 0)):
        for i in range(30):
            d0, d1 = first + step * i, first + step * (i + 1)
            low, top = (middle(d0) + sign * (tall(d0) + more - .45 * chance(i, sign + 3, more)) for sign in (-1, 1))
            (k, _), wide = spot((d0 + d1) / 2, 0), math.dist(*(p for p, _ in plan(0, True)[20:22]))
            at = lambda u, y: on_wall(k, wide * u / 6, y, foot, out)
            u = i % 6
            m.face(mat, [at(u, low), at(u + 1, low), at(u + 1, top), at(u, top)], unit_out(d0))
    for k in range(230):
        d = first + step * 30 * chance(k, 7)
        y = middle(d) + tall(d) * (1.7 * chance(k, 8) - .9)
        tuft(m, polar(R - .4 * (y - 31) / 18.5 - .03, d), y, .1 + .12 * chance(k, 9))


def unit_out(d):
    return math.cos(math.radians(d)), 0, math.sin(math.radians(d))


def front_trim(m, foot, door):
    """Bars in the larger windows, bricks over the heads; one window has them down its sides as well."""
    for s, y, w, h in (*(FRONT[k][:4] for k in (0, 1, 6)), (door[0] + .9, door[1] + 1.18, 1.35, 2.35)):
        at = lambda u, v: on_front(s + w * u, y + h * v, foot, -.3)
        for k in (-.25, 0, .25):
            m.beam(IRON, at(k, -.5), at(k, .5), .035)
            m.beam(IRON, at(-.5, k), at(.5, k), .035)
    for i in HEADS:
        h = hole(FRONT[i][0], FRONT[i])
        inner, outer = h.top(), h.top(.2)
        if i == 3:
            inner, outer = ([(line[0][0], h.y), *line, (line[-1][0], h.y)] for line in (inner, outer))
        for quad in zip(inner, inner[1:], outer[1:], outer):
            m.face(BRICK, [on_front(*p, foot, .02) for p in quad], TOWN.out)


def details(m, foot, door):
    """The front, bricks that patch the stone, a niche, grass on ledges and eaves."""
    front_trim(m, foot, door)
    TOWN.block(m, WHITE, door[0] - .95, door[0] + .95, door[1] - .9, door[1] + .03, -.3, .35)
    m.beam(TIMBER, lift(polar(8.3, -183), 41.0), lift(polar(9.5, -181), 41.15), .14)
    TOWN.block(m, 'plaster_worn__b9ac8d', 1.6, 2.5, 35.1, 36.4, -.3, -.02)
    TOWN.block(m, STONE_DARK, 2.1, 3.7, 42.75, 42.87, -.4, -.12)
    brickwork(m, foot)
    weeds(m, foot)
    edge = plan(-.35, True)
    for k in range(1, len(edge), 2):
        if chance(k, 4) > .35:
            p = lerp(edge[k][0], edge[(k + 1) % len(edge)][0], chance(k, 5))
            tuft(m, p, tops(m)[k] + .1, .14 + .2 * chance(k, 6))
