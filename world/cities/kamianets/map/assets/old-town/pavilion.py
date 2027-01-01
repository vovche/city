"""The long one-storey stone house on the corner of Zarvanska and Troitska Square, beside the church wall.

tri_013, tri_015, tri_027, tri_030, tri_035, tri_056: the north gable and the street front as they stood before
the roof fell in (tri_041). Heights come from a person by the corner, stations from the perspective of tri_030.
Guess: the doors of the street front past the sixth bay, the whole yard side, the opening of the south gable.
"""
from front_kit import course, downpipe, patch, sash, steps
from monastery import chimney, strip
from rows_troitska import frames
from town_kit import GLASS, IRON, PALE, WHITE, Frame, Hole

RUBBLE, RENDER, GREY = 'stone_rubble__9a8a72', 'plaster_worn__8d6e55', 'plaster_worn__aca595'
STONE, BEIGE = 'stone_plinth__8f8270', 'plaster_worn__d2c4a8'
WORN = 'plaster_worn__a3896d'            # what is left of the render on the stone
OCHRE, ROSE, SAND = 'plaster_worn__b8965e', 'plaster_worn__bd8f8a', 'plaster_worn__c4b194'
ROOF, UMBER = 'roof_slate__77736c', 'wood_planks__4b3a30'
# Pilasters, metres from the north corner.
STRIPS = (.35, 7.7, 12.8, 17.6, 22.6, 27.6, 32.6, 37.6, 42.6, 47.7, 53.5)
DOORS = (7, 9)


def bay(m, f, a, b, k, base, head):
    """One field between two pilasters: a pair of narrow windows, a door or the boarded first bay."""
    mat, c, half = OCHRE if k == 0 else ROSE if k < 3 else SAND, (a + b) / 2, (b - a) / 2
    holes = []
    if k == 0:
        holes = [Hole(s, base + .62, 1.05, 2.2, back='wood_planks__7d6238', deep=.12) for s in (-1.5, .9)]
    elif k in DOORS:
        holes = [Hole(-.95, base, 1.15, 2.7, back='wood_planks__4a3226', deep=.3),
                 Hole(1.05, base + .85, .8, 2.1, back=GLASS, deep=.24)]
    else:
        holes = [Hole(s, base + .85, .8, 2.1, back=GLASS, deep=.24) for s in (-.8, .8)]
    m.panel(mat, f.at(a), f.at(b), base, head, holes)
    for h in holes:
        s = c + h.s
        if h.back == GLASS:
            sash(m, f, s, h.y, h.w, h.h, h.deep, UMBER, rows=(.34,))
            f.block(m, STONE, s - .5, s + .5, h.y - .1, h.y - .02, -.03, .1)
        elif m.full and k == 0:
            for u in range(5):
                f.block(m, 'wood_planks__8c7044', s - .5 + .2 * u, s - .33 + .2 * u, h.y + .03, h.y + h.h - .03, -.13, -.07)
    if m.full and k:
        f.block(m, BEIGE, c - half + .25, c + half - .25, head - .42, head - .32, -.02, .05)


def street_front(m, f, foot, base, crown, grade):
    """Ten bays under a dentil cornice; the pavement climbs along the wall and hides its rubble foot."""
    at = lambda s: f.length / 2 - s
    f.wall(m, RUBBLE, -f.length / 2, f.length / 2, foot, base)
    lines, head = [f.length, *(s for s in STRIPS[-2:0:-1]), 0], crown - .95
    for k, (b, a) in enumerate(zip(lines[::-1], lines[-2::-1])):
        bay(m, f, at(a), at(b), k, base, head)
    f.wall(m, BEIGE, -f.length / 2, f.length / 2, head, crown - .2)
    f.block(m, STONE, -f.length / 2 + .03, f.length / 2, base - .06, base + .04, -.03, .07)
    for s in STRIPS:
        f.block(m, WHITE, at(s) - .25, at(s) + .25, base + .04, head - .12, -.03, .1)
        f.block(m, WHITE, at(s) - .32, at(s) + .32, head - .12, head + .02, -.03, .15)
    for k in DOORS:
        s = at((STRIPS[k] + STRIPS[k + 1]) / 2) - .95
        steps(m, f, s, .75, base, foot, grade(*f.at(s, .6)))
        f.block(m, IRON, s - 1, s + 1, base + 2.95, base + 3.01, -.02, .95)
        for u in (-.9, .9) if m.full else ():
            m.beam(IRON, f.p(s + u, base + 2.97, .9), f.p(s + u, base + 2.6, .02), .035)
    for k in range(int(f.length / .42)) if m.full else ():
        s = -f.length / 2 + .25 + .42 * k
        f.block(m, BEIGE, s, s + .2, crown - .62, crown - .46, .02, .16)
    for s, y, half, rise in ((3.9, .22, .8, .12), (15.2, .25, 1.1, .16), (30.1, .3, 1.3, .2), (40.1, .3, 1.5, .2)):
        patch(m, f, GREY, at(s), base + y + .1, half, rise)


def gable(m, f, line, foot, crown, rise, mat, field):
    """End wall: a heavy string course, the triangle set back above it, raking coping between two piers."""
    h, ledge = f.length / 2, crown + .06
    for a, b in zip(line, line[1:]):
        m.panel(mat, a, b, foot, crown)
    course(m, STONE, line, (crown - .42, crown - .24, .13), (crown - .24, crown - .08, .24), (crown - .08, ledge, .34))
    m.lid(STONE, [*line, f.at(h, -1), f.at(-h, -1)], ledge)
    f.shape(m, field, [(-h + .3, ledge - .1), (h - .3, ledge - .1), (0, crown + rise)], -.12)
    for u in (-1, 1):
        m.beam(BEIGE, f.p(u * (h - .1), crown + .12, -.2), f.p(0, crown + rise + .1, -.2), .72, .3)
        m.beam(STONE, f.p(u * (h - .05), crown + .31, -.18), f.p(0, crown + rise + .31, -.18), .92, .09)
        f.block(m, RENDER, u * (h - .28) - .34, u * (h - .28) + .34, ledge - .05, crown + 1.12, -.72, .02)
        f.block(m, STONE, u * (h - .28) - .42, u * (h - .28) + .42, crown + 1.12, crown + 1.28, -.8, .1)


def yard_side(m, f, foot, base, crown, grade):
    """The yard climbs to the eave: plain render and four small windows where the wall is tall enough."""
    y = crown - 2.25
    holes = [s for s in (-23, -17.5, -11, -5) if y > grade(*f.at(s, .4)) + .4]
    f.wall(m, GREY, -f.length / 2, f.length / 2, foot, crown - .2,
           holes=[Hole(s, y, .9, 1.25, back=GLASS, deep=.25) for s in holes])
    for s in holes:
        sash(m, f, s, y, .9, 1.25, .25, UMBER)
        f.block(m, STONE, s - .55, s + .55, y - .1, y - .02, -.03, .08)
    for s, high, half, rise in ((-20, 2.2, 1.8, .5), (-8, 1.2, 1.4, .5), (6, 1, 2.4, .4)):
        patch(m, f, SAND, s, crown - high, half, rise)


def roof(m, east, west, crown, rise):
    """Two slopes over the straight outline, a gutter along both eaves."""
    ridge = [tuple((p + q) / 2 for p, q in zip(east.at(s), west.at(-s * west.length / east.length)))
             for s in (-east.length / 2 + .3, east.length / 2 - .3)]
    for f, (a, b) in ((east, ridge), (west, ridge[::-1])):
        h, over = f.length / 2 - .3, .47
        drop = rise / 6.6 * over
        m.face(ROOF, [f.p(-h, crown - drop, over), f.p(h, crown - drop, over), (b[0], crown + rise, b[1]),
                      (a[0], crown + rise, a[1])], (f.n[0], 2, f.n[1]))
        m.beam(IRON, f.p(-h, crown - drop - .04, over), f.p(h, crown - drop - .04, over), .11)
    m.beam(ROOF, (ridge[0][0], crown + rise, ridge[0][1]), (ridge[1][0], crown + rise, ridge[1][1]), .3, .1)


def pavilion(m, ring, foot, floor, eave, top, grade):
    """The outline has a bend in the middle of its north end; the gable stands on the straight line behind it."""
    strip(m)
    south, east, bend, north, west = frames(ring)
    base, rise = eave - 4.7, 3.5
    street_front(m, east, foot, base, eave, grade)
    yard_side(m, west, foot, base, eave, grade)
    front = Frame(ring[2], ring[4])
    gable(m, front, ring[2:5], foot, eave, rise, RUBBLE, RENDER)
    gable(m, south, ring[:2], foot, eave, rise, GREY, GREY)
    south.wall(m, GLASS, -.45, .45, eave + .75, eave + 1.75, -.06)
    south.block(m, PALE, -.6, .6, eave + .63, eave + .75, -.14, 0)
    for k in range(4 if m.full else 0):          # white stones are left of the plaster on the corner
        end, low = -bend.length / 2, base + .1 + .8 * k
        bend.block(m, WHITE, end - .03, end + (.5, .32)[k % 2], low, low + .65, -.2, .04)
    for s, y, half, rise_, mat in ((2.6, 1.35, 1.7, .5, WORN), (-2.2, 1.15, 1.9, .35, WORN), (3.9, 3.2, .7, 1.1, WORN),
                                   (-.4, 2.6, 1.5, .6, SAND)):
        patch(m, north, mat, s, eave - y, half, rise_, .025)
    for f in (east, west):
        eaves = [f.at(-f.length / 2 + .02), f.at(f.length / 2 - .02)]
        rows = ((eave - .95, eave - .84, .08), (eave - .5, eave - .39, .2), (eave - .39, eave - .28, .4))
        course(m, BEIGE, eaves, *rows)
        downpipe(m, f, f.length / 2 - 27.5, grade(*f.at(f.length / 2 - 27.5, .4)), eave)
    roof(m, east, west, eave + .02, rise)
    chimney(m, west, -12, 5.4, eave + rise - .7, 1.5, .8, 'brick_old__8f7a62')
