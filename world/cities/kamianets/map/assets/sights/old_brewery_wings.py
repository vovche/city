"""Low buildings behind the old brewery: the wing towards the river, its lean-to and the shed."""
from old_brewery_parts import BASE, BOARDS, FELT, SHEETS, WALL_LOW, Wall, gable_roof
from sight_kit import UP, Frame


def rear_wings(m, grade, shed, wing):
    """The low wing towards the river, its lean-to, and the shed behind the tall house."""
    f, a, b, c, d, e = wing
    far = (-195.44, -462.32)                               # where the eaves of the wing meet its end wall
    rows = [(5 + 4.6 * k, 1.0, 1.1, 1.3, 0, 'cross') for k in range(6)]
    gable_roof(m, grade, [f, a, b, far], 3.7, 4.0, FELT,
               {0: rows, 1: [(4.4, .2, 1.8, 2.1, 0, BOARDS)], 2: rows[:4]}, bury=3.2, low=2.4)
    lean_to(m, grade, [far, c, d, e])
    gable_roof(m, grade, shed, 2.4, 4.6, SHEETS,
               {0: [(s, .6, 1.1, 1.2, 0, 'cross') for s in (4, 8.5, 12)], 2: [(6, -1.0, 2.2, 2.7, 0, BOARDS)]})


def lean_to(m, grade, ring):
    """A shed under one slope between the wing and the south-western corner of the outline."""
    heights = [2.1, 1.3, 1.3, 2.1]
    for (p, hp), (q, hq) in zip(zip(ring, heights), zip(ring[1:], heights[1:])):
        w = Wall(p, q, grade)
        low = min(hp, hq)
        w.panel(m, WALL_LOW, 0, w.length, w.foot, low, [(w.half, -1.0, 1.1, 2.1, 0, BOARDS)] if hp == hq else ())
        if hp != hq:
            w.shape(m, WALL_LOW, [(0, low), (w.length, low), (0, hp) if hp > hq else (w.length, hq)], 0)
        w.solid(m, low)
    top = [(x, h + BASE + .12, z) for (x, z), h in zip(ring, heights)]
    m.face(FELT, top, UP)
    for a, b in zip(top, top[1:]):
        low = [(p[0], p[1] - .12, p[2]) for p in (b, a)]
        m.face(FELT, [a, b, *low], Frame((a[0], a[2]), (b[0], b[2])).out)
