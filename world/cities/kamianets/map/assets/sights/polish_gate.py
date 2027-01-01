"""The Polish Gate over the Smotrych and the tower on the other bank.

Polish Gate, way 234868822 (photographs 01, 05, 08, 09, 10, 12, 14). The north part of the outline is the gate
tower: many-sided, 12.5 m of rubble to the eave under a steep shingle roof of 10.6 m. The road went in by a pointed
arch in its north side, through an empty shaft without floors, out by a second arch and through a low open
barbican, whose own gate stands under a ledge of stones. The barbican bulges towards the river; it has two wide
gun ports under flat arches, square loopholes and small loops at its foot. At the north-west corner a stump of
the town wall with two loopholes.
The rock tower behind the gate on the photographs has no way on the map and is not built.
The outline is drawn with sharp corners; the narrow north-west and south-west sides (08, 10) are cut inside it.
The floor is the ground of the map, which climbs 3.5 m across the shaft: on photograph 14 it is level. A level
floor would bury the north arch, so the arches stand on the middle height of the ground between their feet.
guess: the sides towards the cliff (north-east to south-east), the south side of the tower above the barbican,
the crest of the barbican towards the cliff (it rises with the ground), the length of the stump (a path passes it).

Tower over the river, way 234868857 (photograph 03, from the bridge): round, 7.3 m to the eave, a cone of dark
planks laid in tiers with a white metal cap, loopholes like a keyhole in slabs of pale stone, a plank door under a
flat arch, a shuttered window, left of the door the torn end of a wall with the start of an arch.
guess: the west, north and east sides, the foot of the torn wall (hidden by a roof).
"""
import math

from sight_kit import Frame, Hole, Sight, outline
from castle_kit import DOWN, lerp
from castle_parts import annulus, cone, polar, ring
from polish_gate_parts import (INNER_WEDGES, IRON, PALE, SOFFIT, SHADE, STONE, WEDGES, Gate, barrier, crest, from_inside, grown,
                               loops, sides, softened, tent, thick_wall, voussoirs)
from sky import sky

GATE, OVER_RIVER = 234868822, 234868857
EAVE, ROOF, THICK = 25.6, 10.6, 1.5
CREST, WALL = 20.5, 1.3                                    # of the barbican
SOUTH = -.2, 4.2                                           # place and width of the south arch
SLOT = -.6                                                 # the tall opening of the north-west side, beside the stump
RUBBLE, DARK_PLANKS = 'stone_rubble__b0a797', 'wood_shingle__48434a'
SLAB, DOOR = 'stone_plinth__c9c3b4', 'door_oak__4d3a30'


def window(s, y, w, h, arch=0.0):
    return Hole(s, y, w, h, arch, back='open', deep=THICK)


def gate_arch(f, s, w, h, rise, grade, deep):
    """A way through: it begins under the ground, whose height differs along the wall."""
    ground = [grade(*f.at(s + k * w / 2, o)) for k in (-1, 0, 1) for o in (0, -deep)]
    low = min(ground) - .5
    return Gate(s, low, w, sum(ground) / 6 + h - low, rise, back='open', deep=deep)


def plan():
    """Rings of the tower and of the barbican out of the ten points of the outline."""
    c, d, g, h, i, j, e, f, a, b = outline(GATE)
    along = lambda p, q, reach: lerp(p, q, reach / math.dist(p, q))
    # Photographs 08 and 10 show narrow sides across the north-west and the south-west corner.
    west, south = along(d, c, 1.5), along(d, e, 2.2)
    tower = [a, b, along(c, b, 1.0), along(c, d, 2.3), west, south, e, f]
    return tower, [west, d, *softened(d, g, h, 1.7, 3), *softened(g, h, i, 1.9, 3), i, j, e, south]


def tower_openings(frames, north, south, grade):
    """Openings of the eight sides, from the north-east one westwards round."""
    small = lambda s, y=24.6: window(s, y, .42, .6)
    port = lambda s: Hole(s, grade(*frames[3].at(s, .3)) + .55, .9, .7, .28, deep=.8)
    return [
        [small(-1.1), small(1.0), window(0, 21.7, .55, 1.0, .2)],
        [north, window(.1, 18.5, 1.0, 1.5, .25), window(-1.35, 19.4, .45, .5), window(1.5, 19.4, .45, .5),
         window(-1.2, 20.95, .62, 1.8, .16), window(.1, 20.95, .66, 1.85, .16), window(1.4, 20.95, .72, 1.9, .16),
         window(.1, 23.45, .72, 1.85, .14), window(1.4, 23.45, .78, 1.85, .14), small(-1.3)],
        [small(0), window(.3, 21.9, .46, .65), window(SLOT, 16.6, .95, 3.4, .35)],
        [window(-.95, 24.4, .46, 1.0), window(1.4, 24.4, .46, 1.0), window(0, 21.6, .6, 1.0, .22),
         window(-.55, 18.4, .6, .9, .22), port(-1.85), port(1.5)],
        [window(0, 24.4, .42, .95), window(-.1, 21.3, .42, .9, .15)],
        [south, window(-.2, 21.0, .8, 1.2, .2), window(-2.35, 20.1, .4, .42), window(1.95, 20.1, .4, .42)],
        [small(-.8), small(.8), window(0, 21.6, .5, .9, .2)],
        [small(-1.5), small(.2), small(1.6), window(-.6, 21.7, .55, 1.0, .2), window(1.2, 21.7, .55, 1.0, .2)]]


def tower(m, wall, grade):
    inner = grown(wall, -THICK)
    foot = min(grade(*p) for p in wall + inner) - 1.6
    frames = [Frame(*s) for s in sides(wall)]
    gates = {1: gate_arch(frames[1], .04, 3.8, 3.8, 1.95, grade, THICK),
             5: gate_arch(frames[5], *SOUTH, 3.5, 2.5, grade, THICK)}
    niche = lambda s: Hole(s, grade(*frames[3].at(s, -THICK)) + .1, 1.6, 1.8, .7, deep=.6)
    openings = tower_openings(frames, gates[1], gates[5], grade)
    for k, (outer, back) in enumerate(zip(sides(wall), sides(inner))):
        thick_wall(m, outer, back, foot, EAVE, openings[k], [niche(-1.5), niche(1.0)] if k == 3 else (), dim=2)
        for h in openings[k]:                              # the windows have flat arches of thin stones (08, 10)
            if h.arch and h.back == 'open' and h.y < 23 and h is not gates.get(k):
                voussoirs(m, frames[k], h, .24, 1)
        gate = gates.get(k)
        barrier(m, *[lerp(p, q, .5) for p, q in zip(outer, back)], THICK / 2, foot, EAVE + 4, gate)
        if gate:
            voussoirs(m, frames[k], gate)
            voussoirs(m, Frame(*back[::-1]), from_inside(outer, back, gate), .5, shades=INNER_WEDGES)
    loops(frames[3], m, [(-2.0, 16.1), (-1.1, 16.2), (.2, 16.0), (1.0, 16.2), (2.1, 16.1), (-1.6, 17.4), (.4, 17.5),
                         (1.8, 19.8), (-1.9, 20.4), (.9, 23.2), (-.2, 14.9), (2.3, 14.9)])
    loops(frames[1], m, [(-2.4, 18.2), (2.45, 18.2), (-2.2, 23.0), (2.35, 22.7)])
    tent(m, wall, inner, EAVE, ROOF)


def barbican(m, wall, grade):
    """An open wall round the ground before the south arch; `wall` begins and ends at the tower."""
    n = len(wall) - 2                                      # the last two sides lie in the tower
    inner = grown(wall, [-WALL] * n + [.02] * 2)
    jamb = Frame(wall[n + 1], wall[n]).at(SOUTH[0] + SOUTH[1] / 2 + .1, .02)
    inner[n] = jamb                                        # thinner there, to stay clear of the south arch
    foot = min(grade(*p) for p in wall + inner) - 1.6
    frames = [Frame(p, q) for p, q in zip(wall, wall[1:])]
    west, big = 5, 9                                       # the side between the soft corners, the side of the gate
    out = gate_arch(frames[big], -.5, 4.2, 3.4, 2.5, grade, WALL)
    cut = lambda s, y, w, h, arch=0.0: Hole(s, y, w, h, arch, back='open', deep=WALL)
    loop = lambda k, s: Hole(s, max(grade(*frames[k].at(s, .2)) + .5, 13.2), .75, .6, .25, deep=.8)
    openings = {0: [cut(.4, 17.8, .36, .6)],
                1: [cut(-.45, 17.9, .42, .6), cut(.75, 17.2, 1.5, 1.3, .4), loop(1, .1)],
                west: [cut(-.65, 17.4, 1.45, 1.2, .4), cut(.65, 17.65, .38, .55), cut(1.25, 17.65, .36, .5), loop(west, .9)],
                west + 3: [cut(0, 17.3, .38, .5)],
                big: [out]}
    base = CREST - .9
    drops = (0, 0, .05, 0, .1, .05, .1, .1, .05, 0, 0, 0, 0)
    tops = [max(CREST - drop, grade(*p) + 2.6) for drop, p in zip(drops, wall)]
    for k in range(n):
        thick_wall(m, wall[k:k + 2], inner[k:k + 2], foot, base, openings.get(k, ()), dim=1)
        middle = [lerp(p, q, .5) for p, q in zip(wall[k:k + 2], inner[k:k + 2])]
        barrier(m, *middle, WALL / 2, foot, max(tops) + 1, out if k == big else None)
    lines = [wall, inner, *(grown(wall, [o] * n + [.02] * 2) for o in (.1, -WALL - .08))]
    lines[3][n] = jamb
    spots = []                                             # the crest wears in steps of about two metres
    for k in range(n):
        count = max(1, round(frames[k].length / 2.2)) if m.full else 1
        spots += [(k, i / count, .16 * ((i * 7 + k * 3) % 3) / 2 if i else 0) for i in range(count)]
    lines = [[lerp(line[k], line[k + 1], t) for k, t, _ in spots] + [line[n]] for line in lines]
    high = [tops[k] + (tops[k + 1] - tops[k]) * t - worn for k, t, worn in spots] + [tops[n]]
    crest(m, lines[:2], lines[2:], high, base)
    voussoirs(m, frames[big], out, .44)
    voussoirs(m, Frame(*inner[big:big + 2][::-1]), from_inside(wall[big:big + 2], inner[big:big + 2], out), .45,
              shades=INNER_WEDGES)
    f, y = frames[big], out.y + out.h                      # frame of the gate, photograph 05
    for k in range(7) if m.full else ():
        s = out.s - 2.7 + .772 * k
        f.block(m, PALE, s, s + .75, y + .66 + .02 * (k % 3), y + .84, -.1, .18 + .03 * (k % 2))
    for s in (-2.75, 2.75) if m.full else ():
        f.block(m, STONE, out.s + s - .3, out.s + s + .3, foot, y + .63, -.1, .1)
    loops(frames[west], m, [(-1.2, 16.2), (.3, 16.1), (1.2, 16.4), (-.3, 15.4)])


def stump(m, wall, grade):
    """The end of the town wall, 7 m high, before the north-west corner (08, 10): two square loopholes towards the
    river, a level coping, and a torn north end that spreads to its foot. It leaves the tall opening beside it free."""
    x, z = Frame(wall[3], wall[4]).at(-2.45, .28)          # where its river face ends on the tower
    long, thick, top = 3.9, 1.0, 20.06
    f = Frame((x - .1 * long, z - .995 * long), (x, z))
    half = f.length / 2
    foot = min(grade(*f.at(s, o)) for s in (-half - .8, half) for o in (0, -thick)) - 1.2
    a, b, c, d = f.at(-half), f.at(half), f.at(half, -thick), f.at(-half, -thick)
    m.panel(STONE, a, b, foot, top, [Hole(-.95, 18.0, .8, .78, deep=.6), Hole(.9, 18.0, .64, .75, deep=.45)])
    for p, q, mat in ((b, c, STONE), (c, d, SHADE), (d, a, STONE)):
        m.panel(mat, p, q, foot, top)
    count = 5 if m.full else 1                             # flat stones of the coping
    for k in range(count):
        s0, s1 = (-half + f.length * i / count for i in (k, k + 1))
        f.block(m, PALE, s0 - (.06 if k == 0 else 0), s1 - (.02 if k < count - 1 else 0), top - .05,
                top + .13 + .025 * (k * 2 % 3), -thick - .04, .08)
    rows = 14 if m.full else 1
    step = (top - .1 - foot) / rows
    for k in range(rows):                                  # broken courses, longer towards the foot
        joint = -thick * (.38 + .12 * (k * 2 % 3))
        for i, (o0, o1) in enumerate(((joint, -.02 - .04 * (k * 3 % 4)), (.03 * (k * 2 % 3) + .03 - thick, joint - .02))):
            reach = .1 + .5 * (1 - (k + .5) / rows) + .07 * ((k * 5 + i * 3) % 4)
            f.block(m, (STONE, *WEDGES)[(k * 3 + i) % 4], -half - reach, -half + .1, foot + step * k,
                    foot + step * (k + 1) - (.02 if m.full else 0), o0, o1)
    m.solid(f.at(-half - .5, -thick / 2), f.at(half, -thick / 2), thick / 2, foot, top)


def polish_gate(m, grade):
    body, yard = plan()
    tower(m, body, grade)
    barbican(m, yard, grade)
    stump(m, body, grade)


def keyhole(m, c, r, az, y):
    """A slab of pale stone with a slit that ends in a round hole for the barrel."""
    a = math.radians(az)
    p = polar(c, r, a)
    d = (math.sin(a), -math.cos(a))
    f = Frame((p[0] - d[0], p[1] - d[1]), (p[0] + d[0], p[1] + d[1]))
    f.block(m, SLAB, -.28, .28, y - .45, y + .42, -.2, .05)
    if m.full:
        f.wall(m, 'plain__15130f', -.043, .043, y + .033, y + .27, .07)
        f.shape(m, 'plain__15130f', [(.14 * math.cos(k * math.pi / 5), y - .1 + .14 * math.sin(k * math.pi / 5))
                                     for k in range(10)], .07)


def torn_wall(m, c, r, az, foot, top):
    """Rough teeth of a wall that went on from the tower, and over them the first stones of its arch."""
    a = math.radians(az)
    p, d = polar(c, r, a), (math.sin(a), -math.cos(a))
    f = Frame((p[0] - d[0], p[1] - d[1]), (p[0] + d[0], p[1] + d[1]))
    count = math.ceil((top - .95 - foot) / .38) if m.full else 1
    step = (top - .95 - foot) / count
    for k in range(count):                                 # every other stone sticks out more
        f.block(m, (RUBBLE, STONE)[k % 2], -.5 + .13 * (k * 2 % 3), .42 + .1 * (k * 5 % 4), foot + step * k,
                foot + step * (k + 1) - (.02 if m.full else 0), -.5, .22 + .04 * (k * 3 % 4))
    f.shape(m, SLAB, [(-.6, top - .97), (.62, top - .97), (.58, top - .72), (.38, top - .4), (.05, top - .14), (-.3, top),
                      (-.6, top)], .4, .9)


def round_wall(m, c, r, foot, eave, floor):
    """The wall round, with one wider flat side for the door under its arch of thin stones."""
    turns = [87, 57, *range(50, -266, -15)] if m.full else list(range(87, -273, -30))
    pts = [polar(c, r, math.radians(t)) for t in turns]
    entry = Hole(0, floor - .1, 1.25, 2.95, .2, back=DOOR, deep=.3)
    shutter = Hole(0, eave - 4.05, .5, .7, back='wood_planks__4d3a30', deep=.12)
    for k, (a, b) in enumerate(sides(pts)):
        holes = [entry] if k == 0 else [shutter] if k == (2 if m.full else 1) else []
        m.panel(RUBBLE, a, b, foot, eave, holes, u0=-math.radians(turns[k]) * r, axis=c if k else None)
    voussoirs(m, Frame(*pts[:2]), entry, .26)


def tower_over_river(m, grade):
    pts = outline(OVER_RIVER)
    c = tuple((min(p[k] for p in pts) + max(p[k] for p in pts)) / 2 for k in (0, 1))
    r = sum(math.dist(p, c) for p in pts) / len(pts)
    floor = grade(*polar(c, r, math.radians(72)))
    eave = floor + 7.3
    foot = min(grade(*p) for p in pts) - 1.2
    round_wall(m, c, r, foot, eave + (0 if m.full else .15), floor)
    torn_wall(m, c, r, 107, foot, eave - 1.9)
    for az in (81, 117, 144, 180, 216, 252, 288):
        keyhole(m, c, r, az, eave - 1.2)
    curve = ((1, 0), (.84, .11), (.62, .26), (.42, .54), (.2, .84), (.07, .97))
    if not m.full:                                         # the cone has a soffit only near by
        annulus(m, SOFFIT, c, r - .3, r + .32, eave + .11, 12, DOWN)
    cone(m, DARK_PLANKS, c, r + .32, eave, 6.1, 12, curve, soffit=r - .1)
    for share, t in curve[1:-1] if m.full else ():         # the tiers of planks overlap
        y = eave + .12 + 6.1 * t
        annulus(m, DARK_PLANKS, c, (r + .32) * share - .1, (r + .32) * share + .07, y - .06, 12, DOWN)
        ring(m, DARK_PLANKS, c, [((r + .32) * share + .07, y - .06), ((r + .32) * share, y + .06)], 12)
    tip = eave + .12 + 6.1 * .97
    ring(m, 'metal_painted__d9dadb', c, [(.27, tip - .12), (.2, tip + .1), (.05, tip + .28)], 8)
    m.beam(IRON, (c[0], tip + .1, c[1]), (c[0], tip + 1.8, c[1]), sky(m, .06))
    m.round_solid(c, r, foot, eave + 5)


SIGHTS = {
    'polish-gate': Sight('Польська брама', GATE, polish_gate, replaces=(GATE,), reach=40),
    'tower-over-river': Sight('Башта за річкою', OVER_RIVER, tower_over_river, replaces=(OVER_RIVER,), reach=40),
}
