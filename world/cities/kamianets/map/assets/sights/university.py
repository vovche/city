"""Main building of the university in Ohiienka Street 61, OpenStreetMap way 103475145 (274372016 is its whole ground).

From photographs university/04, 12-16: red plaster (not bare brick) with white dress, four storeys on a dark
plinth. Two wings of three bays stand at the street, the front between them lies 15 m back: four windows, a break of
three windows under a pediment, four windows. The ground floor is striped and arched, the next one arched, twin windows
between leafy pilasters on the wings. Cameras of 12, 16 and 04 were found by least squares over the map: over the plinth
belt 3.5 m, cornice of the pilasters 12.3 m, eaves 17.7 m, pediment 19.6 m; the silver dome and
the mast stand by rays from all three, within a metre.
From old photographs 07 and 10 (three storeys then): both long sides have three twin bays at the street and eleven
single windows; the northern one a stair bay with tall windows. From 00: the later parts in the yard are plain red
walls over a grey plinth with a white moulding.
guess: windows and height of the parts in the yard, the roof behind the eaves but dome, mast, dormer and
chimney. Left out: the banner, the letters in the relief of the pediment, plates and sculptures at the door.
The yard of the map lies up to 1.4 m over the court in front, so the plinth of the plain parts is 1 m higher.
"""
from sight_kit import Sight, outline
from university_parts import (PL, PLINTH, RED, ROSE, STOREYS, WHITE, Side, Win, arch_trim, glaze, moulding, one_trim, openings,
                              pair_trim, pilaster, sill, stripes)
from university_roof import FULL_CORNICE, crown, profile
from university_yard import court, porch

WAY = 103475145
BREAK, OUT = 4.9, .5                                     # half width of the middle break and how far it stands out
STAIR = (3.0, .5)                                        # width and depth of the stair bay on the northern side
FOOT = -3.6
PORCH_DOOR = 1.5


def corners():
    """The outline by names, A at the south-west, against the clock to B; seen from outside left to right."""
    pts = outline(WAY)
    names = 'ABC-EFGHIJKLMNOPQRSTU'
    return {n: p for n, p in zip(names, pts) if n != '-'}


def plan():
    """[(point, kind of the wall that starts here)] with the break and the stair bay put in."""
    c = corners()
    front, north = Side(c['E'], c['C']), Side(c['H'], c['G'])
    s = stair_place(north)
    kinds = dict(A='long', B='wing', C='wing', F='wing', G='wing', H='stairs', E='middle', Q='single', M='single')
    out = []
    for n in 'AUTSRQPONMLKJIHGFECB':
        out.append((c[n], kinds.get(n, 'plain')))
        if n == 'E':
            out += [(front.at(-BREAK), 'cheek'), (front.at(-BREAK, OUT), 'break'), (front.at(BREAK, OUT), 'cheek'),
                    (front.at(BREAK), 'middle')]
        if n == 'H':
            w, o = STAIR
            out += [(north.at(s - w / 2), 'cheek'), (north.at(s - w / 2, o), 'stair'), (north.at(s + w / 2, o), 'cheek'),
                    (north.at(s + w / 2), 'west')]
    return out


def stair_place(north):
    return north.length / 2 - 13.3 - STAIR[0] / 2


def pilasters(f, m, s0, s1, first, last):
    """Four pilasters of a wing; an inner corner hides half of one. Returns the clear bays (middle, width)."""
    a = [(s0 - first[1], s0 + first[0]), (s1 - last[0], s1 + last[1])]
    pitch = (s1 - s0 - 1.0) / 3
    inner = [(s0 + .5 + pitch * k - .45, s0 + .5 + pitch * k + .45) for k in (1, 2)]
    row = [a[0], *inner, a[1]]
    for p in row:
        pilaster(f, m, *p)
    return [((p[1] + q[0]) / 2, q[0] - p[1]) for p, q in zip(row, row[1:])]


def raise_sills(f, wins, grade):
    """Ground floor windows keep 30 cm over the ground."""
    return [w.lift(grade(*f.at(w.s, .8)) - PL + .3) for w in wins]


def storeys(f, m, s0, s1, bays, grade, ground=RED):
    """Red walls with the openings of the bays [(kind, s)], glass and sills."""
    rows = [[w for kind, s in bays for w in openings(kind, s)[k]] for k in range(4)]
    rows[0] = raise_sills(f, rows[0], grade)
    plain = bays[0][0] == 'plain'
    for k, ((h0, h1), wins) in enumerate(zip(STOREYS, rows)):
        f.sheet(m, ground if not k else RED, s0, s1, FOOT if not k else h0, h1, wins, edge=WHITE)
        for w in wins:
            glaze(f, m, w)
            if m.full and (k == 3 or plain):
                sill(f, m, w)
    return rows


def twins(f, m, s0, s1, grade, first, last):
    clear = pilasters(f, m, s0, s1, first, last)
    rows = storeys(f, m, s0, s1, [('pair', s) for s, _ in clear], grade)
    for k, (s, wide) in enumerate(clear):
        pair_trim(f, m, s, wide, rows[1][2 * k:2 * k + 2], rows[2][2 * k:2 * k + 2])
    stripes(f, m, s0, s1, rows[0])


def singles(f, m, s0, s1, count, grade):
    """Even single windows with white strips between the arches."""
    pitch = (s1 - s0) / count
    spots = [s0 + pitch * (k + .5) for k in range(count)]
    rows = storeys(f, m, s0, s1, [('one', s) for s in spots], grade)
    for a, b in zip(rows[1], rows[2]):
        one_trim(f, m, a, b)
    moulding(f, m, s0, s1)
    f.slab(m, WHITE, s0, s1, 4.32, 4.52, .11, ends=False)
    f.slab(m, WHITE, s0, s1, 8.78, 8.96, .1, ends=False)
    for k in range(1, count):
        s, half = s0 + pitch * k, min(.42, pitch / 2 - .9)
        f.slab(m, WHITE, s - half, s + half, 4.52, 7.4, .05)
    stripes(f, m, s0, s1, rows[0])


def middle_break(f, m, grade):
    """Three windows between four pilasters over the rosy ground floor with the door."""
    s1 = f.length / 2
    spots, piers = (-3.05, 0, 3.05), (-4.42, -1.53, 1.53, 4.42)
    rows = [[w for s in spots for w in openings('one', s)[k]] for k in range(4)]
    door = grade(*f.at(0, .8)) - PL + .08
    rows[0][1] = Win(0, door, PORCH_DOOR, 2.46 - door, PORCH_DOOR / 2, 'plain__1b1614')
    for k, ((h0, h1), wins) in enumerate(zip(STOREYS, rows)):
        f.sheet(m, RED if k else ROSE, -s1, s1, h0 if k else FOOT, h1, wins, edge=WHITE)
        for w in wins:
            if w.back is None or not m.full:
                glaze(f, m, w)
            if m.full and k == 3:
                sill(f, m, w)
    for a, b in ((-s1 - .1, -PORCH_DOOR / 2 - .02), (PORCH_DOOR / 2 + .02, s1 + .1)):
        f.slab(m, PLINTH, a, b, FOOT, 0, .1)
    edges = [-s1, *(w.s + k * (w.w / 2 + .02) for w in rows[0] for k in (-1, 1)), s1]
    for a, b in zip(edges[::2], edges[1::2]):
        for h in (.05, .5, .92):
            f.slab(m, WHITE, a, b, h, h + .14, .045)
        f.slab(m, WHITE, a, b, 1.52, 1.74, .1)
    for w in rows[0]:
        arch = Win(w.s, 1.74, w.w, w.h + w.high - 1.74, w.arch)
        arch_trim(f, m, arch, .27, .11, 2.98)
    for s in piers:
        pilaster(f, m, s - .42, s + .42)
    clear = [((a + b) / 2, b - a - .84) for a, b in zip(piers, piers[1:])]
    for (s, wide), a, b in zip(clear, rows[1], rows[2]):
        one_trim(f, m, a, b)
        a, b = s - wide / 2, s + wide / 2
        moulding(f, m, a, b)
        f.slab(m, WHITE, a, b, 4.32, 4.52, .11, ends=False)
        f.slab(m, WHITE, a, b, 8.78, 8.96, .1, ends=False)
        if m.full:
            for p, q in ((a, s - .87), (s + .87, b)):
                f.slab(m, WHITE, p, q, 6.32, 6.48, .06)
    f.slab(m, WHITE, -s1, s1, 12.92, 13.06, .06)
    porch(m, f, door)


def stair_bay(f, m):
    """Tall arched windows between the storeys, as on photograph 07."""
    wins = [Win(0, .75, 1.0, 1.35), Win(0, 4.0, 1.25, 3.4, .62), Win(0, 8.7, 1.25, 2.95, .62), Win(0, 13.9, 1.25, 1.9)]
    f.sheet(m, RED, -f.length / 2, f.length / 2, FOOT, 17.0, wins, edge=WHITE)
    for w in wins:
        glaze(f, m, w)
        if m.full:
            f.ribbon(m, WHITE, w.curve(), w.curve(.16), .06)


def wall(f, m, kind, grade):
    """One wall of the plan."""
    half = f.length / 2
    f.fine = kind in ('wing', 'middle', 'break')
    outer, inner = (.95, 0.0), (.5, 0.0)
    if kind == 'wing':
        ends = {0: (outer, inner), 1: ((.95, .13), (.95, .13))}
        fore = f.d[1] > .5                                # the two fronts at the street
        south = f.n[1] < 0
        twins(f, m, -half, half, grade, *(ends[1] if fore else ends[0][::-1] if south else ends[0]))
    elif kind == 'long':
        twins(f, m, -half, -half + 13.3, grade, outer, outer)
        singles(f, m, -half + 13.3, half, 11, grade)
    elif kind == 'west':
        twins(f, m, -half, half, grade, outer, outer)
    elif kind == 'stairs':
        singles(f, m, -half, half, 11, grade)
    elif kind in ('single', 'middle'):
        singles(f, m, -half, half, max(2, round(f.length / 2.7)), grade)
    elif kind == 'break':
        middle_break(f, m, grade)
    elif kind == 'stair':
        stair_bay(f, m)
    elif kind == 'cheek':
        f.sheet(m, RED, -half, half, FOOT, 17.0)
    else:
        n = max(2, round(f.length / 4.05))
        storeys(f, m, -half, half, [('plain', f.length * ((q + .5) / n - .5)) for q in range(n)], grade)


def build(m, grade):
    points = plan()
    ring, kinds = [p for p, _ in points], [k for _, k in points]
    for k, (a, kind) in enumerate(points):
        f = Side(a, ring[(k + 1) % len(ring)])
        wall(f, m, kind, grade)
        if kind != 'cheek':
            h = f.length / 2
            m.solid(f.at(-h, -.3), f.at(h, -.3), .4, PL + FOOT, PL + 17.7)
    plain = {k for k, kind in enumerate(kinds) if kind == 'plain'}
    dressed = set(range(len(ring))) - plain - {kinds.index('break')}
    profile(m, PLINTH, ring, dressed, [(.1, FOOT), (.1, 0), (0, .06)])
    profile(m, PLINTH, ring, plain, [(.12, FOOT), (.12, .95)])
    profile(m, WHITE, ring, plain, [(.12, .95), (.2, .99), (.2, 1.12), (0, 1.2)])
    for rows in FULL_CORNICE:
        profile(m, WHITE, ring, set(range(len(ring))), rows if m.full else [rows[0], (rows[-2][0], rows[0][1]), *rows[-2:]])
    crown(m, ring, kinds, grade)
    court(m, grade)


SIGHTS = {
    'university': Sight("Кам'янець-Подільський національний університет", WAY, build, replaces=(WAY,), reach=40),
}
