"""The vaulted room of the grotto-well: its plan, doorway, walls, floors, the niche and the well (see grotto_well.py)."""
from grotto_well_parts import (EARTH, FACE, INSIDE, MOSS, SLAB, SLAB_DARK, SOOT, WEST, Vault, bricks, door,
                               place, plate, reveal, rim, rubble, side, slab, slabs, well)
from sight_kit import UP, Hole

LONG, WIDE = 10.48, 9.06                                   # the way, 3 cm less towards the next house
PASS, INNER, OUTER = 5.0, .55, 2.05                        # passage: its north end, its two walls
ROOM = (3.2, 8.0, 2.9, 7.9)
AXIS = 5.68                                                # middle of the doorway on the side of the passage
SPLAY = .12                                                # its south side opens towards the room, the north one hardly
DAMP, GREEN, GREY = 'limestone_slab__55594b', 'limestone_slab__6f755c', 'limestone_slab__8a8278'
STONES = (INSIDE, GREY, SOOT, INSIDE, MOSS, GREY)


def front_door(y, f):
    """The opening in the wall of the passage; `f` runs from the south end to PASS."""
    hole = door(y.passage - .04, .95, 1.98, .3)
    hole.s = f.length / 2 - (AXIS - PASS)
    return hole


def room(m, y):
    """The vaulted room: walls, splayed doorway, niche, well."""
    a0, a1, b0, b1 = ROOM
    vault = Vault(a0, a1, y.room + 1.55, y.room + 2.5)
    near, far, outer = side((a0, b0), (a1, b0)), side((a1, b1), (a0, b1)), side((LONG, OUTER), (PASS, OUTER))
    inner = door(y.room, 1.12, 2.28, .4)
    inner.s = AXIS + SPLAY - vault.mid
    niche = Hole(0, y.room + .75, 1.25, 1.1, .5, back=SOOT, deep=.5)
    edge = inner.s + inner.w / 2

    def by_door(s, h, c):
        """Black and green damp at the foot, most of it right of the door."""
        h -= y.room
        if s > edge and h < (1.0 if s < edge + .6 else .4) * (.6 + .6 * c):
            return DAMP if c < .6 else GREEN
        if h < .7 * c:
            return GREEN
        return STONES[int(len(STONES) * c)]
    chips = [(edge + .32, edge + .62, 1.12, 2)]
    for f, hole, mats, key in ((near, inner, by_door, 30), (far, niche, STONES, 31)):
        vault.end(m, f, INSIDE, y.room - .3, hole)
        rim(m, f, hole, (INSIDE, GREY, INSIDE, SOOT), .04)
        free = [(s0, s1, y.room + h, y.room + h + .082 * n) for s0, s1, h, n in chips] if f is near else ()
        rubble(m, f, (-vault.half + .02, vault.half - .02), (y.room - .02, vault.crown), key, (.27, .125), mats,
               lambda s: vault.y(s) - .03, None, [(hole, .13)], free, .95, (.004, .016), .005)
    recess(m, far, niche)
    reveal(m, (INSIDE, GREEN, SOOT, GREY), near, outer, inner, front_door(y, outer))
    south, north = AXIS + .475, AXIS - .475
    for k, f in enumerate((side((south, OUTER), (AXIS + SPLAY + .56, b0)), side((AXIS + SPLAY - .56, b0), (north, OUTER)))):
        rubble(m, f, (-f.length / 2 + .01, f.length / 2 - .01), (y.room + .02, y.room + 1.86), 50 + k, (.2, .12),
               lambda s, h, c: GREEN if h < y.room + .5 * c else STONES[int(len(STONES) * c)],
               kept=.96, out=(.004, .018), gap=.005)
    for k, f in enumerate((side((a0, b1), (a0, b0)), side((a1, b0), (a1, b1)))):
        for n in range(5):
            f.wall(m, INSIDE, n - 2.5, n - 1.5, y.room - .3, vault.spring)
        rubble(m, f, (-2.48, 2.48), (y.room - .02, vault.spring - .02), 40 + k, (.36, .14), STONES,
               kept=.95, out=(.004, .016))
    for s0, s1, h, n in chips:
        bricks(m, near, s0, s1, y.room + h + .006, n, .016)
    # bricks up the corner
    for s, h, w, tall in ((.04, 1.86, .035, .17), (.05, 1.62, .03, .15), (.72, .98, .1, .05), (.2, 1.3, .05, .13)):
        s += edge + .13 * (s < .1)
        plate(m, near, 'brick_red__a05c46', [(s, y.room + h), (s + w, y.room + h),
                                             (s + w, y.room + h + tall), (s, y.room + h + tall)],
              .034, .04)
    vault.shell(m, SOOT, b0, b1)
    vault.stones(m, b0, b1, STONES)
    well(m, AXIS, 6.75, y.room)


def recess(m, f, h):
    """Sides and back of a niche."""
    loop = [(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y), *h.top(steps=10)]
    for p, q in zip(loop, loop[1:] + loop[:1]):
        u, v = h.s - (p[0] + q[0]) / 2, h.y + h.h / 2 - (p[1] + q[1]) / 2
        if abs(p[0] - q[0]) + abs(p[1] - q[1]) > 1e-6:
            m.face(INSIDE, [f.p(*p), f.p(*q), f.p(*q, -h.deep), f.p(*p, -h.deep)], (f.d[0] * u, v, f.d[1] * u))
    m.face(h.back, [f.p(*p, -h.deep) for p in loop], f.out)


def doorstep(m, y):
    """Two large slabs with a worn, bent edge, 12 cm over the earth; behind them slabs that rise without a step."""
    p, r = y.passage, y.room
    ramp = lambda a, b: r + .115 + (p - r - .115) * min(1, max(0, (2.86 - b) / (2.86 - OUTER)))
    m.face(EARTH, [(*place(a, b)[:1], h, place(a, b)[1]) for a, b, h in
                   ((AXIS - .55, OUTER, p - .035), (AXIS + .56, OUTER, p - .035), (AXIS + .72, 2.88, r + .08),
                    (AXIS - .5, 2.88, r + .08))], UP)
    slabs(m, (AXIS - .53, AXIS + .7), (OUTER + .01, 2.55), (3, 2), ramp, 77, .01)
    for k, ring in enumerate((((-.21, 2.56), (.22, 2.56), (.225, 3.0), (.0, 3.0), (-.2, 2.955)),
                              ((.24, 2.56), (.72, 2.56), (.655, 2.935), (.45, 2.985), (.245, 3.0)),
                              ((-.53, 2.56), (-.23, 2.56), (-.22, 2.9), (-.42, 2.885)))):
        slab(m, (SLAB, SLAB_DARK)[k > 0], [(AXIS + a, b) for a, b in ring], lambda a, b: ramp(a, b) + .003 * k, .3)
    m.deck(.5, (*place(AXIS, 3.0), r + .1), (*place(AXIS, OUTER - .05), p))


def floors(m, grade, y):
    """Slabs of the passage, the step in the doorway, trodden earth with flat stones in the room."""
    sheet = lambda a0, a1, b0, b1, h, mat: m.face(mat, [(place(a, b)[0], h, place(a, b)[1]) for a, b in
                                                        ((a0, b0), (a1, b0), (a1, b1), (a0, b1))], UP)
    p, r = y.passage, y.room
    sheet(PASS, LONG, INNER, OUTER, p - .035, EARTH)
    out = LONG + .75                                       # one step down to the grass before the passage
    ground = max(grade(*place(LONG + d, b)) for d in (.1, .75) for b in (INNER, 1.3, OUTER))
    step = max(ground + .02, p - .17)
    m.box(FACE, place(LONG + .36, 1.3), WEST, .74, .36, y.foot, step - .02, top=SLAB)
    m.box(FACE, place(LONG - .2, 1.3), WEST, .74, .19, y.foot, p - .05)
    m.deck(.72, (*place(PASS + .1, 1.3), p), (*place(LONG, 1.3), p), (*place(out, 1.3), step - .02))
    if not m.full:
        return
    slabs(m, (PASS + .02, LONG - .02), (INNER + .03, OUTER - .03), (11, 3), p, 51)
    doorstep(m, y)
    a0, a1, b0, b1 = ROOM
    for k in range(25):
        a, b = a0 + .96 * (k // 5), b0 + k % 5
        sheet(a, a + .96, b, b + 1, r, EARTH)
    m.deck((a1 - a0) / 2, (*place(AXIS, b0), r), (*place(AXIS, b1), r))
    earthy = ('floor_limestone_slab__857a6f', 'floor_limestone_slab__8a8074', 'floor_limestone_slab__786e64')
    for k, (a, b, cells) in enumerate((((AXIS - 1.7, AXIS - .55), (3.15, 4.7), (4, 5)),
                                       ((AXIS + .5, AXIS + 1.8), (3.25, 5.3), (4, 6)),
                                       ((AXIS - 1.9, AXIS - .9), (5.6, 7.4), (3, 5)))):
        for n in range(3):                                 # three tones of the same group
            slabs(m, a, b, cells, r + .012, 60 + k, .014, earthy[n], .28,
                  lambda c, n=n: n / 3.6 <= c < (n + 1) / 3.6)
