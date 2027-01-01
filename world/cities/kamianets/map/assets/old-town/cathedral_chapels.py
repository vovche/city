"""Side chapels of the cathedral: lancets in deep white reveals, piers with pedestals, the Gothic porch, the vestry.

The south side follows the photographs taken from the garden and from the path. Nothing shows the
north wall, its three windows are a guess; so are the exact breaks of the porch in plan.
"""
from math import atan2

from town_kit import GLASS, IRON, UP, Hole, ring
from cathedral_parts import (FIGURE, ROOF, STONE, STONE_DARK, STONE_PALE, WHITE, YELLOW, Frame, ashlar, ball, curve, disc,
                             globe, ledge, moulding, rib, tube)

DOOR, FRAME = 'wood_planks__6b3a26', 'metal_painted__3a2320'
SOOT, SOOT_PALE = 'plaster_smooth__7d7264', 'plaster_smooth__a69a86'
NICHE = 'plaster_smooth__93887a'
PIPE = 'metal_painted__5a3a34'


def lancets(m, f, low, top, windows, mat=YELLOW, depth=.62):
    """A wall with pointed windows (s, sill, width, height); the white reveal narrows to dark panes."""
    outer = [Hole(s, sill, w, h, w * .66, back='open' if m.full else WHITE, deep=.03, pointed=True) for s, sill, w, h in windows]
    f.wall(m, mat, -f.length / 2, f.length / 2, low, top, holes=outer)
    for hole in outer:
        w = hole.w * .58
        inner = Hole(hole.s, hole.y + .3, w, hole.h - .85, w * .7, pointed=True)
        loops = [[(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y)] + h.top(steps=6 if m.full else 2) for h in (hole, inner)]
        if not m.full:
            f.shape(m, GLASS, loops[1], .08)
            continue
        middle = (hole.s, hole.y + hole.h / 2)
        for i in range(len(loops[0])):
            j = (i + 1) % len(loops[0])
            (a, b), (p, q) = ((loop[i], loop[j]) for loop in loops)
            side = (middle[0] - (a[0] + b[0]) / 2, middle[1] - (a[1] + b[1]) / 2)
            m.face(WHITE, [f.p(*a), f.p(*b), f.p(*q, -depth), f.p(*p, -depth)],
                   (f.d[0] * side[0] + f.out[0], side[1], f.d[1] * side[0] + f.out[2]))
        f.shape(m, GLASS, loops[1], -depth)
        for a, b in zip(loops[1], loops[1][1:] + loops[1][:1]):
            rib(m, FRAME, f, a, b, -depth + .04, .08, .1)
        f.block(m, FRAME, hole.s - .03, hole.s + .03, inner.y, inner.y + inner.h - .05, -depth, -depth + .07)
        for k in range(1, int(inner.h / .95)):
            wide = w / 2 if k * .95 < inner.h - inner.arch else w * .3
            f.block(m, FRAME, hole.s - wide, hole.s + wide, inner.y + k * .95 - .025, inner.y + k * .95 + .025, -depth,
                    -depth + .06)
        f.block(m, STONE, hole.s - hole.w / 2 - .12, hole.s + hole.w / 2 + .12, hole.y - .14, hole.y, -.1, .12)


def pier(m, f, s, low, top, half=.62, out=.85, mat=YELLOW, bishop=False):
    """A buttress with its own cornice and a hollow-sided pedestal over the eaves."""
    if mat == YELLOW:
        f.block(m, mat, s - half, s + half, low, top, -.3, out)
    else:
        faces = (Frame(f.at(s - half, out), f.at(s + half, out)), Frame(f.at(s + half, out), f.at(s + half, 0)),
                 Frame(f.at(s - half, 0), f.at(s - half, out)))
        for k, face in enumerate(faces):
            ashlar(m, face, -face.length / 2, face.length / 2, low, top, 0, (STONE, STONE_PALE, 'plaster_smooth__b9a985'), .5,
                   .7, k)
    plan = [f.at(s + u, o) for u, o in ((-half, -.3), (-half, out), (half, out), (half, -.3))]
    moulding(m, STONE_DARK, plan, top - .35, ledge(.3, .62), True)
    f.block(m, ROOF, s - half - .24, s + half + .24, top + .2, top + .36, -.45, out + .24)
    c = f.at(s, out / 2 - .1)
    rows = [(.72, .28), (.72, .46), (.5, .62), (.42, .95), (.5, 1.15), (.62, 1.24), (.62, 1.36), (.02, 1.44)]
    turn = atan2(f.d[1], f.d[0]) + .785
    ring(m, STONE, c, [(r, top + h) for r, h in (rows if m.full else rows[::3] + rows[-1:])], 4, turn=turn, smooth=False)
    if bishop:
        bust(m, c, top + 1.4, f.n)


def bust(m, c, y, look):
    """Bust of a bishop: only shoulders, head and mitre."""
    at = lambda s, h, o=0.0: (c[0] + look[1] * s + look[0] * o, y + h, c[1] - look[0] * s + look[1] * o)
    if not m.full:
        ball(m, FIGURE, at(0, .45), .3, 4)
        return
    tube(m, FIGURE, [(at(0, -.05), .16), (at(0, .15), .2), (at(0, .36), .3), (at(0, .52), .26), (at(0, .62), .11),
                     (at(0, .7), .11)], 12)
    tube(m, FIGURE, [(at(-.36, .3), .1), (at(0, .46), .22), (at(.36, .3), .1)], 8)
    globe(m, FIGURE, at(0, .82, .02), .17)
    globe(m, FIGURE, at(0, .72, .12), .1, 6)
    tube(m, FIGURE, [(at(0, .92), .17), (at(0, 1.08), .19), (at(0, 1.24), .02)], 8)


def leaves(m, f, y, w, h, o):
    """Oak leaves with boards laid as lozenges, iron straps between them."""
    for s in (-w / 4, w / 4):
        for k in range(3):
            c = y + .75 + 1.2 * k
            for size in (.58, .4, .2):
                p = [(s, c - size), (s + min(size, w / 4 - .1), c), (s, c + size), (s - min(size, w / 4 - .1), c)]
                for a, b in zip(p, p[1:] + p[:1]):
                    if max(a[1], b[1]) < y + h - .9 or size < .3:
                        rib(m, 'wood_planks__54301f', f, a, b, o + .02, .05, .07)
            ball(m, IRON, f.p(s, c, o), .09, 4)
    f.block(m, IRON, -.035, .035, y, y + h - .1, o - .02, o + .06)
    f.block(m, 'wood_planks__54301f', -w / 2 + .02, w / 2 - .02, y + h * .62, y + h * .62 + .09, o - .02, o + .08)


def cusps(m, f, y, half):
    """Hanging trefoil arches under the cornice of the porch."""
    n = max(3, round(2 * half / .5))
    step = 2 * half / n
    for k in range(n):
        s = -half + (k + .5) * step
        for a, b in (((-.5, -.42), (-.32, -.05)), ((-.32, -.05), (0, .12)), ((0, .12), (.32, -.05)), ((.32, -.05), (.5, -.42))):
            rib(m, SOOT_PALE, f, (s + a[0] * step, y + a[1]), (s + b[0] * step, y + b[1]), .05, .1, .08)
        f.block(m, SOOT_PALE, s + step / 2 - .06, s + step / 2 + .06, y - .56, y - .4, 0, .13)


def pierced(m, f, y, half, panels=3):
    """Parapet of the porch: a rail over panels of open tracery."""
    f.block(m, SOOT, -half, half, y, y + .14, -.13, .13)
    f.block(m, SOOT, -half, half, y + .74, y + .92, -.16, .16)
    step = 2 * half / panels
    for k in range(panels + 1):
        s = -half + k * step
        f.block(m, SOOT_PALE, max(-half, s - .11), min(half, s + .11), y + .12, y + .76, -.1, .1)
    for k in range(panels if m.full else 0):
        s = -half + (k + .5) * step
        w, h = step / 2 - .11, .3
        for u, v in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
            p = [(s + u * w, y + .44), (s + u * w * .45, y + .44 + v * h * .4), (s, y + .44 + v * h), (s + u * w * .3, y + .44)]
            for a, b in zip(p, p[1:]):
                m.beam(SOOT_PALE, f.p(*a), f.p(*b), .1, .07)


def cluster(m, c, look, y, top):
    """Three bound shafts on a moulded foot, a leafy capital and a gabled pinnacle above the parapet."""
    side = (-look[1], look[0])
    n = 8 if m.full else 4
    for s, o in (((-.13, 0), (.13, 0), (0, .12)) if m.full else ((0, 0),)):
        p = (c[0] + side[0] * s + look[0] * o, c[1] + side[1] * s + look[1] * o)
        ring(m, SOOT_PALE, p, [(.16, y + .3), (.12, y + .42), (.12, top - .55)], n)
    f = Frame((c[0] - side[0], c[1] - side[1]), (c[0] + side[0], c[1] + side[1]))
    if not m.full:
        f.block(m, SOOT_PALE, -.24, .24, top - .5, top + 1.42, -.22, .22)
        return
    ring(m, SOOT_PALE, c, [(.4, y - .6), (.4, y + .16), (.33, y + .22), (.33, y + .32), (.24, y + .4)], n)
    ring(m, SOOT_PALE, c, [(.24, top - .62), (.27, top - .55), (.23, top - .48), (.27, top - .2), (.4, top - .04),
                           (.4, top + .04), (.02, top + .06)], n)
    f.block(m, SOOT_PALE, -.24, .24, top + .4, top + 1.42, -.22, .22)
    ring(m, SOOT, c, [(.4, top + 1.42), (.36, top + 1.55), (.02, top + 2.35)], 4, turn=atan2(side[1], side[0]) + .785,
         smooth=False)
    if m.full:
        for face in (Frame(f.at(-1, .22), f.at(1, .22)), Frame(f.at(1, -.22), f.at(-1, -.22))):
            face.wall(m, NICHE, -.1, .1, top + .56, top + 1.24, .021)
            for u in (-.17, .17):
                face.block(m, SOOT_PALE, u - .07, u + .07, top + .42, top + 1.42, -.05, .06)
            face.block(m, SOOT_PALE, -.1, .1, top + 1.24, top + 1.42, -.05, .06)
            face.block(m, SOOT_PALE, -.1, .1, top + .42, top + .56, -.05, .06)
            for u in (-1, 1):
                rib(m, SOOT_PALE, face, (u * .3, top + 1.32), (0, top + 1.8), .07, .1, .1)


def porch(m, f, s, grade):
    """Two faces set at an angle: the oak door to the west, twin lancets to the east.

    Its last column stands clear in front of the yellow pier."""
    y = max(grade(*f.at(s + k, 1.6)) for k in (-3, 0, 3))
    points = [f.at(s - 3.1, .25), f.at(s + .1, 2.05), f.at(s + 3.45, 1.2)]
    low, top = y - 1.6, y + 5.55
    west, east = Frame(points[0], points[1]), Frame(points[1], points[2])
    sill = grade(*west.at(0, .3)) + .03
    door = Hole(0, sill, 2.7, 4.35, 1.75, back=DOOR, deep=.4, pointed=True)
    west.wall(m, SOOT, -west.length / 2, west.length / 2, low, top, holes=[door])
    twins = [Hole(k, y + 1.7, .52, 2.75, .7, back='glass__24413a', deep=.3, pointed=True) for k in (-1.08, -.46, .46, 1.08)]
    east.wall(m, SOOT, -east.length / 2, east.length / 2, low, top, holes=twins)
    for face in (west, east):
        m.solid(face.a, face.b, .3, low, top + 1.6)
    if m.full:
        rim = door.top(.02, 10)
        for grow, o, size in ((.04, .04, .14), (.2, .08, .12)):
            rim = [(door.s + door.w / 2 + grow, door.y)] + door.top(grow, 10) + [(door.s - door.w / 2 - grow, door.y)]
            for a, b in zip(rim, rim[1:]):
                rib(m, SOOT_PALE, west, a, b, o, size, size)
        leaves(m, west, door.y, door.w, door.h - .7, -.38)
        for k in range(9):
            t = -1 + k / 4
            ball(m, SOOT_PALE, west.p(t * .85, door.y + door.h + .42 - abs(t) ** 1.7 * .95, .1), .11, 5)
        west.block(m, SOOT_PALE, -.05, .05, door.y + door.h + .4, door.y + door.h + .95, .02, .12)
        west.block(m, SOOT_PALE, -.17, .17, door.y + door.h + .66, door.y + door.h + .76, .02, .12)
        for hole in twins:
            rim = [(hole.s + hole.w / 2, hole.y)] + hole.top() + [(hole.s - hole.w / 2, hole.y)]
            for a, b in zip(rim, rim[1:]):
                rib(m, SOOT_PALE, east, a, b, .03, .1, .08)
        for k in (-.77, .77):
            east.block(m, SOOT_PALE, k - .66, k + .66, y + 1.52, y + 1.7, -.1, .14)
        for face in (west, east):
            cusps(m, face, top - .5, face.length / 2 - .32)
    east.block(m, SOOT, -east.length / 2, east.length / 2, low, y + .55, -.1, .1)
    back = f.at(s + 3.45, .3)
    m.panel(SOOT, points[2], back, low, top)
    moulding(m, SOOT, [*points, back], top - .05, ledge(.32, .5))
    inner = [f.at(s + 3.45, -.2), f.at(s - 3.1, -.2)]
    m.lid(ROOF, points + inner, top + .42, UP)
    for face in (west, east):
        pierced(m, face, top + .43, face.length / 2 - .2)
    for p in points:
        cluster(m, p, f.n, y, top)


def vestry(m, f, g, grade, low, y):
    """Lean-to in the corner between the chapel (`f`) and the choir (`g`); an arched window to the garden."""
    a, out = g.at(-g.length / 2 + .05, 0), 3.6
    wide = 3.05
    p, q, r = g.at(-g.length / 2 + .05, out), g.at(-g.length / 2 + wide, out), g.at(-g.length / 2 + wide, 0)
    south, east = Frame(p, q), Frame(q, r)
    foot_y = max(grade(*p), grade(*q))
    eave = foot_y + 3.5
    window = Hole(-.3, foot_y + 1.2, 1, 1.8, .4, back=GLASS, deep=.42, trim=WHITE, sill=True)
    m.panel(YELLOW, p, q, low, eave, [window], edge=WHITE)
    east.wall(m, YELLOW, -out / 2, out / 2, low, eave)
    east.shape(m, YELLOW, [(-out / 2, eave), (out / 2, eave), (out / 2, eave + 1.55)], 0)
    m.solid(p, q, .3, low, eave)
    m.solid(q, r, .3, low, eave)
    moulding(m, WHITE, [p, q], eave - .3, ledge(.24, .36, 2))
    e0, e1 = south.at(-south.length / 2 - .02, .35), south.at(south.length / 2 + .3, .35)
    t0, t1 = a, (r[0] + g.d[0] * .3, r[1] + g.d[1] * .3)
    for lift, out_ in ((.08, UP), (.0, (0, -1, 0))):
        m.face(ROOF, [(e0[0], eave - .07 + lift, e0[1]), (e1[0], eave - .07 + lift, e1[1]), (t1[0], eave + 1.6 + lift, t1[1]),
                      (t0[0], eave + 1.6 + lift, t0[1])], out_)
    s = .1
    disc(m, f, WHITE, s, y + 9.6, .92, .02 if m.full else .05, 0, 16)
    disc(m, f, GLASS, s + .1, y + 9.6, .6, .05 if m.full else .09, 0, 16)
    if m.full:
        rim = curve(16, .92, s=s, y=y + 9.6)
        for u, v in zip(rim, rim[1:]):
            rib(m, WHITE, f, u, v, .03, .1, .1)
        for k in (-1, 0, 1):
            f.block(m, FRAME, s + .08 + k * .28, s + .11 + k * .28, y + 9.1, y + 10.1, .05, .08)


def pipe(m, f, s, o, y0, y1):
    """Rain pipe with a funnel under the eaves."""
    if m.full:
        tube(m, PIPE, [(f.p(s, y1, o + .4), .09), (f.p(s, y1 - .35, o + .12), .07), (f.p(s, y1 - .6, o), .065),
                       (f.p(s, y0, o), .065)], 6)
        f.block(m, PIPE, s - .14, s + .14, y1 - .04, y1 + .2, o + .26, o + .54)


