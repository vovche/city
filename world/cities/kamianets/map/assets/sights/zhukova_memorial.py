"""Memorial over the mass graves of the Jews shot in August 1941, New Jewish cemetery, Zhukova 33.

Place: OpenStreetMap node 4783628117 (© OpenStreetMap contributors, ODbL). The house of flats beside the pillar on
photograph c12-zhuk-33/02 and the slant of its walls there say that the Russian plaque looks east. Sizes come from
camera poses fitted to photographs 02, 05 and 06 (within about 5 cm); the scale from tiles of 20 cm. Seen: a box of
1.22 m on a tiled plinth, above it a tapering top with a flared neck, a dark urn, 3.4 m in all; a platform of a slab
and two steps, pale tiles with brown joints; nine black posts with grey balls and chains, entry in the east; a Russian
plaque in the east (01, 05, 06), a Yiddish one in the west (02, 03, 04). State of September 2020. Left out: the
soft toys and the extra wreaths of 2017.
`u` is metres to the north of the middle of the pillar, `o` metres to the east, `h` metres over the foot of the slab.
"""
import math

from sight_kit import Frame, Mesh, Sight, keep_clear, lathe, shade
from zhukova_memorial_letters import plaque_wall, russian, yiddish
from zhukova_memorial_yard import yard

STREET = 283742485                # Ivana Sirka Street, the nearest way; the memorial itself is only a point on the map
SPOT = (-990.47, -2215.03)
WALL, TILE, JOINT = 'plaster_worn__cdced0', 'plain__c6bdb0', 'plain__8f8375'
IRON, BALL, URN = 'metal_painted__232324', 'plaster_worn__a9a9a7', 'stone_plinth__3b3a39'
TILE_M = .2
STEPS = ((1.63, .0, .1), (1.47, .1, .22), (1.27, .22, .35))         # half width, foot, top
PLINTH, BOX, TOP = (.66, .35, .74), (.61, .74, 1.86), 1.86
TAPER = ((.54, 1.86), (.24, 2.64), (.212, 2.74), (.197, 2.84), (.19, 2.95))
POSTS, POST_M = 1.69, .55
ENTRY = (-.27, .39)                                          # the two posts of the entry, off the middle as on 01


def sides():
    """The four walls through the middle of the pillar, seen from outside: east, north, west, south."""
    (x, z), out = SPOT, []
    for dx, dz in ((0, -1), (-1, 0), (0, 1), (1, 0)):
        out.append(Frame((x - dx, z - dz), (x + dx, z + dz)))
    return out


def rows(a, b):
    """Where the tiles between a and b begin and end."""
    count = max(1, round((b - a) / TILE_M))
    cuts = [a + (b - a) * k / count for k in range(count + 1)]
    return list(zip(cuts, cuts[1:]))


def tiles(m, spot, out, s0, s1, t0, t1):
    """Tiles of 20 cm over a rectangle; spot(s, t, lift) is a point of it. The joints lie 2 cm lower."""
    if not m.full:
        m.face(TILE, [spot(s, t, 0) for s, t in ((s0, t0), (s1, t0), (s1, t1), (s0, t1))], out)
        return
    m.face(JOINT, [spot(s, t, -.02) for s, t in ((s0, t0), (s1, t0), (s1, t1), (s0, t1))], out)
    gap = .003
    for i, (a, b) in enumerate(rows(s0, s1)):
        for j, (c, d) in enumerate(rows(t0, t1)):
            a1, b1 = a + gap * (a > s0), b - gap * (b < s1)
            c1, d1 = c + gap * (c > t0), d - gap * (d < t1)
            tone = shade(TILE, (1, .965, 1.03, .985)[(i * 7 + j * 5 + i * j) % 4])
            m.face(tone, [spot(s, t, 0) for s, t in ((a1, c1), (b1, c1), (b1, d1), (a1, d1))], out)


def tiled_block(m, y, half, foot, top, inner, painted=False):
    """A square course: tiled walls and a tiled top, which ends under the next course at
    `inner`; the ledge of the plinth is whitewashed with the pillar (03)."""
    for f in sides():
        tiles(m, lambda s, h, lift, f=f: f.p(s, y + h, half + lift), f.out, -half, half, foot, top)
    f = sides()[0]
    level = lambda s, o, lift: f.p(s, y + top + lift, o)
    for s0, s1, o0, o1 in ((-half, half, inner, half), (-half, half, -half, -inner),
                           (-half, -inner, -inner, inner), (inner, half, -inner, inner)):
        if painted:
            m.face(WALL, [level(s, o, 0) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))], (0, 1, 0))
        else:
            tiles(m, level, (0, 1, 0), s0, s1, o0, o1)


def platform(m, y, low):
    f = sides()[0]
    f.block(m, JOINT, -1.6, 1.6, low - .8, y + .04, -1.6, 1.6)
    inner = [s[0] for s in STEPS[1:]] + [PLINTH[0]]
    for (half, foot, top), into in zip(STEPS, inner):
        tiled_block(m, y, half, foot, top, into - .03)
    tiled_block(m, y, *PLINTH, BOX[0] - .03, painted=True)
    for f in sides():                                        # the slab stands out of the falling ground in the west
        f.wall(m, 'stone_plinth__8d877d', -STEPS[0][0], STEPS[0][0], low - .8, y, STEPS[0][0])


def pillar(m, y):
    """The box, and the top that tapers in a hollow line to its neck."""
    half, foot, top = BOX
    walls = sides()
    for f in walls:
        if f in walls[::2]:
            plaque_wall(m, f, y, WALL, half, y + foot - .01, y + top, russian if f is walls[0] else yiddish)
        else:
            f.wall(m, WALL, -half, half, y + foot - .01, y + top, half)
        rows = TAPER if m.full else (TAPER[0], TAPER[1], TAPER[4])
        rise = [(a[0] - b[0]) / (b[1] - a[1]) for a, b in zip(rows, rows[1:])]
        rise = [rise[0], *((a + b) / 2 for a, b in zip(rise, rise[1:])), rise[-1]]
        light = [[k / math.hypot(1, v) for k in (f.out[0], v, f.out[2])] for v in rise]       # one bent face, no folds
        for (r0, h0), (r1, h1), n0, n1 in zip(rows, rows[1:], light, light[1:]):
            m.face(WALL, [f.p(-r0, y + h0, r0), f.p(r0, y + h0, r0), f.p(r1, y + h1, r1), f.p(-r1, y + h1, r1)],
                   (f.out[0], .1, f.out[2]), normals=[n0, n0, n1, n1])
        ledge = ((-half, half), (half, half), (.5, .5), (-.5, .5))
        m.face(WALL, [f.p(s, y + top, o) for s, o in ledge], (0, 1, 0))
    r, h = TAPER[-1]
    f = walls[0]
    m.face(WALL, [f.p(s, y + h, o) for s, o in ((-r, -r), (r, -r), (r, r), (-r, r))], (0, 1, 0))
    urn(m, y + h)


def urn(m, y):
    """A dark turned urn: a heap of carved leaves, a collar, a tall round lid."""
    lathe(m, URN, SPOT, y, [(.155, 0), (.165, .04), (.115, .1), (.09, .125), (.105, .135), (.11, .17), (.09, .185),
                            (.08, .2), (.088, .205), (.09, .33), (.08, .375), (.052, .415), (.01, .435)], 16)
    if not m.full:
        return
    for k in range(20):                                             # two rows of leaves that curl outwards
        a, row = math.pi * (k + .5 * (k // 10)) / 5, k // 10
        d, e = (math.cos(a), math.sin(a)), .045
        at = lambda r, s, h: (SPOT[0] + d[0] * r - d[1] * s, y + h, SPOT[1] + d[1] * r + d[0] * s)
        r, h = ((.17, .004), (.14, .055))[row]
        for mat, s in ((shade(URN, 1.25), e), (shade(URN, .85), -e)):
            leaf = [at(r, 0, h), at(r - .012, s, h + .025), at(r - .03, s * .6, h + .07), at(r - .012, 0, h + .075)]
            m.face(mat, leaf, (d[0], .3, d[1]))


def post_places():
    """Posts (u, o) round the slab, and the pairs that a chain joins."""
    p = POSTS
    ring = [(ENTRY[0], p), (-p, p), (-p, 0), (-p, -p), (0, -p), (p, -p), (p, 0), (p, p), (ENTRY[1], p)]
    return ring, list(zip(ring, ring[1:]))


def fence(m, grade, y):
    f = sides()[0]
    ring, spans = post_places()
    for u, o in ring:
        c = f.at(u, o)
        foot = min(grade(*c), y) - .3
        if m.full:
            lathe(m, IRON, c, foot, [(.036, 0), (.036, y + POST_M - .03 - foot), (.046, y + POST_M - .025 - foot),
                                     (.046, y + POST_M - foot), (.01, y + POST_M - foot)], 10)
            lathe(m, BALL, c, y + POST_M + .038, [(.042 * math.cos(a), .042 * math.sin(a)) for a in
                                                  (math.pi * (k / 6 - .5) for k in range(7))], 10)
        else:
            m.box(IRON, c, f.d, .05, .05, foot, y + POST_M + .07)
    for a, b in spans if m.full else ():
        chain(m, f.p(a[0], y + POST_M - .06, a[1]), f.p(b[0], y + POST_M - .06, b[1]))
    p = POSTS
    for a, b in (((-p, p), (-p, -p)), ((-p, -p), (p, -p)), ((p, -p), (p, p))):
        m.solid(f.at(*a), f.at(*b), .05, y - .8, y + .7)


def chain(m, a, b, sag=.2):
    """A hanging chain of long links, lying and standing by turns."""
    long = math.dist(a, b)
    count = round(long * 1.06 / .083)
    at = lambda t: [p + (q - p) * t for p, q in zip(a, b)]
    hang = lambda t: (lambda p: (p[0], p[1] - sag * 4 * t * (1 - t), p[2]))(at(t))
    side = (-(b[2] - a[2]) / long, 0.0, (b[0] - a[0]) / long)
    for k in range(count):
        p, q = hang(k / count), hang((k + 1) / count)
        size = math.dist(p, q)
        d = [(v - w) / size for v, w in zip(q, p)]
        up = (side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0])
        over = side if k % 2 else up
        c = [(v + w) / 2 for v, w in zip(p, q)]
        oval = [tuple(c[j] + d[j] * r + over[j] * w for j in range(3))
                for r, w in ((.055, 0), (.034, .027), (-.034, .027), (-.055, 0), (-.034, -.027), (.034, -.027))]
        for v, w in zip(oval, oval[1:] + oval[:1]):
            m.beam(IRON, v, w, .016)


def ways_in(m, grade, y):
    """Up to the plaque from the east; nobody gets stuck between the pillar and the chains."""
    f = sides()[0]
    at = lambda o, h: (*f.at(0, o), h)
    m.deck(1.2, at(1.95, grade(*f.at(0, 1.95)) + .02), at(1.27, y + .35), at(.67, y + .35))
    half = PLINTH[0]
    m.solid(f.at(-half, 0), f.at(half, 0), half, y - .8, y + 3.4)
    for s in (-1, 1):
        m.solid(f.at(s * half, -.1), f.at(s * POSTS, -.1), .3, y - .8, y + 1.2)


def build(m: Mesh, grade):
    f = sides()[0]
    feet = [grade(*f.at(u, o)) for u in (-1.63, 0, 1.63) for o in (-1.63, 0, 1.63)]
    y = max(feet) + .01
    platform(m, y, min(feet))
    pillar(m, y)
    fence(m, grade, y)
    ways_in(m, grade, y)
    yard(m, grade, f, y)
    keep_clear(m, grade, [f.at(u, o) for u, o in ((-4.8, -6.5), (8.8, -6.5), (8.8, 5.4), (5, 11.5), (-4.8, 11.5))])


SIGHTS = {'zhukova-memorial': Sight('Братська могила розстріляних євреїв', STREET, build, reach=110)}
