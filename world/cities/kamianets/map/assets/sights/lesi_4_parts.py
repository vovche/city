"""Parts of the brick house at Lesi Ukrainky street 4: toothed strips, windows in white reveals, cellar windows, the
yellow gas pipes, the dishes, the lamp post. Heights are metres over the sills of the street front.
"""
import math

from sight_kit import lathe, shade

RED, OCHRE, PATCH = 'brick_red__bb7150', 'brick_red__c28159', 'brick_old__b5765b'
STONE, WHITE, SILL = 'limestone_slab__958c7c', 'plaster_worn__e4e3de', 'stone_plinth__cfc6b6'
GREY, EARTH, CONCRETE = 'plaster_worn__85867f', 'plaster_worn__9a8c74', 'stone_plinth__9b968a'
PLASTIC, GLASS, FROST = 'plain__eeefec', 'glass__626f74', 'plain__aeb6b0'
BOARD, DARK, RUSTY = 'wood_planks__5a4c40', 'wood_planks__3a2622', 'wood_planks__6a4938'
ZINC, IRON, GAS = 'metal_painted__b3b8ba', 'metal_painted__3a3634', 'metal_painted__d9ae34'
COURSE = .0765                                              # one course of brick with its joint
SPRING, ARCH = 2.05, .1                                     # the flat arch over a window


def sheet(m, f, mat, s0, s1, y0, y1, o=0.0, holes=(), edge=None):
    """A piece of wall `o` metres before the line of the wall."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes, edge=edge)


def teeth(m, f, s, low, high, wide):
    """Two courses in turn before a dark ground: a wide one, then a narrow one that stands further out. The bricks are
    worn, no two rows end alike."""
    count, half = int((high - low) / (2 * COURSE)), wide / 2
    dark = shade(RED, .58 if m.full else .8)
    f.block(m, dark, s - half + .015, s + half - .015, high - 2 * COURSE * count + .02, high - .025, 0, .052)
    for k in range(count) if m.full else ():
        top, worn = high - 2 * COURSE * k, (0, .03, .012, .04, .02)
        f.block(m, shade(RED, (1, .92, 1.06)[k % 3]), s - half + worn[k % 5], s + half - worn[(k * 3 + 1) % 5],
                top - COURSE + .008, top, 0, .09)
        f.block(m, shade(RED, 1.08), s - half * .5 - worn[k * 2 % 5], s + half * .5 + worn[(k + 3) % 5],
                top - 2 * COURSE + .008, top - COURSE, 0, .135)


def strip(m, f, s0, s1, s, wide):
    """A flat strip of the wall with teeth `wide` metres wide round s, over and under the string course."""
    for low, high in ((-.85, -.135), (-.055, 2.46)):
        sheet(m, f, RED, s0, s1, low, high, .03)
        for a, b in ((s0, -1), (s1, 1)):
            m.face(RED, [f.p(a, y, o) for y, o in ((low, 0), (low, .03), (high, .03), (high, 0))],
                   (f.f.d[0] * b, 0, f.f.d[1] * b))
        teeth(m, f, s, low + .02, high - .01, wide)


def sash(m, f, s0, s1, y0, y1, o, transom=None, arch=0.0, mat=PLASTIC, t=.065, ajar=True, far=.04,
         glass=GLASS):
    """A white plastic window before its glass at `o`: frame, crossbar, post, one sash with a thicker frame. The light
    model has one white plate before the glass (which stands at `far` there) and the panes on it."""
    if not m.full:
        c, high, head = (s0 + s1) / 2, y1 + arch * .7, transom or y1
        panes = [(s0 + t, c - .05, y0 + t, head - t), (c + .05, s1 - t, y0 + t, head - t)]
        if transom:
            panes.append((s0 + t, s1 - t, transom + .05, high - t))
        for tone, o, (a, b, u, v) in ((mat, far + .025, (s0 - .02, s1 + .02, y0, high)),
                                      *((glass, far + .05, p) for p in panes)):
            f.shape(m, tone, [(a, u), (b, u), (b, v), (a, v)], o)
        return
    bar = lambda a, b, u, v, near=.06: f.block(m, mat, a, b, u, v, o + .012, o + near)
    c, head = (s0 + s1) / 2, transom or y1
    bar(s0, s0 + t, y0, y1)
    bar(s1 - t, s1, y0, y1)
    bar(s0 + t, s1 - t, y0, y0 + t)
    if arch:                                                # the head follows the flat arch
        turn = [math.pi * k / 6 for k in range(7)]
        out = [((s0 + s1) / 2 + (s1 - s0) / 2 * math.cos(a), y1 + arch * math.sin(a)) for a in turn]
        for p, q in zip(out, out[1:]):
            f.shape(m, mat, [p, (p[0], p[1] - t), (q[0], q[1] - t), q], o + .06, .05)
    else:
        bar(s0 + t, s1 - t, y1 - t, y1)
    if transom:
        bar(s0 + t, s1 - t, transom - .04, transom + .04)
    bar(c - .04, c + .04, y0 + t, head - .04, .07)
    if ajar:
        for a, b, u, v in ((s0 + t, s0 + t + .05, y0 + t, head - .04), (c - .09, c - .04, y0 + t, head - .04),
                           (s0 + t + .05, c - .09, y0 + t, y0 + t + .05),
                           (s0 + t + .05, c - .09, head - .09, head - .04)):
            bar(a, b, u, v, .075)


def lintel(m, f, s0, s1):
    """The flat arch of ochre bricks set on end, with two ears that hang beside the window."""
    if not m.full:
        return
    c, half, count = (s0 + s1) / 2, (s1 - s0) / 2, 13
    top = lambda t: (c + (half + .17) * t, 2.42 - .03 * t * t)
    low = lambda t: (c + half * t, SPRING + ARCH * math.sqrt(max(0, 1 - t * t)) + .003)
    for k in range(count):
        a, b = (-1 + 2 * q / count for q in (k, k + 1))
        f.shape(m, shade(OCHRE, (1, .9, 1.06, .95)[k % 4]), [low(a), low(b), top(b), top(a)], .022, .03)
    for s, sign in ((s0, -1), (s1, 1)):
        f.shape(m, OCHRE, [(s, 1.34), (s + sign * .17, 1.5), (s + sign * .17, 2.39), (s, SPRING)], .022, .03)


def under_sill(m, f, s0, s1):
    """The sill slab; in the sunk panel of paler bricks below it hang five stepped teeth and stands a small cross."""
    c = (s0 + s1) / 2
    f.block(m, SILL, s0 - .1, s1 + .1, -.055, .022, -.05, .1)
    if not m.full:
        return
    top = lambda row: -.165 - COURSE * row
    brick = lambda a, b, row, out=.024: f.block(m, RED, a, b, top(row + 1), top(row), -.05, out)
    dark = lambda a, b, row: f.block(m, shade(RED, .5), a, b, top(row) - .025, top(row), -.05, -.02)
    left, right = s0 - .03, s1 + .06
    for k, half in enumerate((.1, .12, .16, .12, .1)):      # the shade under each step is a darker joint
        s = (left + .1, left + .34, c, right - .34, right - .1)[k]
        brick(s - half, s + half, 0)
        brick(s - half * .5, s + half * .5, 1, .03)
        dark(s - half, s + half, 1)
        dark(s - half * .5, s + half * .5, 2)
    for s, low in ((left + .035, 6), (right - .035, 7)):    # the ragged sides
        for row in range(2, low):
            brick(s - .035 - .001, s + .035 + .04 * (row % 2) * (1 if s < c else -1), row)
    for row, half in ((3, .065), (4, .13), (5, .065)):
        brick(c - half, c + half, row, .03)
    dark(c - .13, c + .13, 5)
    dark(c - .065, c + .065, 6)


def cellar(m, f, s0, s1, low, kind):
    """What closes a cellar window, and the split stones set on end over it."""
    top, o = -1.27, -.27
    if not m.full:
        return
    if kind == 'boards':
        f.block(m, RUSTY, s0, s0 + .72, low, top + .1, o, o + .05)
        f.block(m, PLASTIC, s0 + .73, s1 - .04, low, top + .02, o, o + .07)
    elif kind == 'rusty':
        for k in range(6):
            s = s0 + .19 * k
            f.block(m, shade(RUSTY, (1, .82, .92)[k % 3]), s, min(s1, s + .18), low, top + .1, o, o + .03)
        f.block(m, RUSTY, s0, s1, low + .16, low + .24, o + .03, o + .07)
    else:
        sash(m, f, s0 + .02, s1 - .02, low + .02, top, o, ajar=kind == 'open')
    c, half, count = (s0 + s1) / 2, (s1 - s0) / 2, 15
    for k in range(count):
        a, b = (-1 + 2 * (k + q) / count for q in (.06, .94))
        ring = [(c + half * a, top + .09 - .08 * a * a), (c + half * b, top + .09 - .08 * b * b),
                (c + (half + .14) * b, -.875), (c + (half + .14) * a, -.875)]
        f.shape(m, shade(STONE, (1, 1.1, .92)[k % 3]), ring, .07 + .008 * (k % 2), .03)


def gas(m, f, gable, end):
    """Yellow pipes: up at the corner, along under the eaves, two boxes for the meters."""
    if not m.full:
        return
    s = gable.length
    for g, points in (
            (gable, [(s - .44, -1.0, .09), (s - .44, 2.05, .09), (s - .56, 2.15, .09), (.3, 2.15, .09)]),
            (gable, [(s - .7, .84, .09), (s - .7, 2.08, .09), (s - 2.0, 2.08, .09)]),
            (gable, [(s - 1.15, .7, .09), (s - 1.15, .88, .09), (s - .44, .88, .09), (s + .17, .9, .09)]),
            (f, [(-.09, .9, .17), (1.02, .9, .17)]),
            (f, [(1.3, .86, .1), (1.32, 2.42, .1), (1.42, 2.5, .15), (end, 2.5, .15)])):
        g.tube(m, GAS, points, .034)
    f.tube(m, GAS, [(end, 2.5, .15), (end, 2.5, -.02)], .034)
    lathe(m, CONCRETE, gable.at(s - .44, .09), gable.y - 1.9, [(.075, 0), (.075, .98), (.01, 1.0)], 8)
    gable.block(m, GAS, s - 1.1, s - .62, .42, .8, .02, .24)
    f.block(m, GAS, 1.0, 1.29, .54, .93, .02, .24)
    for g, a in ((gable, s - .9), (f, 1.12)):               # the little pane of the meter
        g.block(m, IRON, a, a + .1, .66, .76, .2, .247)


def dish(m, c, n, r, mat='plain__e6e8e8'):
    """A bowl of radius r round c, turned to `n`, its receiver on an arm. Returns the point behind it."""
    long = math.sqrt(sum(k * k for k in n))
    n = tuple(k / long for k in n)
    flat = math.hypot(n[0], n[2])
    side = (n[2] / flat, 0, -n[0] / flat)
    up = (n[1] * side[2], n[2] * side[0] - n[0] * side[2], -n[1] * side[0])
    at = lambda a, q, lift: tuple(c[k] + q * (side[k] * math.cos(a) + up[k] * math.sin(a)) + n[k] * lift
                                  for k in range(3))
    count = 20 if m.full else 8
    for k in range(count):
        a, b = 2 * math.pi * k / count, 2 * math.pi * (k + 1) / count
        for sign, sink in ((1, 0), (-1, .015)):
            out = tuple(sign * v for v in n)
            m.face(mat, [at(a, 0, -.12 - sink), at(a, r * .6, -.075 - sink), at(b, r * .6, -.075 - sink)], out)
            m.face(mat, [at(a, r * .6, -.075 - sink), at(a, r, -sink), at(b, r, -sink), at(b, r * .6, -.075 - sink)],
                   out)
        rim = at((a + b) / 2, r, 0)
        m.face(mat, [at(a, r, 0), at(b, r, 0), at(b, r, -.015), at(a, r, -.015)], tuple(p - q for p, q in zip(rim, c)))
    if m.full:
        head = at(-math.pi / 2, r * .35, .55)
        m.beam(ZINC, at(-math.pi / 2, r, -.01), head, .025)
        m.beam(IRON, head, at(-math.pi / 2, r * .3, .43), .07)
    return at(0, 0, -.13)


def lamp_post(m, c, y, d):
    """A concrete post with a whitewashed foot and a steel pipe bent to the street (direction d), one lamp."""
    lathe(m, WHITE, c, y - .3, [(.3, 0), (.27, .5), (.19, .75), (.21, 1.12), (.02, 1.13)], 12)
    lathe(m, 'plaster_worn__a9a79e', c, y, [(.135, .8), (.125, 5.0), (.165, 5.05), (.165, 5.35), (.1, 5.45),
                                            (.085, 8.1), (.01, 8.12)], 12)
    at = lambda out, h: (c[0] + d[0] * out, y + h, c[1] + d[1] * out)
    bend = [at(0, 8.05), at(.05, 8.5), at(.35, 9.1), at(1.75, 10.25)]
    for p, q in zip(bend, bend[1:]):
        m.beam('metal_painted__9a9c9b', p, q, .075)
    m.beam('metal_painted__4b4e50', at(1.65, 10.18), at(2.35, 10.65), .26, .14)
    for h in (6.9, 7.35, 7.8) if m.full else ():            # the arms of the insulators
        m.box(ZINC, c, (-d[1], d[0]), .36, .03, y + h, y + h + .05, bottom=True)
        for s in (-.32, .32):
            lathe(m, PLASTIC, (c[0] - d[1] * s, c[1] + d[0] * s), y + h + .05,
                  [(.03, 0), (.05, .05), (.03, .12), (.01, .13)], 6)
