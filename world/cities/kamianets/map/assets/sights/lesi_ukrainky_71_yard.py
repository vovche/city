"""Round the pink school: the south gate with its pillars (photograph 09), the north yard wall (01, 03), the canopy with
benches at the yard door (01). guess: the length of the wall and the leaf of the gate that stands open."""
from lesi_ukrainky_71_parts import IRON, PINK
from sight_kit import UP, Frame, bench

CAP, WALL, OLD = 'roof_tin__5c3a40', 'plaster_worn__cbc6be', 'plaster_worn__a8614f'
BLACK, FLOWER, POT = 'metal_painted__151517', 'plain__4c6b34', 'plain__8a4a3a'


def yard(m, grade, lines, y):
    west, south, east, north = lines
    gate(m, grade, south)
    wall(m, grade, west)
    canopy(m, grade, east, y)


def pillar(m, f, s, y, wide, high, mat, cap):
    """A square pillar with a small hipped cap."""
    f.block(m, mat, s - wide, s + wide, y - .8, y + high, -wide, wide)
    top = wide + .12
    f.block(m, cap, s - top, s + top, y + high, y + high + .1, -top, top)
    p = f.p(s, y + high + .4)
    ring = [f.p(s + a * top, y + high + .1, b * top) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.face(cap, [a, b, p], ((a[0] + b[0]) / 2 - p[0], .8, (a[2] + b[2]) / 2 - p[2]))
    m.solid(f.at(s - wide, 0), f.at(s + wide, 0), wide, y - .8, y + high)


def gate(m, grade, south):
    """East of the south-east corner: the wide leaf is shut, the narrow one stands open."""
    h = south.length / 2
    f = Frame(south.at(h, -.6), south.at(h + 7.4, -.6))
    k = f.length / 2
    y = max(grade(*f.at(s)) for s in (-k, 0, k))
    pillar(m, f, -k + .55, y, .5, 2.75, PINK, CAP)
    pillar(m, f, k - .5, y, .5, 2.6, PINK, CAP)
    leaf(m, f, -k + 1.1, k - 2.6, y)
    side = Frame(f.at(k - 1.05), f.at(k - .95, 1.45))
    leaf(m, side, -side.length / 2, side.length / 2, y)


def leaf(m, f, s0, s1, y):
    f.block(m, BLACK, s0, s1, y + .12, y + 1.85, -.03, .03)
    for a, b in ((.06, .14), (1.83, 1.91), (2.17, 2.23)):
        f.block(m, IRON, s0, s1, y + a, y + b, -.05, .05)
    count = max(1, round((s1 - s0) / 1.7))
    for k in range(count + 1):
        s = s0 + (s1 - s0) * k / count
        f.block(m, IRON, s - .04, s + .04, y + .05, y + 2.25, -.055, .055)
    for k in range(count if m.full else 0):
        a, b = s0 + (s1 - s0) * k / count, s0 + (s1 - s0) * (k + 1) / count
        for o in (-.05, .05):
            m.beam(IRON, f.p(a, y + .15, o), f.p(b, y + 1.8, o), .035)
            m.beam(IRON, f.p(a, y + 1.8, o), f.p(b, y + .15, o), .035)
    small = max(1, round((s1 - s0) / .3))
    for k in range(small if m.full else 0):
        a, b = s0 + (s1 - s0) * k / small, s0 + (s1 - s0) * (k + 1) / small
        m.beam(IRON, f.p(a, y + 1.91, 0), f.p(b, y + 2.17, 0), .02)
        m.beam(IRON, f.p(a, y + 2.17, 0), f.p(b, y + 1.91, 0), .02)
    m.solid(f.at(s0), f.at(s1), .08, y - .3, y + 2.2)


def wall(m, grade, west):
    """North of the front: a brown pillar at the corner and a whitewashed wall along the street."""
    h = west.length / 2
    f = Frame(west.at(-h - 9.6, -.5), west.at(-h - .05, -.5))
    k = f.length / 2
    y = grade(*f.at(k - .4))
    pillar(m, f, k - .42, y, .36, 2.35, OLD, OLD)
    for i in range(3):
        s0, s1 = -k + (2 * k - .78) * i / 3, -k + (2 * k - .78) * (i + 1) / 3
        ground = [grade(*f.at(s)) for s in (s0, s1)]
        top = sum(ground) / 2 + 1.9
        f.block(m, WALL, s0, s1, min(ground) - .8, top, -.17, .17)
        f.block(m, 'stone_plinth__9b948a', s0, s1, top, top + .1, -.24, .24)
        m.solid(f.at(s0), f.at(s1), .2, min(ground) - .8, top)


def canopy(m, grade, east, y):
    """A sheet roof on iron posts over the yard door, two benches and hanging pots."""
    s = 24.5 - east.length / 2
    for x in (s - 1.7, s + 1.7):
        ground = grade(*east.at(x, 2.5))
        east.block(m, IRON, x - .05, x + .05, ground - .3, y + 2.62, 2.42, 2.52)
        east.block(m, IRON, x - .13, x + .13, ground - .3, ground + .45, 2.34, 2.6)
    for x in (s - 1.7, s, s + 1.7) if m.full else ():
        m.beam(IRON, east.p(x, y + 2.92, .1), east.p(x, y + 2.6, 2.7), .05)
    top = [east.p(s - 1.9, y + 2.98, .06), east.p(s + 1.9, y + 2.98, .06), east.p(s + 1.9, y + 2.66, 2.8),
           east.p(s - 1.9, y + 2.66, 2.8)]
    m.face('roof_tin__4a3036', top, UP)
    low = [(a, b - .04, c) for a, b, c in top]
    m.face('roof_tin__4a3036', low, (0, -1, 0))
    n, d = east.n, east.d
    for i, out in enumerate(((-n[0], 0, -n[1]), (d[0], 0, d[1]), (n[0], 0, n[1]), (-d[0], 0, -d[1]))):
        j = (i + 1) % 4
        m.face('roof_tin__4a3036', [top[i], top[j], low[j], low[i]], out)
    for k in (-1, 1):
        c = east.at(s + k * 1.4, 1.5)
        bench(m, c, grade(*c), east.n, 1.8, 'wood_planks__a5612f', IRON)
    for x in (s - 1.1, s - .3, s + .9) if m.full else ():
        p = east.p(x, y + 2.05, 2.45)
        m.beam(IRON, p, (p[0], y + 2.65, p[2]), .015)
        m.box(FLOWER, (p[0], p[2]), east.d, .24, .24, p[1] - .12, p[1] + .16, bottom=True)
        m.box(POT, (p[0], p[2]), east.d, .13, .13, p[1] - .28, p[1] - .12, bottom=True)
