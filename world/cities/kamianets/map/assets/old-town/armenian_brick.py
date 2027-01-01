"""Virmenskyi Rynok 1 as it stood in 2016 (b_111): bare brick, empty openings under concrete lintels, a green fence.

A guess: the walls away from the square, where the fence ends.
"""
from town_kit import GLASS, wall_to

HOLLOW, CONCRETE, GREEN = 'plain__1c1816', 'stone_plinth__b5afa2', 'metal_painted__2a8a5c'
JOINERY = ('wood_planks__e2ddd0', 'metal_painted__7c7f80')


def unfinished(m, ring, foot, floor, eave, top, grade):
    glass = m.groups.get(GLASS, [])
    here = lambda t: all(min(p[0] for p in ring) - 1 < q[0] < max(p[0] for p in ring) + 1
                         and min(p[1] for p in ring) - 1 < q[2] < max(p[1] for p in ring) + 1 for q, _, _ in t)
    panes = [t for t in glass if here(t)]
    m.groups[GLASS] = [t for t in glass if not here(t)]
    m.groups[HOLLOW] = panes
    for name in JOINERY:
        m.groups[name] = [t for t in m.groups.get(name, []) if not here(t)]
    for name in (GLASS, *JOINERY):
        if not m.groups[name]:
            del m.groups[name]
    south = wall_to(ring, (-.32, .95))
    h = south.length / 2
    spots = {}
    for t in panes:                                         # a lintel over every opening of the front
        for (x, y, z), _, _ in t:
            u, v = x - south.c[0], z - south.c[1]
            if abs(u * south.n[0] + v * south.n[1]) < .5 and floor + 1 < y < eave - .1:
                spots.setdefault(round(y, 1), []).append(u * south.d[0] + v * south.d[1])
    for y, row in spots.items():
        row = sorted(row)
        lone = [s for k, s in enumerate(row) if not k or s - row[k - 1] > .05]
        for a, b in zip(lone, lone[1:]):
            if .7 < b - a < 1.6 and y - floor > 2:
                south.block(m, CONCRETE, a - .2, b + .2, y, y + .22, -.05, .03)
    for k in range(12):                                     # sheets of the fence follow the slope
        a, b = -h - 1 + (2 * h + 2) * k / 12, -h - 1 + (2 * h + 2) * (k + 1) / 12
        g = grade(*south.at((a + b) / 2, 2.4))
        south.block(m, GREEN, a, b, g - .3, g + 2.0, 2.36, 2.4)
        for t in range(6) if m.full else ():
            s = a + (b - a) * (t + .5) / 6
            south.block(m, GREEN, s - .05, s + .05, g - .3, g + 2.0, 2.4, 2.43)
    m.solid(south.at(-h - 1, 2.4), south.at(h + 1, 2.4), .1, grade(*south.at(0, 2.4)) - 1, grade(*south.at(0, 2.4)) + 2)
