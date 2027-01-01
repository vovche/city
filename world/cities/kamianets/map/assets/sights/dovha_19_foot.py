"""Under and before the gallery of Dovha street 19: the open store on piers, the rubble foot with hatches, vines and a bed."""
from dovha_17_parts import IVY, chance, ivy, opening, shade
from sight_kit import leaves, sprout

STONE, DEEP = 'stone_rubble__cdc3b2', 1.9


def undercroft(m, f):
    """The southern stretch stands on piers over an open store with two doors."""
    low, wall = -3.6, 'plaster_worn__b9ae98'
    m.panel(wall, f.at(0, -DEEP + .05), f.at(5.9, -DEEP + .05), f.y + low, f.y - .1)
    m.panel(STONE, f.at(5.9, -DEEP), f.at(5.9, 0), f.y + low, f.y - .1)
    f.block(m, 'brick_old__8d7263', 0, .38, low, -.12, -.5, -.02)
    f.block(m, STONE, 2.42, 3.12, low, -.12, -.7, -.02)
    f.block(m, STONE, 5.2, 5.98, low, -.12, -.5, -.02)
    f.block(m, 'wood_planks__9a6a3c', .8, 1.7, -1.75, .1 - .25, -DEEP, -DEEP + .12)
    f.block(m, 'wood_planks__7a3b33', 2.0, 2.5, -1.75, -.2, -DEEP, -DEEP + .1)
    f.block(m, 'wood_planks__8d7a5c', 3.6, 4.3, -1.8, -1.2, -1.3, -.8)
    f.block(m, 'wood_planks__a08f6e', 4.4, 4.9, -1.8, -.8, -1.4, -.9)
    if m.full:
        for a, b in ((.9, 1.2), (1.3, 1.6)):
            for c, d in ((-1.6, -1.05), (-.95, -.3)):
                f.block(m, shade('wood_planks__9a6a3c', 1.15), a, b, c, d, -DEEP + .1, -DEEP + .15)
    m.solid(f.at(0, -DEEP + .2), f.at(5.9, -DEEP + .2), .2, f.y + low, f.y - .1)
    for a, b in ((0, .4), (2.42, 3.12), (5.2, 5.98)):
        m.solid(f.at(a, -.35), f.at(b, -.35), .35, f.y + low, f.y - .1)


def foot(m, f):
    """Rubble under the northern stretch with a band of bricks and two hatches of the cellar."""
    s0, s1 = 5.98, f.length
    hatches = ((11.3, 12.3, 'wood_planks__8b857a'), (14.62, 15.5, 'metal_painted__5f8a5c'))
    f.panel(m, STONE, s0, s1, -3.8, -.12, [opening(f, a, b, -1.5, -.2, 0, back=mat, deep=.18) for a, b, mat in hatches])
    for a, b, mat in hatches:
        for c, d in ((a - .08, a), (b, b + .08)):
            f.block(m, 'wood_planks__4c3b30', c, d, -1.5, -.14, -.002, .03)
        f.block(m, 'wood_planks__4c3b30', a - .08, b + .08, -.215, -.13, -.002, .04)
        if m.full:
            f.block(m, shade(mat, .8), a, b, -.9, -.84, -.18, -.15)
    if m.full:
        f.block(m, 'brick_old__a9694f', 12.6, 14.4, -.26, -.125, -.05, .012)
        f.block(m, 'brick_old__a9694f', 8.6, 10.2, -.26, -.125, -.05, .012)


def plants(m, f, grade):
    """Vines on wires, a bed with a kerb of stones, creepers at the porch and on the northern corner."""
    ivy(m, f, 8.2, 8.85, -.6, 3.2, .06, 300, 5, .14)
    ivy(m, f, 17.95, 18.5, -1.7, 2.7, .05, 520, 6, .14)
    for c, r in ((10.0, .8), (11.75, 1.0)):
        x, z = f.at(c, .75)
        y = grade(x, z) - f.y
        f.block(m, 'metal_painted__5b4a40', c - .5, c - .47, y - .2, 2.2, .7, .73)
        m.beam('wood_raw__6a5747', f.p(c, y - .1, .8), f.p(c - .15, y + .9, .72), .06)
        m.beam('wood_raw__6a5747', f.p(c - .15, y + .9, .72), f.p(c + .1, y + 2.0, .7), .045)
        ivy(m, f, c - r * .7, c + r * .7, y + 1.75, 2.1, .62, 260, round(c * 7), .16)
    for k in range(20):
        s = 9.2 + .44 * k
        x, z = f.at(s, .95)
        y = grade(x, z) - f.y
        tone = shade('stone_plinth__c3baa8', .85 + .3 * chance(k, 4))
        f.block(m, tone, s, s + .42, y - .3, y + .2 + .1 * chance(k, 6), .84, 1.08)
        if k % 2:
            x, z = f.at(s + .2, .5)
            sprout(m, IVY[k % 3], (x, z), grade(x, z) - .02, .2, .4 + .35 * chance(k, 9), 7, k)
    for s, o, r in ((4.9, 1.0, .3), (5.4, 2.5, .25), (18.9, .9, .5), (19.2, 1.7, .4), (10.9, 3.9, .22)):
        x, z = f.at(s, o)
        leaves(m, (x, z), grade(x, z) - .05, r, r * 1.6, 'plain__55752f')
