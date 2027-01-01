"""Parts of the house on Shevchenka street 33: windows in stepped frames, rough panels, joints, balconies, roof posts, pipes.

A wall is a shevchenka_17_kit.Wall: `s` metres from its left end, heights over the plinth top, `o` metres outwards.
The photograph was taken against the light; the paints are scaled by its white joints.
"""
from shevchenka_17_kit import Wall, panel, rail, run, spiral, wire  # noqa: F401
from sight_kit import UP, lathe, shade

DOWN = (0, -1, 0)

PIER, FIELD, TRIM = 'plaster_worn__bf9b74', 'plaster_worn__cb8a5b', 'plaster_worn__d9cdb6'
ORANGE, PEACH, WHITE = 'plaster_worn__e27549', 'plaster_worn__df946e', 'plaster_worn__e9e5dc'
RED, SOFFIT, LEDGE = 'plaster_worn__a34d35', 'plaster_worn__c3b093', 'plaster_worn__665c4d'
ROUGH, PLINTH, POST = 'stone_rubble__c48d63', 'plaster_worn__4c4c4f', 'plaster_worn__918d82'
WINE, BROWN, DOOR = 'wood_planks__70291f', 'wood_planks__68402b', 'wood_planks__4a1c18'
TIN, ZINC, IRON = 'roof_tin__747b7e', 'metal_painted__9aa1a5', 'metal_painted__222022'
GLASS, DARK = 'glass__46525a', 'glass__3b4a3c'
JOINTS = (.45, .97, 1.51, 2.04, 2.56, 3.07)
# (metres out, height): the string over the ground floor and its dark, damp slab.
STRING = [(0, 3.48), (.06, 3.5), (.08, 3.58), (.2, 3.68), (.26, 3.75), (0, 3.76)]
SLAB = [(0, 3.75), (.26, 3.75), (.32, 3.76), (.32, 3.9), (0, 3.95)]


def face(m, f, mat, s0, s1, y0, y1, o):
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.f.out)


def frame(m, f, mat, s0, s1, y0, y1, wide, o, sill=False):
    """A flat frame round a field, `o` metres thick at its front; `sill`: with a lower side."""
    top, low = y1 - wide, y0 + wide if sill else y0
    rail(m, f, mat, s0, s1, top, y1, 0, o)
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [f.p(s, top, 0), f.p(s, top, o), f.p(s, y1, o), f.p(s, y1, 0)], (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    for a, b in ((s0, s0 + wide), (s1 - wide, s1)):
        rail(m, f, mat, a, b, low, top, 0, o)
    if sill:
        rail(m, f, mat, s0, s1, y0, low, 0, o)


def window(m, f, s, low, top, wide=1.16, paint=WINE, trim=TRIM, door=False, o=0.0, plain=False):
    """The hole of a window or a balcony door with two leaves under an upper light; draws its frames.

    `plain`: the courtyard, one step round the window and no bars in the leaves."""
    half, light = wide / 2, top - (top - low) * (.24 if door else .35)
    left, right, back, front = s - half, s + half, o - .2, o - .12
    hole = f.hole(s, low, wide, top - low, back=GLASS, deep=.22)
    if not m.full:
        face(m, f, trim, left - .24, right + .24, low - .08, top + .3, o + .02)
        return hole
    if plain:
        frame(m, f, trim, left - .14, right + .14, low, top + .14, .14, o + .04)
    else:
        frame(m, f, trim, left - .25, right + .25, low, top + .35, .11, o + .085)
        frame(m, f, trim, left - .14, right + .14, low, top + .24, .1, o + .05)
        frame(m, f, trim, left - .04, right + .04, low, top + .14, .14, o + .03)
    bar = lambda a, b, c, d, k=0.0: rail(m, f, paint, a, b, c, d, back, front + k)
    for a, b in ((left, left + .07), (right - .07, right)):
        bar(a, b, low, top)
    bar(left + .07, right - .07, top - .07, top)
    bar(left + .07, right - .07, light - .05, light + .05, .02)
    bar(s - .055, s + .055, low, light - .05, .01)
    if door:
        for a, b in ((left + .07, s - .055), (s + .055, right - .07)):
            bar(a, b, low, low + .62, -.02)
            bar(a + .08, b - .08, low + .12, low + .5, .0)
    else:
        bar(left + .07, right - .07, low, low + .08)
        f.block(m, trim, left - .28, right + .28, low - .13, low + .006, -.05, o + .14)
    if not plain:
        for a, b in ((left + .07, s - .055), (s + .055, right - .07)):
            bar(a, b, light - .37, light - .32, -.02)
    return hole


def wide_window(m, f, s, low, top, wide, paint, glass):
    """A new window of the ground floor: a light over three panes, the middle one opens; a white block for a sill."""
    left, right, back, front = s - wide / 2, s + wide / 2, -.2, -.12
    light = top - (top - low) * .32
    f.block(m, WHITE, left - .1, right + .12, low - .22, low - .01, -.05, .12)
    if m.full:
        bar = lambda a, b, c, d, k=0.0: rail(m, f, paint, a, b, c, d, back, front + k)
        for a, b in ((left, left + .06), (right - .06, right)):
            bar(a, b, low, top)
        bar(left + .06, right - .06, top - .06, top)
        bar(left + .06, right - .06, low, low + .06)
        bar(left + .06, right - .06, light - .04, light + .04, .01)
        for a, b in ((-.36, -.24), (.24, .36)):
            bar(s + a, s + b, low + .06, light - .04, .02)
        bar(s - .24, s + .24, light - .13, light - .04, .02)
        bar(s - .24, s + .24, low + .06, low + .15, .02)
    return f.hole(s, low, wide, top - low, back=glass, deep=.22)


def rough(m, f, s0, s1, y0, y1, mat=ROUGH, edge=PIER):
    """A panel of rough plaster in a thin raised frame."""
    if not m.full:
        return
    frame(m, f, edge, s0, s1, y0, y1, .06, .06, sill=True)
    face(m, f, mat, s0 + .06, s1 - .06, y0 + .06, y1 - .06, .025)


def joints(m, f, s0, s1, gaps=(), levels=JOINTS):
    """White joints of the ground floor between s0 and s1, left out within the gaps (s0, s1, y0, y1)."""
    for y in levels:
        at = s0
        for a, b in sorted((a, b) for a, b, c, d in gaps if c < y < d) + [(s1, s1)]:
            if a - at > .05:
                if m.full:
                    rail(m, f, WHITE, at, a, y - .028, y + .028, 0, .025)
                else:
                    face(m, f, WHITE, at, a, y - .03, y + .03, .02)
            at = max(at, b)


def balcony(m, f, s, y, wide=2.05, out=1.0):
    """A slab on two wedges, its railing of rods and scrolls; `y`: the threshold of the door."""
    left, right = s - wide / 2, s + wide / 2
    f.block(m, LEDGE, left, right, y - .15, y, 0, out, sunk=True)
    f.block(m, SOFFIT, left + .05, right - .05, y - .2, y - .15, -.05, out - .06)
    if not m.full:                                          # the light block has no lower side
        m.face(SOFFIT, [f.p(s0, y - .21, o) for s0, o in ((left, 0), (right, 0), (right, out), (left, out))], DOWN)
    for a in (left + .04, right - .22):
        run(m, f, FIELD, a, a + .18, [(.02, y - .62), (.1, y - .6), (out - .22, y - .26), (out - .2, y - .2)])
    a, b, c, d = (f.at(left + .08, .1), f.at(left + .08, out - .07), f.at(right - .08, out - .07), f.at(right - .08, .1))
    for p, q, count in ((a, b, 2), (b, c, 5), (c, d, 2)):
        side = Wall(p, q, f.y + y, 0)
        railing(m, side, count)


def railing(m, w, count, high=.95):
    """`count` pairs of scrolls between upright rods."""
    for y, wide in ((high, .05), (.1, .03)):
        wire(m, w, IRON, [(0, y), (w.length, y)], 0, wide)
    step = w.length / count
    if not m.full:
        for k in range(count * 2 + 1):
            wire(m, w, IRON, [(step * k / 2, 0), (step * k / 2, high)], 0, .03, flat=True)
        return
    for k in range(count + 1):
        for t in (0, .5) if k < count else (0,):
            wire(m, w, IRON, [(step * (k + t), 0), (step * (k + t), high)], 0, .024)
    wire(m, w, IRON, [(0, .8), (w.length, .8)], 0, .02)
    for k in range(count * 2):
        c, turn = step * (k + .5) / 2, 1 if k % 2 else -1
        wire(m, w, IRON, spiral(c, .66, step * .2, turn, 0, 1.0, 6), 0, .018)
        wire(m, w, IRON, spiral(c, .25, step * .2, -turn, 0, 1.0, 6), 0, .018)
        wire(m, w, IRON, [(c + turn * step * .2, .66), (c - turn * step * .2, .25)], 0, .018)


def posts(m, f, spans, y, high=.92):
    """Plastered posts on the roof edge [(s0, s1), ...] with two rods between them; `y`: their foot."""
    for a, b in spans:
        f.block(m, POST, a, b, y, y + high, -.5, .12, sunk=False)
        if m.full:
            f.block(m, shade(POST, .9), a - .03, b + .03, y + high, y + high + .05, -.53, .15, sunk=False)
    for (_, a), (b, _) in zip(spans, spans[1:]):
        for h in (.42, .74) if m.full else (.6,):
            wire(m, f, IRON, [(a, y + h), (b, y + h)], -.12, .03)


def pipe(m, f, s, top, low, reach=.62, o=0.0):
    """A downpipe: a funnel at the eaves, a slanting piece back to the wall, a spout."""
    wall = o + .1
    if not m.full:
        m.beam(ZINC, f.p(s, low, wall), f.p(s, top - .9, wall), .1)
        return
    lathe(m, ZINC, f.at(s, o + reach), f.y, [(.05, top - .3), (.1, top - .1), (.11, top), (.02, top - .01)], 8)
    m.beam(ZINC, f.p(s, top - .28, o + reach), f.p(s, top - 1.15, wall), .09)
    lathe(m, ZINC, f.at(s, wall), f.y, [(.05, low + .12), (.05, top - 1.12)], 7)
    y = low + .8
    while y < top - 1.4:
        lathe(m, ZINC, f.at(s, wall), f.y, [(.05, y), (.063, y + .01), (.063, y + .05), (.05, y + .06)], 7)
        y += 2.1
    m.beam(ZINC, f.p(s, low + .16, wall), f.p(s, low + .02, wall + .18), .09)


def eaves_lid(m, corners, y, peak):
    """A flat pyramid of tin over the four corners (x, z) of the eaves."""
    c = [sum(p[k] for p in corners) / 4 for k in (0, 1)]
    for p, q in zip(corners, corners[1:] + corners[:1]):
        m.face(TIN, [(p[0], y, p[1]), (q[0], y, q[1]), (c[0], peak, c[1])], UP)
