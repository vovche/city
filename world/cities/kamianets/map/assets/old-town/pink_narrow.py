"""The small pink house with the blind rubble side beside the long one, from s_110, t_010, t_012, t_081 and tri_051.

Two windows a storey to the street, a fire wall along the west side that rises to a peak near the street and falls to
the back, one slope of the roof behind it and a low triangle of a slope to the street (tri_051). A guess: how far back
the peak stands (3 to 8 m fit s_110 and tri_051 together), the rear half of the wall to the gap, the courtyard behind
and its roofs.
"""
from shapely.geometry import Polygon

from old_roofs import Roof, outward
from pink_long import DARK, FOOT
from pink_parts import Arch, cornice, downpipe, eared, framed, mould, shifted, sill, wall
from rows_troitska import HOUSES, PINK, RUBBLE, axes, clear_wall, deepen, frames
from town_kit import DOWN, GLASS, PALE, UP, WHITE, Frame

SALMON, LIME = 'plaster_worn__dba890', 'plaster_worn__d5cdba'
PEAK, HIGH, REAR = 4.7, 2.5, .72      # the top of the roof: metres from the street, over the eave there and at the back


def end_front(m, f, foot, floor, eave):
    """The square front: two windows a storey between framed corner strips."""
    h = f.length / 2
    lower = [Arch(s, floor + .92, 1.2, 2.15, .14, GLASS, .24) for s in (-1.35, 1.35)]
    upper = [Arch(s, floor + 5.02, 1.14, 1.95, .12, GLASS, .24) for s in (-1.35, 1.35)]
    wall(m, f, FOOT, -h, h, foot, floor)
    wall(m, f, PINK, -h, h, floor, floor + 3.95, lower)
    wall(m, f, PINK, -h, h, floor + 3.95, eave, upper, 'wood_planks__e2ddd0')
    for x in lower + upper:
        eared(m, f, x, .28)
        sill(m, f, x, grow=.36)
    for x in upper if m.full else ():
        for u, high, out in ((-.27, .36, .11), (0, .46, .15), (.27, .36, .11)):
            f.block(m, WHITE, x.s + u - .1, x.s + u + .1, x.y + x.h + .02, x.y + x.h + high, -.03, out)
    for u in (-1, 1):
        a, b = sorted((u * (h - .02), u * (h - .62)))
        for y0, y1 in ((.17, .72), (.95, 3.72), (4.17, eave - floor - 1.0)):
            framed(m, f, a, b, floor + y0, floor + y1)
    mould(m, f, -h, h, floor, [(-.06, .04, .1), (.03, .13, .17)], (.4, .4))
    mould(m, f, -h, h, floor + .78, [(0, .1, .07)])
    mould(m, f, -h, h, floor + 3.8, [(0, .13, .1), (.12, .24, .18)], (.6, .6))
    mould(m, f, -h, h, eave - .92, [(0, .1, .1)])
    n = 20
    for k in range(n) if m.full else ():
        s = (k - (n - 1) / 2) * (f.length - .3) / n
        framed(m, f, s - .16, s + .16, eave - .77, eave - .55, .05, .08)
    cornice(m, f, -h, h, eave, (.6, .6))


def fire_wall(m, west, front, eave, high, rear):
    """The rubble wall rises from a blunt plastered end at the street to its peak and falls to the back (s_110, tri_051)."""
    h, back = west.length / 2, west.length / 2 - PEAK
    line = [(h - .06, eave + .8), (back, high + .6), (-h, rear + .5)]
    west.shape(m, RUBBLE, [(-h, eave), (h - .06, eave), *line], 0, .6)
    inner = [(s, y - .03) for s, y in line]
    west.shape(m, LIME, [(.02 - h, eave), (h - .06, eave), *inner[:2], (.02 - h, rear + .47)], -.58, .06)
    for (s0, y0), (s1, y1) in zip(line, line[1:]):
        m.beam('stone_plinth__8d897d', west.p(s0, y0 + .04, -.31), west.p(s1, y1 + .04, -.31), .76, .12)
    left = -front.length / 2
    front.block(m, LIME, left + .01, left + .69, eave - .15, eave + .86, -.27, -.02)
    front.block(m, PALE, left - .05, left + .76, eave + .85, eave + .95, -.34, .05)
    for deep in (14.6, 18.8, 24.2, 29.5):
        s, top = h - deep, high + (rear - high) * (deep - PEAK) / (2 * h - PEAK)
        west.block(m, RUBBLE, s - .45, s + .45, eave, top + 1.15, -1.25, -.64)
        west.block(m, PALE, s - .53, s + .53, top + 1.14, top + 1.26, -1.33, -.56)


def lean_roof(m, ring, eave, mat):
    """One slope from the yard side up to the fire wall and a low triangle of a slope to the street."""
    west, east, front = Frame(ring[10], ring[11]), Frame(ring[0], ring[1]), Frame(ring[11], ring[0])
    h, high, rear = west.length / 2, eave + HIGH, eave + REAR
    fire_wall(m, west, front, eave, high, rear)
    e = east.length / 2
    low = eave + .02
    street, yard = east.p(-e - .45, low, .6), east.p(e, low, .6)
    ridge, back, left = west.p(h - PEAK, high, -.3), west.p(-h, rear, -.3), west.p(h + .64, low, -.05)
    for tri in ((street, yard, ridge), (yard, back, ridge), (left, street, ridge)):
        m.face(mat, list(tri), UP)
    if m.full:
        m.beam('roof_seam__85898a', street, ridge, .2, .07)
    for a, b in ((left, street), (street, yard)):
        m.panel(mat, (a[0], a[2]), (b[0], b[2]), low - .13, low)
        m.face(PALE, [(p[0], low - .1, p[2]) for p in (a, b)] + [(q[0], low - .1, q[1]) for q in
               ((ring[0], ring[11]) if a is left else (ring[1], ring[0]))], DOWN)
    gable = ((ring[1][0], eave, ring[1][1]), (ring[10][0], eave, ring[10][1]), back)
    m.face(SALMON, list(gable), tuple(p - q for p, q in zip(yard, street)))
    m.lid(mat, [ring[k] for k in (10, 11, 0, 1)], eave - .02)


def gap_wall(m, f, foot, floor, eave):
    """The side to the gap: blank plaster behind the street corner, then a few narrow windows without surrounds.

    The first upper window and the pair behind it are on tri_051; the ones further back and the door are a guess."""
    h = f.length / 2
    low = [Arch(s - h, floor + 1.25, .85, 1.95, .1, GLASS, .24) for s in (17.8, 27.6)]
    high = [Arch(s - h, floor + 5.0, .85, 1.8, .1, GLASS, .24) for s in (9.6, 17.8, 27.6)]
    door = Arch(22.6 - h, floor + .68, 1.2, 2.2, back=DARK, deep=.22)
    wall(m, f, SALMON, -h, h, foot, floor + 3.95, [*low, door])
    wall(m, f, SALMON, -h, h, floor + 3.95, eave, high)
    mould(m, f, -h, h, floor + 3.8, [(0, .15, .08)], mat='plaster_worn__c39a86')
    mould(m, f, -h, h, eave - 1.0, [(0, .68, .05)], mat='plaster_worn__dfba94')
    mould(m, f, -h, h, eave - .4, [(0, .28, .2)], mat='plaster_worn__dfba94')


def back_roofs(m, ring, eave, mat):
    for indices in ((10, 1, 2, 9), (8, 3, 4, 5, 6, 7)):
        wing = Polygon([ring[k] for k in indices]).convex_hull
        roof = Roof(list(wing.exterior.coords)[:-1], [(0, 0), (1, .17)], .26)
        for _, face in roof.faces():
            m.face(mat, [(x, eave + y + .16, z) for x, y, z in face], UP)
        edge = roof.outline()
        for a, b in zip(edge, edge[1:] + edge[:1]):
            m.panel(mat, a, b, eave - .075, eave + .16 + roof.rise(-.26))
    wedge = outward(list(Polygon([ring[k] for k in (8, 2, 3)]).buffer(.26, join_style=2, mitre_limit=2).exterior.coords)[:-1])
    m.lid(mat, wedge, eave + .13)                        # the yard wall bends out of the straight edge of the rear roof
    for a, b in zip(wedge, wedge[1:] + wedge[:1]):
        m.panel(mat, a, b, eave - .06, eave + .13)


def yard_gate(m, a, b, grade):
    """The low wall and the white gate post between the two houses."""
    f = Frame(a, b)
    ground = min(grade(*f.at(s, -.3)) for s in (-2, 0, 2))
    for l, r, high, mat in ((-2.38, -.86, 1.35, RUBBLE), (-.34, 2.36, 1.3, FOOT)):
        f.block(m, mat, l, r, ground - .8, ground + high, -.5, -.12)
        f.block(m, PALE, l, r, ground + high - .01, ground + high + .1, -.58, -.04)
    f.block(m, WHITE, -.87, -.33, ground - .8, ground + 2.35, -.58, -.04)
    f.block(m, PALE, -.96, -.24, ground + 2.34, ground + 2.5, -.67, .05)
    framed(m, shifted(f, -.04), -.8, -.4, ground + .3, ground + 1.95, .08, .04)
    m.solid(f.at(-2.4, -.31), f.at(2.38, -.31), .2, ground - .8, ground + 1.4)


def narrow_house(m, ring, foot, floor, eave, top, grade):
    """The house with the blind rubble side; its yard elevations are a guess."""
    deepen(m, foot)
    walls = frames(ring)
    front, east, west = walls[11], walls[0], walls[10]
    for f in (front, west, *walls[:4], walls[5]):
        clear_wall(m, f, floor, eave)
    end_front(m, front, foot - .08, floor, eave)
    slots = [Arch(s, floor + y, .55, 1.0, back='stone_rubble__5f594e', deep=.2) for s in (12.5, 5.5, -2.5) for y in (2.7, 5.5)]
    wall(m, west, RUBBLE, -west.length / 2, west.length / 2, foot - .08, eave, slots)
    gap_wall(m, east, foot - .08, floor, eave)
    for f in (*walls[1:4], walls[5]):
        h, places = f.length / 2, axes(f, max(2, round(f.length / 3.4)))
        low = [Arch(s, floor + 1.3, 1.1, 1.75, .12, GLASS, .22, WHITE, sill=True) for s in places]
        high = [Arch(s, floor + 5.02, 1.1, 1.85, .12, GLASS, .22, WHITE, sill=True) for s in places]
        wall(m, f, PINK, -h, h, foot - .08, floor + 3.95, low)
        wall(m, f, PINK, -h, h, floor + 3.95, eave, high)
        mould(m, f, -h, h, floor + 3.8, [(0, .2, .11)])
        mould(m, f, -h, h, eave - .4, [(0, .28, .2)])
    mat = HOUSES[274535331]['roof']
    m.groups.pop(mat)
    back_roofs(m, ring, eave, mat)
    lean_roof(m, ring, eave, mat)
    downpipe(m, east, -east.length / 2 + .45, grade(*east.at(-east.length / 2 + .45, .3)), eave)
    yard_gate(m, ring[0], (19.6, -175.25), grade)
