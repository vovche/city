"""Open cellars of a vanished house on Dovha street 2/2 (OpenStreetMap way 274565404).

Built as in the summer of 2017 (photograph a-dov-2_2/02): walls of split limestone without a roof, a terrace full of
weeds with a steel tank on it, a wall with three arched niches under the terrace, a crooked wall along the alley to the
west, low stubs, a cross wall of red brick with toothed end. What the weeds hide comes from photograph 01 (March 2013):
the brick wall stands on a vault that has fallen in to the south, boards lie over the gap, red brick in the eastern
wall, a kerb of big stones on the grassy bank. Photograph 00 (May 2015) shows the rubble on the floor.
The map gives only the outline, 10.8 x 11.9 m; the photographs do not fit it exactly, so the plan inside is a guess in
their order: bank to the west, terrace to the north, way out to the south. Also a guess: all measures and the earth
outside. The hollow itself is a pad of the terrain, the banks round it are sheets of turf (dovha_2_ground.py); one walks
in and out over its southern side.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from dovha_2_ground import KERB, STEP_V, banks
from dovha_2_parts import (BRICK, CAP, DARK_STONE, EARTH, STONE, arch, barrel, boulders, chance, creeper, heap, kerb,
                           level, panel, wall)
from sight_kit import UP, Frame, Hole, Sight, keep_clear, leaves, outline, shade, sprout

WAY = 274565404
BOARD = 'wood_raw__8b8578'
GREEN = ('plain__5c7a35', 'plain__74903f', 'plain__4b6a30', 'plain__86994c')
LONG, DEEP, INNER = 10.78, 11.91, 10.12         # west to east, north to south, inner face of the eastern wall
FRONT, HEAD = 3.6, 1.56                         # face of the wall with the niches, end of the alley
CROWN, BRICKS = 50.35, 6.35                     # back of the vault, western end of the brick wall
VAULT = (6.6, INNER, 7.92)                      # between these two sides, south of this line
TANK = (7.2, .1)


def place():
    """(u, v) metres east and south of the north-western corner of the outline to (x, z)."""
    ring = outline(WAY)
    c = min(ring, key=lambda p: p[0] + p[1])
    e = max(ring, key=lambda p: p[0] - p[1])
    d = ((e[0] - c[0]) / math.dist(c, e), (e[1] - c[1]) / math.dist(c, e))
    return lambda u, v: (c[0] + d[0] * u - d[1] * v, c[1] + d[1] * u + d[0] * v)


def terrace(m, at, earth, low):
    """The wall with the niches, a second one behind it, and the thicket round a steel tank on the ground above."""
    front = Frame(at(4.6, FRONT - .25), at(INNER, FRONT - .25))
    niches = [Hole(s, 49.7, 1.16, 1.4, .46, 'stone_rubble__6f695d', .44) for s in (-1.7, .05, 1.8)]
    wall(m, front.a, front.b, .25, low, ((0, 51.95), (.3, 51.84), (1, 51.95)), holes=niches, key=2, back=False,
         guard=.9)
    for k, hole in enumerate(niches):
        arch(m, front, hole, .25, k)
    wall(m, at(4.8, 2.45), at(INNER, 2.45), .17, 50.6, ((0, 51.76), (.5, 51.82), (1, 51.9)), key=3, solid=False)
    (u, v), y = TANK, earth.rest(*TANK) + .62
    ends = at(u - .37, v - .7), at(u + .37, v + .7)
    barrel(m, *ends, y, .68, 'metal_painted__b4b8b0', 'metal_painted__8a5440')
    m.solid(*ends, .62, y - 1, y + .68)
    thicket(m, at, earth)
    creeper(m, front, .93, .25, 49.6, 51.8, .5, 170, 7)
    creeper(m, front, -2.45, .25, 49.6, 51.0, .5, 80, 8)


def thicket(m, at, earth):
    """Weeds up to the waist all over the terrace, right up to the tank."""
    for k in range(66):
        u, v = 4.75 + 5.3 * (k * .618 % 1), -3.4 + 5.5 * (k + chance(k, 2)) / 66
        s, o = .47 * (u - TANK[0]) + .88 * (v - TANK[1]), .88 * (u - TANK[0]) - .47 * (v - TANK[1])
        near = max(abs(s) - .8, abs(o) - .68)
        if near < .12 or not m.full and k % 3:
            continue
        tall = .72 if near < .8 else .7 + .4 * chance(k, 4)
        leaves(m, at(u, v), earth.rest(u, v) - .08, .3 + min(.18, near * .5), tall, GREEN[k % 4])
    for k in range(110 if m.full else 0):
        u, v = 4.9 + 5.4 * chance(k, 5), -4.2 + 6.4 * chance(k, 6)
        if math.dist((u, v), TANK) > .95:
            sprout(m, GREEN[k % 4], at(u, v), earth.rest(u, v) - .03, .22, .7 + .4 * chance(k, 7), 6, k)


def patch(m, f):
    """Red brick in the eastern wall: single courses with ragged ends."""
    line = ((8.5, 50.2), (9.1, 50.72), (10, 50.64), (10.9, 50.42), (11.6, 50.0))
    step = .1 if m.full else .4
    for k in range(9 if m.full else 2):
        y = 49.86 + step * k
        inside = [8.5 + .02 * j for j in range(155) if level(line, 8.5 + .02 * j) > y + step * .6]
        if len(inside) > 12:
            v0, v1 = inside[0] + .3 * chance(k, 31), inside[-1] - .3 * chance(k, 32)
            f.shape(m, shade(BRICK, .92 + .16 * chance(k, 33)),
                    [(v0 - DEEP / 2, y), (v1 - DEEP / 2, y), (v1 - DEEP / 2, y + step), (v0 - DEEP / 2, y + step)],
                    .342 + .012 * chance(k, 34), .05)


def eastern_wall(m, at, low):
    """The long wall with the earth of the street behind it; low in it a small arched niche."""
    a, b = at(LONG - .33, 0), at(LONG - .33, DEEP)
    f, hole = Frame(a, b), Hole(9.95 - DEEP / 2, 48.72, .8, .92, .36, 'stone_rubble__4c473f', .5)
    wall(m, a, b, .33, low, ((0, 51.97), (.3, 51.87), (.65, 51.65), (.9, 51.2), (1, 50.65)), holes=(hole,), key=9,
         bare=lambda s, y: s + DEEP / 2 > 8.2 and 49.75 < y < 50.85, back=False, guard=.7)
    arch(m, f, hole, .33, 4, .2)
    patch(m, f)


def alley(m, at, earth, low):
    """The wall of the terrace along the alley with its two offsets, the end wall, the low stubs."""
    for k, (u, v0, v1, tops) in enumerate(((4.25, 1.3, 2.5, ((0, 52.0), (1, 51.95))),
                                           (4.53, 2.5, FRONT - .02, ((0, 51.96), (1, 51.9))),
                                           (4.8, FRONT - .02, 5.75, ((0, 51.7), (.3, 51.35), (1, 51.2))))):
        wall(m, at(u, v0), at(u, v1), .25, low, tops, key=4 + k, back=k == 2, guard=1 if k < 2 else 0)
    wall(m, at(5.05, 5.5), at(5.5, 5.5), .25, low, ((0, 51.2), (1, 51.1)), key=12)
    wall(m, at(5.25, 5.75), at(5.25, 6.1), .25, low, ((0, 50.8), (1, 50.3)), key=13)
    wall(m, at(5.3, 6.1), at(BRICKS, 7.3), .24, low, ((0, 49.62), (.5, 49.46), (1, 49.4)), key=14, solid=False)
    end = Frame(at(2.3, HEAD - .26), at(4.05, HEAD - .26))
    hole = Hole(0, 50.8, .72, .7, .3, 'stone_rubble__57524a', .42)
    wall(m, end.a, end.b, .26, low + 1, ((0, 52.3), (1, 52.1)), holes=(hole,), key=16, back=False, guard=.8)
    arch(m, end, hole, .26, 9, .2)


def bank(m, at, earth, low):
    """The edge of the grassy bank: old dark masonry north of a step in it, a kerb of flat slabs to the south."""
    high = lambda u: earth.bank(u, STEP_V, False) + .05
    south = earth.foot(KERB, 8) + .05
    tops = ((0, earth.before(2.06, -.6) + .08), (1, high(2.06)))
    wall(m, at(2.06, -.6), at(2.06, STEP_V - .01), .27, low, tops, DARK_STONE, key=18, guard=1)
    kerb(m, at(2.08, 12.6), at(2.08, STEP_V - .1), .3, low, south, south, 19)
    m.solid(at(2.08, STEP_V), at(2.08, 12.2), .27, low, south + 1)
    a, b = at(-1, STEP_V - .25), at(2.3, STEP_V - .25)
    wall(m, a, b, .25, low + 1, ((0, high(-1) - .1), (.3, high(0)), (1, high(2.1))), DARK_STONE, key=20, back=False)
    boulders(m, Frame(a, b), -.75, 1.68, south - .35, high(1.9) - .03, .25, DARK_STONE, 3)
    boulders(m, Frame(at(2.06, STEP_V), at(2.06, 2.4)), -1.36, 1.4, 49.4, high(2.1) - .1, .27, DARK_STONE, 4)
    for k in range(120 if m.full else 0):
        u, v = -4.0 + 5.7 * chance(k, 12), -.6 + 13.4 * chance(k, 11)
        if abs(v - STEP_V) > .3:
            sprout(m, GREEN[k % 4], at(u, v), earth.bank(u, v, v > STEP_V) - .03, .15, .18 + .25 * chance(k, 13), 5, k)
    for k in range(60 if m.full else 0):
        u, v = 11.2 + 2.6 * chance(k, 14), -.5 + 13 * chance(k, 15)
        y = earth.rest(u, v)
        if y > earth.grade(*at(u, v)):
            sprout(m, GREEN[k % 4], at(u, v), y - .03, .17, .25 + .35 * chance(k, 16), 5, k)


def brick_wall(m, at, low):
    """The cross wall of red brick on its stone foot; its western end is toothed for a wall that has gone."""
    a, b = at(BRICKS, 7.7), at(INNER, 7.7)
    f, g = Frame(a, b), Frame(b, a)
    h, top = f.length / 2, 51.6
    for q in (f, g):
        panel(m, STONE, q, -h, h, low, CROWN - .3, .22)
        panel(m, BRICK, q, -h, h, CROWN - .3, top, .2)
    m.solid(a, b, .26, low, top)
    m.lid(shade(BRICK, .85), [f.at(-h, -.2), f.at(h, -.2), f.at(h, .2), f.at(-h, .2)], top)
    for mat, y0, y1, o in ((STONE, low, CROWN - .3, .22), (BRICK, CROWN - .3, top, .2)):
        m.face(mat, [f.p(-h, y0, -o), f.p(-h, y0, o), f.p(-h, y1, o), f.p(-h, y1, -o)], (-f.d[0], 0, -f.d[1]))
    if not m.full:
        return
    for k in range(15):                                                    # teeth, two courses each
        y = CROWN - .3 + .098 * k
        if k % 2:
            for s0, s1, o0, o1 in ((-h - .12, -h + .1, -.19, .19), (-h + .3, -h + .42, .19, .25),
                                   (-h + .62, -h + .74, .19, .25)):
                f.block(m, shade(BRICK, .85 + .25 * chance(k, 3)), s0, s1, y, y + .075, o0, o1)
    for k in range(15):                                                    # loose bricks along the top
        s = -h + .15 + (2 * h - .3) * k / 14
        for o in (-.1, .1):
            if chance(k, o) > .2:
                f.block(m, shade(BRICK, .75 + .4 * chance(k, o, 2)), s - .125, s + .125, top - .02, top + .065,
                        o - .085, o + .085)
    for k in range(80):
        q, s, y = (f, g)[k % 2], (chance(k, 5) - .5) * (2 * h - 1.8), CROWN - .2 + 1.6 * chance(k, 6)
        q.block(m, shade(BRICK, .72 + .5 * chance(k, 7)), s - .12, s + .12, y, y + .07, .18, .212)
    creeper(m, f, h - .5, .21, CROWN, 51.75, .85, 210, 11)


def vault(m, at, grade):
    """The vault under the brick wall, broken off to the south in a ragged edge of stones; earth lies on it."""
    u0, u1, v0 = VAULT
    half, mid, spring, rise = (u1 - u0) / 2, (u0 + u1) / 2, 48.95, 1.1
    count = 20 if m.full else 6
    turn = [math.pi * (1 - k / count) for k in range(count + 1)]
    inner = [(mid + half * math.cos(a), spring + rise * math.sin(a)) for a in turn]
    reach = [1.0 + .1 * math.sin(k * 1.9) + .22 * chance(k, 4) + .75 * abs(k / (count - 1) - .45) for k in range(count)]
    cover = lambda k, v: (CROWN - .5 * ((inner[k][0] - mid) / half) ** 2 + .08 * (chance(k, 41) - .5) * m.full
                          + .09 * (chance(k, 42) - .5) * (v - v0) * m.full)
    p = lambda q, v: (at(q[0], v)[0], q[1], at(q[0], v)[1])
    top = lambda k, v: p((inner[k][0], cover(k, v)), v)
    south = Frame(at(u0, v0), at(u1, v0)).out
    for k in range(count):
        v1, a, b = v0 + reach[k], inner[k], inner[k + 1]
        centre = p(((a[0] + b[0]) / 2, 0), v0)
        m.face('stone_rubble__7d7668', [p(a, v0), p(b, v0), p(b, v1), p(a, v1)],
               (at(mid, v0)[0] - centre[0], -.6, at(mid, v0)[1] - centre[2]))
        m.face(EARTH, [top(k, v0), top(k + 1, v0), top(k + 1, v1)], UP)
        m.face(EARTH, [top(k, v0), top(k + 1, v1), top(k, v1)], UP)
        m.face(shade(CAP, .62 + .34 * chance(k, 8)), [p(a, v1), p(b, v1), top(k + 1, v1), top(k, v1)], south)
        if k and abs(reach[k] - reach[k - 1]) > .01:
            long, short = max(v1, v0 + reach[k - 1]), min(v1, v0 + reach[k - 1])
            sign = 1 if reach[k - 1] > reach[k] else -1
            m.face(shade(CAP, .7), [p(a, short), p(a, long), top(k, long), top(k, short)],
                   (south[2] * sign, 0, -south[0] * sign))
    foot = grade(*at(mid, v0 + 1)) - .9
    wall(m, at(u0 - .12, v0), at(u0 - .12, v0 + reach[0] + .1), .16, foot, ((0, 50.0), (1, 49.7)), key=21)
    m.solid(at(u0, v0 + .6), at(u1, v0 + .6), .75, foot, CROWN)
    if not m.full:
        return
    for k in range(34):                                                    # single stones in the earth
        u, v, turned = u0 + .2 + 3.1 * chance(k, 9), v0 + .1 + .85 * chance(k, 10), 6.28 * chance(k, 43)
        y, size = cover(min(count, round((u - u0) / (u1 - u0) * count)), v), .04 + .08 * chance(k, 44)
        m.box(shade(CAP, .55 + .35 * chance(k, 45)), at(u, v), (math.cos(turned), math.sin(turned)), size, size * .65,
              y - .12, y + size * .45)
    for k in range(10):
        c = at(u0 + .3 + 2.9 * chance(k, 9), v0 + .15 + .7 * chance(k, 10))
        sprout(m, GREEN[k % 4], c, CROWN - .3, .14, .5, 5, k)


def planks(m, at, low):
    """Old boards over the gap along the eastern wall, from the back of the vault to a ledge at its southern end."""
    wall(m, at(8.95, 11.45), at(INNER, 11.45), .25, low, ((0, 49.75), (1, 49.85)), key=22, solid=m.full)
    for k in range(6 if m.full else 1):
        wide = .15 + .1 * chance(k, 51) if m.full else 1.0
        u0, u1 = (8.62 + .235 * k, 8.98 + .185 * k) if m.full else (9.2, 9.5)
        (x0, z0), (x1, z1) = at(u0, 8.35 + .3 * chance(k, 52)), at(u1, 11.35 + .4 * chance(k, 53))
        up = .035 * (k % 3)
        m.beam(shade(BOARD, .8 + .35 * chance(k, 54)), (x0, 50.38 + up, z0), (x1, 49.97 + up, z1), wide, .045)
    m.solid(at(9.55, 9), at(9.55, 11.6), .55, 49.3, 50.35)


def floor(m, at, grade):
    """Fallen stones in the hollow and the weeds along its walls."""
    spots = ((7.9, 10.3, 1.25, 85, .35), (5.0, 9.4, .8, 34, .12), (8.6, 5.6, .7, 22, .1), (3.3, 7.2, .5, 12, 0),
             (9.3, 10.4, .6, 24, .15), (3.4, 10.6, .7, 16, 0), (7.6, 5.0, 1.1, 22, 0), (6.6, 11.4, 1.4, 26, 0),
             (3.2, 2.3, .6, 26, .15))
    heap(m, grade, [(*at(u, v), r, many, rise) for u, v, r, many, rise in spots])
    for k, (u, v, r) in enumerate(((3.6, 2.0, .3), (3.75, 2.9, .36), (4.0, 3.9, .3), (5.5, 4.3, .26), (9.6, 4.2, .32),
                                   (9.75, 6.6, .3), (4.2, 6.3, .24), (5.4, 8.6, .3), (2.7, 9.7, .3), (9.7, 11.3, .34),
                                   (2.75, 4.0, .26), (6.1, 9.6, .26))):
        c = at(u, v)
        leaves(m, c, grade(*c) - .08, r * 1.25, r * (1.2 + .6 * chance(k, 20)), GREEN[k % 4])
        for j in range(6 if m.full else 0):
            c = at(u + (chance(k, j, 1) - .5) * .8, v + (chance(k, j, 2) - .5) * .8)
            sprout(m, GREEN[(k + j) % 4], c, grade(*c) - .02, .24, .55 + .5 * chance(k, j, 3), 7, k + j)
    for k in range(60 if m.full else 0):
        u, v = 2.6 + 7.2 * chance(k, 21), 3.8 + 7.8 * chance(k, 22)
        c = at(u, v)
        if not (4.4 < u and 5.2 < v < 9.6):
            sprout(m, GREEN[k % 4], c, grade(*c) - .02, .15, .25 + .3 * chance(k, 23), 5, k)


def build(m, grade):
    at, low = place(), 47.8
    earth = banks(m, at, grade)
    terrace(m, at, earth, low)
    eastern_wall(m, at, low)
    alley(m, at, earth, low)
    brick_wall(m, at, low)
    vault(m, at, grade)
    planks(m, at, low)
    bank(m, at, earth, low)
    floor(m, at, grade)
    keep_clear(m, grade, [at(-5, -5), at(LONG + 4, -5), at(LONG + 4, DEEP + 4), at(-5, DEEP + 4)])


SIGHTS = {'dovha-2-cellars': Sight('Підвали зниклого будинку на вулиці Довгій, 2/2', WAY, build, replaces=(WAY,), reach=30)}
