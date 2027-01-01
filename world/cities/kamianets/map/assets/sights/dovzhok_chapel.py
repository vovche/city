"""The roadside chapel of Dovzhok, on the east side of Tsentralna Street.

Seen on one photograph of October 2018 (Commons, listed in notes.md), taken from the street at a slant: a square body
of 2.6 m with a glazed door in a white arch, white corner blocks and four small tiled corner roofs; over it an
octagon with a gable on every side, a steep tent of red metal tiles, a white and pink neck, a gilded onion on an
eight-sided ledge, a cross with trefoil ends and a crescent, 10.7 m in all. Round it thujas, tall yellow flowers and a
fence of pierced concrete panels, white and blue, two in front and seven along the side, not square to the chapel; a
plank bench on a slab before the fence. The sizes come from the height of the eye.

The place is worked out, not mapped. The sun stands on the right, so the photographer looked east-north-east from the
street; a yard 16 m deep with trees at its far end fits only the gap between two houses there. guess: the sides
that look east and north, the back and north fences, the way in at the north end of the front, the north end of the
bench, the path, the steps.
"""
import math

from dovzhok_chapel_yard import CENTRE, TURN, at, yard
from sight_kit import DOWN, Frame, Hole, Sight, circle, lathe
from sky import drawn, figure, knit

PINK, WHITE = 'plaster_worn__e3b0bf', 'plaster_worn__f0ece6'
TILE, RED = 'roof_metal_tile__a83040', 'metal_painted__982635'
PLINTH, GLASS = 'stone_plinth__a5a199', 'glass__3c4a52'
FRAME, ICON = 'plain__eef0ee', 'plain__24221f'
A = 1.3                                       # half of the body, also from the axis to a side of the octagon
SIDE = A * .4142                              # half a side of the octagon
EAVE, TOP, PEAK, NECK, CROWN = 3.0, 3.96, 4.72, 6.88, 7.77     # heights over the ground
OUT = 1.51                                    # corners of the tent from the axis
CORNER = TURN + math.pi / 8                   # the direction of a corner of the octagon
GOLD = ('metal_painted__8a7030', 'metal_painted__6e5826', 'metal_painted__b0913e')
# The onion: share of the widest radius, share of the height.
ONION = ((.66, 0), (.86, .08), (.97, .18), (1, .28), (.98, .38), (.91, .47), (.79, .55), (.64, .62), (.47, .68),
         (.33, .74), (.22, .8), (.14, .87), (.08, .94), (.04, 1))


def face(u, v, o=A, half=A):
    """The wall line that looks to (u, v) of the plot (east, south), `o` from the axis, `half` to either side."""
    return Frame(at(u * o - v * half, v * o + u * half), at(u * o + v * half, v * o - u * half))


def octagon(y0, y1, o):
    """The eight sides of the tower."""
    r = .70710678
    return [face(u, v, o, o * .4142) for u, v in ((-1, 0), (-r, r), (0, 1), (r, r), (1, 0), (r, -r), (0, -1), (-r, -r))]


def round_arch(*args, **more):
    """An opening whose arch has twelve pieces, not six."""
    h = Hole(*args, **more)
    h.top = lambda grow=0.0, steps=12: Hole.top(h, grow, steps)
    return h


def body(m, y):
    """The square part: the door looks to the street, the other sides are plain."""
    for u, v in ((-1, 0), (0, 1), (1, 0), (0, -1)):
        f, door = face(u, v), (u, v) == (-1, 0)
        holes = [round_arch(0, y + .24, 1.1, 2.62, .55, GLASS, .22, WHITE, ring=.2)] if door and m.full else []
        f.wall(m, PINK, -A, A, y + .1, y + EAVE, holes=holes)
        for s0, s1 in ((-A - .05, -.76), (.76, A + .05)) if door and m.full else ((-A - .05, A + .05),):
            f.block(m, PLINTH, s0, s1, y - 1.2, y + .24, -.1, .05)
        for k in (-1, 1):
            quoins(m, f, y, k)
        m.solid(f.at(-A, -.3), f.at(A, -.3), .3, y - 1, y + 4)
        if door and m.full:
            leaves_of_door(m, f, y + .24)
        elif door:
            far_door(m, f, y + .24)
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        corner_roof(m, y, u, v)


def quoins(m, f, y, k):
    """White blocks one on another at the corner of a side; one strip from afar."""
    count = 7 if m.full else 1
    high = (EAVE - .3) / count
    for j in range(count):
        s = sorted((k * (A - .2), k * (A + .035)))
        f.block(m, WHITE, *s, y + .26 + high * j, y + .26 + high * (j + 1) - (.025 if m.full else 0), -.1, .035)


def leaves_of_door(m, f, y):
    """White plastic frames before the glass: two leaves, a bar at the springing and a post in the arch."""
    bar = lambda s0, s1, y0, y1, o=-.12: f.block(m, FRAME, s0, s1, y0, y1, -.2, o)
    f.block(m, PLINTH, -.56, .56, y - .1, y + .025, -.21, .08)
    bar(-.55, .55, 2.03 + y, 2.13 + y, -.1)
    for k in (-1, 1):
        for a, b in ((.02, .1), (.45, .55)):
            bar(*sorted((a * k, b * k)), y, y + 2.03)
        for low, high in ((0, .14), (.62, .72), (1.93, 2.03)):
            bar(*sorted((.1 * k, .45 * k)), y + low, y + high)
        bar(*sorted((.1 * k, .45 * k)), y + .14, y + .62, -.16)
        f.block(m, 'metal_painted__8e9294', *sorted((.04 * k, .07 * k)), y + .95, y + 1.12, -.12, -.07)


def far_door(m, f, y):
    """The same door as flat figures one over another."""
    turns = [math.pi * k / 10 for k in range(11)]
    arch = lambda r, low: [(-r, y + low), (r, y + low), *((r * math.cos(a), y + 2.07 + r * math.sin(a)) for a in turns)]
    f.shape(m, WHITE, arch(.75, 0), .06)
    f.shape(m, GLASS, arch(.55, .02), .09)
    for s0, s1, y0, y1 in ((-.55, .55, 2.0, 2.13), (-.08, .08, .02, 2.0), (-.55, -.45, .02, 2.0), (.45, .55, .02, 2.0),
                           (-.45, -.08, .02, .14), (.08, .45, .02, .14)):
        f.wall(m, FRAME, s0, s1, y + y0, y + y1, .12)


def corner_roof(m, y, u, v):
    """The corner of the square beside the octagon under a small hipped roof of tiles."""
    e = A + .1
    p, a, b = at(u * e, v * e), at(u * e, v * (SIDE - .04)), at(u * (SIDE - .04), v * e)
    t = at(u * A * .69, v * A * .69)
    low, high = y + EAVE + .02, y + EAVE + .56
    for q in (a, b):
        out = tuple((q[k] + p[k]) / 2 - at(0, 0)[k] for k in (0, 1))
        m.face(TILE, [(q[0], low, q[1]), (p[0], low, p[1]), (t[0], high, t[1])], (out[0], 1, out[1]))
        m.face(RED, [(q[0], low, q[1]), (p[0], low, p[1]), (p[0], low - .1, p[1]), (q[0], low - .1, q[1])],
               (q[0] - (a if q is b else b)[0], 0, q[1] - (a if q is b else b)[1]))
    m.lid(WHITE, [a, p, b], low - .1, DOWN)


def tower(m, y):
    """The octagon with its gables, and the tent."""
    feet = circle(at(0, 0), OUT, 8, CORNER)
    head = circle(at(0, 0), .42, 8, CORNER)
    for k, f in enumerate(octagon(0, 0, A)):
        holes = [Hole(0, y + 3.22, .36, .58, 0, ICON, .12, WHITE, sill=False, ring=.08)] if k == 0 and m.full else []
        f.wall(m, PINK, -SIDE, SIDE, y + EAVE, y + TOP, holes=holes)
        gable(m, y, f, k == 0)
        if m.full:
            if k == 0:
                f.block(m, WHITE, -.26, .26, y + 3.14, y + 3.22, .005, .06)
            for s in (-1, 1):
                ends = sorted((s * (SIDE - .09), s * (SIDE + .01)))
                f.block(m, WHITE, *ends, y + EAVE + .12, y + TOP - .08, -.05, .025)
        else:
            for s in (-1, 1):
                f.wall(m, WHITE, *sorted((s * (SIDE - .09), s * SIDE)), y + EAVE, y + TOP - .08, .025)
            if k == 0:
                f.wall(m, WHITE, -.26, .26, y + 3.14, y + 3.88, .04)
                f.wall(m, ICON, -.18, .18, y + 3.22, y + 3.8, .07)
        f.block(m, WHITE, -SIDE - .01, SIDE + .01, y + TOP - .09, y + TOP, -.05, .04)
    share = (PEAK - TOP) / (NECK - TOP)
    for a, b, c, d in zip(feet, feet[1:] + feet[:1], head[1:] + head[:1], head):
        mid = [(p + q) / 2 - o for p, q, o in zip(a, b, at(0, 0))]
        ridge = tuple((p + q) / 2 * (1 - share) + (s + t) / 2 * share for p, q, s, t in zip(a, b, c, d))
        inner = (ridge[0], y + PEAK, ridge[1])                      # where the ridge of the gable meets the tent
        for tri in (((*a, TOP), inner, (*d, NECK)), (inner, (*c, NECK), (*d, NECK)), ((*b, TOP), (*c, NECK), inner)):
            m.face(TILE, [p if p is inner else (p[0], y + p[2], p[1]) for p in tri], (mid[0], .4, mid[1]))
        if m.full:
            m.beam(RED, (a[0], y + TOP, a[1]), (d[0], y + NECK, d[1]), .06)
            m.beam(RED, (d[0], y + NECK, d[1]), (c[0], y + NECK, c[1]), .06)
    m.lid(WHITE, feet, y + TOP - .01, DOWN)


def gable(m, y, f, lamp):
    """A pointed wall over a side of the octagon, its two small slopes run back into the tent."""
    wide, o = OUT * .3827, OUT * .9239 - A
    inside = o - (OUT - .42) * .9239 * (PEAK - TOP) / (NECK - TOP)
    f.shape(m, PINK, [(-wide + .03, y + TOP), (wide - .03, y + TOP), (0, y + PEAK - .04)], .02)
    for k in (-1, 1):
        ends = [f.p(k * wide, y + TOP, o), f.p(0, y + PEAK, o + .05), f.p(0, y + PEAK, inside)]
        m.face(TILE, ends, (f.d[0] * k, 1, f.d[1] * k))
        # The board of the gable, a red strip with a white one under it.
        for mat, low, high, out, deep in ((RED, .1, -.012, o + .05, .1), (WHITE, .17, .1, o, .06)) if m.full else (
                (RED, .1, -.012, o + .05, .1),):
            f.shape(m, mat, [(0, y + PEAK - low * 1.7), (0, y + PEAK - high * 1.7),
                             (k * (wide + .02), y + TOP - high * 1.2),
                             (k * (wide - low * .35), y + TOP - low * .35)], out, deep)
    if lamp and m.full:
        lathe(m, FRAME, f.at(.02, .1), y + TOP + .27, [(.02, 0), (.07, .03), (.08, .08), (.05, .14), (.01, .16)], 8)


def head(m, y):
    """The neck with an arched panel on every side, the onion, the ball and the cross."""
    c, o = at(0, 0), .345
    for f in octagon(0, 0, o):
        half = o * .4142
        f.wall(m, PINK, -half, half, y + NECK - .3, y + CROWN)
        f.block(m, WHITE, -half - .035, half + .035, y + NECK - .05, y + NECK + .06, -.04, .05)
        if m.full:
            for k in (-1, 1):
                ends = sorted((k * (half - .035), k * (half + .01)))
                f.block(m, WHITE, *ends, y + NECK + .06, y + CROWN - .08, -.03, .025)
            arch = [(-half + .03, .74), (-half + .03, .62), (-half * .45, .68), (0, .7), (half * .45, .68),
                    (half - .03, .62), (half - .03, .74)]
            f.shape(m, WHITE, [(s, y + NECK + h) for s, h in arch], .02, .03)
        else:
            for k in (-1, 1):
                f.wall(m, WHITE, *sorted((k * (half - .04), k * half)), y + NECK, y + CROWN, .02)
    ledge = [(.36, -.1), (.47, -.06), (.47, .05), (.38, .09), (.3, .09)]
    for (r0, h0), (r1, h1) in zip(ledge, ledge[1:]):
        low, high = circle(c, r0, 8, CORNER), circle(c, r1, 8, CORNER)
        for k in range(8):
            p, q, u, v = low[k], low[k - 1], high[k - 1], high[k]
            out = (p[0] + q[0] - 2 * c[0], (r0 - r1) * 9 + (h0 + h1 < -.1) * -9, p[1] + q[1] - 2 * c[1])
            m.face(GOLD[2], [(p[0], y + CROWN + h0, p[1]), (q[0], y + CROWN + h0, q[1]),
                             (u[0], y + CROWN + h1, u[1]), (v[0], y + CROWN + h1, v[1])], out)
    onion(m, c, y + CROWN + .07, .63, 1.4)
    lathe(m, GOLD[0], c, y + 9.2, [(.03, 0), (.1, .05), (.11, .11), (.08, .18), (.03, .22)], 8)
    bars = [(-.035, .035, 0, 1.3), (-.26, .26, .96, 1.03), (-.31, -.26, .93, 1.06), (.26, .31, .93, 1.06),
            (-.24, -.2, .9, 1.09), (.2, .24, .9, 1.09), (-.065, .065, 1.22, 1.26), (-.12, .12, .34, .39),
            (-.17, -.11, .38, .47), (.11, .17, .38, .47)]
    if not m.full:
        bars = [(-.05, .05, 0, 1.3), (-.31, .31, .94, 1.05), (-.15, .15, .34, .43)]
    figure(m, GOLD[0], c, y + 9.37, (-math.sin(TURN), math.cos(TURN)), bars, .06 if m.full else .1)


def onion(m, c, y, r, height):
    """Gilded diamond plates of three tones, 16 round; those of a tone are knitted together to be seen from afar."""
    had = drawn(m)
    rows, n = (ONION, 16) if m.full else ([ONION[k] for k in (0, 1, 3, 5, 6, 8, 10, 13)], 12)

    def on(j, k):
        a = TURN + (k + j % 2 / 2) * math.tau / n
        return c[0] + r * rows[j][0] * math.cos(a), y + height * rows[j][1], c[1] + r * rows[j][0] * math.sin(a)

    def plate(j, k, *corners):
        pts = [on(*p) for p in corners]
        out = [sum(p[q] for p in pts) / 3 - o for q, o in enumerate((c[0], y + height * .3, c[1]))]
        m.face(GOLD[(j * 5 + k % n * 3 + k % n // 4) % 3], pts, out)
    for j in range(len(rows) - 1):
        for k in range(n):
            plate(j, k, (j, k), (j, k + 1), (j + 1, k + j % 2))
            plate(j + 1, k, (j + 1, k), (j + 1, k + 1), (j, k + 1 - j % 2))
    knit(m, had, *GOLD)


def build(m, grade):
    y = grade(*CENTRE)
    body(m, y)
    tower(m, y)
    head(m, y)
    yard(m, grade, y)


SIGHTS = {'dovzhok-chapel': Sight('Придорожня каплиця в Довжку', 795715862, build, reach=30)}
