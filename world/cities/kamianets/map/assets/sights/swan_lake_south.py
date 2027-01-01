"""The white terrace on the cliff south-west of the lower pond, its stairs, the wall of field stone over the way to the
eagle, and the small fountain at the foot of the landing.

From photographs (park-main/10, 13, fountain/00): the balustrade of the lower pond goes on round a terrace over the cliff on
two levels, on a wall of pale stone; straight stairs between pale side walls climb the slope from it, two white posts stand
halfway. memory-square/21: one wall of grey field stone from the white balustrade to the eagle. memory-square/15, 21: a dark
green figure on a heap of stones pours a white jet into the upper pond, yellow and green bushes beside it.
guess: size and heights of the terrace, the end of its stairs below the walk to the bridge.
"""
from sight_kit import UP, flight, lathe, leaves
from swan_lake_figures import Pose
from swan_lake_parts import (BANK, COPING, GRASS, PAVING, RUBBLE, TEAL, WHITE, Axis, bank, crag, ledges, low, noise, post,
                             railing, run, slab)

UPPER_FLOOR, LOWER_FLOOR = 35.48, 34.92
FIGURE, FOAM = 'metal_painted__274a34', 'plain__cfdadb'


def stairs(m, a, b, y0, y1, half=.95, foot=None):
    """Straight stairs from a at y0 up to b at y1 between sloping pale walls with an iron rail on each."""
    flight(m, PAVING, a, b, half, y0, y1, grade=lambda x, z: (y0 if foot is None else foot) - .4)
    axis = Axis(a, b)
    for u in (-half - .13, half + .13):
        p, q = axis.at(.1, u), axis.at(axis.length, u)
        m.beam(COPING, (p[0], y0 + .15, p[1]), (q[0], y1 + .15, q[1]), .24, .5)
        p, q = axis.at(.18, u), axis.at(axis.length - .08, u)
        railing(m, [(p[0], y0 + .32, p[1]), (q[0], y1 + .28, q[1])], TEAL, .8, False)


def south_terrace(m, grade, corner, along):
    """`corner`: south-west corner of the lower pond, `along`: a line that comes to it on the south bank."""
    ax = Axis(corner, (corner[0] + along[0], corner[1] + along[1]))      # s out over the cliff; u < 0 is to the south
    at = lambda s, v: ax.at(s, -v)
    up, down = UPPER_FLOOR, LOWER_FLOOR
    upper = [at(-.1, -.2), at(3.2, -.2), at(3.2, 4.5), at(1.6, 3.9), at(-.1, 2.9)]
    slab(m, PAVING, upper, up, BANK, min(low(grade, upper[0], upper[1]), down) - 1)
    outer = [at(3.2, -.3), at(6.0, -.1), at(6.7, 2.6), at(6.5, 5.4), at(5.72, 7.66), at(3.22, 7.66)]
    slab(m, PAVING, outer, down, BANK, down - 2.2)
    for k, (a, b) in enumerate(zip(outer[:5], outer[1:5])):
        foot = min(low(grade, a, b, 1.5), down - 2) - 1
        if foot < down - 2.6:                             # natural rock under the wall
            ledges(m, b, a, down - 1.9, foot, 11.0 + k, course=2.0, back=.5)
    a, b = at(-.1, 2.9), at(1.6, 3.9)                     # low walls against the slope
    bank(m, grade, a, b, up + .75, .4, RUBBLE, COPING, up - .8)
    bank(m, grade, b, at(3.2, 4.5), up + .75, .4, RUBBLE, COPING, up - .8)
    bank(m, grade, at(3.24, 4.5), at(3.24, 7.65), up + .5, .4, RUBBLE, COPING, down - 1)
    run(m, [(*at(.35, .05), up), (*at(3.05, .05), up), (*at(3.05, 1.3), up)], bay=2.4)
    run(m, [(*at(3.05, 3.3), up), (*at(3.05, 4.4), up)], bay=2.4)
    run(m, [(*at(3.45, -.1), down), (*at(5.85, .05), down), (*at(6.5, 2.65), down), (*at(6.3, 5.3), down),
            (*at(5.5, 7.4), down), (*at(3.6, 7.4), down)], bay=2.4)
    flight(m, PAVING, at(4.5, 2.3), at(3.2, 2.3), .8, down, up, grade=lambda x, z: down)
    m.deck(1.2, (*at(5.4, .9), down), (*at(5.5, 3.5), down), (*at(4.7, 6.3), down))
    # Past the rail too: the path of the canyon runs 2.5 m lower there, and the game would take it for a slope.
    m.deck(1.4, (*at(7.5, .6), down), (*at(7.5, 2.6), down), (*at(7.3, 5.3), down), (*at(6.4, 7.9), down))
    m.deck(1.8, (*at(7.2, 8.3), down), (*at(3.4, 8.3), down))
    m.deck(1.4, (*at(3.1, 2.3), up), (*at(.9, 1.6), up))
    climb(m, at(.5, 1.75))


def climb(m, foot):
    """The stairs up the slope: two flights, a landing with a pair of posts between them, a floor below the walk above."""
    ax, y0, y1, y2 = Axis(foot, (344.0, -221.5)), UPPER_FLOOR, 38.0, 40.15
    rest, end = 5.0, ax.length
    stairs(m, ax.at(.3), ax.at(rest), y0, y1, foot=y0 - .8)
    ax.box(m, BANK, rest, rest + 1.2, -1.2, 1.2, y0 - .6, y1 - .01, PAVING)
    stairs(m, ax.at(rest + 1.2), ax.at(end), y1, y2, foot=y0 + .8)
    ax.box(m, BANK, end, end + 1.3, -1.9, 1.2, y1 - 2.5, y2 - .01, PAVING)
    m.deck(1.0, (*ax.at(rest), y1), (*ax.at(rest + 1.2), y1))
    m.deck(1.0, (*ax.at(end), y2), (*ax.at(end + 1.3), y2))
    for u in (-1.36, 1.36):
        post(m, ax.at(rest + .3, u), y1, 1.55, .27, ax.d, .9)
        m.solid(ax.at(rest, u), ax.at(rest + 1.2, u), .2, y1 - 1, y1 + 1.4)
        if m.full:
            post(m, ax.at(.1, u), y0, 1.2, .2, ax.d)


def field_wall(m, grade, points):
    """A wall of field stone through [(x, z, foot, top)], earth and grass over it up to the slope; seen from the pond."""
    for k, (p, q) in enumerate(zip(points, points[1:])):
        ax = Axis(p[:2], q[:2])
        pieces = 4 if m.full else 1
        at = lambda t, u: ax.at(ax.length * t, u)
        level = lambda t: p[3] + (q[3] - p[3]) * t
        for j in range(pieces):
            t0, t1 = j / pieces, (j + 1) / pieces
            foot, rough = min(p[2], q[2]) - .9, .16 * noise(j, k, 5) if m.full else 0
            top = min(level(t0), level(t1)) + rough
            ax.box(m, RUBBLE, ax.length * t0, ax.length * t1 + .02, -.55, .06 * (j % 2), foot, top)
            back = [(*at(t, -3.6), t) for t in (t0, t1)]
            high = [min(max(grade(x, z) - .12, level(t) - 1.2), level(t) + 1.4) for x, z, t in back]
            a, b = at(t0, -.5), at(t1, -.5)
            y = top - .06
            for tri in (((a[0], y, a[1]), (b[0], y, b[1]), (back[1][0], high[1], back[1][1])),
                        ((a[0], y, a[1]), (back[1][0], high[1], back[1][1]), (back[0][0], high[0], back[0][1]))):
                m.face(GRASS, tri, UP)
        m.solid(at(0, -.28), at(1, -.28), .28, min(p[2], q[2]) - 1, max(p[3], q[3]) + .1)


def frog(m, c, water, look):
    """The green figure that crouches on a heap of stones and pours a jet into the pond."""
    crag(m, c, [(1.05, water - 1.2), (1.0, water + .1), (.8, water + .3), (.72, water + .5), (.5, water + .62)], 9, 5.0, RUBBLE)
    p = Pose((c[0], c[1]), water + .6, look)
    p.limb(m, FIGURE, [(-.2, .0, 0, .2), (-.1, .22, 0, .23, .2), (.06, .5, 0, .17, .16), (.14, .66, 0, .1)], 8)
    if m.full:
        p.limb(m, FIGURE, [(.02, .74, 0, .12, .1), (.16, .78, 0, .17, .13), (.32, .74, 0, .12, .08), (.38, .73, 0, .05)], 8)
    for s in (-1, 1) if m.full else ():
        p.limb(m, FIGURE, [(-.12, .1, .2 * s, .12), (.14, .26, .27 * s, .09), (.2, .02, .28 * s, .07)], 6)
        p.limb(m, FIGURE, [(.1, .5, .16 * s, .06), (.24, .24, .16 * s, .05), (.28, .02, .17 * s, .06)], 5)
        p.limb(m, FIGURE, [(.12, .86, .1 * s, .05), (.18, .9, .1 * s, .05)], 5)
    for k in range(5 if m.full else 1):                   # the jet widens as it falls
        s = -.22 + .11 * k if m.full else 0
        w = .07 if m.full else .25
        rows = [(.36, .12, s * .2), (.75, -.05, s * .7), (.98, -.6, s * 1.4)]
        for (f0, h0, s0), (f1, h1, s1) in zip(rows, rows[1:]):
            m.face(FOAM, [p(f0, h0, s0 - w), p(f0, h0, s0 + w), p(f1, h1, s1 + w), p(f1, h1, s1 - w)], (look[0], .6, look[1]))
    q = p(1.0, 0)
    lathe(m, FOAM, (q[0], q[2]), water, [(.62, .012), (.3, .05), (.02, .07)], 9)


def pond_corner(m, c, water, look):
    """The figure and the bushes that hang on the wall to the left of it."""
    frog(m, c, water, look)
    side = (-look[1], look[0])
    spot = lambda s, o: (c[0] + side[0] * s + look[0] * o, c[1] + side[1] * s + look[1] * o)
    bushes = (-1.0, .5, 1.15, 'plain__b09a3a'), (-1.75, .55, .8, 'plain__5d7a3a'), (-2.45, .5, 1.5, 'plain__4c6b34')
    for s, r, h, mat in bushes if m.full else bushes[::3]:
        leaves(m, spot(s if spot(1, 0)[0] > c[0] else -s, -.45), water + .15, r, h, mat)
