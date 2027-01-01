"""The northern end of Shevchenka street 18 as in photograph a-shev-18/02 (July 2024): the cream ground floor under a
dark canopy, the ramp and steps with steel rails, the fence of brick posts and pickets, the blue yard gate."""
import math

from shevchenka_18_parts import IRON, WHITE, door, window
from shevchenka_18_walls import PINK
from sight_kit import flight, shade

CREAM, DARK, TILE, STEEL = 'plaster_worn__d6c190', 'metal_painted__2b2c2f', 'brick_old__4a4247', 'metal_painted__a9adb0'
BASE, LINE = 88.6, 43.3
YELLOW, BLACK, CAP = 'brick_old__b8935a', 'brick_old__4f4a4a', 'stone_plinth__4b4642'
BLUE, GREEN = 'metal_painted__3d7f94', 'metal_painted__3f8478'
FLOOR = 93.2


def cream_end(m, east, north, grade):
    """The cream ground floor on both sides of the corner; a dark tiled foot."""
    s = LINE
    holes = [window(m, east, 44.15, .62, 93.88, 95.62, WHITE, o=.05, sill=None),
             door(m, east, 47.4, .62, FLOOR + .02, 95.7, WHITE, light=.35, o=.05),
             window(m, east, 51.3, .55, 93.84, 95.68, WHITE, o=.05, sill=None)]
    east.face(m, CREAM, s, east.length + .05, BASE, 95.9, holes, o=.05)
    holes = [window(m, north, 1.98, .78, 93.8, 95.61, WHITE, o=.05),
             window(m, north, 6.95, .66, 93.77, 95.61, WHITE, o=.05)]
    north.face(m, CREAM, -.05, 8.76, BASE, 95.9, holes, o=.05)
    for w, s0, s1 in ((east, s, east.length), (north, 0, 8.76)):    # the wall hidden behind the canopy
        w.face(m, PINK, s0, s1, 95.85, 96.52)
    east.block(m, CREAM, s - .03, s + .03, BASE, 95.9, -.02, .055)
    north.block(m, CREAM, 8.73, 8.79, BASE, 95.9, -.02, .055)
    east.block(m, TILE, s + .1, east.length + .08, BASE, 93.02, .03, .085)
    north.block(m, 'plaster_worn__7d6f62', -.02, 8.7, BASE, 92.98, .03, .08)
    if m.full:                                              # the cooling unit and the yellow gas pipe
        north.block(m, 'plain__d9dad6', 3.4, 4.1, 94.85, 95.4, .1, .4)
        north.block(m, 'plain__4b4e50', 3.5, 3.95, 94.92, 95.33, .39, .42)
        gas = 'metal_painted__c79a33'
        north.line(m, gas, [(3.95, 92.7, .16), (3.95, 94.2, .16), (4.4, 94.3, .16), (4.4, 95.7, .16)], .07)


def canopy(m, w):
    """The dark ledge: a deep canopy over the ramp, cut off at the corner, a thin band along the northern side."""
    long, low, top = w.length, 95.8, 96.32
    turn, edge = long + .5, -.3
    ring = [(41.0, 0), (41.0, 1.23), (54.1, 1.23), (turn, edge), (turn, -8.76), (long, -8.76), (long, 0)]
    m.lid(DARK, [w.at(*q) for q in ring], top)
    m.lid('metal_painted__c9cbcb', [w.at(*q) for q in ring], low, (0, -1, 0))
    for a, b in zip(ring[:5], ring[1:6]):
        m.panel(DARK, w.at(*a), w.at(*b), low, top)
    if m.full:
        w.line(m, 'plain__e4e7e8', [(s, low + .07, o) for s, o in ring[1:5]], .05)


def rail(m, w, line, bars=5):
    """A steel rail through points (s, y of the floor, o) with thin rods under the hand-rail."""
    for a, b in zip(line, line[1:]):
        up = lambda p, h: (p[0], p[1] + h, p[2])
        for k in range(1, bars + 1) if m.full else (bars,):
            w.line(m, STEEL, [up(a, .95 * k / bars), up(b, .95 * k / bars)], .045 if k == bars else .02)
    for a, b in zip(line, line[1:]):
        count = max(1, round(math.dist(a, b) / 1.0)) if m.full else 1
        for k in range(count + 1):
            q = [a[i] + (b[i] - a[i]) * k / count for i in range(3)]
            w.line(m, STEEL, [(q[0], q[1] - .1, q[2]), (q[0], q[1] + .95, q[2])], .04)
        m.solid(w.at(a[0], a[2] + .1), w.at(b[0], b[2] + .1), .08, min(a[1], b[1]) - .6, max(a[1], b[1]) + .95)


def ramp(m, w, grade):
    """Steps from the south, a landing before the door, a long ramp down to the corner, all on dark posts. The ramp is
    1.5 m wide, a little more than in the photograph, for a walker between the wall and the rail."""
    near, far, tiles = .1, 1.65, 'stone_plinth__77675c'
    s0, s1, s2, mid = 46.3, 48.3, 54.9, .87
    low = grade(*w.at(s2, mid)) + .03
    m.lid(tiles, [w.at(s, o) for s, o in ((s0, near), (s1, near), (s1, far), (s0, far))], FLOOR)
    for top, y in ((tiles, 0), (DARK, -.1)):
        m.face(top, [w.p(s1, FLOOR + y, near), w.p(s1, FLOOR + y, far), w.p(s2, low + y, far), w.p(s2, low + y, near)],
               (0, -1 if y else 1, 0))
    w.block(m, DARK, s0, s1, FLOOR - .1, FLOOR - .02, near, far)
    for o, sign in ((near, -1), (far, 1)):
        m.face(DARK, [w.p(s, y, o) for s, y in ((s1, FLOOR), (s2, low), (s2, low - .1), (s1, FLOOR - .1))],
               tuple(sign * k for k in w.out))
    for s in (s0 + .15, s1 - .1, s1 + 1.7):
        for o in (near + .08, far - .08):
            top = FLOOR - max(0, s - s1) * (FLOOR - low) / (s2 - s1) - .08
            w.block(m, DARK, s - .04, s + .04, grade(*w.at(s, o)) - .4, top, o - .04, o + .04)
    foot = grade(*w.at(s0 - 1.6, mid))
    count = max(3, round((FLOOR - foot) / .165))
    start = s0 - .3 * count
    flight(m, 'stone_plinth__8b8378', w.at(start, mid), w.at(s0, mid), .78, foot, FLOOR, .165, grade)
    m.deck(.78, (*w.at(s0, mid), FLOOR), (*w.at(s1, mid), FLOOR), (*w.at(s2, mid), low))
    rail(m, w, [(start, foot + .1, far - .04), (s0, FLOOR, far - .04), (s1, FLOOR, far - .04),
                (s2 - .1, low, far - .04)])
    if m.full:                                              # the hand-rail on the wall by the steps
        w.line(m, STEEL, [(start + .3, foot + .15, .16), (start + .3, foot + 1.05, .16), (s0, FLOOR + .95, .16),
                          (s0 + .4, FLOOR + .95, .16), (s0 + .4, FLOOR, .16)], .04)


def post(m, c, along, ground, high):
    """A square post of yellow and dark split bricks laid by turns, under a flat cap."""
    m.box(YELLOW, c, along, .2, .2, ground - .8, ground + high)
    if m.full:
        for k in range(math.ceil(high / .09)):
            shift = (.1, -.1, .02)[k % 3]
            y = ground + .015 + .09 * k
            at = (c[0] + along[0] * shift, c[1] + along[1] * shift)
            m.box(BLACK if k % 2 else shade(YELLOW, 1.12), at, along, .108, .215, y,
                  min(y + .075, ground + high - .01), bottom=True)
            m.box(shade(YELLOW, 1.12) if k % 3 else BLACK, at, (-along[1], along[0]), .108, .215, y + .003,
                  min(y + .072, ground + high - .012),
                  bottom=True)
    m.box(CAP, c, along, .26, .26, ground + high, ground + high + .07, bottom=True)


def panel(m, plan, v0, v1, grade, u=.12):
    """A low brick wall between two posts with iron pickets that rise to the middle."""
    line = plan.wall((u, v0), (u, v1))
    low = min(grade(*line.at(0)), grade(*line.at(line.length)))
    line.block(m, YELLOW, .2, line.length - .2, low - .8, low + .42, -.12, .12)
    line.block(m, CAP, .2, line.length - .2, low + .42, low + .5, -.18, .18)
    inner = line.length - .4
    for y in (low + .62, low + .95):
        line.line(m, IRON, [(.2, y, 0), (line.length - .2, y, 0)], .035)
    for k in range(9) if m.full else ():
        s = .2 + inner * (k + .5) / 9
        y = low + 1.12 + .24 * (1 - abs(k - 4) / 4)
        line.block(m, IRON, s - .022, s + .022, low + .48, y, -.022, .022)
        line.block(m, IRON, s - .035, s + .035, y, y + .06, -.035, .035)
    line.solid(m, low - .5, low + 1.3, 0, None, 0)


def gate(m, plan, grade):
    """Two runs of the fence with a wicket between them; the blue gate with a leaf turned in, and tin beyond."""
    u, ground = .12, lambda v: grade(*plan(.12, v))
    for row in ((55.95, 57.6, 59.25), (61.1, 62.8, 64.5)):
        for v in row:
            post(m, plan(u, v), plan.n, ground(v), 1.32)
        for a, b in zip(row, row[1:]):
            panel(m, plan, a, b, grade)
    for v in (65.0, 69.6):
        m.box(BLUE, plan(u, v), plan.n, .14, .14, ground(v) - .8, ground(v) + 2.25)
        m.solid(plan(u, v - .15), plan(u, v + .15), .15, ground(v) - .5, ground(v) + 2.3)
    leaf(m, plan.wall((u + .2, 65.05), (u + 1.98, 65.4)), ground(65) + .12)
    fence = plan.wall((u, 69.8), (u, 75.5))
    low = grade(*fence.at(3)) - .5
    fence.block(m, 'roof_tin__a9aa9f', 0, fence.length, low, low + 2.7, -.03, .03)
    for k in range(29) if m.full else ():
        fence.block(m, 'roof_tin__9c9d92', .1 + .2 * k, .16 + .2 * k, low, low + 2.68, -.055, .055)
    fence.solid(m, low, low + 2.7, 0, None, 0)


def leaf(m, w, y):
    """The open leaf: four upright bars, small frames hung between them."""
    long, high = w.length, 1.72
    for h in (0, high):
        w.line(m, BLUE, [(0, y + h, 0), (long, y + h, 0)], .06)
    ends = [long * k / 4 for k in range(5)]
    for k, s in enumerate(ends):
        w.line(m, (BLUE, GREEN)[k % 2], [(s, y, 0), (s, y + high, 0)], .055)
    for k in range(4) if m.full else ():
        a, b = ends[k] + .11, ends[k + 1] - .11
        for j in range(5):
            lo = y + .1 + .33 * j
            hi = lo + .2
            w.line(m, GREEN, [(a, lo, 0), (b, lo, 0), (b, hi, 0), (a, hi, 0), (a, lo, 0)], .022)
            w.line(m, GREEN, [(ends[k], (lo + hi) / 2, 0), (a, (lo + hi) / 2, 0)], .02)
            w.line(m, GREEN, [(b, (lo + hi) / 2, 0), (ends[k + 1], (lo + hi) / 2, 0)], .02)
            w.line(m, GREEN, [((a + b) / 2, hi, 0), ((a + b) / 2, min(hi + .13, y + high), 0)], .02)
    w.solid(m, y - .3, y + high, 0, None, 0)
