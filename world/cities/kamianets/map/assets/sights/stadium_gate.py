"""The entrance of the city stadium off Hrushevskoho avenue, OpenStreetMap way 103475099.

Only one photograph: c12-stadium/00 of 2014. The place: way 103475099 was drawn as one long box between the avenue
and the house 800123649; no such box stands in the photograph, the gate with its ticket houses and the pink house to
the north fill that line. A camera fitted to the edges of all twelve columns and to both corners of the brick house
gives, without being told so: the standpoint on the mapped walk of the park (x 1341, z 31), the kerb before the
photographer on the mapped edge of the park (x 1351.5), the brick house as wide as way 800123649, its brick courses
77 mm high. The gate faces west to the avenue. Its line is sure to about a metre; along it
the gate and the windows and corner of the brick house agree within 0.2 m, 3 pixels of the photograph.

From the photograph (metres): six pairs of smooth columns, the pairs 2.22 and 3.82 apart, front to back 1.09, 0.77
thick at the foot, 6.6 with the leafy capitals; three round arches 3.15 wide with their feet at 7.5 and crowns at
9.08, the arches rising out of a wall 9.0 high; flat bays at both sides up to 8.05; red-brown feet; ticket houses
3.7 long, 4.07 to the cornice, 4.67 with the parapet, each with a sunk panel, a portal and a small window in a
niche; iron leaves 2.4 to 2.8 high. The brick house: two storeys, five windows, a door under an awning, white
siding, a low roof of pale sheets.
guess: the backs of the gate and of the ticket houses and their depth, the other three sides of the brick house, the
pink house but for its corner, height and terrace, how far the yard reaches. The leaves under the arches were shut in
2014 and stand open here for passers-by, the one in the right bay stays shut. The terrain needs the pads of
prev/stadium-gate/pads.json.
Left out: wires, lamps; the green board and the plate at the right edge of the photograph, both on the next house.
Outlines: OpenStreetMap contributors, ODbL.
"""
import math

from sight_kit import Frame, Hole, Sight, walls
from stadium_gate_boards import boards
from stadium_gate_houses import brick_house, pink_house
from stadium_gate_letters import lettering
from stadium_gate_parts import (BACK, GLASS, TRIM, WHITE, archivolt, column, crown, iron_leaf, loft, spandrel)
from stadium_gate_yard import yard

WAY, HOUSE = 103475099, 800123649
START, LONG = 13.8, 15.9                                        # first pair of columns from the north end of the way
OUTER, INNER, MID = 7.95, 5.73, 1.91                            # axes of the pairs from the middle
CAP, FOOT, WALL = 6.6, 7.5, 1.5                                 # capitals, feet of the arches, the wall over them
SWING = math.radians(78)                                        # of the leaves under the arches


def gate_line():
    """The line of the front columns, north end first, and the north end of the mapped box on it."""
    west = Frame(*sorted(sorted(walls(WAY))[:2], key=lambda p: p[1]))
    at = lambda s: west.at(s - west.length / 2)
    return Frame(at(START), at(START + LONG)), -START - LONG / 2


def colonnade(m, f, zero, foot):
    for u in (-OUTER, -INNER, -MID, MID, INNER, OUTER):
        for o in (0, BACK):
            column(m, f, u, o, zero, foot)
        m.solid(f.at(u, .3), f.at(u, BACK - .3), .3, foot - .5, zero + 7.4)
    for sign in (-1, 1):                                        # a pier behind the last pair
        a, b = sorted((sign * (OUTER + .08), sign * (OUTER + .56)))
        f.block(m, WHITE, a, b, foot - .8, zero + CAP + .03, BACK - .24, .12)
        m.solid(f.at((a + b) / 2, .1), f.at((a + b) / 2, BACK - .2), .26, foot - .5, zero + 7.4)


def upper(m, f, zero):
    """Beams over the side bays, blocks over the inner pairs, then arches, wall and low parapets."""
    cornice = [(zero + CAP, 0)] + [(zero + y, g) for y, g in crown(6.95, FOOT, .26)]
    for sign in (-1, 1):
        a, b = sorted((sign * 5.42, sign * 8.62))
        loft(m, f, WHITE, (a, b, BACK - .36, .36), cornice)
        a, b = sorted((sign * 6.02, sign * 8.48))
        parapet = [(zero + FOOT - .02, 0)] + [(zero + y, g) for y, g in crown(7.84, 8.06, .13)]
        loft(m, f, WHITE, (a, b, BACK - .2, .2), parapet)
    for u in (-MID, MID):
        loft(m, f, WHITE, (u - .3, u + .3, BACK - .36, .36), cornice)
    y = zero + FOOT
    for k in (-1, 0, 1):
        archivolt(m, f, 2 * MID * k, y, (k > -1, k < 1))
    ends = [(('end', -6.03), -2 * MID, 0), (-2 * MID, 0, .62), (0, 2 * MID, .62), (2 * MID, ('end', 6.03), 0)]
    for left, right, low in ends:
        spandrel(m, f, left, right, y, low, WALL)
        if m.full:
            wide = lambda q: ('end', q[1] * 1.012) if isinstance(q, tuple) else q
            spandrel(m, f, wide(left), wide(right), y, 1.2, 1.26, .04)
            spandrel(m, f, wide(left), wide(right), y, 1.32, WALL + .03, .1)


def ticket_house(m, f, sign, end, zero, low, grade):
    """A low house against the last column: pilaster at the far end, a sunk panel, in it a portal with a window."""
    q = lambda a, b: sorted((sign * a, sign * b))
    near, far, deep = OUTER + .5, OUTER + end, -3.0
    a, b = q(near, far)
    middle = sign * (OUTER + 1.83)
    front = Frame(f.at(a), f.at(b))
    y = lambda h: zero + h
    panel = Hole(middle - (a + b) / 2, low, 1.74, y(3.55) - low, back=WHITE, deep=.12)
    front.wall(m, WHITE, -front.length / 2, front.length / 2, low, y(3.72), 0, [panel])
    back = Frame(f.at(b, deep), f.at(a, deep))
    sill = max(grade(*back.at(s, .3)) for s in (-.45, .45)) + .07
    door = Hole(0, sill, .9, 2.1, back='metal_painted__6d7680', deep=.15)
    back.wall(m, WHITE, -back.length / 2, back.length / 2, low, y(3.72), 0, [door])
    for u, d in ((a, -1), (b, 1)):
        w = Frame(f.at(u, deep), f.at(u, 0)) if d < 0 else Frame(f.at(u, 0), f.at(u, deep))
        w.wall(m, WHITE, -w.length / 2, w.length / 2, low, y(3.72))
    loft(m, f, TRIM, (a, b, deep, 0), [(y(h), g) for h, g in crown(3.71, 4.07, .24)])
    c, d = q(near, far - .92)
    loft(m, f, WHITE, (c, d, deep + .1, -.1), [(y(4.05), 0), (y(4.58), 0), (y(4.6), .05), (y(4.67), .05)])
    c, d = q(far - .8, far + .02)
    loft(m, f, WHITE, (c, d, -.5, .09), [(low, 0), (y(3.7), 0)] + [(y(h), g) for h, g in crown(3.71, 4.09, .24)])
    portal(m, f, middle, zero, low)
    for u in (a + .26, b - .26):
        m.solid(f.at(u, 0), f.at(u, deep), .26, low, y(4.6))
    for o in (-.26, deep + .26):
        m.solid(f.at(a, o), f.at(b, o), .26, low, y(4.6))


def portal(m, f, u, zero, low):
    """The raised slab in the sunk panel: a cap, a niche with a round top, a white window in it, a shelf below."""
    y, o = lambda h: zero + h, -.02
    slab = Frame(f.at(u - .63, o), f.at(u + .63, o))
    niche = Hole(0, y(.96), .46, .7, arch=.23, back=WHITE, deep=.09)
    slab.wall(m, WHITE, -.63, .63, low, y(2.36), 0, [niche] if m.full else [])
    for s in (-1, 1):
        edge = Frame(*[f.at(u + s * .63, v) for v in ((-.12, o) if s < 0 else (o, -.12))])
        edge.wall(m, WHITE, -edge.length / 2, edge.length / 2, low, y(2.36))
    loft(m, f, TRIM, (u - .63, u + .63, -.14, o), [(y(h), g) for h, g in crown(2.35, 2.58, .13)])
    if not m.full:
        f.block(m, GLASS, u - .15, u + .15, y(1.02), y(1.36), -.1, .02)
        return
    f.block(m, TRIM, u - .2, u + .2, y(.98), y(1.4), -.12, -.07)
    f.block(m, GLASS, u - .13, u + .13, y(1.05), y(1.33), -.12, -.06)
    for a, b, c, d in ((-.13, .13, 1.33, 1.37), (-.13, .13, 1.01, 1.05), (-.17, -.13, 1.01, 1.37),
                       (.13, .17, 1.01, 1.37)):
        f.block(m, TRIM, u + a, u + b, y(c), y(d), -.12, -.045)
    f.block(m, TRIM, u - .43, u + .43, y(.2), y(.34), -.1, .05)


def leaves_of_iron(m, f, zero, foot):
    """Two leaves in every bay; all but the southern side bay stand open to the yard."""
    o = BACK / 2
    for left, right in ((-INNER, -MID), (-MID, MID), (MID, INNER)):
        wide = (right - left) / 2 - .5
        for side, u in ((1, left + .48), (-1, right - .48)):
            iron_leaf(m, f, u, o, side, wide, zero, SWING, .38)
            tip = u + side * wide * math.cos(SWING)
            m.solid(f.at(u - side * .1, BACK - .3), f.at(tip - side * .1, o - wide), .05, foot - .3, zero + 2.4)
    for side, u in ((1, -OUTER + .45), (-1, -INNER - .45)):
        iron_leaf(m, f, u, o, side, .6, zero, math.radians(88), .2)
    for side, u in ((1, INNER + .47), (-1, OUTER - .47)):
        iron_leaf(m, f, u, o, side, .63, zero, 0, .2)
    m.solid(f.at(INNER, o), f.at(OUTER, o), .1, foot - .3, zero + 2.5)


def build(m, grade):
    f, north = gate_line()
    foot = min(grade(*f.at(u, o)) for u in (-8, 0, 8) for o in (0, BACK)) - .1
    zero = grade(*f.at(0)) + .22
    low = foot - .9
    colonnade(m, f, zero, foot - .3)
    upper(m, f, zero)
    leaves_of_iron(m, f, zero, foot)
    ticket_house(m, f, -1, 3.6, zero, low, grade)
    ticket_house(m, f, 1, 4.1, zero, low, grade)
    pink_house(m, f, zero, grade, north)
    ring = walls(HOUSE)
    k = min(range(4), key=lambda i: ring[i][0] + ring[i][1])
    front = brick_house(m, ring[k:] + ring[:k], zero, grade)
    yard(m, f, front, grade)
    lettering(m, f, zero)
    boards(m, f, front, zero, (-MID + .48, BACK / 2, SWING))


SIGHTS = {'stadium-gate': Sight('Вхід на міський стадіон', WAY, build, replaces=(WAY, HOUSE), reach=45)}
