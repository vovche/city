"""The spring of Mary (Mariinskyi grotto-well) on the north bank of the stream at Karvasary, under the New Castle.

The map has it as a point only, natural=spring, node 4382933790 at (-1208.93, 376.44), 4.7 m behind the north end of the
footbridge 942142497, which no other model uses: the model carries that way and leaves the bridge itself to the map.
Photographs c12-maria-spring (00 of 2014; 01-05 of May 2016; 06, 07 of May 2017, the newest: this state is built):
00, 04: from the end of the footbridge: a low arch about 2.8 m wide of thin stones set on edge, painted yellow, pale
seams, lime on both rims, bare stones at its feet; smooth concrete over the vault; rubble shoulders; on the right a heap
of split slabs and two rough blocks with a white mug; a trampled yard with a concrete slab at the bridge; a trodden path
up the left side.
02, 05, 07: the room: ochre plaster with green streaks over courses of grey stone, dark clear water some 30 cm under a
narrow concrete sill, a ledge of worn slabs before it, on the right a rusty bar with a chain and a zinc bucket.
01, 03, 04, 06: the pillar on a dusty red plinth behind the concrete, garland and leaning cross, tall grass, a maple
(maria_spring_maple.py).
guess: all sizes (from the bucket and the mug, 10 percent either way), the back of the pillar (as its other sides), the
bank further than 6 m from the mouth; its rise of some 40 degrees is taken from the sight lines of 00 and 04. The slope
behind is that of `pads` (see the note beside them in site.json): the terrain model has a shelf and a cliff here, the
photographs an even slope up to the plateau.
Left out: litter.
"""
import math

from grotto_well_parts import chance
from maria_spring_bank import W, Y, bank_of, wall
from maria_spring_maple import boulder, maple
from maria_spring_pillar import AT, pillar
from maria_spring_vault import DEEP, FLOOR, STONES, back, basin, cover, room, shoulders, slab, stones
from sight_kit import UP, Sight, lathe

YARD, PEBBLES = 'floor_stone_rubble__7f776b', ('limestone_slab__8d8a82', 'limestone_slab__6f6c66',
                                               'limestone_slab__a09b90')
SLAB = 'floor_plaster_worn__8e897f'
ZINC, ZINC_DARK = 'metal_painted__7d858a', 'metal_painted__3d4347'
RUST, ENAMEL = 'metal_painted__6b4630', 'plain__e9e8e2'


def yard(m, f, grade):
    """Trampled gravel from the bridge to the ledge, a concrete slab at the bridge, loose pebbles."""
    cols, rows = (-1.75, -1, -.2, .6, 1.4, 2.2, 3.1), (0, .6, 1.2, 1.8, 2.4, 3.05, 3.6)
    rim = lambda s, o: s > 3 or s < -1.7 or o > 3.1
    high = lambda s, o: max(grade(*f.at(s, o)) + .035, Y - 9 if rim(s, o) else Y - .02)
    for s0, s1 in zip(cols, cols[1:]):
        for o0, o1 in zip(rows, rows[1:]):
            p = [f.p(s, high(s, o), o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))]
            m.face(YARD, p[:3], UP)
            m.face(YARD, [p[0], p[2], p[3]], UP)
    ring = (-.62, 1.95), (.2, 1.8), (.95, 1.9), (1.0, 3.12), (-.7, 3.14)
    top = Y + .09                                           # the footbridge ends 3 cm over it
    slab(m, f, SLAB, ring, top - .4, top)
    for s, first in (-1.2, 3.0), (.15, 1.8), (1.65, 3.0):
        m.deck(.75, *((*f.at(s, o), high(s, o)) for o in (first, 1.4, .9, .35)))
    m.deck(.8, (*f.at(.15, 3.12), top), (*f.at(.15, 1.88), top))
    for k in range(120 if m.full else 0):
        s, o, r = -1.5 + 4.4 * chance(k, 61), .5 + 2.3 * chance(k, 62), .015 + .03 * chance(k, 63) ** 3
        if ring[0][0] - .1 < s < 1.1 and o > 1.7:
            continue
        lathe(m, PEBBLES[k % 3], f.at(s, o), high(s, o) - .01, [(r, 0), (r * 1.2, r * .5), (r * .5, r)], 5, k)


def block(m, f, mat, ring, y0, y1, tilt):
    """A rough stone: a ring of (s, o), its top smaller and tilted."""
    s, o = (sum(q[k] for q in ring) / len(ring) for k in (0, 1))
    top = [(s + (a - s) * .86, o + (b - o) * .86, y1 + tilt * (a - s)) for a, b in ring]
    m.face(mat, [f.p(a, y, b) for a, b, y in top], UP)
    for (a, b), (c, d), p, q in zip(ring, ring[1:] + ring[:1], top, top[1:] + top[:1]):
        u, v = (a + c) / 2 - s, (b + d) / 2 - o
        m.face(mat, [f.p(a, y0, b), f.p(c, y0, d), f.p(q[0], q[2], q[1]), f.p(p[0], p[2], p[1])],
               (f.d[0] * u + f.n[0] * v, .1, f.d[1] * u + f.n[1] * v))


def things(m, f):
    """Two blocks on the right, the mug, the bucket on the ledge, the bar with its chain."""
    block(m, f, STONES[3], [(.84, .75), (1.22, .85), (1.36, .5), (1.28, .2), (.86, .22)], Y - .3, Y + .32, -.1)
    block(m, f, STONES[2], [(1.3, .5), (1.72, .62), (1.88, .3), (1.8, .03), (1.28, .06)], Y - .3, Y + .47, .05)
    m.solid(f.at(.86, .4), f.at(1.85, .4), .3, Y - .3, Y + .55)
    if not m.full:
        return
    c = f.at(1.5, .33)
    lathe(m, ENAMEL, c, Y + .47, [(.042, 0), (.048, .01), (.048, .095), (.05, .1), (.04, .1), (.04, .03),
                                  (.005, .025)], 12)
    p = [f.p(1.5 - x, Y + .47 + h, .33) for x, h in ((.045, .08), (.085, .075), (.085, .035), (.045, .025))]
    for a, b in zip(p, p[1:]):
        m.beam(ENAMEL, a, b, .012)
    c, low = f.at(.94, -.24), Y + FLOOR + .02
    lathe(m, ZINC, c, low, [(.09, 0), (.095, .02), (.125, .29), (.132, .3), (.12, .3)], 16)
    lathe(m, ZINC_DARK, c, low, [(.12, .299), (.092, .05), (.005, .045)], 16)
    bow = [f.p(.94 + .128 * math.cos(a), low + .28 - .1 * math.sin(a) * .3, -.24 + .13 * math.sin(a))
           for a in (math.pi * k / 8 for k in range(9))]
    for a, b in zip(bow, bow[1:]):
        m.beam(ZINC_DARK, a, b, .008)
    m.beam(RUST, f.p(1.2, Y + FLOOR, -.4), f.p(1.12, Y + 1.32, -.42), .055)
    m.beam(RUST, f.p(1.125, Y + 1.3, -.42), f.p(1.12, Y + 1.37, -.42), .09)
    for k in range(20):                                    # links by turns flat and on edge
        a, b = (f.p(1.09 - .006 * q, Y + 1.26 - .045 * q, -.4 + .008 * q) for q in (k, k + 1.15))
        m.beam(RUST, a, b, *((.026, .008) if k % 2 else (.008, .026)))


def stops(m, f):
    """The walls of the mouth, and the sill: nobody steps into the water."""
    for side, end, high in ((-1, 2.5, 1.0), (1, 2.95, .9)):
        m.solid(f.at(side * (W + .05), -.25), f.at(side * end, -.25), .26, Y + DEEP, Y + high)
        m.solid(f.at(side * (W + .2), -.1), f.at(side * (W + .2), -.7), .2, Y + DEEP, Y + high)
    m.solid(f.at(-W, -.84), f.at(W, -.84), .27, Y + DEEP, Y + 1.95)
    m.solid(f.at(1.75, .2), f.at(2.95, .2), .2, Y - .3, Y + .8)
    m.deck(1.0, (*f.at(-.3, .06), Y + FLOOR), (*f.at(-.3, -.55), Y + FLOOR))
    m.deck(1.0, (*f.at(-.3, .31), Y + .12), (*f.at(-.3, .07), Y + .12))


def build(m, grade):
    f = wall()
    bank = bank_of(m, f, grade)
    yard(m, f, grade)
    room(m, f)
    back(m, f)
    basin(m, f)
    stones(m, f)
    cover(m, f)
    shoulders(m, f)
    things(m, f)
    stops(m, f)
    spots = [bank(s, AT + o) for s in (-.47, .47) for o in (-.42, .42)]
    pillar(m, f, min(spots))
    for ring, high in (([(-.5, -1.32), (-.12, -1.3), (-.1, -1.62), (-.52, -1.62)], .17),
                       ([(-.08, -1.24), (.3, -1.28), (.3, -1.6), (-.06, -1.6)], .24),
                       ([(.33, -1.32), (.62, -1.36), (.6, -1.62), (.33, -1.62)], .15)):
        y = min(bank.walk(*q) for q in ring)
        block(m, f, STONES[2 if high < .2 else 0], ring, y - .3, y + high, .03)
    boulder(m, f, bank)
    maple(m, f, bank)


SIGHTS = {'maria-spring': Sight('Маріїнський грот-колодязь', 942142497, build)}
