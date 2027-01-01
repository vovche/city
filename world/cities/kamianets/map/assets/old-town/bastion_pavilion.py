"""The new glazed pavilion on the terrace beside the Armenian bastion.

After y_010 (2021, finished), y_011 (2023, the south-west end), y_007 (2018, unfinished: the size of the panes). A pale stone
base, a band of dark glass, timber posts with forked struts before it, a dark sheet roof with a flat middle and short pipes.
The outline is the only one of these proportions between the bastion and the brick house.
A guess: the wall to the hill and the north-east end, drawn like the seen ones with fewer posts; the door.
"""
from bastion_kit import crossed, fresh, lines, low_ground
from piatnytska_kit import roof
from town_kit import Hole

BASE, STEEL, GLASS = 'stone_rubble__c0b08f', 'metal_painted__2b2e30', 'glass__20282e'
ROOF, TIMBER = 'roof_metal_tile__3a3c40', 'wood_planks__35302c'
W, S, E, N = (-390.8, 285.3), (-384.8, 290.1), (-366.3, 267.4), (-372.3, 262.6)
FLOOR, EAVE = 42.75, 45.55


def panes(m, f, count, door=None):
    """Glass from the base to the eave in steel frames."""
    h = f.length / 2
    f.wall(m, GLASS, -h, h, FLOOR, EAVE, -.12)
    for y0, y1, o in ((FLOOR, FLOOR + .16, .02), (EAVE - .3, EAVE, .02)):
        f.block(m, STEEL, -h, h, y0, y1, -.2, o)
    for k in range(count + 1):
        s = max(-h + .05, min(h - .05, -h + f.length * k / count))
        t = .07 if k % 2 == 0 else .035
        if m.full or k % 2 == 0:
            f.block(m, STEEL, s - t, s + t, FLOOR + .1, EAVE - .2, -.2, -.02)
    if door is not None:
        s = -h + f.length * door / count
        f.block(m, STEEL, s, s + f.length / count, FLOOR + 2.15, FLOOR + 2.25, -.2, -.02)
        f.block(m, 'metal_painted__9a9d9f', s + .12, s + .16, FLOOR + .9, FLOOR + 1.3, -.06, .03)


def forks(m, f, count, reach=.55):
    """Posts before the glass; each holds the eave on two struts."""
    h = f.length / 2 - .25
    f.block(m, TIMBER, -h - .25, h + .25, EAVE - .16, EAVE + .02, reach - .1, reach + .1)
    for k in range(count + 1):
        s = -h + 2 * h * k / count
        f.block(m, TIMBER, s - .1, s + .1, FLOOR - .05, EAVE - .15, reach - .1, reach + .1)
        for u in (-1, 1) if m.full else ():
            if abs(s + u * .6) <= h + .05:
                m.beam(TIMBER, f.p(s, EAVE - .85, reach), f.p(s + u * .6, EAVE - .16, reach), .13)


def pavilion(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    sides = lines([W, S, E, N])
    end, hill, back, road = sides
    for f in sides:
        h, low = f.length / 2, low_ground(f, grade) - .8
        slits = [Hole(s, low + 1.6, .5, 1.1, deep=.35) for s in (.9,)] if f is end else []
        f.wall(m, BASE, -h, h, low, FLOOR, holes=slits)
        m.solid(f.at(-h), f.at(h), .3, low, EAVE)
    panes(m, end, 6)
    panes(m, back, 6, 2)
    panes(m, road, 34, 16)
    panes(m, hill, 34)
    # The balcony along the road side stands on brackets.
    h = road.length / 2
    road.block(m, TIMBER, -h, h, FLOOR - .2, FLOOR - .04, .0, .75)
    forks(m, road, 11)
    crossed(m, road, FLOOR - .04, 11, h - .25, -.55, .95, TIMBER)
    for k in range(12) if m.full else ():
        s = -h + .25 + (2 * h - .5) * k / 11
        m.beam(TIMBER, road.p(s, FLOOR - 1.0, .0), road.p(s, FLOOR - .2, .6), .12)
    forks(m, end, 3, .16)
    forks(m, back, 3, .16)
    forks(m, hill, 11, .16)
    r = roof(m, [W, S, E, N], EAVE + .06, ROOF, 0, .85, line=[(0, 0), (2.0, 1.25), (4.2, 1.36)])
    for f, n in ((end, 3), (hill, 10), (back, 3), (road, 10)) if m.full else ():
        q = f.length / 2 - 2.0
        for k in range(n):                                          # short pipes along the upper edge
            s = -q + 2 * q * (k + .5 if n > 3 else k) / (n if n > 3 else n - 1)
            m.box(STEEL, f.at(s, -2.0), f.d, .05, .05, EAVE + 1.2, EAVE + 1.72)
        m.beam(STEEL, f.p(-f.length / 2 - .8, EAVE - .32, .84), f.p(f.length / 2 + .8, EAVE - .32, .84), .13)
    return r
