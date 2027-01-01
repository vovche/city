"""The consistory, Armenian Market 4: four bays, four under the attic, four; blank ends; a sheet roof on the true outline.

Photographs: st 5, 24, 36, 37, 44, 45, 46, 67, 69, 92, 94, 115, 116, 132, 134 (2012 to 2024). The picture in the third
window over the door is a plain blue board, the notice in the niche under it a pale one; the shop, its signs and the
flag are left out. A guess: the sides towards the yard, the roof over the rear wing.
"""
from cleopatra_roof import meet
from court_front import ashlar, pipe
from front_kit import course
from old_roofs import Roof
from pink_parts import Arch, band, framed, shifted, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, PALE, Frame, crucifix, wall_to

CREAM, YELLOW, GROOVE, TRIM = 'plaster_worn__e2d8b8', 'plaster_worn__e6c67c', 'plaster_worn__c3a25c', 'plaster_worn__ece8dc'
EDGE, FOOT, SASH, DARK = 'plaster_worn__d8d0b6', 'stone_rubble__6e6a66', 'wood_planks__5a4c3e', 'wood_planks__3a2a22'
SHEET, ZINC, BRICK = 'roof_tin__a3a7a7', 'metal_painted__767c80', 'brick_old__8a7466'
LEFT, RIGHT, OUT = -5.5, 9.8, .1                        # the middle part and how far it stands out
BAYS = ((-17.7, -14.1, -10.7, -7.4), (-2.3, .9, 3.9, 6.9), (11.8, 14.2, 16.7, 19.0))


def part(m, f, l, r, bays, floor, eave, middle=False):
    """One of the three parts between the downpipes."""
    belt, low, high = floor + 3.0, [], []
    for k, s in enumerate(bays):
        door = middle and k == 3
        niche = middle and k == 2
        low.append(Arch(s, floor - .15 if door else floor + .3, 1.5 if door else 1.1, 2.5 if door else 1.95, .22,
                        DARK if door else 'plaster_worn__d9d3c4' if niche else GLASS, .12 if niche else .3))
        high.append(Arch(s, floor + 4.65, 1.15, 2.4, .57, 'metal_painted__7fa3b4' if niche else GLASS, .14 if niche else .25))
    wall(m, f, GROOVE if m.full else YELLOW, l, r, floor - .2, belt, low, 'wood_planks__d8d4c8')
    ashlar(m, f, YELLOW, l, r, floor + .22, belt, [Arch(h.s, h.y, h.w + .3, h.h + .15, 0) for h in low], .46, 0)
    f.wall(m, YELLOW, l, r, floor - .15, floor + .2, .035)
    f.wall(m, TRIM, l, r, belt, belt + .75, .03)
    wall(m, f, CREAM, l, r, belt + .75, eave, high, SASH)
    for h in low:
        door = h.w > 1.3
        band(m, f, h, 0, .22, h.y, .09)
        if m.full:
            band(m, f, h, .16, .32, h.y + h.h - .3, .15)
            f.shape(m, TRIM, [(h.s - .11, h.y + h.h + .28), (h.s + .11, h.y + h.h + .28), (h.s + .16, belt - .02),
                              (h.s - .16, belt - .02)], .14, .16)
            for u in () if door else (-1, 1):           # the courses fan out over the window
                f.shape(m, GROOVE, [(h.s + u * .75, h.y + h.h + .12), (h.s + u * .8, h.y + h.h + .1),
                                    (h.s + u * 1.08, belt - .02), (h.s + u * 1.02, belt - .02)], .068)
        if not door:
            f.block(m, ZINC, h.s - .8, h.s + .8, h.y - .1, h.y - .02, -.05, .16)
        if h.back == GLASS and m.full:
            lattice(m, f, h)
    for h in high:
        band(m, f, h, 0, .22, h.y, .08)
        if middle:                                      # panelled aprons under the attic
            for u in (-1, 1) if m.full else ():
                f.block(m, CREAM, h.s + u * .68 - .13, h.s + u * .68 + .13, belt + .75, h.y - .16, -.03, .07)
            framed(m, f, h.s - .45, h.s + .45, belt + 1.0, h.y - .24, .07, .06)
    if middle:
        door, niche, picture = low[3], low[2], high[2]
        f.block(m, 'wood_planks__8a5a34', niche.s - .5, niche.s + .5, niche.y + .05, niche.y + 1.85, -.12, -.06)
        f.block(m, 'plaster_worn__e2ded2', niche.s - .36, niche.s + .36, niche.y + .2, niche.y + 1.6, -.07, -.03)
        f.shape(m, CREAM, [(picture.s - .56, picture.y + 1.72), (picture.s + .56, picture.y + 1.72),
                           (picture.s + .5, picture.y + 2.05), (picture.s + .25, picture.y + 2.33),
                           (picture.s - .25, picture.y + 2.33), (picture.s - .5, picture.y + 2.05)], -.1)
        for u in (-1, 1) if m.full else ():             # panels of the double door
            c = door.s + u * .37
            f.block(m, 'wood_planks__4c382c', c - .27, c + .27, door.y + .2, door.y + 1.9, -.32, -.25)


def lattice(m, f, h):
    """The crossed bars behind the panes of the ground floor."""
    a, b, y0, y1 = h.s - h.w / 2, h.s + h.w / 2, h.y + .05, h.y + h.h - .12
    n, step = 4, h.w / 4
    rows = round((y1 - y0) / step)
    for k in range(-rows, n):                           # lines at 45 degrees, clipped to the opening
        lo, hi = max(0, k), min(n, k + rows)
        if hi - lo > .5:
            for flip in (0, 1):
                p, q = [(b - s * step if flip else a + s * step, y0 + (s - k) * step) for s in (lo, hi)]
                m.beam('metal_painted__9a9c98', f.p(*p, -.26), f.p(*q, -.26), .018)


def attic(m, f, eave):
    """The attic behind the gutter: a long sunk panel between two posts; the right one is higher."""
    l, r, y = LEFT + .15, RIGHT - .1, eave + .02
    f.block(m, EDGE, l, r, y - .1, y + .42, -.55, .16)
    f.block(m, CREAM, l + .2, r - .2, y + .42, y + 1.2, -.5, .02)
    f.block(m, EDGE, l + .1, r - .8, y + 1.2, y + 1.36, -.55, .12)
    f.block(m, EDGE, l, r - .8, y + 1.36, y + 1.56, -.6, .26)
    for a, b, top in ((l, l + .8, y + 1.2), (r - .95, r, y + 1.56)):
        f.block(m, EDGE, a, b, y + .42, top, -.55, .2)
        framed(m, shifted(f, .2), a + .2, b - .2, y + .6, y + 1.08, .06, .05)
    f.block(m, EDGE, r - 1.05, r + .1, y + 1.56, y + 1.82, -.65, .32)
    c = f.at(1.2, -.8)
    crucifix(m, IRON, c, y + .3, f.d, 3.0, [(2.46, .51)], .08)
    m.beam(IRON, (c[0] - f.d[0] * .26, y + 2.3, c[1] - f.d[1] * .26), (c[0] + f.d[0] * .26, y + 2.05, c[1] + f.d[1] * .26), .06)


def slopes(m, old, mat, plans, eave, over=.56):
    """Hipped roofs over convex plans [(corners, rise per metre)] in place of the sheet `old` of the rules, which cover
    an outline with rectangles: their corners left oblique walls and hung loose beside them."""
    m.groups.pop(old, None)
    for plan, rise in plans:
        r = Roof(plan, [(0, 0), (1, rise)], over)
        for i, face in r.faces():
            out = r.sides[i][4]
            m.face(mat, [(x, eave + y + .05 + over * rise * .8, z) for x, y, z in face], (out[0] * .4, 1, out[1] * .4))
        edge = r.outline()
        for p, q in zip(edge, edge[1:] + edge[:1]):
            m.panel(ZINC, p, q, eave - .1, eave + .05)


def roof(m, ring, front, west, eave):
    """A wing along the square, a deeper one behind its west half, a low one over the step of the yard wall."""
    at = [tuple(p) for p in ring]
    find = lambda x, z: min(at, key=lambda p: abs(p[0] - x) + abs(p[1] - z))
    b, c, d, e, g, h = (find(*p) for p in ((-219, 347), (-205, 354), (-206, 356), (-196, 361), (-192, 352), (-181, 357)))
    rear, side, back = Frame(b, c), Frame(g, e), Frame(find(-188, 354), h)
    x = meet(rear, side, 0, 0)
    inner = [(x[0] - side.d[0] * 4, x[1] - side.d[1] * 4), (c[0] + rear.d[1] * 4, c[1] - rear.d[0] * 4)]
    slopes(m, 'roof_tin__878b8c', SHEET, [([front.b, b, x, meet(side, front, 0, 0)], .33),
                                          ([front.a, front.b, meet(west, back, 0, 0), h], .33), ([d, e, *inner], .2)], eave)
    for s, o, tall, half in ((-6.9, -3.6, 2.2, .3), (13.2, -5.6, 2.9, .3), (16.6, -7.6, 2.4, .55), (18.2, -5.4, 2.0, .32)):
        front.block(m, BRICK, s - half, s + half, eave + .5, eave + tall, o - .3, o + .3)
        front.block(m, PALE, s - half - .08, s + half + .08, eave + tall, eave + tall + .12, o - .38, o + .38)


def standing_cross(m, f, s, o, grade):
    """The wooden cross on a low red foot before the wall."""
    ground, wood = grade(*f.at(s, o)), 'wood_planks__4a3026'
    f.block(m, 'brick_red__7a3a30', s - .35, s + .35, ground - .3, ground + .3, o - .3, o + .3)
    f.block(m, wood, s - .08, s + .08, ground + .3, ground + 3.6, o - .08, o + .08)
    for y, half in ((ground + 3.1, .4), (ground + 2.6, .85)):
        f.block(m, wood, s - half, s + half, y, y + .14, o - .07, o + .07)
    m.beam(wood, f.p(s - .42, ground + 1.75, o), f.p(s + .42, ground + 1.4, o), .13)
    m.round_solid(f.at(s, o), .3, ground - .3, ground + 3.6)


def consistory(m, ring, foot, floor, eave, top, grade):
    f, west, east = wall_to(ring, (.45, -1)), wall_to(ring, (-1, -.3)), wall_to(ring, (.86, .51))
    for x in (f, west, east):
        clear_wall(m, x, floor, eave)
    half, front, belt = f.length / 2, shifted(f, OUT), floor + 3.0
    roof(m, ring, f, west, eave)
    part(m, f, -half, LEFT, BAYS[0], floor, eave)
    part(m, front, LEFT, RIGHT, BAYS[1], floor, eave, True)
    part(m, f, RIGHT, half, BAYS[2], floor, eave)
    for s in (LEFT, RIGHT):                              # the sides of the middle part
        m.panel(CREAM, *((f.at(s), front.at(s)) if s < 0 else (front.at(s), f.at(s))), foot, eave)
    for x, upper in ((west, 'plaster_worn__dcd8cc'), (east, 'plaster_worn__dccfa6')):
        x.wall(m, YELLOW, -x.length / 2, x.length / 2, floor - .2, belt)
        x.wall(m, upper, -x.length / 2, x.length / 2, belt, eave)
    line = [east.a, f.a, f.at(LEFT), front.at(LEFT), front.at(RIGHT), f.at(RIGHT), f.b, west.b]
    course(m, FOOT, line, (foot - .05, floor - .15, .1))
    course(m, TRIM, line, (belt + .1, belt + .34, .07), (belt + .34, belt + .6, .13), (belt + .6, belt + .76, .24))
    course(m, EDGE, line, (belt + 1.48, belt + 1.62, .12))
    course(m, EDGE, line, (eave - 1.5, eave - 1.38, .09))
    course(m, EDGE, line, (eave - .85, eave - .7, .12), (eave - .7, eave - .38, .2), (eave - .38, eave - .02, .4))
    for k in range(100) if m.full else ():               # small dentils under the cornice of the middle part
        s = LEFT + .1 + (RIGHT - LEFT - .2) * (k + .5) / 100
        front.block(m, EDGE, s - .045, s + .045, eave - .95, eave - .86, 0, .08)
    attic(m, front, eave)
    for s in (-half + .25, LEFT - .15, RIGHT + .15, half - .25):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, ZINC, reach=.52)
    ground = grade(*front.at(6.9, .6))
    for k in range(max(1, round((floor - .15 - ground) / .16))):
        front.block(m, PALE, 5.9, 7.9, ground - .5, floor - .17 - .16 * k, .02, .5 + .3 * k)
    standing_cross(m, f, -.7, 1.5, grade)
