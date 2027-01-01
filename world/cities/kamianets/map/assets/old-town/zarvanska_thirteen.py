"""Zarvanska 13, the Czartoryski house: a narrow gabled front with quoins before a wide low body, plot wall and gate.

Photos: w_071, w_072, w_204, w_205 for the state of 2024 (grey roof, brown windows), w_148 and w_185 for the front and
the north recess, w_000, w_031, w_073, w_096 for the south wall, the roof and the plot wall, w_006, w_171, w_074.
Measured from five of them together; the map rectangle of way 193652270 holds the whole house, recesses included.
A guess: the number of windows to the north, the plain east wall, the hip over it, the back of the plot wall.
"""
import math

from front_kit import course
from pink_parts import wall
from piatnytska_kit import bare_roof, steps
from town_kit import GLASS, IRON, WHITE, Frame, Hole, wall_to
from zarvanska_wall import north_gate, plot_wall

YELLOW, CREAM, SOCLE = 'plaster_worn__dcbd88', 'plaster_worn__dfcda2', 'plaster_worn__a29d8f'
STONES, RUBBLE, TIN = 'stone_rubble__bdb7a4', 'stone_rubble__a39a86', 'roof_seam__969ea1'
PIPE, WOOD, DOOR, SILL = 'metal_painted__57392f', 'wood_planks__4c3027', 'wood_planks__25262a', 'stone_plinth__a9a497'
EDGE = 'wood_planks__c9c5b8'                 # boards under the eaves
S = 55.0                                    # top of the stone foot
BAND, EAVE, RIDGE, TOP = S + 4.13, S + 5.38, S + 8.2, S + 8.72
LEFT, RIGHT, FRONT, BACK, HALF, REAR = -3.63, 3.9, -.3, -4.45, 7.3, -29.9
MID, OVER = (LEFT + RIGHT) / 2, .5
STEPS = ((0, .13, .07), (.13, .28, .13), (.6, .78, .12), (.78, .98, .27), (.98, 1.2, .42))


def quoins(m, f, right, wide=.72, thin=.42):
    """White stones at one end of a wall, long and short by turns."""
    n, h = 12, f.length / 2
    for k in range(n):
        w = thin if k % 2 else wide
        a, b = (h - w, h) if right else (-h, w - h)
        y0, y1 = S + (BAND - S) * k / n, S + (BAND - S) * (k + 1) / n
        if m.full:
            f.block(m, WHITE, a, b, y0 + .015, y1 - .015, -.03, .05)
        elif not k % 2:
            f.wall(m, WHITE, a, b, y0, y1, .05)


def framed(m, f, s, y, w, h, deep=.2, blind=False):
    """A tall window in a white surround with ears, a raised head and a heavy sill."""
    a, b, top = s - w / 2, s + w / 2, y + h
    for l, r, low, high, o in ((a - .24, a, y, top, .06), (b, b + .24, y, top, .06), (a - .24, b + .24, top, top + .22, .06)):
        f.block(m, WHITE, l, r, low, high, -.03, o)
    if m.full:
        f.block(m, WHITE, a - .34, a - .22, top - .55, top + .22, -.03, .06)
        f.block(m, WHITE, b + .22, b + .34, top - .55, top + .22, -.03, .06)
        f.block(m, WHITE, a + .02, b - .02, top + .2, top + .32, -.03, .06)
        f.block(m, WHITE, a - .38, b + .38, top + .16, top + .23, -.03, .1)
    f.block(m, WHITE, a - .34, b + .34, y - .3, y - .06, -.03, .1)
    f.block(m, SILL, a - .1, b + .1, y - .06, y, -.05, .15)
    return Hole(s, y, w, h, back=YELLOW if blind else GLASS, deep=deep)


def plain(m, f, s, y, w, h):
    f.block(m, SILL, s - w / 2 - .06, s + w / 2 + .06, y - .06, y - .01, -.1, .08)
    return Hole(s, y, w, h, back=GLASS, deep=.22)


def drain(m, f, s, foot, reach=0.0):
    """A brown pipe; `reach`: how far along the wall its funnel hangs from the corner it runs down."""
    m.beam(PIPE, f.p(s, foot + .2, .17), f.p(s, BAND - .1, .17), .12)
    m.beam(PIPE, f.p(s, BAND - .12, .17), f.p(s + reach, EAVE - .35, .5), .11)
    f.block(m, PIPE, s + reach - .13, s + reach + .13, EAVE - .4, EAVE - .1, .44, .68)


def lower(grade, f):
    return min(grade(*f.at(s, .3)) for s in (-f.length / 2, 0, f.length / 2)) - .5


def face(m, f, grade, holes, foot=RUBBLE):
    """A yellow wall on its stone foot."""
    h = f.length / 2
    wall(m, f, YELLOW, -h, h, S, EAVE, holes, WOOD)
    f.wall(m, foot, -h, h, lower(grade, f), S, .05)
    f.block(m, SILL if m.full else foot, -h - .05, h + .05, S - .06, S, -.03, .09)


def front(m, f, grade):
    """Door, wide window under the band, lamp and tablets; the pediment with its round light."""
    h, c = f.length / 2, -MID                # c: from the axis of the plot to the middle of this wall
    at = lambda s: s * .93 + c
    door, low = Hole(at(.28), S - .56, .95, 2.18, back=DOOR, deep=.3), lower(grade, f)
    window = Hole(at(.25), S + 3.1, 1.74, 1.0, back=GLASS, deep=.18)
    upper = Hole(door.s, S, door.w, 1.62, back=DOOR, deep=.3)
    sunk = Hole(door.s, door.y, door.w, S - door.y, back=DOOR, deep=.3)
    wall(m, f, YELLOW, -h, h, S, EAVE, [upper, window], WOOD)
    wall(m, f, SOCLE, -h, h, low, S, [sunk])
    a, b = door.s - door.w / 2, door.s + door.w / 2
    for l, r, y0, y1 in ((a - .4, a, S - .02, S + 2.04), (b, b + .4, S - .02, S + 2.04), (a, b, S + 1.62, S + 2.04)):
        f.block(m, WHITE, l, r, y0, y1, -.03, .06)
    for l, r in ((-h + .45, a - .42), (b + .42, h - .25)):   # stones set into a grey frame
        ground = min(grade(*f.at(s, .3)) for s in (l, r))
        f.block(m, STONES, l, r, ground - .3, S - .12, -.03, .05)
    for l, r in ((-h, a - .4), (b + .4, h)) if m.full else ():
        f.block(m, SOCLE, l, r, S - .1, S, -.03, .09)
    f.block(m, SILL, a - .06, b + .06, low, door.y - .01, -.25, .24)
    f.block(m, SILL, window.s - .93, window.s + .93, window.y - .07, window.y - .01, -.1, .09)
    f.block(m, 'metal_painted__4d524b', at(1.43), at(1.83), S + 1.48, S + 2.05, -.02, .04)
    f.block(m, 'metal_painted__2b3a63', at(2.9), at(4.0), S + 2.6, S + 2.76, -.02, .075)
    if m.full:
        x = at(.43)
        m.beam(IRON, f.p(x, S + 2.5, 0), f.p(x, S + 2.5, .24), .035)
        f.block(m, IRON, x - .09, x + .09, S + 2.38, S + 2.44, .13, .33)
        f.block(m, 'glass__c9c2a4', x - .07, x + .07, S + 2.16, S + 2.38, .15, .31)
        for k in range(-3, 7):              # the lattice of the door
            for turn in (1, -1):
                u, v = max(0, k * .3), min(door.w, k * .3 + door.h)
                if v - u > .05:
                    m.beam(IRON, *(f.p(door.s + turn * (t - door.w / 2), door.y + t - k * .3, -.27) for t in (u, v)), .02)
    for right in (0, 1):
        quoins(m, f, right)
    pediment(m, f)


def pediment(m, f):
    h, rise = f.length / 2, RIDGE - EAVE
    f.shape(m, CREAM, [(-h - .3, EAVE), (h + .3, EAVE), (0, RIDGE - .12)], 0)
    slope = rise / (h + OVER)
    for a, b, out in ((.12, .3, .16), (-.04, .14, .34)):     # raking courses under the roof
        for u in (-1, 1):
            x = h + OVER
            strip = [(u * (x - a / slope), EAVE), (0, RIDGE - a), (0, RIDGE - a - b), (u * (x - (a + b) / slope), EAVE)]
            f.shape(m, WHITE, strip, out, out if m.full else 0)
    n = 16 if m.full else 8
    y = S + 6.2
    disc = lambda r, k=1.18: [(r * math.cos(2 * math.pi * i / n), y + r * k * math.sin(2 * math.pi * i / n)) for i in range(n)]
    f.shape(m, YELLOW, disc(.52), .03)
    f.shape(m, GLASS, disc(.41), .06)
    if m.full:
        for k in range(4):
            u, v = .38 * math.cos(k * math.pi / 4), .44 * math.sin(k * math.pi / 4)
            m.beam(IRON, f.p(-u, y - v, .08), f.p(u, y + v, .08), .025)
        m.beam(IRON, f.p(0, y + .8, .05), f.p(0, y + 1.25, .05), .04)      # the bracket of the wires
        m.beam(IRON, f.p(0, y + 1.2, .05), f.p(.3, y + 1.45, .6), .04)
        m.beam(IRON, f.p(0, y + .85, .05), f.p(.2, y + 1.35, .4), .03)
    for u in (-1, 1):                                       # sunk white fields with one hollow side
        bow = [(u * (.78 + .16 * math.sin(math.pi * k / 4)), S + 5.62 + 1.0 * k / 4) for k in range(5)]
        f.shape(m, WHITE, [(u * 2.45, S + 5.62), *bow], .035)


def south(m, f, grade):
    """Two rows of small windows, the porch, then tall framed windows, two of them walled up."""
    s = lambda o: -(o * .965 - .3) + (BACK + REAR) / 2
    holes = [plain(m, f, s(o), S + y, w, h) for o, w in ((-6.27, 1.03), (-8.45, .95), (-10.67, .9))
             for y, h in ((2.78, 1.27), (.5, 1.28))]
    holes += [framed(m, f, s(o), S + 1.3, 1.0, 2.05, .2, k in (0, 3))
              for k, o in enumerate((-15.95, -18.75, -21.0, -23.2, -26.45))]
    door = Hole(s(-12.75), S, 1.15, 3.3, back='wood_planks__4a3f33', deep=.25)
    face(m, f, grade, [*holes, door])
    a, b, y = door.s - .58, door.s + .58, S + 3.3
    for l, r, low, high in ((a - .22, a, S, y + .2), (b, b + .22, S, y + .2), (a, b, y, y + .2)):
        f.block(m, WHITE, l, r, low, high, -.03, .06)
    f.block(m, GLASS, a + .12, b - .12, S + 2.05, S + 3.15, -.24, -.2)
    f.block(m, 'metal_painted__3a3634', a - .35, b + 1.15, S + 3.08, S + 3.14, .05, 1.35)      # canopy, porch and its rails
    ground = min(grade(*f.at(door.s + d, 1.2)) for d in (-1, 1.7))
    f.block(m, RUBBLE, a - .1, b + 1.0, ground - .4, S - .03, .02, 1.35)
    steps(m, f, a - .1, b, ground, S - .16, SILL, .3, 1.35)
    for u in (a - .05, b + .95):
        m.beam(IRON, f.p(u, S - .03, 1.28), f.p(u, S + 3.1, 1.28), .05)
    for k in range(9 if m.full else 0):
        u = b + .1 + .85 * k / 8
        m.beam(IRON, f.p(u, S - .03, 1.28), f.p(u, S + .92, 1.28), .025)
    m.beam(IRON, f.p(b + .05, S + .92, 1.28), f.p(b + .95, S + .92, 1.28), .04)
    quoins(m, f, 0)
    quoins(m, f, 1)
    drain(m, f, -f.length / 2 + .12, grade(*f.at(-f.length / 2, .3)))
    drain(m, f, s(-17.4), grade(*f.at(s(-17.4), .3)), .15)


def pots(m, p, along):
    """The small chimney over the valley, two broad ones on the ridge, the dormer to the south."""
    def pot(s, o, w, d, low, high):
        x, z = p(s, o)
        m.box('brick_old__a89f8c', (x, z), along, w, d, low, high)
        m.box('stone_plinth__aaa595', (x, z), along, w + .07, d + .07, high, high + .13)
    pot(2.9, -5.3, .27, .27, S + 5.7, S + 7.75)
    for o in (-16.4, -25.4):
        pot(0, o, .38, 1.25, TOP - .5, TOP + .72)
    f = Frame(p(4.7, -21.0), p(4.7, -22.3))
    low = EAVE + (HALF + OVER - 4.7) * (TOP - EAVE) / (HALF + OVER)
    f.block(m, TIN, -.65, .65, low - .3, low + .8, -2.4, 0)
    f.block(m, WOOD, -.45, .45, low + .1, low + .68, -.02, .04)


def roof(m, p):
    """The gable roof of the front runs into the hip of the body."""
    q = lambda s, o, y: (p(s, o)[0], y, p(s, o)[1])
    wide, east, west = HALF + OVER, REAR - OVER, BACK + OVER
    hip = 6.35
    meet = west - (RIDGE - EAVE) * hip / (TOP - EAVE)
    a, b, tip = LEFT - OVER, RIGHT + OVER, FRONT + .42
    crest, end, valley = q(0, west - hip, TOP), q(0, east + hip, TOP), q(MID, meet, RIDGE)
    d = lambda s, o: tuple(k - j for k, j in zip(q(s, o, 0), q(0, 0, 0)))
    planes = [([q(a, tip, EAVE), q(a, west, EAVE), valley, q(MID, tip, RIDGE)], d(-1, 0)),
              ([q(b, tip, EAVE), q(b, west, EAVE), valley, q(MID, tip, RIDGE)], d(1, 0)),
              ([q(-wide, west, EAVE), q(a, west, EAVE), valley, crest], d(0, 1)),
              ([q(wide, west, EAVE), q(b, west, EAVE), valley, crest], d(0, 1)),
              ([q(-wide, west, EAVE), q(-wide, east, EAVE), end, crest], d(-1, 0)),
              ([q(wide, west, EAVE), q(wide, east, EAVE), end, crest], d(1, 0)),
              ([q(-wide, east, EAVE), q(wide, east, EAVE), end], d(0, -1))]
    for pts, n in planes:
        m.face(TIN, [(x, y + .05, z) for x, y, z in pts], (n[0] * .4, 1, n[2] * .4))
        if m.full:
            m.face(EDGE, [(x, y - .03, z) for x, y, z in pts], (-n[0] * .4, -1, -n[2] * .4))
    edge = [(a, west), (a, tip), (b, tip), (b, west), (wide, west), (wide, east), (-wide, east), (-wide, west), (a, west)]
    for u, v in zip(edge, edge[1:]):
        if u[1] != tip or v[1] != tip:
            m.panel(TIN, p(*u), p(*v), EAVE - .06, EAVE + .05)
    for s in (a, b):                                        # the bare edges of the gable
        m.beam(TIN, q(s, tip, EAVE), q(MID, tip, RIDGE), .06, .14)


def thirteen(m, ring, foot, floor, eave, top, grade):
    base = wall_to(ring, (-1, -.18))
    p = lambda s, o: base.at(s, o)
    bare_roof(m, ring, eave, 'roof_seam__969ea1')
    for name in list(m.groups):                             # the box of the generator gives way to a front with recesses
        m.groups[name] = [t for t in m.groups[name] if not all(
            abs((q[0] - base.c[0]) * base.d[0] + (q[2] - base.c[1]) * base.d[1]) < 8.8
            and -31.5 < (q[0] - base.c[0]) * base.n[0] + (q[2] - base.c[1]) * base.n[1] < 1 for q, _, _ in t)]
        if not m.groups[name]:
            del m.groups[name]
    del m.solids[-len(ring):]
    line = [(-HALF, BACK), (LEFT, BACK), (LEFT, FRONT), (RIGHT, FRONT), (RIGHT, BACK), (HALF, BACK), (HALF, REAR), (-HALF, REAR)]
    walls = [Frame(p(*a), p(*b)) for a, b in zip(line, line[1:] + line[:1])]
    for f in walls:
        m.solid(f.a, f.b, .25, lower(grade, f), EAVE)
    recess_n, side_n, west, side_s, recess_s, long_s, east, long_n = walls
    face(m, recess_n, grade, [framed(m, recess_n, -.02, S + 1.07, 1.08, 2.17)])
    face(m, side_n, grade, [framed(m, side_n, -.35, S + 1.07, 1.05, 2.17)])
    face(m, side_s, grade, [framed(m, side_s, .35, S + 1.07, 1.05, 2.17)])
    face(m, recess_s, grade, [framed(m, recess_s, -.1, S + 1.07, 1.02, 2.17)])
    front(m, west, grade)
    south(m, long_s, grade)
    face(m, east, grade, [])
    face(m, long_n, grade, [framed(m, long_n, s, S + 1.2, 1.0, 2.1) for s in (-9.5, -4.8, 0, 4.8, 9.6)])
    for f, right in ((recess_n, 0), (side_n, 1), (side_s, 0), (recess_s, 1), (long_n, 1)):
        quoins(m, f, right, .5, .3)
    if m.full:
        course(m, WHITE, [p(*q) for q in [*line, line[0]]], *((a + BAND, b + BAND, o) for a, b, o in STEPS))
    else:
        course(m, WHITE, [p(*q) for q in [*line, line[0]]], (BAND, BAND + .28, .1), (BAND + .6, BAND + 1.2, .4))
    drain(m, side_s, -side_s.length / 2 + .16, grade(*side_s.at(-1.9, .3)), 1.55)
    drain(m, side_n, side_n.length / 2 - .16, grade(*side_n.at(1.9, .3)), -1.55)
    drain(m, long_n, long_n.length / 2 - .12, grade(*long_n.at(long_n.length / 2, .3)))
    roof(m, p)
    pots(m, p, base.d)
    north_gate(m, p, grade)
    plot_wall(m, p(RIGHT, FRONT), grade)
