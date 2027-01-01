"""The stone of the Novoplanivskyi bridge: masonry round the piers of the map and the light lattice under its edges.

After t_004 and z9_020 (2023): tall piers that widen to the foot, a string course a third of the way down, everything below it
a step wider, dressed pale blocks on the narrow ends and up the corners, rougher warm stone on the broad sides. Outside the
dark girders runs a thin lattice with a service walk.
The deck, the girders and the number and places of the piers belong to the map (map/site.json, viaducts.py).
A guess: the depth of the piers, the level of the course on each of them, the step of the lattice,
the stone of the approaches, which no photograph shows whole.
"""
import math
import random

from town_kit import Frame

START, END, SPANS, SPAN = (130.0, -158.9), (313.6, -130.5), 7, 19.5
DECK = 42.24, 41.63                                                  # the road at both ends
FEET = (39.0, 32.5, 20.1, 15.3, 7.3, 6.3, 10.3, 12.6)                 # lowest ground round each pier
BROAD, ENDS, COURSE = 'stone_rubble__b0a288', 'stone_plinth__b9b0a0', 'stone_plinth__a49b8a'
TONES = 'stone_plinth__c9c1b2', 'stone_plinth__a59c8c', 'stone_plinth__b3a799'
STEEL = 'metal_painted__9b9d98'
LENGTH = math.dist(START, END)
STREET = 8.3, 14.7                                                   # Dovha Street passes under the western approach
ALONG = tuple((b - a) / LENGTH for a, b in zip(START, END))


def at(s, w):
    """`s` metres from the west end along the bridge, `w` to its right."""
    return START[0] + ALONG[0] * s - ALONG[1] * w, START[1] + ALONG[1] * s + ALONG[0] * w


def road(s):
    return DECK[0] + (DECK[1] - DECK[0]) * s / LENGTH


def ring(s, half, wide):
    return [at(s - half, -wide), at(s - half, wide), at(s + half, wide), at(s + half, -wide)]


def body(m, s, low, high, half, wide, lean, seed):
    """One battered block; `half` and `wide` are its measures at the top."""
    grow = (high - low) * lean
    foot, head = ring(s, half + grow, wide + grow), ring(s, half, wide)
    middle = at(s, 0)
    r = random.Random(seed)
    for k in range(4):
        i, j = k, (k + 1) % 4
        f = Frame(foot[i], foot[j])
        if (f.c[0] - middle[0]) * f.n[0] + (f.c[1] - middle[1]) * f.n[1] < 0:
            i, j = j, i
            f = Frame(foot[i], foot[j])
        narrow = k % 2 == 1
        m.panel(ENDS if narrow else BROAD, foot[i], foot[j], low, high, a1=head[i], b1=head[j])
        if not m.full:
            continue
        def block(a, b, y0, y1, out=.04):
            """The face of one stone, laid on the leaning wall."""
            back = lambda y: out - (y - low) * lean
            m.face(TONES[r.randrange(3)], [f.p(a, y0, back(y0)), f.p(b, y0, back(y0)), f.p(b, y1, back(y1)),
                                           f.p(a, y1, back(y1))], f.out)

        for n in range(int((high - low) / .6)):                     # dressed corners, longer and shorter in turn
            y = low + .6 * n
            edge = f.length / 2 - (y + .3 - low) * lean
            reach = (.95, .55)[n % 2]
            for u in (-1, 1):
                block(*sorted((u * edge, u * (edge - reach))), y + .02, y + .58)
            for _ in range(2 if narrow else 3):
                a = -edge + 1.0 + r.random() * max(.1, 2 * edge - 2.7)
                block(a, a + .45 + r.random() * .5, y + .02, y + (.58 if narrow else .36), .03)


def pier(m, k):
    s = (LENGTH - SPANS * SPAN) / 2 + SPAN * k
    top, foot = road(s) - .55 - 2.3 - .5, FEET[k] - 3.0             # up to the bearing slab of the map
    line = max(foot + 1, top - 7.2)
    if top - foot < 9:
        line = foot
    if line > foot:
        half, wide = 1.45 + (top - line) * .05 + .22, 5.15 + (top - line) * .05 + .22
        body(m, s, foot, line, half, wide, .05, k)
        for y0, y1, o in ((-.2, .1, .1), (.1, .38, .28)) if m.full else ((-.2, .38, .24),):
            m.box(COURSE, at(s, 0), ALONG, half + o, wide + o, line + y0, line + y1, bottom=True)
    body(m, s, line, top, 1.45, 5.15, .05, k + 20)


def approach(m, s0, s1, low, seed, ends=None):
    """The walls that carry the road from the rim of the canyon to the first and the last pier; `ends`: the closed ones."""
    r, top = random.Random(seed), road((s0 + s1) / 2) - .62
    for u in (-1, 1):
        f = Frame(at(s0, u * 5.68), at(s1, u * 5.68))
        if (f.n[0] * -ALONG[1] + f.n[1] * ALONG[0]) * u < 0:
            f = Frame(f.b, f.a)
        h = f.length / 2
        f.wall(m, BROAD, -h, h, low, top)
        f.block(m, COURSE, -h, h, top - .3, top, -.05, .16)
        for _ in range(round(f.length * (top - low) * .35)) if m.full else ():
            s, y = -h + r.random() * (2 * h - 1), low + r.random() * (top - low - 1)
            wide = .45 + r.random() * .5
            f.shape(m, TONES[r.randrange(3)], [(s, y), (s + wide, y), (s + wide, y + .34), (s, y + .34)], .03)
    for s in ends or [s1 if seed else s0]:
        end = Frame(at(s, -5.68), at(s, 5.68))
        out = ALONG if s == s1 else (-ALONG[0], -ALONG[1])
        if end.n[0] * out[0] + end.n[1] * out[1] < 0:
            end = Frame(end.b, end.a)
        end.wall(m, BROAD, -end.length / 2, end.length / 2, low, top, .06)


def lattice(m):
    """The service walk outside the girders."""
    first = (LENGTH - SPANS * SPAN) / 2
    n = 112 if m.full else 7
    for side in (-1, 1):
        p = lambda s, down, w=5.95: (at(s, side * w)[0], road(s) - down, at(s, side * w)[1])
        for k in range(n):
            a, b = first + SPANS * SPAN * k / n, first + SPANS * SPAN * (k + 1) / n
            for down in (.95, 1.95):
                if m.full and k % 4 == 0 or not m.full:
                    m.beam(STEEL, p(a, down), p(a + (b - a) * (4 if m.full else 1), down), .09)
            if m.full:
                m.beam(STEEL, p(a, .95 if k % 2 else 1.95), p(b, 1.95 if k % 2 else .95), .055)
                if k % 4 == 0:
                    m.beam(STEEL, p(a, 1.95), p(a, 1.95, 4.4), .08)


def stone(m, grade):
    for k in range(1, SPANS + 1):                                   # the first one is in the earth
        pier(m, k)
    first = (LENGTH - SPANS * SPAN) / 2
    approach(m, 0, STREET[0], FEET[0] - 5, 1)
    approach(m, STREET[1], first, FEET[0] - 5, 2, STREET[1:] + (first,))
    approach(m, LENGTH - first, LENGTH, FEET[-1] - 3, 0)
    lattice(m)
