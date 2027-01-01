"""The former assembly of the nobility on Ohiienka street 49, OpenStreetMap way 108765774. State of May 2017.

Photographs a-ohi-49/00 (August 2016, square to the front), 02 (May 2017) and 01 (August 2014) were fitted together with a
camera each on the mapped 22.7 m of the front (00 and 02 within a pixel or two). Two storeys. The front looks west: two
pavilions 3.95 and 4.1 m wide, between them the wall steps back 0.7 m. Upstairs red-brown plaster, ten flat white pilasters,
six windows and a balcony door under flat arches, a white cornice that breaks forward over every pilaster, eaves at 9.1 m; a
white band under the first two windows only. Downstairs pink plaster cut in courses, white consoles over shuttered doors and
windows, a string at the sills, a stone plinth, tiled steps; red metal tiles over the left doors, dark ones over the right
doors and round the southern corner. In 2017 (02) the right pavilion downstairs is boarded dark; in 2016 (00) it was still
pink. Balcony 2.9 m wide on three curled brackets, cast railing. Hipped slate roof, ridge at 11.3 m, three chimneys, a steel
pipe and two wrapped flues.
Yard side (01, 02): weathered ochre plaster, two blind windows with brows, a new window, two old ones, one of them in bare
bricks; cream courses, four shutters, a brown door below, a yellow gas pipe, a zinc downpipe at the back. Left of
the house brick posts under green tiles, an iron gate of two leaves, a wicket and a piece of pink wall;
it stops at the mapped neighbour.
Left out: signs, posters, price boards, the banner on the balcony, a camera, a number plate; the beds and the lamps of the
pavement stand on the mapped footway.
guess: the southern and the eastern side, the stoop of the yard door, the back slope of the roof.
Outlines © OpenStreetMap contributors, ODbL.
"""
from ohiienka_49_front import A, B, CORNICE, G, WIDTH, front
from ohiienka_49_kit import CREAM, IRON, SLATE, STRING, TIN, WHITE, ZINC, Wall, run, sweep
from ohiienka_49_side import north, plain
from ohiienka_49_yard import fence
from old_roofs import Roof
from sight_kit import UP, Sight, lathe, walls

WAY = 108765774
Y, DEEP, EAVES, REACH, PITCH = 81.45, 14.99, 9.09, .44, .297  # the pavement, the depth of the house, the roof
BRICKS, FOIL = 'brick_old__7a6a5e', 'metal_painted__c9c6c0'


def cornices(m, f):
    """The string between the storeys, the cornice and the edge of the roof, all round the house."""
    plan = [(0, -DEEP), (0, 0), (A, 0), (A, -G), (B, -G), (B, 0), (WIDTH, 0), (WIDTH, -DEEP)]
    string = [(0, 4.1), (.05, 4.13), (.05, 4.25), (.12, 4.32), (.12, 4.4), (0, 4.46)]
    sweep(m, f, plan, string if m.full else [string[0], *string[4:]], [CREAM, *[STRING] * 5, CREAM, CREAM])
    sweep(m, f, plan, CORNICE if m.full else [CORNICE[0], (.08, 8.5), (.08, 8.78), CORNICE[-1]],
          [CREAM, *[WHITE] * 5, CREAM, CREAM])
    sweep(m, f, plan, [(.36, 9.0), (REACH, 9.0), (REACH, EAVES)], [TIN] * 8)
    run(m, f, ZINC, A + REACH, B - REACH, [(REACH - .02, 9.04), (.5, 9.02), (.56, 9.07), (.56, 9.17), (.53, 9.17), (.53, 9.11),
                                           (.42, 9.11)], -G)


def roofs(m, f):
    """A hipped roof over the house; the pavilions have flatter tin ones that run under it."""
    whole = Roof([f.at(0, -G), f.at(WIDTH, -G), f.at(WIDTH, -DEEP), f.at(0, -DEEP)],
                 [(0, REACH * PITCH), (30, (30 + REACH) * PITCH)], REACH)
    low = .14
    small = [Roof([f.at(a, 0), f.at(b, 0), f.at(b, -4), f.at(a, -4)], [(0, REACH * low), (30, (30 + REACH) * low)], REACH)
             for a, b in ((0, A), (B, WIDTH))]
    for mat, roof in ((SLATE, whole), *((TIN, q) for q in small)):
        for _, face in roof.faces():
            m.face(mat, [(x, Y + EAVES + y, z) for x, y, z in face], UP)
    if m.full:
        half = (DEEP - G) / 2
        ridge = EAVES + (half + REACH) * PITCH + .02
        hips = [((half, -G - half), (-REACH, REACH - G)), ((half, -G - half), (-REACH, -DEEP - REACH)),
                ((WIDTH - half, -G - half), (WIDTH + REACH, REACH - G)), ((WIDTH - half, -G - half),
                                                                          (WIDTH + REACH, -DEEP - REACH))]
        m.beam(SLATE, f.p(half, ridge, -G - half), f.p(WIDTH - half, ridge, -G - half), .22, .07)
        for (s0, o0), (s1, o1) in hips:
            m.beam(SLATE, f.p(s0, ridge, o0), f.p(s1, EAVES + .02, o1), .2, .06)


def chimneys(m, f):
    for s, o, wide, deep, top in ((2.9, -6.8, .5, .5, 11.25), (7.5, -8.0, .85, .95, 11.85), (14.2, -8.0, .85, .95, 11.8)):
        f.block(m, BRICKS, s - wide / 2, s + wide / 2, 9.6, top, o - deep / 2, o + deep / 2)
        if m.full:
            f.block(m, BRICKS, s - wide / 2 - .06, s + wide / 2 + .06, top - .22, top - .1, o - deep / 2 - .06,
                    o + deep / 2 + .06)
    for mat, s, o, r, top in ((ZINC, 14.64, -6.45, .08, 12.24), (FOIL, 21.37, -2.43, .15, 12.3), (FOIL, 21.05, -4.34, .16, 11.2)):
        rows = [(r, 0), (r, top - 9.4), (r * 1.5, top - 9.38), (r * 1.5, top - 9.3), (.02, top - 9.24)]
        lathe(m, mat, f.at(s, o), Y + 9.4, rows, 8)
    for s, o, top in ((5.1, -6.65, 12.6), (14.2, -8.3, 13.3)) if m.full else ():
        m.beam(IRON, f.p(s, 10.4, o), f.p(s, top, o), .035)
        for k in range(4):
            m.beam(IRON, f.p(s - .3 + .05 * k, top - .15 * k, o), f.p(s + .3 - .05 * k, top - .15 * k, o), .02)


def build(m, grade):
    ring = walls(WAY)
    corner = lambda x, z: min(ring, key=lambda p: abs(p[0] - x) + abs(p[1] - z))
    foot = min(grade(*p) for p in ring) - 1.0 - Y
    f = Wall(corner(924, -369), corner(924, -347), Y, foot)
    front(m, f)
    side = [Wall(f.at(a, b), f.at(c, e), Y, foot) for a, b, c, e in
            ((0, -DEEP, 0, 0), (WIDTH, 0, WIDTH, -DEEP), (WIDTH, -DEEP, 0, -DEEP))]
    north(m, side[0])
    plain(m, side[1], (2.6, 5.4, 8.2, 11.0, 13.4))
    plain(m, side[2], (2.2, 5.2, 8.2, 11.3, 14.4, 17.4, 20.4), door=11.3)
    cornices(m, f)
    roofs(m, f)
    chimneys(m, f)
    fence(m, f)
    for w in side:
        w.solid(m, 0, w.length, 9)
    for a, b, o in ((0, A, 0), (A, B, -G), (B, WIDTH, 0)):
        m.solid(f.at(a, o - .3), f.at(b, o - .3), .3, Y + foot, Y + 9)


SIGHTS = {'ohiienka-49': Sight('Будинок дворянського зібрання на вулиці Огієнка, 49', WAY, build, replaces=(WAY,), reach=40)}
