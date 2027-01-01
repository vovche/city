"""The yard of the chapel in Dovzhok: the fence, the bench, the path, the plants. See dovzhok_chapel.py."""
import math

from dovzhok_chapel_plants import flower, thuja
from sight_kit import Frame, keep_clear, lathe, shade

CENTRE = (-2363.5, 142.4)                     # the axis of the chapel
STREET = math.radians(-1.36)                  # away from the street, from the east to the south
TURN = STREET - math.radians(5.5)             # the chapel is turned a little: its door looks to the south of west
FRONT, BACK = -3.5, 12.6                      # the fence: metres from the axis, at the south corner of the front
NORTH, SOUTH = -4.6, 2.5
SKEW = .195                                   # the front of the fence leans to the street, metres in a metre north
GATE = -2.1                                   # the way in lies between this post and the north fence
BLUE, WHITE = 'plaster_worn__7ab6d2', 'plaster_worn__ecebe6'
POST, KERB = 'plaster_worn__d9d8d2', 'stone_plinth__a7a49b'
PLANK = 'wood_planks__85817a'
PATH = 'floor_stone_plinth__9b978e'
SWAG, REACH = .375, .445                      # half a swag and its middle from that of the panel, as shares of a metre


def place(turn, east, south):
    c, s = math.cos(turn), math.sin(turn)
    return CENTRE[0] + c * east - s * south, CENTRE[1] + s * east + c * south


def at(east, south):
    """In metres of the chapel: from its door inwards, and to its right side."""
    return place(TURN, east, south)


def plot(east, south):
    """In metres of the yard: away from the street, and along it to the south."""
    return place(STREET, east, south)


def front(south, east=0.0):
    """A point of the yard counted from the front of the fence."""
    return plot(FRONT - SKEW * (SOUTH - south) + east, south)


def panel(m, f, s0, s1, y, fine):
    """Cast concrete with a flat back: a blue foot with sunk plates, white balusters, a blue crest of scrolls."""
    half, mid = (s1 - s0) / 2, (s0 + s1) / 2
    f.block(m, BLUE, s0, s1, y + .27, y + (.58 if m.full else .6), -.03, .03)
    if not m.full:
        f.block(m, WHITE, s0, s1, y + .6, y + .98, -.03, .03)
        f.block(m, BLUE, s0, s1, y + .98, y + 1.16, -.03, .03)
        return
    for low, high in ((.27, .32), (.52, .6), (.97, 1.0)):
        f.block(m, BLUE, s0, s1, y + low, y + high, -.05, .05)
    plates = 9 if fine else 0
    for k in range(plates):
        s = s0 + (k + .5) * 2 * half / plates
        f.block(m, shade(BLUE, 1.12), s - .095, s + .095, y + .35, y + .49, .02, .045)
    count = round(2 * half / .155)
    rows = [(.03, 0), (.052, .07), (.032, .15), (.05, .27), (.034, .39)]
    for k in range(count):
        lathe(m, WHITE, f.at(s0 + (k + .5) * 2 * half / count), y + .59, rows if fine else rows[::2], 5 if fine else 4)
    crest(m, f, mid, half, y + .99, fine)


def crest(m, f, mid, half, y, fine):
    """Two hanging swags between big scrolls, a small scroll in the middle of each, half a wave at the ends."""
    low = lambda u: .16 * max(0, (abs(u) - .4) / .6) ** 2
    high = lambda u: low(u) + .13 - .03 * abs(u)
    steps = [k / 4 - 1 for k in range(9)] if fine else [k / 2 - 1 for k in range(5)]
    band = lambda t, a, b: ([(t + SWAG * u, y + a(u)) for u in steps]
                            + [(t + SWAG * u, y + b(u)) for u in reversed(steps)])
    for k in (-1, 1):
        t = mid + k * REACH
        f.shape(m, BLUE, band(t, low, high), .03, .06)
        for rib in (.03, .068) if fine else ():
            line = [(t + SWAG * u, y + low(u) + rib) for u in steps]
            for (a, h), (b, g) in zip(line, line[1:]):
                f.shape(m, shade(BLUE, 1.12), [(a, h), (b, g), (b, g + .016), (a, h + .016)], .044, .02)
        ends = [(REACH + SWAG - .02, 0), (half, 0), (half, .13), ((REACH + SWAG + half) / 2, .08),
                (REACH + SWAG - .02, .13)]
        f.shape(m, BLUE, [(mid + k * s, y + h) for s, h in ends], .025, .05)
        for s, h, r in ((.075, .2, .078), (.82, .2, .078), (REACH, .13, .05), (1.03, .13, .045)):
            scroll(m, f, mid + k * s, y + h, r, k * (1 if s > .5 else -1), fine)


def scroll(m, f, s, y, r, side, fine):
    """A curl: a darker disc with a raised spiral on it."""
    n = 10 if fine and r > .06 else 6
    ring = [(s + r * math.cos(math.tau * q / n), y + r * math.sin(math.tau * q / n)) for q in range(n)]
    f.shape(m, shade(BLUE, .74 if n == 10 else .9), ring, .04, .08)
    if n < 10:
        return
    turns = []
    for q in range(12):
        a, middle = -1.6 + .78 * q, r * (.88 - .07 * q)
        turns.append([(s + side * p * math.cos(a), y + p * math.sin(a)) for p in (middle + .009, middle - .009)])
    for (a, b), (d, c) in zip(turns, turns[1:]):
        f.shape(m, BLUE, [a, b, c, d], .055, .02)


def fence(m, grade, a, b, count, fine=False):
    """`count` panels from a to b, seen from outside, stepping with the ground; `fine` where the street sees them."""
    f = Frame(a, b)
    step = f.length / count
    for k in range(count):
        s0, s1 = -f.length / 2 + step * k, -f.length / 2 + step * (k + 1)
        heights = [grade(*f.at(s)) for s in (s0, (s0 + s1) / 2, s1)]
        y = max(sum(heights) / 3, grade(*CENTRE) - .12)          # level with the chapel where the ground falls
        ends = s0 - .11 * (k == 0), s1 + .11 * (k == count - 1)
        f.block(m, KERB, *ends, min(heights) - .6, y + .25, -.12, .12)
        panel(m, f, s0 + .06, s1 - .06, y, fine)
        post(m, f, s0, y)
        m.solid(f.at(s0), f.at(s1), .1, y - .5, y + 1.2)
    post(m, f, f.length / 2, y)


def post(m, f, s, y):
    f.block(m, POST, s - .075, s + .075, y + .2, y + 1.14, -.075, .075)


def bench(m, grade):
    """Three planks for the back and one for the seat on concrete posts, on a slab before the fence."""
    f = Frame(front(-2.7, -.68), front(1.95, -.68))
    half = f.length / 2
    low = [grade(*f.at(s, o)) for s in (-half, half) for o in (-.5, .5)]
    y = max(low) + .07
    f.block(m, KERB, -half, half, min(low) - .4, y, -.5, .5)
    for s in (.2 - half, half - 2.75, half - .55):
        f.block(m, WHITE, s - .05, s + .05, y - .02, y + .42, .1, .2)
        f.block(m, BLUE, s - .05, s + .05, y - .02, y + .92, -.2, -.1)
        f.block(m, BLUE, s - .04, s + .04, y + .34, y + .418, -.1, .1)
    f.block(m, PLANK, .05 - half, half - .2, y + .42, y + .46, -.09, .24)
    for h in (.53, .67, .81):
        f.block(m, PLANK, .05 - half, half - .1, y + h, y + h + .1, -.1, -.065)
    m.solid(f.at(.05 - half), f.at(half - .1), .25, y - .3, y + .9)


def path(m, grade, y):
    """Paving from the way in to the door, two low steps before it."""
    for ring in ([(-4.2, -3.4), (-1.6, -2.8), (-1.6, -2), (-4.2, -2.4)],
                 [(-2.4, -2.123), (-1.6, -2), (-1.58, .6), (-2.3, .6)]):
        m.lid(PATH, [plot(*p) for p in ring], lambda x, z: grade(x, z) + .03)
    f = Frame(at(-1.3, -.7), at(-1.3, .7))
    f.block(m, KERB, -.7, .7, y - .6, y + .22, .06, .5)
    f.block(m, KERB, -.8, .8, y - .6, y + .11, .5, .85)
    foot = at(-2.3, 0)
    m.deck(.7, (*foot, grade(*foot) + .03), (*at(-1.8, 0), y + .22), (*at(-1.36, 0), y + .22))


def plants(m, grade):
    """As the photograph shows them; guess: the two thujas north-east of the chapel."""
    for p, high, radius, k in ((at(-2.15, 1.1), 3.6, 1.08, 1), (at(.3, 1.88), 2.9, .43, 4),
                               (at(3.7, 1.75), 3.2, .88, 3), (plot(-1.75, -3.7), 2.5, .74, 2),
                               (at(2.6, -2.5), 2.7, .75, 5), (at(5.2, -2.7), 2.9, .8, 6)):
        thuja(m, p, grade(*p), high, radius, k)
    low = grade(*CENTRE) - .5
    m.solid(at(-2.4, 1.6), at(1.3, 1.9), .4, low, low + 2.5)               # nobody is caught behind the thuja
    spots = [(-2.2 + 2.5 * (q + .33 * (row % 2)) / 11, .42 + .33 * row) for row in range(3) for q in range(12)]
    spots += [(.95 + .27 * q, .4 + .3 * (q % 2)) for q in range(5)]
    for k, (s, e) in enumerate(spots):
        c = front(s + .08 * math.sin(5 * k), e + .06 * math.cos(3 * k))
        if m.full or k % 2:
            flower(m, c, grade(*c), 1.5 + .5 * (k * .382 % 1), k)


def yard(m, grade, y):
    sw, se, ne, nw = front(SOUTH), plot(BACK, SOUTH), plot(BACK, NORTH), front(NORTH)
    fence(m, grade, front(GATE), sw, 2, True)
    fence(m, grade, sw, se, 7, True)
    fence(m, grade, se, ne, 3)
    fence(m, grade, ne, nw, 7)
    plants(m, grade)
    bench(m, grade)
    path(m, grade, y)
    keep_clear(m, grade, [front(NORTH, -2.5), plot(5.5, NORTH), plot(5.5, SOUTH), front(SOUTH, -2.5)])
