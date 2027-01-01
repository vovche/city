"""The Ruska (Ruthenian) Gate over the Smotrych: gate house, long wing, two round towers and the gallery between.

Plan: OpenStreetMap ways 719083161, 274565504 (gate tower), 274565505 (tower by the river). The old road comes
from the north-west through the foot of the gate tower, along a lane under the timber gallery and through the arch
of the gate house into the yard. On photographs: the two white-framed windows over the arch, stone gables with
kneelers, six upper windows of the wing, its three doors, the sun, the narrower upper drum with a corbelled crown,
the ashlar front with a slab between two slits, the portcullis, the gallery on corbels.

The walls of ways 274565522 and 274565524 belong to ../ramparts/hlover-walls: here the first one only gets its upper
part and the gallery. The path 672669669 of the map cuts the wing at the small door under the awning, so that door
is a free way (in truth it lies two metres nearer to the arch and is
about 1.8 m high; here 2.4 m, to pass upright). Heights are scaled from known widths on the
photographs and from a person in the arch (about 0.5 m), over a yard levelled by pads of site.json: 8.2 m at the arch,
7.6 m at the river tower.

`guess`: the far ends of the four timber props of the gallery, the north-west side of the wing, the slope wall over
the lane beyond its two loopholes, the inside of the gate tower, and the slab, left without its arms and year.
The upper gate over Uspenska Street (way 274565373), often called by the same name, is a sight of its own.
"""
import math

from castle_kit import STONE_PALE, Hole, lerp
from castle_parts import STRAIGHT, Opening, cone, polar, ring
from ruska_gate_parts import (COPING, OAK, PLANKS, ROUGH, SHINGLE, STONE, WOOD, arch_loop, awning, corner_pier, cornice,
                              drum, flag, foot, gable, mitred, pitched, portcullis, props, putlogs, replace_s,
                              solid_beside, stones, vault, way_solids, white_frame, window)
from ruska_gate_river import museum_door, river_tower, sill
from sight_kit import Sight
from town_kit import Frame

ASHLAR, WHITE = 'stone_plinth__cdc5b4', 'plaster_worn__ddd9cd'
# Gate house: east and south corner of its front to the yard, west and north corner of the ashlar front.
A, B, C, D = (-327.94, 486.84), (-334.38, 490.76), (-339.69, 484.05), (-333.45, 478.98)
YARD_BEND, LANE_BEND = (-337.71, 494.44), (-343.01, 488.34)
YARD_END, LANE_END = (-348.09, 507.83), (-353.25, 503.11)
GATE, GATE_R = (-346.56, 473.53), 4.27
GALLERY = [(-338.55, 483.12), (-348.1, 478.7), (-349.98, 476.09)]
YARD = 8.2                                               # the levelled ground at the arch, by the pads of ../../site.json
GATE_EAVE, GATE_RISE = YARD + 7.4, 2.5
WING_EAVE, WING_RISE, FLOOR = YARD + 6.3, 2.7, YARD + 4.35     # the floor of the timber gallery


# Half thickness of the wall under the gallery to either side: it encloses the crest of the ramparts' wall.
GARDENS, LANE = 0.88, 0.84


def toward(a, b, metres):
    return lerp(a, b, metres / math.dist(a, b))


def gate_house(m, grade):
    front, rear = Frame(B, A), Frame(D, C)
    half, back = front.length / 2, rear.length / 2
    low = foot(grade, A, B, C, D)
    yard = Hole(0.2, low + 0.1, 4.0, grade(*front.at(0.2)) + 2.75 - low - 0.1, 1.7, 'open', 0.01)
    lane = Hole(2.6 - back, low + 0.1, 3.3, grade(*rear.at(2.6 - back)) + 3.0 - low - 0.1, 1.45, 'open', 0.01)
    panes = [white_frame(m, WHITE, front, window(m, front, s, GATE_EAVE - 3.2, 1.0, 1.4, 0)) for s in (-0.75, 1.2)]
    front.wall(m, STONE, -half, half, low, GATE_EAVE, 0, [yard, *panes])
    # The ashlar ends at the gallery; the rubble behind the gallery is a little deeper.
    split = 4.75 - back
    slab = GATE_EAVE - 3.0
    ashlar = Frame(rear.at(-back, 0.12), rear.at(split, 0.12))
    move = -back + ashlar.length / 2
    slits = [Hole(lane.s - move + s, slab + 0.15, 0.22, 0.8, deep=0.2) for s in (-0.82, 0.82)]
    way = Hole(lane.s - move, lane.y, lane.w, lane.h, lane.arch, 'open', 0.01)
    ashlar.wall(m, ASHLAR, -ashlar.length / 2, ashlar.length / 2, low, GATE_EAVE, 0, [way, *slits])
    rear.wall(m, ROUGH, split, back, low, GATE_EAVE)
    rear.block(m, ASHLAR, split - 0.3, split, low, GATE_EAVE - 0.02, -0.1, 0.2)
    rear.block(m, ASHLAR, -back + 0.02, -back + 0.55, low, GATE_EAVE - 0.02, -0.1, 0.3)
    ashlar.block(m, COPING, (s := way.s) - 0.52, s + 0.52, slab, slab + 1.7, -0.1, 0.12)
    stones(m, front, yard, 0.5)
    stones(m, ashlar, way, 0.58, 'stone_plinth__c2b9a6', 9)
    if m.full:
        ashlar.block(m, ASHLAR, s - 0.42, s + 0.42, slab + 0.1, slab + 1.6, 0, 0.16)
        shield = [(s + x, slab + y) for x, y in ((-0.28, 1.1), (-0.28, 0.6), (0, 0.25), (0.28, 0.6), (0.28, 1.1))]
        ashlar.shape(m, COPING, shield, 0.21, 0.08)
        portcullis(m, ashlar, way)
        front.block(m, PLANKS, -0.45, 0.95, YARD + 3.3, YARD + 4.0, -0.05, 0.08)
        front.block(m, WOOD, -0.33, 0.83, YARD + 3.4, YARD + 3.9, 0, 0.12)
    loops = [arch_loop(front, yard, -0.01), arch_loop(ashlar, way, -0.01)[::-1]]
    vault(m, ROUGH, loops)
    way_solids(m, loops, low, GATE_EAVE)
    solid_beside(m, front, [yard], low, GATE_EAVE)
    solid_beside(m, ashlar, [way], low, GATE_EAVE)
    m.solid(rear.at(split, -0.35), rear.at(back, -0.35), 0.35, low, GATE_EAVE)
    cornice(m, STONE, front, GATE_EAVE - 0.55, -half, half)
    cornice(m, ASHLAR, rear, GATE_EAVE - 0.55, -back, back)
    west, east = Frame(C, B), Frame(A, D)
    for f, y in ((west, WING_EAVE - 1.9), (east, low)):
        gable(m, STONE, f, y, GATE_EAVE, GATE_RISE)
        solid_beside(m, f, [], low, GATE_EAVE)
    eave = lambda f, s: f.p(s, GATE_EAVE - 0.02, 0.45)
    top = [f.p(0, GATE_EAVE + GATE_RISE, -0.3) for f in (west, east)]
    pitched(m, [eave(front, -half + 0.3), eave(front, half - 0.3)], top, [eave(rear, back - 0.3), eave(rear, 0.3 - back)])


def cut(points):
    """The line with its bend turned into a short side, where the path passes."""
    a, bend, b = points
    return [a, toward(bend, a, 1.35), toward(bend, b, 1.35), b]


def wing(m, grade):
    """The long house between the gate and the river tower."""
    yard = cut([B, YARD_BEND, lerp(YARD_BEND, YARD_END, 1 + 2.4 / 16.94)])
    lane = cut([C, LANE_BEND, lerp(LANE_BEND, LANE_END, 1 + 1.7 / 17.97)])
    sides = [Frame(b, a) for a, b in zip(yard, yard[1:])], [Frame(a, b) for a, b in zip(lane, lane[1:])]
    ways = []
    for row, line in zip(sides, (yard, lane)):
        low = foot(grade, *line)
        for k, f in enumerate(row):
            holes = openings(m, f, k, grade) if row is sides[0] else blind_side(m, f, k)
            if k == 1:
                floor = grade(*f.at(0))
                ways.append(Hole(0, low + 0.1, 2.2, floor + 2.4 - low - 0.1, 0.7, 'open', 0.01))
                holes.append(ways[-1])
            for h in holes:
                stones(m, f, h, 0.32)
            f.wall(m, STONE if row is sides[0] else ROUGH, -f.length / 2, f.length / 2, low, WING_EAVE, 0, holes)
            solid_beside(m, f, [ways[-1]] if k == 1 else [], low, WING_EAVE)
    loops = [arch_loop(sides[0][1], ways[0], -0.01), arch_loop(sides[1][1], ways[1], -0.01)[::-1]]
    vault(m, ROUGH, loops)
    way_solids(m, loops, foot(grade, *yard), WING_EAVE)
    awning(m, sides[0][1], 0, grade(*sides[0][1].at(0)) + 2.65, 1.9)
    drop = WING_EAVE - 0.05
    left, right = eaves(yard, sides[0], drop), eaves(lane, sides[1], drop)
    ridge = [(*lerp(p, q, 0.5), WING_EAVE + WING_RISE) for p, q in zip(yard, lane)]
    pitched(m, left, [(x, y, z) for x, z, y in ridge], right)
    museum_door(m, sides[0][2], sides[0][2].length / 2 - 13.29, grade)


def eaves(line, frames, y, out=0.45):
    """The line of a wall moved out under the drip of the roof."""
    normals = [frames[0].n, *(f.n for f in frames)]
    return [(p[0] + n[0] * out, y, p[1] + n[1] * out) for p, n in zip(line, normals)]


def openings(m, f, k, grade):
    """Windows and doors to the yard; distances are measured from the gate house."""
    start = (0.0, 3.61, 6.31)[k]
    at = lambda metres: f.length / 2 - (metres - start)
    upper = ((1.7,), (5.0,), (8.9, 12.7, 16.4))[k]
    out = [window(m, f, at(d), WING_EAVE - 2.15, 1.05, 1.6) for d in upper]
    if k == 2:
        out += [window(m, f, at(d), grade(*f.at(at(d))) + 0.3, 1.1, 1.2, rows=2) for d in (9.3, 12.6)]
        out.append(window(m, f, at(19.6), sill(f, at(19.6), grade) + 3.15, 1.3, 1.1, rows=2))
        ground = grade(*f.at(at(16.2)))
        out.append(Hole(at(16.2), ground - 0.1, 1.15, 2.0, 0.25, back='door_oak__5f4130', deep=0.35))
        out.append(Hole(at(19.6), sill(f, at(19.6), grade), 1.9, 2.3, 0, back=ROUGH if m.full else PLANKS, deep=0.75))
    return out


def blind_side(m, f, k):
    """guess: a few small windows under the eave of the side to the gardens."""
    return [window(m, f, s, WING_EAVE - 2.3, 0.8, 1.1, rows=2) for s in ((), (), (-6.0, -1.5, 3.0))[k]]


def gate_tower(m, grade):
    """Tower over the road: in from the north-west, out to the lane."""
    c, r, sides = GATE, GATE_R, 24
    low = foot(grade, *(polar(c, r, k) for k in range(6)))
    doors = []
    for az in (37.5, 187.5):
        floor = grade(*polar(c, r, math.radians(az)))
        doors.append((az, Hole(0, low + 0.1, 2.75, floor + 2.95 - low - 0.1, 1.1, 'open', 0.01)))
    split = max(h.y + h.h for _, h in doors) + 0.25
    # On the garden side a low port stands beside the big arch.
    out, into = drum(m, ROUGH, c, r, low, split, doors, {232: Hole(0, 10.7, 0.8, 0.8, 0.35, deep=0.7)})
    holes = dict(zip((37.5, 187.5), (h for _, h in doors)))
    loops = [arch_loop(out, holes[187.5], -0.01), arch_loop(into, holes[37.5], -0.01)[::-1]]
    vault(m, ROUGH, loops)
    way_solids(m, loops, low, split)
    ports = [Opening(az, 12.4, 1.0, 0.8, 0.45, trim=STONE_PALE, pointed=True, deep=0.25) for az in (182, 227, 262, 307)]
    ports += [Opening(az, 14.1, 0.95, 0.5, deep=0.25) for az in (187, 232, 292, 52)]
    ports += [Opening(az, 16.45, 0.8, 0.8, 0.3, trim=STONE_PALE, deep=0.25) for az in range(22, 360, 45)]
    ring(m, ROUGH, c, [(r, split), (r - 0.06, 13.6), (r - 0.12, 15.9), (r - 0.18, 18.1)], sides, ports)
    for f, h in ((into, holes[37.5]), (out, holes[187.5])):
        stones(m, f, h, 0.45)
    putlogs(m, c, ((r - 0.05, 13.4), (r - 0.09, 15.2), (r - 0.15, 17.6)))
    cone(m, SHINGLE, c, 4.85, 18.0, 3.7, sides, STRAIGHT, soffit=4.0)
    flag(m, c, 21.6)


def gallery(m, grade):
    """Upper part of the wall between the gate house and the gate tower, a timber gallery to the lane."""
    first, second = Frame(GALLERY[1], GALLERY[0]), Frame(GALLERY[2], GALLERY[1])           # seen from the gardens
    ports = [Hole(s, FLOOR + 1.15, 1.0, 1.0, 0.4, 'open', 0.02, trim=STONE_PALE) for s in (-3.6, -0.8)]
    niche = [Hole(-0.35, FLOOR + 1.15, 1.0, 1.0, 0.4, ROUGH, 0.4, trim=STONE_PALE)]       # the one by the tower is walled up
    gardens, lane = (mitred(GALLERY, o) for o in (-GARDENS, LANE))
    for k, f, holes in ((0, first, ports), (1, second, niche)):
        out, back = Frame(gardens[k + 1], gardens[k]), Frame(lane[k], lane[k + 1])
        shifted = [[replace_s(h, turn * (h.s + (f.c[0] - g.c[0]) * f.d[0] + (f.c[1] - g.c[1]) * f.d[1])) for h in holes]
                   for g, turn in ((out, 1), (back, -1))]
        out.wall(m, ROUGH, -out.length / 2, out.length / 2, FLOOR + 0.1, FLOOR + 2.3, 0, shifted[0])
        back.wall(m, ROUGH, -back.length / 2, back.length / 2, FLOOR - 3.1, FLOOR + 2.6, 0, () if k else shifted[1])
        if m.full:
            for h in () if k else holes:
                loops = [arch_loop(f, h, GARDENS - 0.01), arch_loop(f, h, 0.01 - LANE)]
                vault(m, ROUGH, [loop + loop[:1] for loop in loops])
    corner_pier(m)
    m.panel(ROUGH, lane[2], gardens[2], FLOOR - 0.5, FLOOR + 2.3)
    f, half, outer, inner = first, first.length / 2, -1.2, 2.35
    f.block(m, PLANKS, -half + 0.5, half, FLOOR - 0.12, FLOOR, -1.95, -0.5)
    ends = ((f, half), (f, -half), (second, -second.length / 2))
    rows = [[g.p(s, FLOOR + y, -o) for g, s in ends] for o, y in ((outer, 2.05), (0, 2.9), (inner, 1.95))]
    pitched(m, *rows, 0.14)
    m.beam(OAK, f.p(-half + 0.6, FLOOR - 0.06, -1.9), f.p(half, FLOOR - 0.06, -1.9), 0.2)
    m.beam(OAK, f.p(-half + 0.6, FLOOR + 1.98, -1.85), f.p(half, FLOOR + 1.98, -1.85), 0.16)
    if not m.full:
        return
    props(m, f, grade, FLOOR - 0.5)
    count, step = 5, (f.length - 1.6) / 5
    for k in range(count + 1):
        s = half - 0.12 - step * k
        m.beam(OAK, f.p(s, FLOOR - 0.1, -1.88), f.p(s, FLOOR + 2, -1.88), 0.16)
        f.block(m, COPING, s - 0.17, s + 0.17, FLOOR - 0.5, FLOOR - 0.14, -1.6, -0.5)
        for turn in (-1, 1):
            if 0 < k < count or turn == (-1 if k == 0 else 1):
                m.beam(OAK, f.p(s, FLOOR + 1.35, -1.88), f.p(s + turn * 0.55, FLOOR + 1.95, -1.88), 0.1)
        if k < count:
            m.beam(OAK, f.p(s, FLOOR + 0.85, -1.88), f.p(s - step, FLOOR + 0.85, -1.88), 0.1)
            m.beam(OAK, f.p(s - step / 2, FLOOR, -1.88), f.p(s - step / 2, FLOOR + 0.85, -1.88), 0.09)


def slope_wall(m, grade):
    """The wall that holds the slope over the lane; two loopholes by the gate are on a photograph, the rest is a guess."""
    points = [D, (-339.0, 476.5), polar(GATE, GATE_R - 0.4, math.radians(-5))]
    for k, (a, b) in enumerate(zip(points, points[1:])):
        f = Frame(b, a)
        half, low = f.length / 2, foot(grade, a, b)
        parts = 3 if m.full else 1
        for j in range(parts):
            s0, s1 = -half + f.length * j / parts, -half + f.length * (j + 1) / parts
            top = YARD + (3.0 + 0.2 * (j % 2) if k else (4.3, 5.1, 5.9)[j if m.full else 1])
            holes = [Hole(0, YARD + 3.5, 0.42, 0.9, deep=0.5)] if k == 0 and j and m.full else []
            g = Frame(f.at(s0), f.at(s1))
            g.wall(m, ROUGH, -g.length / 2, g.length / 2, low, top, 0, holes)
            Frame(f.at(s1, -0.9), f.at(s0, -0.9)).wall(m, ROUGH, -g.length / 2, g.length / 2, low, top)
            m.lid(ROUGH, [f.at(s, o) for s, o in ((s0, 0), (s1, 0), (s1, -0.9), (s0, -0.9))], top)
            for s, way in ((s0, -1), (s1, 1)):
                m.face(ROUGH, [f.p(s, y, o) for y, o in ((YARD + 2.8, 0), (top, 0), (top, -0.9), (YARD + 2.8, -0.9))],
                       (f.d[0] * way, 0, f.d[1] * way))
        m.solid(f.at(-half, -0.45), f.at(half, -0.45), 0.45, low, YARD + 3.5)


def build(m, grade):
    gate_house(m, grade)
    wing(m, grade)
    river_tower(m, grade)
    gate_tower(m, grade)
    gallery(m, grade)
    slope_wall(m, grade)


SIGHTS = {'ruska-gate': Sight('Руська брама', 719083161, build, replaces=(719083161, 274565504, 274565505))}
