"""The yard of Dovha street 15: wall and pier by the street, the rusty gate, the roofless walls in the east, ladder and weeds,
and the wing 15a beside number 17.

The map has neither the wing nor the walls in the east. The wing stands in a-dov-17/00 (2007), 01 (2009, new cornice of bricks)
and at the left edge of 03 (2016, roofed): its front is 14.3 m long in the line of number 17. The walls in the east close the view
of a-dov-15/03: two framed windows and a wing with one opening.
"""
from dovha_15_parts import (BEAM, BRICK, CONCRETE, IRON, PALE, PLASTER, RUST, SLAB, TRIM, bars, blot, crest, frame, scar, slabs,
                            thick_wall)
from dovha_17_parts import IVY, RUBBLE, RUBBLE_PALE, SLATE, Wall, chance, ivy, opening, shade, sheet
from sight_kit import DOWN, UP, bush, leaves, sprout

GREENISH = 'plaster_worn__a5a588'
WING = 14.3
LIGHTS = (2.4, 5.4, 8.4, 11.4)                              # middles of the windows of 15a from the north


def street_wall(m, f, grade):
    """South of the house: a plastered wall under slabs, a pier with a sunk panel, a stepped plinth under both, the gate."""
    end = f.length
    f.block(m, GREENISH, end + .02, end + 2.47, -1.2, 2.6, -.45, -.02)
    scar(m, f, CONCRETE, end + 1.2, 1.2, 1.7, .9, .0)
    slabs(m, f, end + .02, end + 2.35, 2.6, 2, 31, .1, .07)
    a, b = end + 2.47, end + 3.4
    f.block(m, GREENISH, a, b, -1.2, 2.88, -.64, .1)
    for top, out in ((.6, .1), (.7, .05)):
        f.block(m, shade(GREENISH, .9), a - .02, b + out, -1.3, top, -.64 - out, .1 + out)
        f.block(m, shade(GREENISH, .9), end + .04, a - .01, -1.3, top, -.4, out)
    f.block(m, shade(GREENISH, .85), a - .08, b + .08, 2.88, 3.0, -.72, .18)
    f.block(m, SLAB, a - .04, b + .04, 3.0, 3.06, -.68, .14)
    if m.full:
        for c, d, e, g in ((a + .02, a + .18, .7, 2.8), (b - .18, b - .02, .7, 2.8), (a + .18, b - .18, .7, .9),
                           (a + .18, b - .18, 2.68, 2.8)):
            f.block(m, shade(GREENISH, 1.08), c, d, e, g, .06, .13)
        scar(m, f, CONCRETE, a + .47, 1.5, .3, 1.1, .105)
    f.solid(m, end, b, -1.2, 3.0, -.35, .42)
    gate(m, Wall(f.at(0, -.4), f.at(end, -.4), f.y), b + .06, grade)


def gate(m, f, s0, grade):
    """Two leaves of rusty sheets on bars. guess: the southern one is ajar, so one can enter the yard."""
    low = min(grade(*f.at(s0 + k, 0)) for k in range(5)) - f.y + .08
    leaf(m, f, s0, s0 + 1.95, low, 4)
    m.solid(f.at(s0), f.at(s0 + 1.95), .06, f.y - .5, f.y + 2.2)
    end = s0 + 4.0
    turn = Wall(f.at(end - 1.72, -.92), f.at(end), f.y)
    leaf(m, turn, 0, turn.length, low, 9)
    m.solid(turn.at(0), turn.at(turn.length), .06, f.y - .5, f.y + 2.2)
    f.block(m, IRON, s0 - .06, s0, low - .5, 2.35, -.06, .04)
    f.block(m, IRON, end, end + .1, low - .5, 2.3, -.06, .06)


def leaf(m, f, s0, s1, low, key, high=1.72):
    n = 3
    for k in range(n):
        a, b = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n
        for q in range(2):
            y0, y1 = low + high * q / 2, low + high * (q + 1) / 2
            tone, bulge = shade(RUST, .72 + .5 * chance(k, q, key)), .01 + .008 * chance(k, q, key, 1)
            f.block(m, tone, a, b - .008, y0, y1 - .008, -.015, bulge)
        if m.full:
            f.block(m, 'metal_painted__6d655c', b - .045, b, low - .03, low + high + .04, -.05, .05)
            for q in range(2):
                y = low + high * (.25 + .5 * q)
                patch(m, f, (a + b) / 2, y, key + k + q)


def patch(m, f, s, y, key):
    """Lighter rust on a sheet."""
    w, h = .08 + .12 * chance(key, 1), .1 + .18 * chance(key, 2)
    f.shape(m, shade(RUST, 1.22), blot(s + .1 * (chance(key, 3) - .5), y + .2 * (chance(key, 4) - .5), w, h, 13), .038)


def eastern_walls(m, f):
    """In line with the southern wall and square to it, both without a roof."""
    a, b, low = f.length + .02, f.length + 5.9, -4.2
    gaps = ((20.0, 20.85, 1.35, 3.55), (22.2, 23.05, 1.35, 3.55))
    thick_wall(m, f, RUBBLE_PALE, a, b, low, 4.75, gaps, RUBBLE_PALE, ends=(False, True))
    crest(m, f, a, b, 4.75, 12)
    for c, d, e, g in gaps:
        frame(m, f, c, d, e, g, True)
    for s, y, w, h in ((19.4, 2.6, .9, 2.2), (21.5, 1.0, 1.3, .9), (23.9, 3.0, .8, 2.0)):
        scar(m, f, PALE, s, y, w, h)
    f.solid(m, a, b, low, 5, -.35, .35)
    g = Wall(f.at(b - .7, .01), f.at(b - .7, 6.4), f.y)      # seen from the yard its left end touches the wall
    hole = (2.7, 3.75, 1.2, 3.6)
    thick_wall(m, g, RUBBLE_PALE, 0, g.length, low, 4.55, [hole], RUBBLE_PALE, ends=(False, True))
    crest(m, g, 0, g.length, 4.55, 15)
    if m.full:
        for k in range(9):                                    # stones on edge over the opening
            g.block(m, shade(RUBBLE_PALE, .8 + .3 * chance(k, 6)), 2.6 + .14 * k, 2.72 + .14 * k, 3.6, 3.95, -.1, .03)
    g.solid(m, 0, g.length, low, 5, -.35, .35)


def wing(m, a, b, grade):
    """15a: rubble between painted quoins, tall empty windows with bars, a cornice of new bricks, a low roof of slates.
    guess: 6.5 m deep, its yard side and its roof behind the eaves."""
    f = Wall(a, b, 43.86)
    end, low, deep = f.length, -1.5, 6.5
    boxes = [(c - .6, c + .6, 3.8, 5.8) for c in LIGHTS]
    f.panel(m, RUBBLE, 0, end, low, 6.95, [opening(f, *q, back='plain__221f1c', deep=.55) for q in boxes],
            shade(TRIM, .75))
    f.block(m, shade(RUBBLE, .86), -.03, end, low, 2.95, -.05, .07)
    f.block(m, CONCRETE, -.03, end, 2.95, 3.5, -.05, .05)
    for q in boxes:
        bars(m, f, *q, -.3)
        f.block(m, BRICK, q[0] - .16, q[0], 3.8, 5.8, -.002, .02)
        f.block(m, BRICK, q[1], q[1] + .16, 3.8, 5.8, -.002, .02)
        f.block(m, BRICK, q[0] - .2, q[1] + .2, 5.8, 6.05, -.002, .025)
        f.block(m, SLAB, q[0] - .15, q[1] + .15, 3.68, 3.796, -.002, .11)
    for c, d in ((-.05, .85), (end - .85, end)):
        f.block(m, shade(GREENISH, .78), c + .02, d - .02, 3.5, 6.42, -.002, .05)
        for k in range(9):
            w = .12 if k % 2 else 0
            y = 3.52 + .322 * k
            f.block(m, shade(GREENISH, 1.08), c + (w if c > 0 else 0), d - (0 if c > 0 else w), y, y + .3, -.05, .09)
    f.moulding(m, BRICK, [(0, 6.42), (.07, 6.43), (.07, 6.55), (.15, 6.56), (.15, 6.7), (.26, 6.72), (.26, 6.86), (.36, 6.88),
                          (.36, 7.0), (0, 7.02)], 0, end)
    north, back = Wall(f.at(0, -deep), a, f.y), Wall(b, a, f.y)
    rear = Wall(f.at(end, -deep), f.at(0, -deep), f.y)
    north.panel(m, RUBBLE, 0, deep, low, 6.95, [opening(north, 2.4, 3.5, 1.7, 4.1, back='wood_planks__5a4a3c', deep=.3)], TRIM)
    rear.panel(m, RUBBLE_PALE, 0, end, low - 1, 6.95, [opening(rear, c - .55, c + .55, 3.4, 5.4, back='plain__221f1c', deep=.5)
                                                       for c in LIGHTS], TRIM)
    m.panel(RUBBLE, f.at(end), f.at(end, -deep), f.y + low, f.y + 6.95)
    scar(m, north, PLASTER, 4.6, 4.6, 2.0, 2.4)
    y, top, e = 7.04, 8.5, .45
    for o0, o1 in ((e, -deep / 2), (-deep - e, -deep / 2)):
        sheet(m, SLATE, [f.p(-e, y, o0), f.p(end - .02, y, o0), f.p(end - .02, top, o1), f.p(-e, top, o1)], .06)
    for s, sign in ((.0, -1), (end - .03, 1)):
        m.face(shade(PLASTER, .9), [f.p(s, 6.95, 0), f.p(s, 6.95, -deep), f.p(s, top - .22, -deep / 2)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    if m.full:
        for k in range(round((end + e) / .33)):
            s = -e + .16 + .33 * k
            for o0 in (e, -deep - e):
                m.beam(shade(SLATE, .92 + .14 * chance(k, 5)), f.p(s, y + .012, o0), f.p(s, top + .012, -deep / 2), .09, .045)
        m.beam(shade(SLATE, .8), f.p(-e, top + .03, -deep / 2), f.p(end - .02, top + .03, -deep / 2), .2, .1)
    for g in (f, north, rear):
        g.solid(m, 0, g.length, low, 7)
    return f, north


def return_wall(m, a, b, grade):
    """guess: from the post of the gate back to the corner of 15a, rusty sheets on posts as the gate."""
    f = Wall(a, b, 45.2)
    low = min(grade(*a), grade(*b)) - f.y - .1
    for k in range(2):
        half = f.length / 2
        leaf(m, f, half * k, half * (k + 1), low, 21 + k, 1.9)
    m.solid(a, b, .06, f.y + low, f.y + 2.2)


def weeds(m, f, grade):
    """The ladder, the creeper on the columns, bushes, loose stones."""
    if not m.full:
        ivy(m, f, 9.6, 13.0, 1.0, 5.4, .12, 500, 3, .2)
        return
    ivy(m, f, 9.4, 13.4, .3, 5.5, .08, 1500, 3, .16)
    ivy(m, f, 9.9, 13.2, 4.4, 6.0, .3, 420, 4, .18)
    ivy(m, f, 7.3, 8.3, 1.9, 4.7, .0, 260, 5, .18)
    ivy(m, f, 4.4, 5.3, .4, 3.9, .0, 90, 6)
    x, z = f.at(13.5, 1.5)
    foot = grade(x, z) - f.y
    for s in (13.3, 13.72):
        m.beam(BEAM, f.p(s + .1, foot, 1.5), f.p(s - .5, 5.3, .16), .07, .05)
    for k in range(1, 15):
        t = k / 15
        y, o, s = foot + (5.3 - foot) * t, 1.5 - 1.34 * t, .1 - .6 * t
        m.beam(BEAM, f.p(13.3 + s, y, o), f.p(13.72 + s, y, o), .045)
    for s, o, h in ((2.2, 1.6, 1.4), (5.6, 1.5, 1.5), (17.2, 1.6, 1.7), (20.5, 1.7, 1.6), (22.6, 2.2, 2.2), (23.0, 4.8, 1.8)):
        bush(m, f.at(s, o), h)
    for k in range(46):
        s, o = .6 + 22 * chance(k, 1), .3 + 1.7 * chance(k, 2)
        if 7.0 < s < 9.6:
            continue
        x, z = f.at(s, o)
        if k % 3:
            sprout(m, IVY[k % 3] if k % 4 else 'plain__8a7a48', (x, z), grade(x, z) - .03, .3, .5 + .5 * chance(k, 3), 6, k)
        elif k % 2:
            r = .22 + .2 * chance(k, 4)
            leaves(m, (x, z), grade(x, z) - .05, r, r * 1.6, 'plain__6b7a3a')
        else:
            m.box(shade(SLAB, .9 + .2 * chance(k, 5)), (x, z), f.f.d if k % 4 else f.f.n, .16 + .2 * chance(k, 6), .14,
                  grade(x, z) - .2, grade(x, z) + .1 + .14 * chance(k, 7))
    trough(m, f, grade)


def trough(m, f, grade):
    """A steel mortar trough lying in the yard (03)."""
    c, mat = (15.6, 3.6), 'metal_painted__a39a88'
    x, z = f.at(*c)
    y = grade(x, z) - f.y
    low = [(c[0] + u, c[1] + v) for u, v in ((-.75, .4), (.75, .4), (.75, -.4), (-.75, -.4))]
    top = [(c[0] + u, c[1] + v) for u, v in ((-1.1, .6), (1.1, .6), (1.1, -.6), (-1.1, -.6))]
    for k in range(4):
        q = (k + 1) % 4
        mid = ((low[k][0] + low[q][0]) / 2 - c[0], (low[k][1] + low[q][1]) / 2 - c[1])
        n = (f.f.d[0] * mid[0] + f.f.n[0] * mid[1], f.f.d[1] * mid[0] + f.f.n[1] * mid[1])
        ring = [f.p(low[k][0], y - .1, low[k][1]), f.p(low[q][0], y - .1, low[q][1]), f.p(top[q][0], y + .5, top[q][1]),
                f.p(top[k][0], y + .5, top[k][1])]
        m.face(mat, ring, (n[0], -.3, n[1]))
        m.face(shade(mat, .7), [(p[0] - n[0] * .03, p[1] + .005, p[2] - n[1] * .03) for p in ring], (-n[0], .3, -n[1]))
    m.lid(shade(mat, .6), [f.at(*p) for p in low], f.y + y + .06, UP)
