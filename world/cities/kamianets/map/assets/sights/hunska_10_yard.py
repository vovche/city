"""The strip between Hunska street 10 and the pavement: paving along the wall, a lawn in a kerb, plants."""
from hunska_10_parts import RED
from sight_kit import UP, keep_clear, leaves, shade, sprout

LAWN, KERB = 'green_lawn', shade(RED, 1.1)
PAVING = 'floor_stone_plinth__8d7f78'
ENDS, NEAR, FAR = (4.9, 16.5), .95, 3.7                     # the lawn: its ends along the front, metres from the wall


def yard(m, f, grade):
    low = lambda s, o: grade(*f.at(s, o)) - f.y
    s0, s1 = ENDS
    n = 8 if m.full else 3
    edge = [s0 + (s1 - s0) * k / n for k in range(n + 1)]
    for a, b in zip(edge, edge[1:]):
        for o0, o1 in ((NEAR, (NEAR + FAR) / 2), ((NEAR + FAR) / 2, FAR)):
            sheet(m, f, low, LAWN, a, b, o0, o1, .09)
        kerb(m, f, low, (a, FAR), (b, FAR))
    for s in ENDS:
        kerb(m, f, low, (s, NEAR), (s, FAR))
    if not m.full:
        return
    walk = [-.3 + (f.length + .6) * k / 10 for k in range(11)]
    for a, b in zip(walk, walk[1:]):
        sheet(m, f, low, PAVING, a, b, .1, NEAR, .03)
    for a, b in ((-.3, 2.3), (2.3, s0 - .06)):
        sheet(m, f, low, PAVING, a, b, NEAR, 2.3, .03)
        sheet(m, f, low, PAVING, a, b, 2.3, FAR, .03)
    keep_clear(m, grade, [f.at(s, o) for s, o in ((-1.5, .1), (18.5, .1), (18.5, 5), (-1.5, 5))])
    for k, (s, o, r, h) in enumerate(((8.6, 1.5, .32, .42), (10.1, 1.35, .22, .26), (12.4, 2.6, .18, .22))):
        c = f.at(s, o)
        if k < 2:
            leaves(m, c, f.y + low(s, o) + .05, r, h)
        else:
            sprout(m, 'plain__6f8f3c', c, f.y + low(s, o) + .07, r, h)


def sheet(m, f, low, mat, a, b, o0, o1, over):
    m.face(mat, [f.p(s, low(s, o) + over, o) for s, o in ((a, o0), (b, o0), (b, o1), (a, o1))], UP)


def kerb(m, f, low, p, q):
    """A low kerb that follows the ground."""
    m.beam(KERB, f.p(p[0], low(*p) - .06, p[1]), f.p(q[0], low(*q) - .06, q[1]), .12, .44)
