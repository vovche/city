"""Memory Square: the double stairs into the hill, the terrace of the mapped path behind them, the upper flight.

From photographs: two flights of nine steps, then nine more on each side along a grey wall to a middle landing some
2.7 m over the forecourt; beyond it a further flight climbs on between sloping balustrades; behind the side landings a
low wall holds the hill. guess: the mapped path 1041745140 crosses between the landing and the upper flight, on a paved
terrace that also hides the arms of the ruined steps 439646258; the upper flight has as many steps as the ground gives.
"""
from memory_square_parts import BLOCKS, GREY, PAVED, burst, drawn, post, rail, wedge
from sight_kit import UP, Frame, flight

STEP, LAWN, PATH = 'stone_plinth__9b958a', 'green_lawn', 'floor_cobble_setts__a9a297'
RISE = 1.35                                      # nine steps of 15 cm
INNER, OUTER, MIDDLE = 3.2, 5.3, 1.1             # posts of the flights and of the middle landing, metres from the axis
WALL, EDGE = -5.2, -8.2                          # the wall that holds the hill, the far edge of the terrace
LEVEL, END = 5.9, 9.5                            # half the length of its level part, and with the ramps


def stairs(m, grade, f):
    """Two flights up, two along the wall to the middle landing; the terrace lies level with it."""
    foot = max(grade(*f.at(s, .1)) for s in (-OUTER, -INNER, INNER, OUTER)) + PAVED
    mid, high = foot + RISE, foot + 2 * RISE
    low = min(grade(*f.at(s, o)) for s in (-END, 0, END) for o in (0, -3, WALL, EDGE)) - .9
    for k in (-1, 1):
        side(m, grade, f, k, foot, mid, high, low)
    f.block(m, STEP, -MIDDLE, MIDDLE, low, high, -5.05, -3.05)
    m.deck(1.0, (*f.at(-MIDDLE, -4.05), high), (*f.at(MIDDLE, -4.05), high))
    rail(m, f.at(-MIDDLE, -2.95), f.at(MIDDLE, -2.95), high, high, high - .1)
    f.shape(m, BLOCKS, [(-INNER, low), (INNER, low), (INNER, mid + .08), (MIDDLE, high + .08), (-MIDDLE, high + .08),
                        (-INNER, mid + .08)], -2.86, .2)
    m.solid(f.at(-INNER, -2.95), f.at(INNER, -2.95), .12, low, mid)
    bed(m, grade, f, foot, low)
    sun = Frame(f.at(-5, .3), f.at(5, .3))
    burst(m, sun, foot, low)
    m.solid(sun.at(-1.45, -.4), sun.at(1.45, -.4), .45, low, foot + 2)
    terrace(m, grade, f, high, low)
    upper(m, grade, f, high, low)


def side(m, grade, f, k, foot, mid, high, low):
    """One arm: the flight from the forecourt, the side landing, the flight along the wall."""
    middle, half = k * (INNER + OUTER) / 2, (OUTER - INNER) / 2 - .02
    flight(m, STEP, f.at(middle, 0), f.at(middle, -2.9), half, foot, mid, .15, grade)
    inner, outer = sorted((k * INNER, k * OUTER))
    f.block(m, STEP, inner, outer, low, mid, -5.1, -2.9)
    m.deck(half, (*f.at(middle, -2.8), mid), (*f.at(middle, -5.0), mid))
    m.deck(1.05, (*f.at(k * 5.2, -4.0), mid), (*f.at(k * INNER, -4.0), mid))
    flight(m, STEP, f.at(k * INNER, -4.05), f.at(k * MIDDLE, -4.05), 1.0, mid, high, .15, grade)
    for s in (INNER, OUTER):
        post(m, f.at(k * s, -.1), f.d, foot, low)
        post(m, f.at(k * s, -2.95), f.d, mid, low)
        rail(m, f.at(k * s, -.1), f.at(k * s, -2.95), foot + .05, mid, low)
    post(m, f.at(k * OUTER, WALL), f.d, high, low, 1.0)
    rail(m, f.at(k * OUTER, -2.95), f.at(k * OUTER, WALL), mid, mid, low)
    post(m, f.at(k * MIDDLE, -2.95), f.d, high, low)
    rail(m, f.at(k * INNER, -2.95), f.at(k * MIDDLE, -2.95), mid, high, (mid - .1, high - .1))
    a, b = f.at(k * OUTER, WALL), f.at(k * (MIDDLE + .25), WALL)       # the wall that holds the hill
    wedge(m, GREY, a, b, (low, low), (high + .35, high + .35), .13)
    m.solid(a, b, .15, low, high + 1)
    post(m, f.at(k * (MIDDLE + .25), WALL), f.d, high, low, 1.0)


def terrace(m, grade, f, high, low):
    """The mapped path as a paved terrace, level with the middle landing; its ends run out into the hill."""
    f.block(m, PATH, -LEVEL, LEVEL, low, high, EDGE, -5.06)
    run, across = (6, 4) if m.full else (4, 3)

    def spot(k, i, j):
        """A point of a ramp: on the way down from the level part, but never under the grass."""
        x, z = f.at(k * (LEVEL + (END - LEVEL) * i / run), EDGE + (-5.06 - EDGE) * j / across)
        ground = drawn(grade, x, z) + PAVED
        return x, high if i == 0 else max(ground, high + (ground - high) * i / run), z

    for k in (-1, 1):
        for i in range(run):
            for j in range(across):
                a, b, c, d = spot(k, i, j), spot(k, i + 1, j), spot(k, i + 1, j + 1), spot(k, i, j + 1)
                m.face(PATH, [a, b, c], UP)
                m.face(PATH, [a, c, d], UP)
            for j, out in ((0, -1), (across, 1)):
                a, b = spot(k, i, j), spot(k, i + 1, j)
                m.face(PATH, [a, b, (b[0], low, b[2]), (a[0], low, a[2])], (f.n[0] * out, 0, f.n[1] * out))
        for j in range(across):
            a, b = spot(k, run, j), spot(k, run, j + 1)
            m.face(PATH, [a, b, (b[0], low, b[2]), (a[0], low, a[2])], (f.d[0] * k, 0, f.d[1] * k))
    end = [(*f.at(k * END, -6.62), drawn(grade, *f.at(k * END, -6.62)) + PAVED) for k in (-1, 1)]
    m.deck(1.55, end[0], *((*f.at(s, -6.62), high) for s in (-LEVEL, LEVEL)), end[1])


def upper(m, grade, f, high, low):
    """The lower part of the upper flight between two sloping balustrades, up to the ground of the hill."""
    end = -10.9
    top = max(grade(*f.at(s, end)) for s in (-1, 0, 1)) + .04
    flight(m, STEP, f.at(0, EDGE + .1), f.at(0, end), 1.1, high, top, .15, grade)
    for k in (-1, 1):
        a, b = f.at(k * 1.35, EDGE + .1), f.at(k * 1.35, end)
        post(m, a, f.d, high, low)
        post(m, b, f.d, top, low)
        rail(m, a, b, high, top, low)
    for s, o in ((-3.6, -12.6), (3.6, -12.8), (6.0, -12.4)):
        y = grade(*f.at(s, o))
        post(m, f.at(s, o), f.d, y, y - .8, .85)
        m.solid(f.at(s - .2, o), f.at(s + .2, o), .25, y - .5, y + 1)
    a, b = f.at(-1.4, -14.2), f.at(4.6, -14.2)
    ya, yb = grade(*a), grade(*b)
    wedge(m, 'plaster_old__cfccc2', a, b, (ya - .8, yb - .8), (ya + .8, yb + .7), .15)
    m.solid(a, b, .17, min(ya, yb) - .8, max(ya, yb) + .8)


def bed(m, grade, f, foot, low):
    """Grass between the flights, over the arms of the mapped ruined steps."""
    half = INNER - .2
    f.block(m, BLOCKS, -half, half, low, foot + .28, -.25, -.05)
    y = lambda o: max(foot + .25 - o * .2, max(grade(*f.at(s, o)) for s in (-half, 0, half)) + .15)
    rows = [-.2, -1.1, -2.0, -2.9]
    for o0, o1 in zip(rows, rows[1:]):
        m.face(LAWN, [f.p(-half, y(o0), o0), f.p(half, y(o0), o0), f.p(half, y(o1), o1), f.p(-half, y(o1), o1)], UP)
    m.solid(f.at(-half, -.15), f.at(half, -.15), .15, low, foot + .9)
