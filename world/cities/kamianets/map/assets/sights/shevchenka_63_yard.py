"""Before number 63: an asphalt drive and a strip along the front, a path of broad slab steps, a low rubble
wall with a concrete slab, clipped bushes, day lilies, the young shoots round the foot of the linden
(photographs a-shev-63/00 and 01, 2016)."""
import math

from lesi_38_parts import Wall
from shevchenka_17_kit import floor
from sight_kit import UP, bush, leaves, shade, sprout

ASPHALT, SLABS, LAWN = 'floor_stone_plinth__6f6d69', 'stone_plinth__8f8a80', 'green_lawn'
RUBBLE, SLAB, KERB = 'limestone_rock__aaa497', 'stone_plinth__b9b5aa', 'plaster_worn__dcdad2'
GREEN = ('plain__5d7f3d', 'plain__6f8f45', 'plain__4d6f35')
# its middle line, from the bay to the street
DRIVE = ((-1.6, .1), (-2.2, 3.0), (-3.6, 6.2), (-5.4, 9.6))


def yard(m, f, grade):
    ground = lambda s, o: grade(*f.at(s, o)) - f.y
    floor(m, f, grade, ASPHALT, -1.5, 14.2, .75, 2.3, .035, 2 if m.full else 6)
    floor(m, f, grade, ASPHALT, -1.5, 4.4, .07, .75, .035, 2 if m.full else 6)
    drive(m, f, ground)
    if not m.full:
        return
    path(m, f, ground)
    wall(m, f, ground)
    plants(m, f, ground)


def drive(m, f, ground):
    half = 1.7
    p = lambda s, o: f.p(s, ground(s, o) + .04, o)
    rows = [(s - half, s + half, o) for s, o in DRIVE]
    rows[0] = (-3.4, -1.5, .1)
    for (a, b, o0), (c, d, o1) in zip(rows, rows[1:]):
        for ring in ([p(a, o0), p(b, o0), p(d, o1)], [p(a, o0), p(d, o1), p(c, o1)]):
            m.face(ASPHALT, ring, UP)


def path(m, f, ground):
    """Broad low steps of old slabs down to the street, a whitewashed kerb along their left edge (01)."""
    count, deep, lean = 6, .8, .65                          # steps, their depth, how far the path slants on a metre
    first = ground(3.8, 2.4) + .13
    fall = (first - ground(6.5, 7.2) - .045) / (count - 1)
    w = Wall(f.at(3.0, 2.38), f.at(3.0 + lean * count * deep, 2.38 + count * deep), f.y)
    for k in range(count):
        o, y = 2.38 + deep * k, first - fall * k
        s = 3.0 + lean * deep * k
        for j, (a, b) in enumerate(((.06, .78), (.8, 1.55))):
            end = lean * deep, o + deep - .015
            ring = [(s + a, o), (s + b, o), (s + b + end[0], end[1]), (s + a + end[0], end[1])]
            slab(m, f, shade(SLABS, 1 + .05 * ((k * 2 + j) % 3 - 1)), ring, y - .012 * (j == k % 2), y - .5)
    line = [(0, first + .03), (w.length, first - fall * count + .06)]
    w.tube(m, KERB, [(s, y, -.02) for s, y in line], .1)
    at = lambda s, o, y: (*f.at(s, o), f.y + y)
    m.deck(.75, at(3.8, 2.4, first), at(3.8 + lean * count * deep, 2.4 + count * deep, first - fall * (count - 1)))


def slab(m, f, mat, ring, top, low):
    """A slab with upright sides on four points (s, o)."""
    m.lid(mat, [f.at(*q) for q in ring], f.y + top)
    c = [sum(q[k] for q in ring) / 4 for k in (0, 1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        p, q, mid = f.at(*a), f.at(*b), f.at(*c)
        out = ((p[0] + q[0]) / 2 - mid[0], 0, (p[1] + q[1]) / 2 - mid[1])
        m.face(mat, [(*r[:1], f.y + y, r[1]) for r, y in ((p, low), (q, low), (q, top), (p, top))], out)


def rubble(m, w, y0, y1, big=0.0):
    """Flat rough stones of many sizes with sunk joints over a wall w; the last `big` metres in large round ones."""
    w.block(m, shade(RUBBLE, .68), 0, w.length, y0 - .4, y1, -.4, -.06)
    rows, k = [y0 - .12], 0
    while rows[-1] < y1:
        high = .085 + .11 * (len(rows) * .618 % 1)
        rows.append(y1 if y1 - rows[-1] - high < .08 else rows[-1] + high)
    # the beds of the courses wander up and down, those of the lowest and the uppermost do not
    wave = lambda n, s: .032 * math.sin(s * 2.3 + n * 2.1) + .018 * math.sin(s * 6.1 + n)
    bed = lambda n, s: rows[n] + wave(n, s) * (0 < n < len(rows) - 1)
    for n in range(len(rows) - 1):
        s, end = 0, w.length - big
        while s < end - .01:
            long = .14 + .5 * (k * .382 % 1) ** 1.5
            long = end - s if end - s - long < .15 else long
            stone(m, w, (s, s + long), [bed(n + up, t) for up in (0, 1) for t in (s, s + long)], k)
            s, k = s + long, k + 1
    for j in range(3 if big else 0):
        high = (y1 - y0 + .12) / 3
        low = y0 - .12 + high * j
        stone(m, w, (w.length - big, w.length), (low, low, low + high, low + high), j + 2, .3)


def stone(m, w, span, heights, k, blunt=.2):
    """One stone: its corners cut unevenly, its face a little out or in. `heights`: low left, low right, high left, high
    right."""
    r = lambda q: .5 + (q * .618 + k * .382) % 1
    a, b = span[0] + .008, span[1] - .008
    p, q, u, v = (y + d for y, d in zip(heights, (.007, .007, -.007, -.007)))
    cut = min(b - a, u - p, v - q) * blunt
    ring = [(a + cut * r(1), p), (b - cut * r(2), q), (b, q + cut * r(4)), (b, v - cut * r(5)),
            (b - cut * r(6), v), (a + cut * r(7), u), (a, u - cut * r(9)), (a, p + cut * r(10))]
    w.shape(m, shade(RUBBLE, .86 + .3 * (k * .618 % 1)), ring, .012 * (k * 5 % 4), .1)


def wall(m, f, ground):
    """The low wall left of the drive, round its corner towards the house: rubble, a cast slab, a bed behind it."""
    a, b, o0, o1, back = -10.2, -5.0, .35, 2.75, 1.1
    low, top = min(ground(a, o1), ground(b, o1)), ground(b, o1) + .8
    front = Wall(f.at(a, o1), f.at(b, o1), f.y)
    side = Wall(f.at(b, o1), f.at(b, back), f.y)
    rubble(m, front, low, top, .5)
    rubble(m, side, low, top)
    front.block(m, SLAB, -.05, front.length + .07, top, top + .1, -.5, .08)
    side.block(m, SLAB, .5, side.length + .05, top + .002, top + .1, -.5, .07)
    y = top + .03                                           # the bed falls from the slab to the grass
    p = lambda s, o, h: f.p(s, h, o)
    foot = lambda s, o: p(s, o, ground(s, o) - .05)
    crest, tail = o1 - .3, a - 1.5
    m.face(LAWN, [p(a, crest, y), p(b - .3, crest, y), p(b - .3, back, y), p(a, back, y)], UP)
    m.face(LAWN, [p(a, back, y), p(b - .3, back, y), foot(b, o0 - .6), foot(a, o0 - .6)], UP)
    m.face(LAWN, [p(a, crest, y), p(a, back, y), foot(tail, back)], UP)
    m.face(LAWN, [p(a, crest, y), foot(tail, back), foot(tail, o1)], UP)
    m.face(LAWN, [p(a, back, y), foot(a, o0 - .6), foot(tail, back)], UP)
    m.face(LAWN, [p(a, crest, y), foot(tail, o1), foot(a, o1 - .1)], f.f.out)
    m.face(LAWN, [p(b - .3, back, y), foot(b - .3, back), foot(b, o0 - .6)], (f.f.d[0], 0, f.f.d[1]))
    m.solid(f.at(a, 1.9), f.at(b, 1.9), .85, f.y + low - .5, f.y + top + .1)
    for k in range(30):                                     # low plants on the bed up to the slab
        s, o = a - .2 + 4.7 * (k * .618 % 1), 1.15 + 1.0 * (k * .382 % 1)
        leaves(m, f.at(s, o), f.y + y - .06 - .3 * max(0, back - o), .42, .26 + .12 * (k % 3), GREEN[k % 3])
    for k in range(26):                                     # marigolds before the wall
        s, o = a + .3 + .2 * k, o1 + .35 + .45 * (k * .618 % 1)
        c, y = f.at(s, o), f.y + ground(s, o)
        sprout(m, GREEN[k % 3], c, y, .18, .26, 6, k)
        sprout(m, 'plain__d86a22', c, y + .2, .06, .07, 4, k)


def clipped(m, c, y, radius, height, mat):
    """A round bush kept short: a dark heart under many small twigs, close to one another."""
    leaves(m, c, y, radius * .9, height * .93, mat)
    count = round(130 * radius * height)
    for k in range(count):
        up, a = (k + .5) / count, 2.39996 * k
        level = -.75 + 1.72 * up
        r = radius * .8 * math.sqrt(max(0, 1 - level * level))
        spot = (c[0] + math.cos(a) * r, c[1] + math.sin(a) * r)
        sprout(m, shade(mat, (1.05, 1.3, .9)[k % 3]), spot, y + height * (.42 + .44 * level), .15, .15, 3, a)


def plants(m, f, ground):
    at = lambda s, o: (f.at(s, o), f.y + ground(s, o) - .03)
    # the clipped row along the kerb of the path (00: before the right bay), a small one by the steps, a big one (01)
    for k, (s, o, r, h) in enumerate(((3.35, 3.95, .38, .72), (3.75, 4.75, .36, .6), (4.25, 5.55, .4, .62),
                                      (4.8, 6.4, .38, .58), (5.3, 7.2, .4, .6), (7.6, 2.9, .28, .5),
                                      (7.9, 5.4, .85, 1.3))):
        clipped(m, *at(s, o), r, h, ('plain__3f5a30', 'plain__4a6434')[k % 2])
    leaves(m, *at(10.2, 3.3), .95, .85, 'plain__7f9a3c')    # the shoots at the foot of the linden
    leaves(m, *at(9.3, 3.7), .6, .6, 'plain__8aa544')
    for s, o, h in ((13.6, 4.6, 1.8), (13.2, 7.4, 2.2)):    # the thicket on the right of 01
        bush(m, f.at(s, o), h)
    for k in range(70):                                     # day lilies on both edges of the drive
        t = (k * .618 % 1) * 2.8
        i = min(int(t), 2)
        s, o = (p + (q - p) * (t - i) for p, q in zip(DRIVE[i], DRIVE[i + 1]))
        s += (2.0 + .5 * (k * .382 % 1)) * (1 if k % 3 else -1)
        if o > 2.6 and not (s < -4.8 and o < 3.3):
            c, y = at(s, o)
            sprout(m, GREEN[k % 3], c, y, .38, .42 + .05 * (k % 4), 7, k)
