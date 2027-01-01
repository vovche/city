"""The Tailors' tower (Kravetska) over the Smotrych canyon and, in kravets_tower_ruin.py, the Butchers' tower (Riznytska).

The names of the two ways are the wrong way round on OpenStreetMap, so the models stand where the photographs were taken:
the Tailors' tower on the rectangle 234868862, the Butchers' tower on the ring 234868864. Reasons: the photographs of the
Tailors' tower carry coordinates 125, 612 and those of the ruin 142, 515; kravets/05, taken from the north-east with the town
on the right, shows the ruin nearer and to the right of the tower, round and 10 m wide like the ring; the tower is square.

Measured on kravets/00, 03, 06 and 08, whose cameras were found by least squares (openings of two photographs agree within
0.15 m): walls 6.45 m square under eaves of 8.2 m, which are the outline of the map; eaves 5.75 m over the sill of the door in
the west and 10 m over the foot in the east; roof of shingles 10.8 m, broken 2.7 m up, a lead cap, a ball, a flag with a
lamb 14.3 m over the eaves. Two openings under the eaves on three sides, two rows of gun loops, a course of brick.
07 shows the passage along the north wall: some fourteen steps down between the tower and a wall with a blocked niche each.
The terrain of the game drops from the path to the foot of the cliff right here: the terrace stands on a spur of rock.
The buttressed wall beyond the path is in kravets_tower_wall.py.
guess: the sizes of the turf round the tower and the shape of the slope under it.
"""
import math

import kravets_tower_ruin as ruin
from castle_kit import DARK
from kravets_tower_parts import IRON, TIMBER, Arch, band, chance, crag, heap, settle, shingles, stubs, tuft, turf, vane
from kravets_tower_wall import wall
from sight_kit import DOWN, UP, Frame, Hole, Sight, flight

STONE, ROUGH = 'limestone_slab__b9ae95', 'stone_rubble__a89e88'
QUARRY = ('limestone_slab__c4b28c', 'limestone_slab__aba595', 'limestone_slab__c2b8a0')
DRESSED, BRICK, BRICK_LEFT = 'stone_plinth__c9bfab', 'brick_old__b5806c', 'brick_old__b0694f'
OAK, OAK_DARK = 'door_oak__3d2f27', 'wood_raw__2b211c'
C = (124.59, 617.62)
E, S = (.9486, .3166), (-.3166, .9486)                    # east and south of the tower on the map
H, OVER = 3.22, 4.1                                       # halves of the walls and of the eaves
TOP, LOW = 41.0, 37.0                                     # the terrace at the door and the ledge towards the canyon
EAVE = TOP + 6.1
SILL, BELT = EAVE - 5.75, EAVE - 7.57
RIM = (-6.8, 5.8, 5.2)                                    # the turf ends north, south and east of the middle
PASS = (-5.35, -6.2)                                      # the wall of the passage, inside and outside
PATH = ((133.66, 550.03), (114.49, 612.41), (84.78, 682.54))


def at(e, s):
    return C[0] + E[0] * e + S[0] * s, C[1] + E[1] * e + S[1] * s


def local(x, z):
    x, z = x - C[0], z - C[1]
    return x * E[0] + z * E[1], x * S[0] + z * S[1]


def soft(e, s):
    """The terrace beyond the tower has rounded corners: a square of turf turned into a quarter of a circle."""
    lim = RIM[1] if s > 0 else -RIM[0]
    u, v = (e - H) / (RIM[2] - H), (abs(s) - H) / (lim - H)
    if u <= 0 or v <= 0:
        return at(e, s)
    u, v = u * math.sqrt(1 - v * v / 2), v * math.sqrt(1 - u * u / 2)
    return at(H + u * (RIM[2] - H), math.copysign(H + v * (lim - H), s))


def beside_path(s, away=1.35):
    """How far west the turf reaches at `s`: up to the edge of the mapped path."""
    a, b, c = (local(*p) for p in PATH)
    line = lambda p, q: p[0] + (q[0] - p[0]) * (s - p[1]) / (q[1] - p[1]) + away * math.dist(p, q) / abs(q[1] - p[1])
    return max(line(a, b), line(b, c))


def lie(grade):
    """Height of the turf: level at the door, falling along both sides to the ledge in the east; never under the terrain."""
    def height(x, z):
        e, s = local(x, z)
        y = TOP - (TOP - LOW) * (max(-H, min(H, e)) + H) / (2 * H)
        return settle(y, x, z, e - beside_path(s), grade)
    return height


def openings():
    """Of the four walls, (s, sill under the eaves, width, height, rise of the arch)."""
    top = lambda *s: [(k, -1.32, 1.1, 1.17, .1) for k in s]
    return {'west': [], 'south': top(-1.65, 1.62) + [(1.58, -5.0, .9, .82, .3)],
            'east': top(-1.4, 1.5) + [(.27, -5.1, 1.08, .95, .32), (-1.22, -9.15, 1.0, .72, .28), (1.2, -9.15, 1.05, .74, .28)],
            'north': top(-1.72, 1.6) + [(-1.65, -5.2, 1.0, 1.08, .36), (1.32, -5.1, .95, .88, .32)]}


def faces():
    ends = {'west': ((-H, -H), (-H, H)), 'south': ((-H, H), (H, H)), 'east': ((H, H), (H, -H)), 'north': ((H, -H), (-H, -H))}
    return {k: Frame(at(*a), at(*b)) for k, (a, b) in ends.items()}


def body(m):
    door = Arch(-.33, SILL, 1.5, 2.05, .75, back=OAK, deep=.38)
    window = Hole(.02, EAVE - 1.15, .78, .82, back=DARK, deep=.4)
    for name, f in faces().items():
        holes = [Hole(s, EAVE + y, w, h, arch, deep=.55) for s, y, w, h, arch in openings()[name]]
        holes += [door, window] if name == 'west' else []
        half = f.length / 2
        lower = [h for h in holes if h.y < BELT]
        if name == 'north':
            lower.append(Hole(-2.45, LOW + .05, .75, 1.95, .3, back=ROUGH, deep=.35))
        f.wall(m, ROUGH, -half, half, LOW - 1.2, BELT, 0, lower)
        f.wall(m, STONE, -half, half, BELT, EAVE + .02, 0, [h for h in holes if h.y > BELT])
        if m.full:
            free = lambda s, y: all(abs(s - h.s) > h.w / 2 + .42 or not h.y - .45 < y < h.y + h.h + .4 for h in holes + lower)
            stubs(m, f, QUARRY, 150, (TOP + .1 if name == 'west' else LOW + .3), EAVE - .3, free, len(name) * 7 + ord(name[0]))
            # The course of brick is whole in the east; along the passage only pieces of it are left (07).
            left = {'east': ((-half + .02, half - .02),), 'north': ((-3.12, -2.8), (-2.6, -2.36), (.5, .72))}
            for s0, s1 in left.get(name, ()):
                f.block(m, BRICK if name == 'east' else BRICK_LEFT, s0, s1, BELT - .045, BELT + .045, -.05, .03)
    m.solid(at(-H, 0), at(H, 0), H, LOW - 1.5, EAVE + 4)
    west(m, faces()['west'], door, window)


def west(m, f, door, window):
    """The door in its arch of dressed stone, the window with a grille and the empty iron shield of the workshop."""
    grow = lambda h, by: [(h.s + h.w / 2 + by, h.y), *h.top(by, 12), (h.s - h.w / 2 - by, h.y)]
    band(m, f, DRESSED, grow(door, 0), grow(door, .36))
    f.block(m, DRESSED, door.s - 1.12, door.s + 1.12, TOP - .4, SILL - .01, -.05, .32)
    s0, s1, y0, y1 = window.s - .39, window.s + .39, window.y, window.y + window.h
    band(m, f, DRESSED, [(s1, y0), (s1, y1), (s0, y1), (s0, y0), (s1, y0)],
         [(s1 + .3, y0 - .27), (s1 + .3, y1 + .2), (s0 - .3, y1 + .2), (s0 - .3, y0 - .27), (s1 + .3, y0 - .27)])
    if not m.full:
        return
    for k in range(4):
        m.beam(IRON, f.p(s0 + .16 * (k + .85), y0, -.12), f.p(s0 + .16 * (k + .85), y1, -.12), .022)
        m.beam(IRON, f.p(s0, y0 + .2 * (k + .5), -.1), f.p(s1, y0 + .2 * (k + .5), -.1), .022)
    leaf(m, f, door)
    y = EAVE - 2.45
    f.block(m, IRON, -.25, .37, y, y + .19, .03, .07)
    for sign in (-1, 1):
        for k, (a, b) in enumerate((((.31, y), (.34, y - .28)), ((.34, y - .28), (.05, y - .55)))):
            m.beam(IRON, f.p(.06 + a[0] * sign, a[1], .05), f.p(.06 + b[0] * sign, b[1], .05), .03)
        m.beam(IRON, f.p(.06, y + .36, .05), f.p(.06 + .14 * sign, y + .19, .05), .025)
    f.shape(m, IRON, [(.06, y - .66), (.2, y - .52), (.06, y - .38), (-.08, y - .52)], .07, .03)


def leaf(m, f, door):
    """Planks with a lattice of battens and a wicket."""
    o, s, y = -.34, door.s, door.y
    for k in (-1, 1):
        m.beam(OAK_DARK, f.p(s + k * .47, y + .06, o), f.p(s + k * .47, y + 1.5, o), .07)
    arch = Hole(s, y, .94, 1.92, .42).top(steps=8)
    for p, q in zip(arch, arch[1:]):
        m.beam(OAK_DARK, f.p(*p, o), f.p(*q, o), .07)
    m.beam(OAK_DARK, f.p(s - .72, y + .06, o), f.p(s + .72, y + .06, o), .1)
    wide, high = .44, 1.5
    for k in range(-3, 6):
        for sign in (-1, 1):
            u0, u1 = max(-wide, -k * .36 + .1), min(wide, high - k * .36 + .1)   # where the slanting batten meets the edges
            if u1 - u0 > .1:
                line = [f.p(s + sign * u, y + .1 + (u + k * .36 - .1), o - .01) for u in (u0, u1)]
                m.beam(OAK_DARK, *line, .045, .05)
    m.beam(IRON, f.p(s + .3, y + .95, o + .03), f.p(s + .3, y + 1.15, o + .03), .03)


def roof(m):
    apex = EAVE + 10.8
    rows = [(OVER, EAVE + .1), (3.28, EAVE + 1.28), (2.55, EAVE + 2.75), (.3, apex)]
    shingles(m, at, rows)
    ring = [at(*p) for p in ((-OVER, -OVER), (-OVER, OVER), (OVER, OVER), (OVER, -OVER))]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.panel(TIMBER, a, b, EAVE, EAVE + .1)
    m.lid(TIMBER, ring, EAVE, DOWN)
    vane(m, C, apex)
    if not m.full:
        return
    for name, f in faces().items():
        f.block(m, TIMBER, -H - .1, H + .1, EAVE - .13, EAVE + .02, -.3, .1)
        for k in range(12):                                # ends of the rafters
            s = -H + (2 * H) * (k + .5) / 12
            f.block(m, TIMBER, s - .06, s + .06, EAVE - .1, EAVE + .02, .1, OVER - H - .12)
        for k in range(30):                                # the pointed ends of the shingles at the break
            s = 2.52 * (2 * (k + .5) / 30 - 1)
            f.shape(m, 'wood_shingle__6f665b', [(s - .07, EAVE + 2.8), (s, EAVE + 2.62), (s + .07, EAVE + 2.8)], 2.65 - H)
    f = faces()['south']
    for k in range(13):                                    # hooks for the climber
        y = .5 + 10 * k / 13
        out = (OVER + (2.55 - OVER) * y / 2.75 if y < 2.75 else 2.55 - 2.25 * (y - 2.75) / 8.05) - H
        s = .5 - .045 * k
        m.beam(IRON, f.p(s, EAVE + y - .05, out - .1), f.p(s + .03, EAVE + y + .12, out + .2), .05)


def trough(m):
    """The hollow beam that sticks out of the middle loop towards the canyon."""
    f = faces()['east']
    y = EAVE - 4.85
    for s, h, w, t in ((0, -.13, .34, .06), (-.15, .02, .05, .3), (.15, .02, .05, .3), (0, .17, .34, .05)):
        m.beam(TIMBER, f.p(-.02 + s, y + h, -.4), f.p(-.02 + s, y + h + .12, 1.35), w, t)
    if m.full:
        m.beam(DARK, f.p(-.02, y + .03, -.3), f.p(-.02, y + .14, 1.2), .24, .24)


def ground(m, grade):
    """Turf from the path round the tower, the rock under it, and the ways to walk there."""
    height = lie(grade)
    north, south, east = RIM
    spread = lambda a, b, n: [a + (b - a) * k / n for k in range(n + 1)]
    lines = spread(north, south, 8)
    turf(m, [at(beside_path(s), s) for s in lines], [at(-H + .02, s) for s in lines], height, 6)
    h, turn = H - .1, [k / 4 for k in range(1, 5)]
    corner = [h + (east - h) * k for k in turn]           # shared by the turf and its rim, so no slit opens between them
    down = [h + (south - h) * k for k in turn]
    up = [-h + (north + h) * k for k in turn]
    across, along = [-H, 0, h, *corner], [*up[::-1], -h, 0, h]
    turf(m, [(e, h) for e in across], [(e, south) for e in across], height, 4, soft)
    turf(m, [(h, s) for s in along], [(east, s) for s in along], height, 4, soft)
    turf(m, [(e, north) for e in (-H, 0, h)], [(e, PASS[1] + .1) for e in (-H, 0, h)], height, 2, at)
    rim = [(beside_path(north), north), (-H, north), (0, north), (h, north), *[(e, north) for e in corner],
           *[(east, s) for s in up[-2::-1] + [-h, 0, h] + down], *[(e, south) for e in corner[-2::-1] + [h, 0, -H]],
           (beside_path(south), south)]
    crag(m, [soft(*p) for p in rim], height, grade)
    deck = lambda half, *points: m.deck(half, *[(*at(e, s), height(*at(e, s))) for e, s in points])
    deck((south - north) / 2, *[(beside_path(0) + k, -.5) for k in (0, 1.2, 2.4)], (-H - .1, -.5))
    deck((south - H) / 2, *[(e, (south + H) / 2) for e in (-H - .4, -H, H, east)])
    deck((east - H) / 2, ((east + H) / 2, north), ((east + H) / 2, south))
    if m.full:
        slabs(m, height)
        for k in range(26):
            s = H + .15 + .2 * chance(k, 3)
            e = -H + (2 * H) * (k + .7 * chance(k, 1)) / 26
            x, z = at(e, s)
            tuft(m, (x, height(x, z), z), .09 + .12 * chance(k, 2))


def slabs(m, height):
    """Flags before the door."""
    f = faces()['west']
    for j, (o0, o1) in enumerate(((.05, .75), (.78, 1.4))):
        s = -2.9
        while s < 2.6:
            wide = .5 + .55 * chance(s, j, 2)
            a, b = f.at(s + .02, o0), f.at(s + wide, o1)
            top = max(height(*a), height(*b)) + .035
            f.block(m, 'floor_limestone_slab__a39c8c', s + .02, s + wide, top - .3, top, o0, o1 - .1 * chance(s, 4))
            s += wide + .02


def passage(m):
    """Steps down between the north wall and a second wall, a blocked niche in either."""
    inside, outside = PASS
    middle, half = (inside - H) / 2, (-inside - H) / 2
    flight(m, 'floor_limestone_slab__9a9484', at(1.9, middle), at(-H - .02, middle), half, LOW, TOP, .27)
    m.lid('floor_stone_rubble__8d8676', [at(*p) for p in ((1.8, inside), (H, inside), (H, -H), (1.8, -H))], LOW + .02)
    m.deck(half, (*at(1.7, middle), LOW + .02), (*at(H + .4, middle), LOW + .02))
    f, b = Frame(at(-H, inside), at(H, inside)), Frame(at(H, outside), at(-H, outside))
    # Over the niche 3.5 m, by its own height in the photograph; the crest falls towards the canyon and shows its top.
    tops = [(-H, TOP + .5), (-2.4, TOP + .3), (-1.5, TOP + .32), (-.6, TOP + .02), (.4, TOP + .05), (1.3, TOP - .25),
            (2.1, TOP - .35), (2.8, TOP - .7), (H, TOP - 1)]
    niche = Hole(2.45, LOW + .05, .75, 1.9, .3, back=ROUGH, deep=.4)
    base = TOP - 1.6
    f.wall(m, ROUGH, -H, H, LOW - .8, base, 0, [niche])
    b.wall(m, ROUGH, -H, H, LOW - 1.2, base)
    for (s0, y0), (s1, y1) in zip(tops, tops[1:]):
        f.shape(m, ROUGH, [(s0, base), (s1, base), (s1, y1), (s0, y0)], 0)
        b.shape(m, ROUGH, [(-s1, base), (-s0, base), (-s0, y0), (-s1, y1)], 0)
        m.face(ROUGH, [f.p(s0, y0), f.p(s1, y1), b.p(-s1, y1), b.p(-s0, y0)], UP)
    for s, y in (tops[0], tops[-1]):
        out = tuple(k * (1 if s > 0 else -1) for k in (*E, 0))
        m.face(ROUGH, [f.p(s, LOW - 1.2), f.p(s, y), b.p(-s, y), b.p(-s, LOW - 1.2)], (out[0], 0, out[1]))
    m.solid(at(-H, (inside + outside) / 2), at(H, (inside + outside) / 2), (inside - outside) / 2, LOW - 1, TOP + .3)
    if m.full:
        free = lambda s, y: abs(s - niche.s) > .75 or not LOW < y < LOW + 2.2
        stubs(m, f, ('stone_rubble__8f8878', 'stone_rubble__b0a894'), 70, LOW + .1, base - .1, free, 3)
        stubs(m, b, ('stone_rubble__8f8878', 'stone_rubble__b0a894'), 40, LOW + 1, base - .1, lambda s, y: y > TOP - 2.6, 5)
        heap(m, at(2.6, middle + .5), LOW + .02, .5, ROUGH)
        for k in range(12):
            s0, y0 = tops[k % 7]
            s1, y1 = tops[k % 7 + 1]
            x, y, z = f.p((s0 + s1) / 2, (y0 + y1) / 2, -.2 - .5 * chance(k, 9))
            tuft(m, (x, y, z), .07 + .07 * chance(k, 8))


def build(m, grade):
    body(m)
    roof(m)
    trough(m)
    ground(m, grade)
    passage(m)
    wall(m, PATH, grade)


SIGHTS = {'kravets-tower': Sight('Кравецька башта', 234868862, build, replaces=(234868862,), reach=75),
          'riznyk-tower': Sight('Різницька башта', 234868864, ruin.build, replaces=(234868864,), reach=40)}
