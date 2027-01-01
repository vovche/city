"""The timber booth for the paid entry on the island in the mouth of Zamkova Street.

After jos_011 (2016) and x_041 (2015): six sides of dark logs, corner posts with slanting orange and black stripes, a
brown door under a little sheet hood, a plain white board on the end towards the market, a pointed roof of metal tiles.
The mapped rectangle is 1.9 by 2.8 m; both photographs look west and show the flat east end with a side on either hand.
East of it the island is paved with pale setts between dark kerbs; the barrier beside the booth is up, a yellow post with a
round arrow sign stands at the far end. Texts are left out.
A guess: the three sides to the west, drawn as logs with one window.
"""
import math

from bastion_kit import fresh, lines
from piatnytska_kit import DARK
from side_kit import slab
from town_kit import Frame, Hole

LOG, DOOR, TILE = 'wood_planks__3f2c25', 'wood_planks__5b3626', 'roof_metal_tile__40332f'
RUST, BLACK, BOARD = 'metal_painted__b2563a', 'metal_painted__231f1e', 'plaster_worn__e6e6e2'
KERB, YELLOW = 'stone_plinth__9c988d', 'metal_painted__c9a34a'
CENTRE, ALONG = (-264.5, 298.2), (.968, -.25)
TALL = 2.45
END, HALF = (-232.8, 286.7), 1.55                                  # the bare strip the map leaves between the lanes
PAVING, CURB, WHITE = 'stone_plinth__a8a395', 'stone_plinth__77736b', 'metal_painted__e9e8e4'


def six(long, wide):
    """Six corners round the middle: flat ends over the length, a point on either side."""
    ux, uz = ALONG
    at = lambda s, o: (CENTRE[0] + ux * s - uz * o, CENTRE[1] + uz * s + ux * o)
    return [at(-long, -wide * .52), at(-long, wide * .52), at(0, wide), at(long, wide * .52), at(long, -wide * .52), at(0, -wide)]


def striped(m, x, z, low, high):
    """A square post wound round with a slanting stripe."""
    m.box(BLACK, (x, z), ALONG, .07, .07, low, high)
    if not m.full:
        return
    n = round((high - low) / .3)
    for a, b in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        d = (ALONG[0] * a - ALONG[1] * b, ALONG[1] * a + ALONG[0] * b)
        e = (-d[1], d[0])
        for k in range(n):
            y = low + (high - low) * k / n
            pts = [(x + d[0] * .101 + e[0] * s, y + h, z + d[1] * .101 + e[1] * s)
                   for s, h in ((-.101, 0), (.101, .1), (.101, .25), (-.101, .15))]
            m.face(RUST, pts, (d[0], 0, d[1]))


def booth(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    body = six(1.4, 1.3)
    ground = [grade(*p) for p in six(2.0, 1.7)]
    base = max(ground) + .1
    for f in lines(six(2.0, 1.7)):                                  # the island with its painted kerb
        f.wall(m, YELLOW, -f.length / 2, f.length / 2, min(ground) - .5, base)
    m.lid(KERB, six(2.0, 1.7), base)
    y = base + TALL
    walls = lines(body)
    for k, f in enumerate(walls):
        h = f.length / 2
        holes = []
        if k == 2:
            holes = [Hole(0, base + .06, .8, 1.98, back=DOOR, deep=.07)]
        elif k in (1, 4):
            holes = [Hole(0, base + 1.0, .7, .95, back='glass__20282e', deep=.08)]
        f.wall(m, LOG, -h, h, base - .02, y, holes=holes)
        m.solid(f.at(-h), f.at(h), .1, base - .3, y)
        if not m.full:
            continue
        for j in range(round(TALL / .16)):                          # half-round logs
            c = base + .09 + .16 * j
            gaps = [(-h + .06, h - .06)] if not holes or not holes[0].y - .05 < c < holes[0].y + holes[0].h + .05 else [
                (-h + .06, holes[0].s - holes[0].w / 2 - .05), (holes[0].s + holes[0].w / 2 + .05, h - .06)]
            for a, b in gaps:
                if b - a > .05:
                    f.block(m, LOG, a, b, c - .055, c + .055, -.02, .045)
        for x in holes:
            f.block(m, DOOR, x.s - x.w / 2 - .06, x.s + x.w / 2 + .06, x.y + x.h + .03, x.y + x.h + .1, -.03, .06)
    f = walls[3]
    f.block(m, BOARD, -.42, .42, base + 1.2, base + 2.15, .0, .1)
    f.block(m, 'wood_planks__7a4a38', -.46, .46, base + 1.16, base + 2.19, .0, .06)
    f = walls[2]                                                    # the hood over the door
    slab(m, 'roof_metal_tile__4a3029', [f.p(-.7, y - .2, .02), f.p(.7, y - .2, .02), f.p(.7, y - .5, .95), f.p(-.7, y - .5, .95)],
         thick=.04)
    for s in (-.62, .62):
        m.beam(DARK, f.p(s, y - .95, .03), f.p(s, y - .49, .85), .035)
    for x, z in body:
        striped(m, x, z, base, y)
    edge, tip = six(1.7, 1.58), (CENTRE[0], y + .95, CENTRE[1])
    for f in lines(edge):
        a, b = f.a, f.b
        m.face(TILE, [(a[0], y - .02, a[1]), (b[0], y - .02, b[1]), tip], (f.n[0], 1, f.n[1]))
        f.block(m, DARK, -f.length / 2, f.length / 2, y - .26, y - .03, -.05, .0)
        for j in range(1, 5) if m.full else ():                     # the steps of the metal tiles
            t = j / 5
            p, q = [(u[0] + (tip[0] - u[0]) * t, y - .02 + .97 * t, u[1] + (tip[2] - u[1]) * t) for u in (a, b)]
            m.beam(TILE, p, q, .05, .06)
        m.beam(TILE, (a[0], y, a[1]), tip, .1, .08)
    m.lid(DARK, edge, y - .26, (0, -1, 0))
    m.box(TILE, CENTRE, ALONG, .09, .09, y + .85, y + 1.04)
    island(m, grade)


def island(m, grade):
    f = Frame(CENTRE, END)
    h, n = f.length / 2, 16 if m.full else 5
    marks = [-h + 1.6 + (f.length - 1.6) * k / n for k in range(n + 1)]
    y = [max(grade(*f.at(s, o)) for o in (-HALF, 0, HALF)) + .26 for s in marks]
    for s0, s1, y0, y1 in zip(marks, marks[1:], y, y[1:]):
        for o0, o1, mat in ((-HALF, .18 - HALF, CURB), (.18 - HALF, HALF - .18, PAVING), (HALF - .18, HALF, CURB)):
            m.face(mat, [f.p(s0, y0, o0), f.p(s1, y1, o0), f.p(s1, y1, o1), f.p(s0, y0, o1)], (0, 1, 0))
        for o, d in ((-HALF, -1), (HALF, 1)):
            m.face(CURB, [f.p(s0, y0, o), f.p(s1, y1, o), f.p(s1, y1 - .5, o), f.p(s0, y0 - .5, o)], (f.n[0] * d, 0, f.n[1] * d))
    m.face(CURB, [f.p(h, y[-1], -HALF), f.p(h, y[-1], HALF), f.p(h, y[-1] - .5, HALF), f.p(h, y[-1] - .5, -HALF)],
           (f.d[0], 0, f.d[1]))
    m.deck(HALF, *((*f.at(s, 0), v) for s, v in zip(marks[::4], y[::4])))
    s, top = -h + 2.7, y[1]                                         # the cabinet of the barrier, its bar up
    f.block(m, BLACK, s - .16, s + .16, top - .1, top + 1.0, .75, 1.1)
    m.solid(f.at(s - .16, .93), f.at(s + .16, .93), .18, top - .1, top + 1)
    for k in range(9):
        f.block(m, (WHITE, 'metal_painted__b23a30')[k % 2], s - .04, s + .04, top + .9 + .4 * k, top + 1.3 + .4 * k, .89, .97)
    s, top = h - .7, y[-1]                                          # the yellow post and its sign, seen from the market
    for w, low, high in ((.16, -.1, .25), (.1, .25, .95)):
        f.block(m, 'metal_painted__e0b81f', s - w, s + w, top + low, top + high, -w, w)
    for r, out, mat in ((.36, .11, 'metal_painted__e0b81f'), (.31, .13, 'metal_painted__2456a6')):
        ring = [(r * math.cos(math.pi * k / 8), top + 1.3 + r * math.sin(math.pi * k / 8)) for k in range(16)]
        m.face(mat, [f.p(s + out, v, u) for u, v in ring], (f.d[0], 0, f.d[1]))
        m.face(BLACK, [f.p(s + out - .03, v, u) for u, v in ring], (-f.d[0], 0, -f.d[1]))
    for a, b in (((.17, .17), (-.15, -.15)), ((-.15, -.15), (.05, -.15)), ((-.15, -.15), (-.15, .05))):
        m.beam(WHITE, f.p(s + .14, top + 1.3 + a[1], a[0]), f.p(s + .14, top + 1.3 + b[1], b[0]), .06)
    m.solid(f.at(s - .1), f.at(s + .1), .12, top - .1, top + 1.6)
