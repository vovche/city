"""The projection of Nihynske shose 79: stairwell with the door, a tall window, three small ones and the year 1929."""
from block_letters import write
from nihynske_79_parts import (BASE, CONCRETE, FASCIA, GAS, PROJ, RIDGE, TIN, TRIM, WALL, WIRE, ZINC, Wall,
                               glaze, hood, pipe, slope, sweep)
from sight_kit import UP, lathe
from skoro_kit import Win

STONE = 'limestone_slab__a39b8c'


def projection(m, main, grade):
    """The stairwell: door, tall window, three small ones, the year; its own cornice a step above the eaves."""
    s0, s1, out = PROJ
    f = Wall(main.at(s0, out), main.at(s1, out), BASE)
    w, foot, top = f.length, grade(*main.at(s0, out)) - .9 - BASE, 8.1
    door = Win(1.92, -.47, 1.1, 2.08, back='metal_painted__6b2f33')
    tall = Win(1.9, 2.98, 1.3, 1.95, .14)
    small = [Win(s, 5.84, .5, .84, .08, panes=n) for s, n in ((1.13, 1), (1.93, 2), (2.73, 1))]
    f.sheet(m, WALL, 0, w, foot, 2.9, [door], deep=.14)
    f.sheet(m, WALL, .8, 3.1, 2.9, top - .1, [tall, *small], o=-.1, deep=.26)
    for a, b in ((0, .8), (3.1, w)):
        f.sheet(m, WALL, a, b, 2.9, top - .1)
    for s, k in ((.8, 1), (3.1, -1)):
        m.face(WALL, [f.p(s, 2.9), f.p(s, top - .1), f.p(s, top - .1, -.1), f.p(s, 2.9, -.1)],
               (f.d[0] * k, 0, f.d[1] * k))
    m.face(WALL, [f.p(.8, 2.9), f.p(3.1, 2.9), f.p(3.1, 2.9, -.1), f.p(.8, 2.9, -.1)], UP)
    for win in (tall, *small):
        glaze(m, f, win, 'pvc' if win is tall else 'dark', -.1, .26)
        hood(m, f, win, TRIM, .33 if win is tall else .36, .12 if win is tall else .07, -.045)
    line = [main.at(s0, -.5), main.at(s0, out), main.at(s1, out), main.at(s1, -.5)]
    for a, b in zip(line[::2], line[1::2]):
        side = Wall(a, b, BASE)
        side.sheet(m, WALL, 0, side.length, foot, top - .1)
        m.solid(side.at(.2, -.3), side.at(side.length - .1, -.3), .3, BASE + foot, BASE + top)
    m.solid(f.at(0, -.3), f.at(w, -.3), .3, BASE + foot, BASE + top)
    up = [(o, y + BASE) for o, y in (
        (0, 7.58), (.1, 7.62), (.13, 7.74), (.3, 7.86), (.42, 7.94), (.46, 8.0), (0, 8.01))]
    sweep(m, TRIM, line, up if m.full else up[::2])
    edge = [(o, y + BASE) for o, y in ((0, 7.97), (.53, 7.98), (.53, 8.12), (0, 8.13))]
    sweep(m, FASCIA, line, edge if m.full else edge[:3])
    if m.full:
        details(m, f, line, door, grade)
    else:
        door.back = 'wood_planks__6b2f33'                        # the far tiles leave out all metal
        f.glaze(m, door)
    roof_over(m, main)


def details(m, f, line, door, grade):
    """What is small on the projection: caps, the ledge under the three windows, the year, door, gas pipe."""
    w = f.length
    cap = [(o, y + BASE) for o, y in ((0, 7.1), (.05, 7.14), (.05, 7.21), (.09, 7.25), (.09, 7.3), (0, 7.32))]
    sweep(m, TRIM, [*line[:2], f.at(.8)], cap)
    sweep(m, TRIM, [f.at(3.1), *line[2:]], cap)
    f.slab(m, TRIM, .8, 3.1, 7.1, 7.2, -.05, -.1)
    f.slab(m, TRIM, .8, 3.1, 5.56, 5.72, -.04, -.1)
    f.slab(m, TRIM, .8, 3.1, 5.72, 5.8, .0, -.1)
    f.slab(m, TIN, .78, 3.12, 5.8, 5.83, .05, -.1)
    write(m, f, 'plaster_worn__d0cbc1', '1929', 1.57, 7.31, .115, .2, .165, -.065, .034, .032)
    foot = [(.1, BASE - 1.3), (.09, BASE - .03), (.07, BASE), (0, BASE + .02)]          # bare blocks of stone
    sweep(m, STONE, [*line[:2], f.at(1.36)], foot)
    sweep(m, STONE, [f.at(2.48), *line[2:]], foot)
    rim = 'metal_painted__8d4b4c'
    f.slab(m, rim, door.s - .55, door.s - .47, door.h, 1.61, .09, -.13)
    f.slab(m, rim, door.s + .47, door.s + .55, door.h, 1.61, .09, -.13)
    f.slab(m, rim, door.s - .47, door.s + .47, 1.5, 1.61, .09, -.13)
    f.quad(m, 'metal_painted__57262b', door.s - .02, door.s + .01, door.h, 1.5, -.125)
    f.slab(m, WIRE, door.s + .08, door.s + .11, .45, .62, -.08, -.13)
    f.block(m, CONCRETE, 1.1, 3.2, BASE - 1.2, BASE - .52, .08, 1.15)
    m.beam(WIRE, f.p(1.85, 1.95, 0), f.p(1.85, 1.9, .3), .05)
    lathe(m, WIRE, f.at(1.85, .3), BASE + 1.8, [(.11, 0), (.08, .07), (.02, .12)], 8)
    for a, b in ((line[0], line[1]), (line[2], line[3])):
        side = Wall(a, b, BASE)
        pipe(m, side, GAS, [(.5, 2.39, .1), (side.length, 2.39, .1)], .045)
    pipe(m, f, GAS, [(0, 2.39, .1), (w, 2.39, .1)], .045)
    pipe(m, f, GAS, [(.72, 2.39, .12), (.72, grade(*f.at(.72, .2)) - BASE, .12)], .06)
    f.slab(m, CONCRETE, .55, .8, .35, .42, .16)


def roof_over(m, main):
    """guess: a small hipped roof that runs back into the big one."""
    s0, s1, out = PROJ[0] - .58, PROJ[1] + .58, PROJ[2] + .58
    half, y, back = (s1 - s0) / 2, BASE + 8.14, -3.4
    a = Wall(main.at(s0, out), main.at(s1, out), BASE)
    slope(m, a, y, lambda s: min(s, 2 * half - s))
    left, right = Wall(main.at(s0, back), main.at(s0, out), BASE), Wall(main.at(s1, out), main.at(s1, back), BASE)
    slope(m, left, y, lambda s: min(half, left.length - s))
    slope(m, right, y, lambda s: min(half, s))
    top = (main.at(s0 + half, out - half), y + half * .364)
    ends = [(main.at(s0, out), y), (main.at(s1, out), y), (main.at(s0 + half, back), top[1])]
    for (x, z), h in ends if m.full else ():
        m.beam(RIDGE, (x, h + .05, z), (top[0][0], top[1] + .05, top[0][1]), .22, .08)
    line = [main.at(s0, -.5), main.at(s0, out), main.at(s1, out), main.at(s1, -.5)]
    if m.full:
        sweep(m, ZINC, line, [(-.06, y - .1), (.04, y - .12), (.07, y - .02)])
