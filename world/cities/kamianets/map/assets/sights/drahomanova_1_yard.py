"""Round Drahomanova street 1: the two canopies over the shop doors, their thresholds, pavement,
lawn, forged fences, hedge, gas pipe."""
import math

from drahomanova_1_parts import IRON, PVC, SHEET, STONE, Wall
from shevchenka_17_kit import floor, spiral, wire
from sight_kit import UP, leaves, shade

RED, SLABS, GAS = 'roof_metal_tile__7a2d2f', 'floor_limestone_slab__85827a', 'metal_painted__d3a127'
LAWN = 'green_lawn'
EDGE, STREET, HEDGE = 2.0, 5.7, 2.45                        # metres from the southern wall: lawn, its far side, hedge


def tiled_canopy(m, w, s0, s1):
    """Over the door on Shevchenka street: red tiles on a white box."""
    out, back, front = 1.3, 3.02, 2.45
    top = [w.p(s0, back, 0), w.p(s1, back, 0), w.p(s1, front, out), w.p(s0, front, out)]
    m.face(RED, top, UP)
    for a, b in ((s0, s0 + .05), (s1 - .05, s1)):
        for s, sign in ((a, -1), (b, 1)):
            m.face(PVC, [w.p(s, 2.15, 0), w.p(s, 2.15, out - .02), w.p(s, front - .02, out - .02), w.p(s, back - .02, 0)],
                   (w.f.d[0] * sign, 0, w.f.d[1] * sign))
    w.block(m, PVC, s0 + .002, s1 - .002, 2.153, front - .02, out - .06, out - .015)
    w.block(m, PVC, s0 + .003, s1 - .003, 2.1, 2.152, 0, out - .015)
    w.block(m, RED, s0 - .03, s1 + .03, front - .05, front + .012, out - .01, out + .04)


def forged_canopy(m, w, s0, s1):
    """Over the door on Drahomanova street: brown sheet bent into a bow on two sides full of forged scrolls (01)."""
    out, foot, high, n = 1.5, 1.55, 1.85, 12 if m.full else 4
    first, last = math.radians(14), math.radians(70)
    turn = lambda k: first + (last - first) * k / n
    line = [(out * (math.sin(turn(k)) - math.sin(first)) / (math.sin(last) - math.sin(first)),
             foot + high * (math.cos(turn(k)) - math.cos(last)) / (math.cos(first) - math.cos(last))) for k in range(n + 1)]
    for (o0, y0), (o1, y1) in zip(line, line[1:]):
        for lift, sign in ((0, 1), (-.03, -1)):
            m.face(SHEET, [w.p(s0, y0 + lift, o0), w.p(s1, y0 + lift, o0), w.p(s1, y1 + lift, o1), w.p(s0, y1 + lift, o1)],
                   (w.f.out[0] * (y0 - y1) * sign, (o1 - o0) * sign, w.f.out[2] * (y0 - y1) * sign))
    if not m.full:
        return
    for s in (s0 + .06, s1 - .06):
        scrolls(m, Wall(w.at(s, 0), w.at(s, out), w.y, w.foot), line)


def scrolls(m, side, line):
    """The forged side under the bow: a frame, and rows of scrolls that fill it."""
    under = [(o * .985, y - .05) for o, y in line]
    belly = [(.02, 2.42), (.3, 2.56), (.6, 2.56), (.88, 2.42), (1.08, 2.2), (1.2, 2.02)]
    for path, wide in ((under, .035), (belly, .03), ([(.02, 2.42), (.02, line[0][1] - .06)], .035)):
        wire(m, side, IRON, path, 0, wide)
    height = lambda path, o: next(y0 + (y1 - y0) * (o - o0) / (o1 - o0) for (o0, y0), (o1, y1) in zip(path, path[1:]) if o <= o1)
    count = 7
    for k in range(count):
        o = .12 + .155 * k
        low, top = height(belly, o), height(under, o)
        rows = max(1, round((top - low) / .2))
        r = (top - low) / rows / 2
        for j in range(rows):
            curl = spiral(o, low + r * (2 * j + 1), min(r, .1), (-1) ** (k + j), 90 * (k % 4), 1.5, 9)
            wire(m, side, IRON, curl, 0, .016, flat=True)


def threshold(m, w, a, b, top, o):
    """One low stone in the gap of the foot under a side door, flush with it (00, 01)."""
    w.block(m, STONE, a + .004, b - .004, w.foot, top if m.full else top - .04, -.19, o)


def pavement(m, south, grade):
    """Stone slabs along the southern wall and round the cut corner (00, 01, 03)."""
    floor(m, south, grade, SLABS, 2.3, 10.8, .12, 3.4, .03, 2.2)
    floor(m, south, grade, SLABS, 10.8, south.length - .2, .12, EDGE, .03, 3.0)
    floor(m, south, grade, SLABS, -.6, 1.2, -.95, 3.4, .03, 2.2)
    at = lambda s, o: (south.at(s, o)[0], grade(*south.at(s, o)) + .03, south.at(s, o)[1])
    for ring in ([(1.2, -.95), (2.3, .15), (2.3, 1.2), (1.2, 1.2)], [(1.2, 1.2), (2.3, 1.2), (2.3, 3.4), (1.2, 3.4)]):
        for tri in (ring[:3], [ring[0], *ring[2:]]):
            m.face(SLABS, [at(*p) for p in tri], UP)


def lawn(m, south, grade):
    """Grass between the pavement and the street, to the west behind the wider pavement (00, 01)."""
    floor(m, south, grade, LAWN, -.35, 10.8, 3.42, STREET, .04, 2.4)
    floor(m, south, grade, LAWN, 10.8, 33.4, EDGE + .02, STREET, .04, 2.4)


def fence(m, south, s, first, grade):
    """A low forged fence across the end of the lawn: a post at the pavement, a bow with a rosette of four rings (00, 03)."""
    w = Wall(south.at(s, first), south.at(s, STREET), south.y, south.foot)
    long, bow = w.length, 3.5
    ground = lambda u: grade(*w.at(u)) - w.y
    top = lambda u: ground(u) + .87 + .19 * math.sin(math.pi * u / bow)
    rows = [long * q / 12 for q in range(13)]
    for y in (lambda u: ground(u) + .1, top):
        w.tube(m, IRON, [(u, y(u), 0) for u in rows], .03)
    middle, count = min(bow / 2, long - .55), round(long / .145)
    for j in range(1, count) if m.full else ():
        u = long * j / count
        if abs(u - middle) > .4:
            w.tube(m, IRON, [(u, ground(u) + .1, 0), (u, top(u), 0)], .014)
            if j % 2:
                w.block(m, IRON, u - .022, u + .022, ground(u) + .5, ground(u) + .57, -.022, .022)
        elif abs(u - middle) < .3:
            for a, b in ((.1, .2), (.94, top(u) - ground(u))):
                w.tube(m, IRON, [(u, ground(u) + a, 0), (u, ground(u) + b, 0)], .014)
    rosette(m, w, middle, ground(middle) + .57)
    m.solid(w.at(0), w.at(long), .05, w.y + ground(middle) - .4, w.y + ground(middle) + 1.05)
    if not m.full:
        m.beam(IRON, w.p(0, ground(0) + .9, 0), w.p(long, ground(long) + .95, 0), .05)
    for u in (0, long):
        w.block(m, IRON, u - .024, u + .024, ground(u) - .4, ground(u) + 1.0, -.024, .024)
        if m.full:
            w.block(m, IRON, u - .034, u + .034, ground(u) + .995, ground(u) + 1.05, -.034, .034)


def rosette(m, w, s, y):
    """Four rings with a pair of curls in each."""
    if not m.full:
        return
    for u, v in ((.2, 0), (-.2, 0), (0, .2), (0, -.2)):
        ring = [(s + u + .17 * math.cos(math.pi * q / 6), y + v + .17 * math.sin(math.pi * q / 6)) for q in range(13)]
        wire(m, w, IRON, ring, 0, .02)
        for side in (-1, 1):
            c = (s + u + side * .07, y + v) if v else (s + u, y + v + side * .07)
            wire(m, w, IRON, spiral(*c, .06, side, 0, 1.1, 7), 0, .014, flat=True)


def hedge(m, south, grade):
    """A clipped hedge without gaps on the edge of the lawn (00, 01)."""
    first, last, count = 11.3, 31.1, 44
    step, green = (last - first) / count, 'plain__3f5d2c'
    for k in range(count):
        c = south.at(first + step * (k + .5), HEDGE + .03 * (-1) ** k)
        leaves(m, c, grade(*c) - .04, .46, .72 + .03 * (k % 3), green)
    for k in range(9):                                      # the dark heart that closes the gaps
        a, b = (south.at(first + .2 + (last - first - .4) * q / 9, HEDGE) for q in (k, k + 1))
        y = min(grade(*a), grade(*b))
        m.beam(shade(green, .72), (a[0], y + .25, a[1]), (b[0], y + .25, b[1]), .42, .56)


def gas_pipe(m, east, grade):
    """The yellow pipe on the end wall (01)."""
    low = grade(*east.at(.95, .2)) - east.y - .2
    east.tube(m, GAS, [(.95, low, .14), (.95, 1.66, .14), (1.02, 1.74, .14), (east.length - .4, 1.7, .14)], .06)
    for s in (2.6, 4.6, 6.6, 8.6) if m.full else ():
        east.block(m, IRON, s - .015, s + .015, 1.6, 1.68, 0, .15)
    if m.full:
        east.block(m, GAS, .88, 1.02, .62, .74, .07, .21)
        east.block(m, GAS, .9, 1.0, low, -.12, .09, .19)


def yard(m, west, south, east, grade):
    tiled_canopy(m, west, west.length - 15.2, west.length - 13.0)
    forged_canopy(m, south, 22.4, 24.85)
    pavement(m, south, grade)
    lawn(m, south, grade)
    for s, first in ((-.4, 3.6), (10.8, 2.1), (33.4, 2.5)):
        fence(m, south, s, first, grade)
    hedge(m, south, grade)
    gas_pipe(m, east, grade)
