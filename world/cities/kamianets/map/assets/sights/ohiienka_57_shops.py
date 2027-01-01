"""The ground storey of the house at Ohiienka street 57: the corner shop with its bent fascia, the pale shop on a
terrace, a shop with a landing on posts, the ways into the stairwells, the veranda to the west."""
from ohiienka_57_canopy import canopy, railing, slope
from ohiienka_57_parts import BAND, BROWN, FOOT, GLASS, IRON, LEDGE, TRIM, WHITE, bars, plane, quad, shade, slat
from lesi_52_parts import gaps, leaves
from sight_kit import Hole, flight, leaves as shrub

STONE, JOINT = 'plaster_worn__8f8278', 'plain__4d2b2c'      # the corner shop: grey-brown plaster, dark red joints
TAN, CAP, WINE = 'plaster_worn__b48b6d', 'plaster_worn__b79f68', 'metal_painted__7c2f35'
SAGE, ROSE = 'plaster_worn__adb9af', 'plaster_worn__d3b9a8'
CREAM, SAND = 'plaster_worn__d2c8ab', 'plaster_worn__b5a798'
SHUT, BLIND = 'metal_painted__4b4845', 'plaster_worn__cfcac0'
RUBBLE, TILES = 'stone_rubble__a0937f', 'brick_red__7b4d42'
CLOTH, STEP = 'plain__7f9c90', 'stone_plinth__8d8a83'
SLATE_DOOR = 'metal_painted__36383c'
OUT = .06


def front(m, f, s0, s1, mat, holes, joint=None, base=None, past=(0, 0)):
    """A stretch of the ground storey. holes: (from, to, low, high, kind); kinds: window, display, shut, blind,
    door, iron.

    `past`: 1 where an end is a corner of the house and has to meet the plaster of the next wall."""
    step = .62
    backs = dict(window=GLASS, shut=SHUT, blind=BLIND, door=BROWN, display=GLASS, iron=SLATE_DOOR)
    openings = []
    for a, b, low, high, kind in holes:
        if not m.full:
            quad(m, f, backs[kind], a, b, low, high, OUT + .04)
            continue
        deep = .14 if kind in ('shut', 'blind', 'display') else .3
        openings.append(Hole((a + b) / 2, f.y + low, b - a, high - low, back=backs[kind], deep=deep,
                             trim=shade(TRIM, 1.2) if kind in ('window', 'door') else None, sill=kind == 'window'))
        fill(m, f, a, b, low, high, kind, OUT - deep)
    plane(m, f, mat, s0 - OUT * past[0], s1 + OUT * past[1], FOOT, BAND, OUT, openings)
    if not m.full:
        return
    top = 4.1 if joint else 0
    y = (base or .1) + step
    while joint and y < top:
        cuts = sorted((a - .2, b + .2) for a, b, low, high, _ in holes if low - .25 < y < high + .25)
        for a, b in gaps(s0 + .02, s1 - .02, cuts):
            quad(m, f, joint, a, b, y - .018, y + .018, OUT + .02)
        y += step
    if base:
        cuts = sorted((a - .2, b + .2) for a, b, low, *_ in holes if low < base)
        for a, b in gaps(s0, s1, cuts):
            a, b = a - .135 * past[0] * (a == s0), b + .135 * past[1] * (b == s1)
            f.block(m, RUBBLE, a, b, FOOT, base, 0, OUT + .08)


def fill(m, f, a, b, low, high, kind, o):
    """What stands in an opening: a rolled grille, a blind with a rim, leaves of a door, a window."""
    if kind == 'shut':
        rows, posts = round((high - low) / .1), round((b - a) / .16)
        for k in range(rows):
            quad(m, f, 'metal_painted__6e6a64', a, b, low + .1 * k + .03, low + .1 * k + .068, o + .03)
        for k in range(1, posts):
            s = a + (b - a) * k / posts
            quad(m, f, 'metal_painted__77736c', s - .017, s + .017, low, high, o + .045)
        for s in (a, b - .07):
            slat(m, f, IRON, s, s + .07, low, high, o, o + .12)
    elif kind == 'blind':
        for u, v, y0, y1 in ((a, a + .05, low, high), (b - .05, b, low, high), (a + .05, b - .05, high - .05, high)):
            slat(m, f, WHITE, u, v, y0, y1, o, o + .06)
    elif kind == 'display':
        for u, v, y0, y1 in ((a, a + .05, low, high), (b - .05, b, low, high), (a + .05, b - .05, high - .05, high),
                             (a + .05, b - .05, low, low + .05)):
            slat(m, f, IRON, u, v, y0, y1, o, o + .07)
    elif kind == 'iron':
        slat(m, f, shade(SLATE_DOOR, 1.25), a + .06, b - .06, low + .02, high - .06, o + .012, o + .06)
        for u, v, y0, y1 in ((a + .16, b - .16, low + .15, low + .95), (a + .16, b - .16, low + 1.15, high - .2)):
            slat(m, f, SLATE_DOOR, u, v, y0, y1, o + .06, o + .085)
        slat(m, f, WHITE, b - .15, b - .11, low + 1.0, low + 1.1, o + .06, o + .11)
    elif kind == 'door':
        leaves(m, f, a, b, low, high, o, BROWN)
    else:
        bars(m, f, a, b, low, high, o + .008, WHITE)


def slab(m, plan, mat, ring, y0, y1, top=None):
    """A plate over a plan (metres east, metres north), all sides closed."""
    pts = [plan(*p) for p in ring]
    turned = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) > 0
    for a, b in zip(pts, pts[1:] + pts[:1]):
        m.panel(mat, *((b, a) if turned else (a, b)), plan.zero + y0, plan.zero + y1)
    m.lid(top or mat, pts, plan.zero + y1)
    m.lid(mat, pts, plan.zero + y0, (0, -1, 0))


FASCIA = ((.65, 4.5), (.65, .65), (4.9, .65), (4.9, .35), (7.2, .35), (7.2, 0), (7.9, -.14), (8.8, -.27), (9.8, -.36),
          (10.9, -.36), (11.9, -.26), (12.65, -.1), (12.65, .3), (11.3, .3), (11.3, 1.4), (1.4, 1.4), (1.4, 4.5))
FAR_FASCIA = (*FASCIA[:3], (4.9, .08), (7.2, .08), *(FASCIA[k] for k in (7, 9, 11, 12, 13, 14, 15, 16)))


def grown(ring, by):
    """The street side of the fascia moved outwards; its points along the walls stay."""
    out = []
    for u, v in ring:
        wall = v > 1.3 and u > 1.3 or v > .25 and u > 11
        out.append((u, v) if wall else (u - (by if u < .7 else 0), v if u < .7 and v > 1 else v - by))
    return tuple(out)


def corner_shop(m, plan, south, west):
    """Grilles between grey piers, a porch behind two yellow posts in the recess beside the tower, a bent fascia."""
    at = lambda u: u - 1.1
    grilles = ((2.45, 4.4, .55), (5.15, 7.0, .55), (8.0, 10.1, .1))
    front(m, south, 0, south.length, STONE, [(at(a), at(b), low, 3.78, 'shut') for a, b, low in grilles], JOINT,
          past=(1, 0))
    back = lambda v: west.length + 1.1 - v
    front(m, west, 0, west.length, STONE, [(back(4.2), back(2.5), .55, 3.78, 'shut')], JOINT, past=(0, 1))
    ring = FASCIA if m.full else FAR_FASCIA
    slab(m, plan, TAN, ring, 3.8, 4.67, CAP)
    if m.full:
        slab(m, plan, CAP, grown(ring, .05), 4.67, 4.76)
        slab(m, plan, WINE, grown(ring, .03), 3.73, 3.8)
        box = lambda by: ((4.88 - by, .08 - by), (7.25, .08 - by), (7.25, .5), (4.88 - by, .5))
        slab(m, plan, TAN, box(0), 4.08, 4.69)              # under the balcony, farther out than its panels
        slab(m, plan, CAP, box(.05), 4.69, 4.79)
    for u in (7.4, 10.35):
        slab(m, plan, CAP, ((u, .12), (u + .45, .12), (u + .45, .55), (u, .55)), FOOT, 3.73)
        a, b = plan(u, .335), plan(u + .45, .335)
        m.solid(a, b, .26, plan.zero + FOOT, plan.zero + 4)
        for k in range(6) if m.full else ():
            y = .35 + .62 * k
            slab(m, plan, JOINT, ((u - .01, .11), (u + .46, .11), (u + .46, .3), (u - .01, .3)), y, y + .035)
    veranda(m, plan)
    planter(m, plan)


def veranda(m, plan):
    """guess: how far it reaches north. The photograph shows its southern end: yellow posts, dark
    glass, the same fascia."""
    u0, v0, v1 = -.75, 4.5, 10.98
    ring = ((u0, v0), (1.12, v0), (1.12, v1), (u0, v1))
    slab(m, plan, TAN, tuple((u - (.15 if u < 0 else 0), v - (.15 if v < 5 else 0)) for u, v in ring), 3.65, 4.5, CAP)
    slab(m, plan, 'glass__23282b', ((u0 + .12, v0 + .12), (1.12, v0 + .12), (1.12, v1), (u0 + .12, v1)), .3, 3.65)
    slab(m, plan, STONE, ((u0, v0), (1.12, v0), (1.12, v1), (u0, v1)), FOOT, .3)
    if m.full:
        slab(m, plan, CAP, tuple((u - (.2 if u < 0 else 0), v - (.2 if v < 5 else 0)) for u, v in ring), 4.5, 4.6)
        slab(m, plan, WINE, tuple((u - (.17 if u < 0 else 0), v - (.17 if v < 5 else 0)) for u, v in ring), 3.58, 3.65)
        posts = [(u0, v0 + (v1 - v0 - .3) * k / 5) for k in range(6)] + [(.32, v0)]
        for u, v in posts:
            slab(m, plan, CAP, ((u, v), (u + .3, v), (u + .3, v + .3), (u, v + .3)), .31, 3.57)
            for k in range(5):
                y = .9 + .62 * k
                rim = ((u - .015, v - .015), (u + .315, v - .015), (u + .315, v + .1), (u - .015, v + .1))
                slab(m, plan, JOINT, rim, y, y + .03)
    m.solid(plan(.18, v0), plan(.18, v1), .93, plan.zero + FOOT, plan.zero + 4.7)


def planter(m, plan):
    """A low wall of red-brown tiles with clipped bushes under the two grilles and past the corner to the west."""
    u0, u1, v0, v1 = -.95, 7.0, -.55, .15
    slab(m, plan, TILES, ((u0, v0), (u1, v0), (u1, v1), (u0, v1)), FOOT, .62, 'plain__4a4032')
    for u in (u0, .3, 2.55, 4.75, u1 - .32) if m.full else ():
        slab(m, plan, TILES, ((u, v0 - .06), (u + .32, v0 - .06), (u + .32, v1 + .06), (u, v1 + .06)), FOOT, .8)
    for u in (-.15, 1.2, 2.1, 3.4, 4.25, 5.5, 6.25):
        c = plan(u, -.2)
        shrub(m, c, plan.zero + .6, .3, .5, 'plain__536a35')
    m.solid(plan(u0, -.2), plan(u1, -.2), .38, plan.zero + FOOT, plan.zero + .9)


def pale_shop(m, plan, f, grade):
    """A terrace on posts with an iron railing, six steps to the west, a cloth awning; muted colours."""
    at = lambda u: u - 11
    y, zero = 1.32, plan.zero
    front(m, f, at(14.9), at(21.0), SAGE, [(at(15.4), at(16.7), y + .02, 3.75, 'blind'),
                                           (at(18.45), at(19.75), 2.05, 3.75, 'blind')], shade(SAGE, .75))
    slab(m, plan, STEP, ((14.95, -1.6), (20.85, -1.6), (20.85, -.07), (14.95, -.07)), y - .16, y)
    slab(m, plan, RUBBLE, ((15.1, -1.2), (20.7, -1.2), (20.7, -.08), (15.1, -.08)), FOOT, y - .16)
    m.deck(.72, (*plan(15.0, -.84), zero + y), (*plan(20.8, -.84), zero + y))
    foot = grade(*plan(13.1, -.84))
    flight(m, STEP, plan(13.2, -.84), plan(14.97, -.84), .7, foot, zero + y, grade=grade)
    m.solid(plan(14.95, -1.68), plan(20.85, -1.68), .05, zero + FOOT, zero + y + 1)
    m.solid(plan(20.85, -1.68), plan(20.85, -.1), .05, zero + FOOT, zero + y + 1)
    railing(m, [(*plan(13.25, -1.56), foot + .1), (*plan(14.97, -1.56), zero + y), (*plan(20.8, -1.56), zero + y),
                (*plan(20.8, -.12), zero + y)])
    awning(m, plan, 15.0, 20.9, 1.1, 4.45, 3.95)


def awning(m, plan, u0, u1, out, high, low):
    """Cloth from the wall outwards, a scalloped valance."""
    zero = plan.zero
    p = lambda u, v, y: (plan(u, v)[0], zero + y, plan(u, v)[1])
    m.face(CLOTH, [p(u0, -.07, high), p(u1, -.07, high), p(u1, -out, low), p(u0, -out, low)], (0, 1, .3))
    m.face(shade(CLOTH, .7), [p(u0, -.07, high - .02), p(u1, -.07, high - .02), p(u1, -out, low - .02),
                              p(u0, -out, low - .02)], (0, -1, 0))
    for u, side in ((u0, -1), (u1, 1)):
        for turn, a in ((side, u), (-side, u - side * .01)):
            m.face(CLOTH, [p(a, -.07, high), p(a, -out, low), p(a, -.07, low)], (turn, 0, 0))
    if not m.full:
        return
    count, valance = round((u1 - u0) / .26), 'plain__7d8b9c'
    for k in range(count):
        a, b = (u0 + (u1 - u0) * q / count for q in (k, k + 1))
        c = (b - a) / 4
        ring = [p(a, -out, low), p(b, -out, low), p(b, -out, low - .2), p(b - c, -out, low - .29),
                p(a + c, -out, low - .29), p(a, -out, low - .2)]
        for sign in (1, -1):
            m.face(shade(valance, 1.12 if k % 2 else 1), ring, (0, 0, sign))


def landing_shop(m, plan, f, grade):
    """A shop in cream plaster: a landing on posts with steps to the east, a door behind a cream rolled shutter with its
    box, a display window on either side, a quarter-round canopy."""
    at = lambda u: u - 11
    y, zero = 1.72, plan.zero
    holes = [(at(32.15), at(33.3), 2.2, 3.75, 'display'), (at(35.15), at(36.3), 2.2, 3.75, 'display')]
    front(m, f, at(29.75), at(38.2), CREAM, holes, shade(CREAM, .78), 1.6)
    shutter = 'metal_painted__c9c1b1'
    f.block(m, shutter, at(33.6), at(34.9), y, 3.72, 0, OUT + .1)
    f.block(m, 'metal_painted__d8d2c0', at(33.54), at(34.96), 3.72, 3.96, 0, OUT + .26)
    for k in range(9) if m.full else ():
        quad(m, f, shade(shutter, .86), at(33.7), at(34.8), y + .2 + .2 * k, y + .212 + .2 * k, OUT + .122)
    u0, u1, end = 31.7, 36.1, 37.55
    slab(m, plan, STEP, ((u0, -1.75), (u1, -1.75), (u1, -.15), (u0, -.15)), y - .1, y)
    m.deck(.75, (*plan(u0, -.95), zero + y), (*plan(u1 + .02, -.95), zero + y))
    foot = grade(*plan(end, -.95))
    flight(m, STEP, plan(end, -.95), plan(u1 - .01, -.95), .77, foot, zero + y)
    railing(m, [(*plan(u0 + 1.4, -1.7), zero + y), (*plan(u1, -1.7), zero + y), (*plan(end, -1.7), foot + .1)])
    slope(m, plan, u0 + .03, u0 + 1.4, y)
    m.solid(plan(u0, -1.74), plan(u1, -1.74), .05, zero + FOOT, zero + y + 1)
    m.solid(plan(u0, -1.74), plan(u0, -.1), .05, zero + FOOT, zero + y + 1)
    if m.full:
        slab(m, plan, IRON, ((u0 - .02, -1.8), (u1, -1.8), (u1, -1.74), (u0 - .02, -1.74)), y - .15, y + .03)
        for u in (u0 + .12, 33.9, u1 - .1):
            slab(m, plan, IRON, ((u - .04, -1.7), (u + .04, -1.7), (u + .04, -1.62), (u - .04, -1.62)), FOOT, y - .1)
    canopy(m, plan, 32.6, 36.05)


def entrance(m, f, s, low, wide=.62, portal=True):
    """The way into a stairwell: white posts and a small lintel, or plain pilasters like the wall. `s`: its axis."""
    mat, out, top = (BLIND, OUT + .14, 3.6) if portal else (shade(SAND, 1.06), OUT + .05, BAND - .16)
    for a, b in ((s - wide - .3, s - wide - .1), (s + wide + .1, s + wide + .3)) if m.full else ():
        f.block(m, mat, a, b, FOOT, top, 0, out)
    if portal:
        f.block(m, mat, s - wide - .36, s + wide + .36, 3.6, 3.82, 0, OUT + .24)
    f.block(m, STEP, s - wide - .08, s + wide + .08, FOOT, low + .02, 0, OUT + .3)


def band(m, f, s0, s1, mitre=(0, 0)):
    """The moulding between the plaster and the brick."""
    profile = ((0, -.14), (.12, -.13), (.16, -.02), (.16, .03), (0, .1))
    f.moulding(m, LEDGE, [(o, BAND + y) for o, y in profile], s0, s1, mitre)
