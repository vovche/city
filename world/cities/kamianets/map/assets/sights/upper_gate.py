"""The Upper Ruska Gate over Uspenska Street: a rubble gate house of two storeys, its timber gallery to the town
and the ends of the two high town walls that meet at it.

Plan: OpenStreetMap way 274565373; the lane (way 675701519) crosses it a little askew, so the two arches are not
opposite. On photographs: the south front of 2012 (wide low arch with pale jambs, one small window with a sloping
sill over it, dark eave with rafter ends, a wall lamp, the town wall with walled-up ports as high as the eave) and
the north side of 2017 and 2021, whose state is built here (a gallery of four posts with braces, a small light
right through the upper storey, a hipped shingle roof that runs on over the gallery). Its length of 10 m on the map
gives the scale: the rail is then 1.0 m high and the eave 7.7 m. The arches are 0.4 m wider and higher than
measured, for the cars of the game.

The walls beside it belong to ../ramparts (hlover-walls and south-town-walls), which end lower or farther out than
on the photographs. Here they only get what is missing: see upper_gate_walls.py. `guess`: the west and the east end
without openings, the thickness of the walls, the steeper north slope of the roof.
"""
from castle_kit import DOWN, UP, Hole
from ruska_gate_parts import arch_loop, foot, solid_beside, stones, vault, way_solids
from sight_kit import Frame, Sight, bush, leaves
from upper_gate_walls import north_wall, south_wall

SUNNY, STONE, INSIDE = 'stone_rubble__bfb6a2', 'stone_rubble__aea591', 'stone_rubble__8f8775'
JAMB, WEDGE = 'stone_plinth__c4baa4', 'stone_rubble__c8bb9b'
SHINGLE, WOOD, PLANKS = 'wood_shingle__8d877e', 'wood_raw__665343', 'wood_planks__75624f'
DARK_WOOD, IRON, LAMP = 'wood_raw__4a3d32', 'metal_painted__6f7274', 'plain__d9d8cf'
NE, NW, SW, SE = (-266.42, 508.46), (-275.31, 513.15), (-272.72, 517.99), (-263.83, 513.31)
NORTH, SOUTH, WEST, EAST = Frame(NE, NW), Frame(SW, SE), Frame(NW, SW), Frame(SE, NE)
HALF, DEPTH = NORTH.length / 2, WEST.length
ROAD = 21.5                                              # the lane under the arch
FLOOR, TOP, DRIP, RIDGE = ROAD + 4.75, ROAD + 7.7, ROAD + 7.75, ROAD + 9.24
RIDGE_OUT, EAVE_OUT, GALLERY_OUT = -2.0, 0.4, 1.65       # metres north of the north wall
PITCH = (RIDGE - DRIP) / (EAVE_OUT - RIDGE_OUT)
POSTS = [e - HALF for e in (1.95, 3.82, 5.69, 7.56)]     # measured from the east corner
POST_OUT = 1.3


def slope(o):
    """Height of the north side of the roof, `o` metres before the north wall."""
    return RIDGE - PITCH * (o - RIDGE_OUT)


def body(m, grade):
    """Walls and ways through. The light model has the real openings too: daylight shows in them from afar."""
    near, m.full = m.full, True
    low = foot(grade, NE, NW, SW, SE)
    inner = Hole(4.95 - HALF, low + 0.1, 3.3, ROAD + 3.85 - low - 0.1, 0.5, 'open', 0.01)
    outer = Hole(6.25 - HALF, low + 0.1, 3.3, ROAD + 3.75 - low - 0.1, 0.45, 'open', 0.01)
    light = Hole(5.0 - HALF, FLOOR + 0.85, 0.5, 0.75, 0.0, 'open', 0.01)
    window = Hole(6.3 - HALF, FLOOR + 0.35, 0.72, 1.45, 0.08, 'open', 0.01)
    NORTH.wall(m, STONE, -HALF, HALF, low, TOP, 0, [inner, light])
    SOUTH.wall(m, SUNNY, -HALF, HALF, low, TOP, 0, [outer, window])
    for f in (WEST, EAST):
        f.wall(m, STONE, -f.length / 2, f.length / 2, low, TOP)
        solid_beside(m, f, [], low, TOP)
    solid_beside(m, NORTH, [inner], low, TOP)
    solid_beside(m, SOUTH, [outer], low, TOP)
    passage(m, inner, outer, low)
    shaft(m, light, window)
    m.full = near
    if m.full:
        stones(m, NORTH, inner, 0.5, 'stone_rubble__a39a86', 17)
        stones(m, SOUTH, outer, 0.36, WEDGE, 17)
        stones(m, SOUTH, window, 0.24, WEDGE, 5)
        jambs(m, outer)
        lamp(m)


def passage(m, inner, outer, low):
    """The way through: wider behind the narrow outer arch, as on the photographs from the town."""
    behind = Hole(outer.s, outer.y, 3.8, outer.h + 0.25, 0.5)
    town, wide = arch_loop(NORTH, inner, -0.01), arch_loop(SOUTH, behind, -0.8)[::-1]
    neck, front = arch_loop(SOUTH, outer, -0.8)[::-1], arch_loop(SOUTH, outer, -0.01)[::-1]
    way_solids(m, [town, front], low, TOP)
    vault(m, INSIDE, [town, wide])
    vault(m, JAMB, [neck, front])
    for a, b, c, d in zip(wide, wide[1:], neck[1:], neck):
        m.face(STONE, [a, b, c, d], tuple(-k for k in SOUTH.out))


def shaft(m, light, window):
    """The view through the upper storey; the sill of the window slopes inwards and up."""
    deep = Hole(window.s, FLOOR + 0.95, 0.72, 0.85, 0.08)
    small = arch_loop(NORTH, light, -0.01)
    loops = [arch_loop(SOUTH, window, -0.01), arch_loop(SOUTH, deep, -0.6)]
    vault(m, STONE, [loop + loop[:1] for loop in loops])
    # The square light and the arched window differ in points: the last stretch is a plain frame of four sides.
    four = [loops[1][k] for k in (0, 1, -2, -1)]
    far = [small[k] for k in (3, 2, 1, 0)]
    vault(m, INSIDE, [four + four[:1], far + far[:1]])
    crown = loops[1][1:-1]
    middle = [(crown[0][k] + crown[-1][k]) / 2 for k in range(3)]
    for a, b in zip(crown, crown[1:]):
        m.face(INSIDE, [middle, a, b], SOUTH.out)


def jambs(m, hole):
    """Pale dressed blocks beside the outer arch, long and short by turns, and a guard stone at the foot."""
    y, k = ROAD - 0.5, 0
    spring = hole.y + hole.h - hole.arch
    while y < spring - 0.1:
        high = min(spring - y, (0.42, 0.33, 0.5, 0.36)[k % 4])
        for side in (-1, 1):
            edge = hole.s + side * hole.w / 2
            long = (0.62, 0.36, 0.5, 0.3)[(k + (side > 0)) % 4]
            s0, s1 = sorted((edge - side * 0.022, edge + side * long))
            SOUTH.block(m, (JAMB, WEDGE, JAMB)[(k + side) % 3], s0, s1, y + 0.015, y + high - 0.015, -0.1, 0.035)
        y, k = y + high, k + 1
    edge = hole.s + hole.w / 2
    SOUTH.block(m, JAMB, edge + 0.01, edge + 0.4, ROAD - 0.6, ROAD + 0.32, -0.3, 0.16)


def lamp(m):
    """The street lamp on the south wall, right under the eave."""
    s = 6.5 - HALF
    m.beam(IRON, SOUTH.p(s, TOP - 0.5, 0), SOUTH.p(s, TOP - 0.22, 0.3), 0.05)
    SOUTH.block(m, IRON, s - 0.1, s + 0.1, TOP - 0.34, TOP - 0.16, 0.24, 0.48)
    SOUTH.block(m, LAMP, s - 0.085, s + 0.085, TOP - 0.6, TOP - 0.34, 0.26, 0.46)


def plate(m, points, edges, thick=0.15):
    """One plane of the roof [(s, y, o)]: shingles above, boards below; `edges`: which sides are open."""
    top = [NORTH.p(*p) for p in points]
    down = [(x, y - thick, z) for x, y, z in top]
    m.face(SHINGLE, top, UP)
    m.face(DARK_WOOD, down, DOWN)
    c = [sum(p[k] for p in top) / len(top) for k in range(3)]
    for k in edges:
        j = (k + 1) % len(top)
        out = ((top[k][0] + top[j][0]) / 2 - c[0], 0, (top[k][2] + top[j][2]) / 2 - c[2])
        m.face(DARK_WOOD, [top[k], top[j], down[j], down[k]], out)


def roof(m):
    """Hipped shingle roof; its north side runs on over the gallery in one plane."""
    end, back = HALF + 0.35, -DEPTH - 0.45
    east, west = -HALF + 0.85, HALF - 0.9                # the ends of the ridge
    a, b, c, d = (-end, DRIP, EAVE_OUT), (end, DRIP, EAVE_OUT), (end, DRIP, back), (-end, DRIP, back)
    p, q = (east, RIDGE, RIDGE_OUT), (west, RIDGE, RIDGE_OUT)
    s0, s1 = 1.0 - HALF, 9.1 - HALF
    low = slope(GALLERY_OUT)
    plate(m, [a, (s0, DRIP, EAVE_OUT), (s1, DRIP, EAVE_OUT), b, q, p], (0, 2))
    plate(m, [(s0, DRIP, EAVE_OUT), (s1, DRIP, EAVE_OUT), (s1 + 0.1, low, GALLERY_OUT), (s0 - 0.1, low, GALLERY_OUT)], (1, 2, 3))
    plate(m, [b, c, q], (0,))
    plate(m, [c, d, p, q], (0,))
    plate(m, [d, a, p], (0,))
    if not m.full:
        return
    for (s, y, o), (t, v, w) in ((p, q), (a, p), (b, q), (c, q), (d, p)):
        m.beam(SHINGLE, NORTH.p(s, y + 0.02, o), NORTH.p(t, v + 0.02, w), 0.16, 0.06)
    for f, s, t in ((NORTH, -HALF, HALF), (SOUTH, -HALF, HALF), (WEST, -DEPTH / 2, DEPTH / 2), (EAST, -DEPTH / 2, DEPTH / 2)):
        f.block(m, DARK_WOOD, s + 0.05, t - 0.05, TOP - 0.02, TOP + 0.12, -0.3, -0.04)
    for k in range(11):
        s = -HALF + 0.15 + (2 * HALF - 0.3) * k / 10
        m.beam(WOOD, SOUTH.p(s, DRIP - 0.09, -0.2), SOUTH.p(s, DRIP - 0.23, 0.38), 0.1, 0.12)


def gallery(m):
    """Timber gallery over the inner arch: joists, floor, four posts with braces, rail and the plate of the roof."""
    west = 8.1 - HALF
    first, high = POSTS[0] - 0.12, slope(POST_OUT) - 0.25
    NORTH.block(m, PLANKS, first, west, FLOOR - 0.07, FLOOR, 0.02, POST_OUT + 0.14)
    if not m.full:                                       # blocks have no underside in the light model
        edge = POST_OUT + 0.14
        ring = [NORTH.at(s, o) for s, o in ((first, 0.02), (west, 0.02), (west, edge), (first, edge))]
        m.lid(PLANKS, ring, FLOOR - 0.07, DOWN)
    bar = lambda s, y, o, t, v, w, thick: m.beam(WOOD, NORTH.p(s, y, o), NORTH.p(t, v, w), thick)
    bar(s0 := 1.0 - HALF + 0.15, high, POST_OUT, 9.1 - HALF - 0.15, high, POST_OUT, 0.17)
    for s in POSTS:
        bar(s, FLOOR - 0.1, POST_OUT, s, high, POST_OUT, 0.17)
    bar(first, FLOOR + 1.0, POST_OUT, west, FLOOR + 1.0, POST_OUT, 0.1)
    if not m.full:
        return
    bar(POSTS[0], FLOOR + 1.0, 0, POSTS[0], FLOOR + 1.0, POST_OUT, 0.09)
    for o in (0.2, 0.47, 0.74, 1.01):                    # the end rail stands on upright bars
        bar(POSTS[0], FLOOR, o, POSTS[0], FLOOR + 0.96, o, 0.07)
    middles = [(s + t) / 2 for s, t in zip(POSTS, POSTS[1:])]
    for s in (*POSTS, *middles):
        bar(s, FLOOR - 0.17, -0.3, s, FLOOR - 0.17, POST_OUT + 0.3, 0.19)
    NORTH.block(m, WOOD, first, west, FLOOR, FLOOR + 0.13, POST_OUT + 0.05, POST_OUT + 0.12)
    for s in middles:
        bar(s, FLOOR, POST_OUT, s, FLOOR + 0.96, POST_OUT, 0.08)
    for s in POSTS:
        for turn in (-1, 1):
            bar(s + turn * 0.55, high - 0.05, POST_OUT, s, high - 0.55, POST_OUT, 0.09)
            if s + turn * 0.5 < west:
                bar(s + turn * 0.5, FLOOR + 0.03, POST_OUT, s, FLOOR + 0.5, POST_OUT, 0.08)
    count = 11
    for k in range(count):
        s = s0 + 0.05 + (8.1 - 0.4) * k / (count - 1)
        bar(s, slope(-0.1) - 0.21, -0.1, s, slope(GALLERY_OUT - 0.08) - 0.21, GALLERY_OUT - 0.08, 0.1)


def green(m, grade):
    """Shrubs at the foot of the walls, clear of the lane."""
    for x, z, high in ((-264.9, 505.8, 2.2), (-266.6, 502.6, 2.6), (-269.2, 499.2, 2.0), (-262.6, 517.4, 1.7),
                       (-260.4, 521.6, 1.5), (-257.4, 526.4, 1.4), (-274.6, 520.0, 1.4)):
        bush(m, (x, z), high)
    for x, z, r, high in ((-263.4, 515.6, 0.5, 0.5), (-261.9, 519.5, 0.6, 0.5), (-259.1, 523.8, 0.6, 0.45),
                          (-267.2, 506.9, 0.55, 0.5), (-268.2, 505.7, 0.6, 0.45), (-275.8, 509.0, 0.4, 0.35),
                          (-277.6, 507.0, 0.45, 0.35)) if m.full else ():
        leaves(m, (x, z), grade(x, z) - 0.05, r, high, 'plain__55703a')


def build(m, grade):
    body(m, grade)
    roof(m)
    gallery(m)
    north_wall(m, grade)
    south_wall(m, grade)
    green(m, grade)


SIGHTS = {'upper-gate': Sight('Верхня Руська брама', 274565373, build, replaces=(274565373,))}
