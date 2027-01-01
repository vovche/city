"""Industrial college, 17 Pavla Skoropadskoho Street (once Suvorova 17), OpenStreetMap way 274497156.

From three photographs of the street front (Wikimedia Commons, 2014, 2016, 2017): a middle of three storeys, 27 m wide by the
map, between two-storey links and wings that come forward; yellow brick, the ground floor left of the middle of grey
stone; quoins with square studs, arched windows, a curved gable with a shield and a ribbon, a dark canopy on two posts,
clipped thujas, two flower beds with low walls. Heights by the scale of the front: belt 4.7 m, cornice 15.4 m, gable
22 m, eaves of the wings 10.6 m.
guess: every wall towards the yard and the sides, the roof behind the gable, depth of the middle.
"""
import math

from sight_kit import UP, Sight, walls
from skoro_college_yard import BASE, canopy, garden, terrace
from skoro_kit import GLASS, Face, Win

WAY = 274497156
FOOT = -3.0
BRICK, TRIM, STONE = 'brick_old__c8a784', 'plaster_worn__cbb193', 'stone_rubble__8f8b84'
ROOF, SHUT = 'roof_tin__8b8c8a', 'metal_painted__3b3230'
PLINTH, DOOR = 'stone_plinth__8a867d', 'wood_planks__6b4429'
EAVE, TOP = 10.6, 15.4
MIDDLE, LINKS, INNER, ENDS = 19, (17, 21), (16, 22), (15, 23)   # walls of the outline, in its order
GABLE = ((7.9, 17.2), (7.5, 18.0), (6.5, 18.8), (5.2, 19.35), (3.9, 19.5), (3.0, 19.85), (2.2, 20.6), (1.1, 21.4), (0, 22.0))


class Plan:
    """The house in its own axes: u from the front back into the yard, v along the front from north to south."""

    def __init__(self):
        self.ring = walls(WAY)
        first = min(range(len(self.ring)), key=lambda k: self.ring[k][0])
        self.ring = self.ring[first:] + self.ring[:first]
        self.front = self.face(MIDDLE)
        assert 26 < self.front.length < 28.5, self.front.length

    def face(self, k):
        return Face(self.ring[k], self.ring[(k + 1) % len(self.ring)], BASE)

    def uv(self, p):
        f = self.front
        q = (p[0] - f.c[0], p[1] - f.c[1])
        return -(q[0] * f.n[0] + q[1] * f.n[1]), q[0] * f.d[0] + q[1] * f.d[1]

    def span(self, *corners):
        """(u0, u1, v0, v1) round some corners of the outline."""
        us, vs = zip(*(self.uv(self.ring[k]) for k in corners))
        return min(us), max(us), min(vs), max(vs)

    def at(self, u, v, h):
        x, z = self.front.at(v, -u)
        return x, BASE + h, z


def hip(m, plan, box, h, slope=.42, over=.45):
    u0, u1, v0, v1 = box[0] - over, box[1] + over, box[2] - over, box[3] + over
    half = min(u1 - u0, v1 - v0) / 2
    p = plan.at
    a, b, c, d = p(u0, v0, h), p(u1, v0, h), p(u1, v1, h), p(u0, v1, h)
    top = h + half * slope
    if u1 - u0 > v1 - v0:
        r, s = p(u0 + half, v0 + half, top), p(u1 - half, v0 + half, top)
        faces = ([a, b, s, r], [d, c, s, r], [a, d, r], [b, c, s])
    else:
        r, s = p(u0 + half, v0 + half, top), p(u0 + half, v1 - half, top)
        faces = ([a, d, s, r], [b, c, s, r], [a, b, r], [d, c, s])
    for pts in faces:
        m.face(ROOF, pts, UP)
    if m.full:
        m.face(TRIM, [a, b, c, d], (0, -1, 0))


def lifted(f, wins, grade):
    """Ground floor windows keep 35 cm over the ground; those the slope has buried are left out."""
    out = []
    for w in wins:
        low = grade(*f.at(w.s, .6)) - BASE + .35
        up = max(0.0, low - w.h)
        if w.high - up > .7:
            out.append(Win(w.s, w.h + up, w.w, w.high - up, 0, w.panes, w.bars, w.back))
    return out


def two_storeys(f, m, spots, grade, ground=BRICK, shut=()):
    """A wall of the links and wings: small windows below, tall ones with raised heads above, a belt between."""
    half = f.length / 2
    low = lifted(f, [Win(s, 1.2, 1.2, 2.1, back=SHUT if k in shut else GLASS) for k, s in enumerate(spots)], grade)
    high = [Win(s, 5.8, 1.25, 2.6) for s in spots]
    f.sheet(m, ground, -half, half, FOOT, 4.7, low)
    f.sheet(m, BRICK, -half, half, 4.7, EAVE, high)
    for w in low + high:
        if w.back == GLASS:
            f.glaze(m, w)
        f.sill(m, TRIM, w)
    f.slab(m, TRIM, -half, half, 4.62, 4.84, .1)
    f.slab(m, TRIM, -half, half, 10.05, 10.3, .12)
    f.slab(m, TRIM, -half, half, 10.3, 10.6, .3)
    for w in high if m.full else ():
        a, b = w.s - .85, w.s + .85
        f.slab(m, TRIM, a, b, 8.55, 8.75, .07)
        for s in (a, b - .16):
            f.slab(m, TRIM, s, s + .16, 7.6, 8.55, .05)
        f.slab(m, BRICK, w.s - .62, w.s + .62, 5.0, 5.55, .05)


def even(length, pitch=3.1):
    n = max(1, round((length - 1.0) / pitch))
    return [length * ((k + .5) / n - .5) for k in range(n)]


def wings(m, plan, grade):
    for k in range(len(plan.ring)):
        f = plan.face(k)
        h = f.length / 2
        if f.length > .3:
            m.solid(f.at(-h, -.3), f.at(h, -.3), .3, BASE + FOOT, BASE + EAVE)
        if k == MIDDLE:
            continue
        if f.length < 3.5:
            f.sheet(m, BRICK, -h, h, FOOT, EAVE)
        elif k == LINKS[0]:
            two_storeys(f, m, even(f.length, 2.6), grade, STONE, shut=(2,))
        elif k == INNER[0]:
            two_storeys(f, m, even(f.length), grade, STONE)
        else:
            two_storeys(f, m, even(f.length, 2.7 if k in LINKS else 3.1), grade)
        if k in LINKS + INNER + ENDS:
            low = min(grade(*f.at(s, 0)) for s in (-h, h)) - BASE
            f.slab(m, PLINTH, -h, h, FOOT, max(low + .5, .55), .07)


def studs(f, m, s0, s1, o):
    """A corner strip with square studs one over another."""
    f.slab(m, BRICK, s0, s1, 4.9, 14.9, o + .14, o)
    s = (s0 + s1) / 2
    for k in range(10 if m.full else 0):
        h = 5.5 + .96 * k
        f.slab(m, TRIM, s - .34, s + .34, h, h + .62, o + .2, o + .14)
        f.slab(m, BRICK, s - .17, s + .17, h + .15, h + .47, o + .26, o + .2)


def arch(f, m, w, o, key=False):
    grow = .24
    f.ribbon(m, TRIM, w.curve(0, 8 if m.full else 4)[1:-1], w.curve(grow, 8 if m.full else 4)[1:-1], o + .08, o)
    if key and m.full:
        top = w.h + w.high
        f.ribbon(m, TRIM, [(w.s - .13, top), (w.s - .2, top + .5)], [(w.s + .13, top), (w.s + .2, top + .5)], o + .16, o)


def corner_bay(m, f, side, grade):
    """The bays at both ends of the middle, 35 cm before the wall between them."""
    o, edge = .35, f.length / 2
    s0, s1 = sorted((side * 7.15, side * edge))
    c = side * 10.25
    wins = [Win(c, 1.0, 1.35, 2.35, back=SHUT), Win(c, 5.65, 1.5, 2.1), Win(c, 11.0, 1.5, 2.6)]
    f.sheet(m, BRICK, s0, s1, FOOT, 17.2, wins, o)
    for w in wins[1:]:
        f.glaze(m, w, o=o)
    inner = side * 7.15
    m.face(BRICK, [f.p(inner, FOOT, 0), f.p(inner, 17.2, 0), f.p(inner, 17.2, o), f.p(inner, FOOT, o)],
           tuple(-side * k for k in (f.d[0], 0, f.d[1])))
    m.face(BRICK, [f.p(side * edge, FOOT, -1.5), f.p(side * edge, 17.2, -1.5), f.p(side * edge, 17.2, o), f.p(side * edge, FOOT, o)],
           tuple(side * k for k in (f.d[0], 0, f.d[1])))
    for a, b in ((7.2, 8.95), (11.5, 13.15)):
        studs(f, m, *sorted((side * a, side * b)), o)
    if not m.full:
        return
    f.slab(m, TRIM, c - 1.0, c + 1.0, 13.85, 14.05, o + .16, o)
    f.shape(m, TRIM, [(c - 1.05, 14.05), (c + 1.05, 14.05), (c, 14.65)], o + .12, .12)
    for s in (c - 1.0, c + .8):
        f.slab(m, TRIM, s, s + .2, 10.9, 13.85, o + .07, o)
    f.slab(m, TRIM, c - 1.0, c + 1.0, 7.85, 8.02, o + .12, o)
    f.shape(m, BRICK, [(c + .8 * math.cos(math.pi * k / 8), 8.02 + .75 * math.sin(math.pi * k / 8)) for k in range(9)], o + .07, .07)
    f.slab(m, TRIM, c - .95, c + .95, 5.5, 5.65, o + .22, o)
    for k in range(7):
        s = c - .78 + .26 * k
        f.slab(m, TRIM, s - .06, s + .06, 5.65, 6.25, o + .16, o + .06)
    f.slab(m, TRIM, c - .9, c + .9, 6.25, 6.36, o + .2, o + .04)


def middle(m, plan, grade):
    f = plan.front
    e = f.length / 2
    low = [Win(-5.7, 1.05, 2.3, 2.25, panes=4, bars=3), Win(-1.9, 1.05, 1.1, 2.25, bars=3), Win(0, .22, 1.7, 3.0, back=DOOR),
           Win(1.9, 1.05, 1.1, 2.25, bars=3), Win(5.7, 1.05, 2.3, 2.25, panes=4, bars=3)]
    spots = (-5.5, -1.82, 1.82, 5.5)
    second = [Win(s, 5.75, 2.15, 2.95, .95, panes=3) for s in spots]
    third = [Win(s, 10.95, 2.15, 3.75, 1.05, panes=3) for s in spots]
    f.sheet(m, BRICK, -7.15, 7.15, FOOT, 4.7, low)
    f.sheet(m, BRICK, -7.15, 7.15, 4.7, 10.0, second)
    f.sheet(m, BRICK, -7.15, 7.15, 10.0, 17.2, third)
    for w in low + second + third:
        if w.back == GLASS:
            f.glaze(m, w)
    for w in second:
        arch(f, m, w, 0, True)
    for w in third:
        arch(f, m, w, 0)
    for side in (-1, 1):
        corner_bay(m, f, side, grade)
    for h0, h1, o in ((4.65, 4.9, .14), (9.35, 9.6, .12), (10.7, 10.92, .14)):
        f.slab(m, TRIM, -7.15, 7.15, h0, h1, o)
    for a, b in ((-e, -7.15), (7.15, e)):
        for h0, h1, o in ((4.65, 4.9, .52), (9.35, 9.6, .52), (10.45, 10.62, .52)):
            f.slab(m, TRIM, a, b, h0, h1, o, .35)
    for s in (-7.0, -3.66, 0, 3.66, 7.0) if m.full else ():
        f.slab(m, BRICK, s - .14, s + .14, 9.6, 10.7, .1)
    for a, b, o, back in ((-e, -7.15, .42, 0), (-7.15, -.87, .07, 0), (.87, 7.15, .07, 0), (7.15, e, .42, 0)):
        f.slab(m, STONE, a, b, FOOT, .95, o, back)
    f.slab(m, TRIM, -e - .1, e + .1, 15.05, 15.3, .55)
    f.slab(m, TRIM, -e - .3, e + .3, 15.3, 15.6, .85)
    f.slab(m, ROOF, -e - .35, e + .35, 15.6, 15.68, .95)
    f.slab(m, TRIM, -7.6, 7.6, 16.55, 16.75, .5)
    for a, b in ((-e, -7.9), (7.9, e)):
        f.slab(m, ROOF, a - .08, b + .08, 17.2, 17.3, .48, -.5)
    door_leaves(m, f, low[2])
    gable(m, f)
    body(m, plan, e)


def door_leaves(m, f, w):
    if not m.full:
        return
    f.quad(m, SHUT, w.s - .02, w.s + .02, w.h, 2.4, -.17)
    f.quad(m, SHUT, w.s - .85, w.s + .85, 2.4, 2.5, -.17)
    for k in range(4):
        f.quad(m, GLASS, w.s - .8 + .41 * k, w.s - .43 + .41 * k, 2.55, 3.1, -.17)
    for s in (-.43, .43):
        for h in (.4, 1.05, 1.7):
            f.slab(m, DOOR, s - .3, s + .3, h, h + .5, -.15, -.19)


def gable(m, f):
    """The curved gable with a pale edge, a shield and a ribbon of two colours."""
    line = [(-s, h) for s, h in GABLE] + [(s, h) for s, h in GABLE[-2::-1]]
    m_o = .3
    f.shape(m, BRICK, line, m_o, .6)
    inner = [(s * .94, h - .42) for s, h in line]
    f.ribbon(m, TRIM, inner, line, m_o + .16, m_o)
    for a, b in zip(line, line[1:]):
        m.face(ROOF, [f.p(*a, m_o + .24), f.p(*b, m_o + .24), f.p(*b, -.32), f.p(*a, -.32)], UP)
        m.face(ROOF, [f.p(a[0], a[1] - .07, m_o + .24), f.p(b[0], b[1] - .07, m_o + .24), f.p(*b, m_o + .24), f.p(*a, m_o + .24)], f.out)
    blue, gold, pale = 'metal_painted__2f5fae', 'metal_painted__e8c13a', 'metal_painted__d9d2b4'
    o = m_o + .06
    for k in (-1, 1):
        f.shape(m, blue, sorted_ring([(k * .55, 18.55), (k * 1.35, 18.95), (k * 1.3, 18.6), (k * .55, 18.2)]), o)
        f.shape(m, gold, sorted_ring([(k * .55, 18.2), (k * 1.3, 18.6), (k * 1.25, 18.25), (k * .55, 17.85)]), o)
    f.shape(m, pale, [(-.6, 19.1), (.6, 19.1), (.6, 18.3), (.35, 17.85), (0, 17.6), (-.35, 17.85), (-.6, 18.3)], o + .06)
    f.shape(m, gold, [(-.4, 18.9), (.4, 18.9), (.4, 18.35), (0, 17.9), (-.4, 18.35)], o + .1)


def sorted_ring(ring):
    """The ring turned so that it runs one way whichever side it was mirrored to."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    return ring if area > 0 else ring[::-1]


def body(m, plan, e):
    """What rises over the wings behind the front: side and back walls of the third storey and its roof."""
    deep = plan.span(3, 4)[1]
    ring = [plan.front.at(s, -o) for s, o in ((-e, deep), (-e, 0), (e, 0), (e, deep))]
    for a, b, spots in ((ring[0], ring[1], (0,)), (ring[2], ring[3], (0,)), (ring[3], ring[0], (-9, -5.5, -1.8, 1.8, 5.5, 9))):
        f = Face(a, b, BASE)
        wins = [Win(s, 12.2, 1.3, 2.1) for s in spots]
        f.sheet(m, BRICK, -f.length / 2, f.length / 2, EAVE - 1.0, 15.3, wins)
        for w in wins:
            f.glaze(m, w)
        f.slab(m, TRIM, -f.length / 2, f.length / 2, 15.0, 15.3, .3)
    hip(m, plan, (.7, deep, -e, e), 15.32, .2, .3)


def build(m, grade):
    plan = Plan()
    wings(m, plan, grade)
    middle(m, plan, grade)
    link = plan.span(17, 21, 22, 3)
    hip(m, plan, plan.span(0, 1, 23), EAVE)
    hip(m, plan, plan.span(14, 15, 16), EAVE)
    hip(m, plan, (link[0], plan.span(3, 4)[1], plan.span(16)[2], plan.span(22)[3]), EAVE)
    hip(m, plan, plan.span(4, 5, 8, 9), EAVE)
    canopy(m, plan.front, grade)
    terrace(m, plan.front, grade)
    garden(m, plan, grade)


SIGHTS = {
    'industrial-college': Sight("Кам'янець-Подільський індустріальний коледж", WAY, build, replaces=(WAY,), reach=36),
}
