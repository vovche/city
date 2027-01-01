"""Round Shevchenka 41 (a-shev-41/00): the orange gate with its pier and the old wall, the asphalt drive with a patch
of cobbles, the terrace over the street with its concrete wall."""
from shevchenka_17_kit import floor
from shevchenka_41_parts import CONCRETE, FOOT, GATE, IRON, LEDGE, LOW, WHITE, YELLOW, shade
from shevchenka_41_porch import BAY, OUT, RECESS
from sight_kit import UP, flight, keep_clear

TOP, INNER, NEAR, FAR = -1.2, 3.55, 8.4, 8.66               # the lawn, its edges, the wall towards the street
START, END = 5.4, 59.6
DOOR = BAY + sum(RECESS) / 2
STAIR = DOOR - 1.2, DOOR + 1.2
PAVING, KERB, OLD = 'floor_stone_plinth__8b8a86', 'stone_plinth__97948d', 'plaster_old__a8997f'
ASPHALT, COBBLES = 'floor_stone_plinth__6e6c69', 'cobble_field__8d887d'
# the drive: metres out of the front, its left and its right edge (un-projected from the photograph)
DRIVE = ((.13, -4.95, -.95), (.9, -4.9, 3.6), (2.9, -4.6, 3.6), (4.9, -4.0, 3.3), (6.9, -3.4, 3.0), (8.7, -3.5, 3.1),
         (10.3, -4.1, 3.6))


def gate(m, f, ground):
    """Two unequal leaves of sheet steel, the pier at the house under a stepped white cornice, the old wall in the
    north."""
    f.block(m, YELLOW, -.86, .34, LEDGE, 1.86, -.6, .1)
    f.block(m, FOOT, -.88, .34, LOW, LEDGE, -.62, .12)
    for y0, y1, out in ((1.86, 1.95, .06), (1.95, 2.05, .1), (2.05, 2.22, .2), (2.22, 2.42, .12), (2.42, 2.58, .04)):
        f.block(m, WHITE, -.86 - out, .34 + (out if y1 < 2.3 else 0), y0, y1, -.6 - out, .1 + out)
    y = min(ground(-5, 0), ground(-1, 0)) - .06
    for a, b in ((-4.98, -2.3), (-2.25, -.94)):
        f.block(m, GATE, a, b, y + .1, 1.8, -.04, 0)
        if m.full:
            for u, v, p, q in ((a - .01, a + .07, y + .09, 1.81), (b - .07, b + .01, y + .09, 1.81),
                               (a, b, y + .085, y + .17),
                               (a, b, 1.73, 1.815), (a, b, .4, .46)):
                f.block(m, shade(GATE, .82), u, v, p, q, -.08, .025)
    for s in (-5.06, -.92):
        f.block(m, IRON, s - .05, s + .05, y - .6, 1.86, -.1, .02)
    f.block(m, OLD, -17.4, -5.12, y - 1.5, 1.7, -.38, .02)
    f.block(m, shade(OLD, .85), -17.45, -5.1, 1.7, 1.8, -.44, .08)
    f.solid(m, -17.4, .3, y - 1, 1.8, -.2, .2)


def strips(m, f, mat, rows, high, parts):
    """A sheet over the terrain between the rows (o, s0, s1); `high(s, o)` its height over the zero."""
    p = lambda row, q: f.p(row[1] + (row[2] - row[1]) * q, high(row[1] + (row[2] - row[1]) * q, row[0]), row[0])
    for a, b in zip(rows, rows[1:]):
        for k in range(parts):
            u, v = k / parts, (k + 1) / parts
            m.face(mat, [p(a, u), p(a, v), p(b, v)], UP)
            m.face(mat, [p(a, u), p(b, v), p(b, u)], UP)


def between(row0, row1, o):
    t = (o - row0[0]) / (row1[0] - row0[0])
    return (o, *(row0[k] + (row1[k] - row0[k]) * t for k in (1, 2)))


def drive(m, f, ground):
    """Asphalt from the street to the gate and the foot of the portico, rough cobbles at its lower edge, worn kerb
    stones along the grass in the north."""
    rows = []
    for a, b in zip(DRIVE, DRIVE[1:]):
        rows += [a, between(a, b, (a[0] + b[0]) / 2)]
    strips(m, f, ASPHALT, [*rows, DRIVE[-1]], lambda s, o: ground(s, o) + .03, 6)
    if not m.full:
        return
    over = lambda s, o: ground(s, o) + .055
    strips(m, f, COBBLES, [(7.6, -.7, 2.0), (8.2, -1.2, 2.3), (8.8, -1.3, 1.9), (9.4, -.9, 1.7)], over, 4)
    for a, b in zip(DRIVE[2:], DRIVE[3:]):
        for q in range(3):
            c, d = (between(a, b, a[0] + (b[0] - a[0]) * (q + k) / 3) for k in (.02, .96))
            tops = [f.y + ground(e[1] - .08, e[0]) + .09 - .03 * (q % 2) for e in (c, d)]
            m.beam(KERB, (*f.at(c[1] - .08, c[0])[:1], tops[0] - .08, f.at(c[1] - .08, c[0])[1]),
                   (*f.at(d[1] - .08, d[0])[:1], tops[1] - .08, f.at(d[1] - .08, d[0])[1]), .16)


def terrace(m, f, grade, ground):
    """A lawn over the street behind a dark concrete wall, paving along the house, a gap with stairs opposite the door
    (guess: gap and southern end)."""
    a, b = STAIR
    for s0, s1 in ((START, a), (b, END)):
        for k in range(3):
            u, v = (s0 + (s1 - s0) * q / 3 for q in (k, k + 1))
            m.lid('green_lawn', [f.at(u, INNER), f.at(v, INNER), f.at(v, NEAR), f.at(u, NEAR)], f.y + TOP)
        f.block(m, CONCRETE, s0, s1, LOW, TOP + .06, NEAR, FAR)
        f.block(m, KERB, s0, s1, LOW, TOP + .04, INNER - .12, INNER)
        end = f.at((s0 + s1) / 2, 6)
        m.deck(2.4, (*f.at(s0, 6), f.y + TOP), (*end, f.y + TOP), (*f.at(s1, 6), f.y + TOP))
        m.solid(f.at(s0, 8.53), f.at(s1, 8.53), .13, f.y + LOW, f.y + TOP + .02)
    ends = (START - .2, START, 2.9), (END, END + .2, INNER - .12), (a, a + .2, INNER), (b - .2, b, INNER)
    for s0, s1, o0 in ends:
        f.block(m, CONCRETE, s0, s1, LOW, TOP + .062, o0, FAR + .002)
        m.solid(f.at((s0 + s1) / 2, o0), f.at((s0 + s1) / 2, FAR), .1, f.y + LOW, f.y + TOP + .02)
    f.block(m, 'stone_plinth__8b8a86', a + .2, b - .2, LOW, TOP, INNER - .12, 6.6)
    half = (b - a) / 2 - .2
    low = ground(DOOR, FAR + .4) + .02
    flight(m, KERB, f.at(DOOR, 6.6), f.at(DOOR, FAR + .4), half, f.y + TOP, f.y + low, .15, grade)
    m.deck(half, (*f.at(DOOR, 2.6), f.y + TOP), (*f.at(DOOR, 6.6), f.y + TOP))
    walk(m, f, grade, ground)


def walk(m, f, grade, ground):
    """The paving along the house: level with the lawn, a ramp to the drive in the north, two steps in the south."""
    edge = INNER - .12
    for s0, s1, o0 in ((START, 9.05, .5), (9.05, 16.12, .2), (16.12, BAY, .02), (BAY, 30, OUT - .05), (30, END, .8)):
        m.lid(PAVING, [f.at(s0, o0), f.at(s1, o0), f.at(s1, edge), f.at(s0, edge)], f.y + TOP + .015)
    m.deck(1.45, *((*f.at(s, 2.1), f.y + TOP + .015) for s in (START, 20, 40, END)))
    slope = lambda s, o: max(ground(s, o) + .035, TOP + .015) if s > START - .1 else ground(s, o) + .035
    rows = [(o, 3.55, START) for o in (.5, 1.3, 2.1, 2.9)]
    strips(m, f, PAVING, rows, slope, 1)
    m.deck(1.0, (*f.at(3.6, 1.8), f.y + ground(3.6, 1.8) + .04), (*f.at(START, 1.8), f.y + TOP + .015))
    f.block(m, KERB, END - .15, END, LOW, TOP - .02, .8, edge)
    flight(m, KERB, f.at(END, 2.2), f.at(END + .9, 2.2), 1.2, f.y + TOP, f.y + ground(END + .9, 2.2) + .02, .15, grade)


def yard(m, f, grade):
    ground = lambda s, o: grade(*f.at(s, o)) - f.y
    gate(m, f, ground)
    drive(m, f, ground)
    terrace(m, f, grade, ground)
    keep_clear(m, grade, [f.at(-6, .4), f.at(-6, 11), f.at(15.5, 11), f.at(15.5, .4)])
    keep_clear(m, grade, [f.at(-6, -.5), f.at(-6, -8), f.at(-.3, -8), f.at(-.3, -.5)])
