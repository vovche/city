"""The Watch tower on the rock by the Ruska gate, and the foundations of the church of Mary and Joseph.

Watch tower, OpenStreetMap way 274565508, from two photographs of its own (rock-tower 11 and 00) and a distant one
(ruska-gate 00): a round tower on a rock over the lane. Under the eaves the wall steps out over a ragged ledge 2.6 m
below them; a small square window under a fan of stones on edge; a low shingled cone with twelve sides; a tapering
wooden mast with a torn banner of sheet iron. Beside it a retaining wall of thin slabs stands on the rock: it makes a
prow at the foot of the tower, a recess, and a curve with one loophole up to the gate tower (ruska-gate 00 and 11).
Heights: a camera fitted to ruska-gate 00 puts the eaves 3-5 m over those of the gate tower (19.2 m): 23 m here, for the
slopes of the terrain of the game are lower than in life. 6.4 m of masonry stand free of the rock. The slope of the
hill reaches the masonry behind the tower (00), so a bank of turf lies there and joins the turf over the retaining wall.
guess: the door on the side of the hill, the exact line of the retaining wall (the map lacks it), the rock where shrubs hide it.
"""
import math

from castle_parts import Opening, annulus, cone, polar, ring
from sight_kit import DOWN, UP, Frame, Hole, Sight, lathe
from watch_tower_parts import LAWN, chance, cliff, clump, facet, normals, refined, wave
from watch_tower_ruins import CHURCH, ruins

TOWER = 274565508
UPPER, LOWER, FAN = 'stone_rubble__a8a192', 'stone_rubble__9c9586', 'stone_rubble__b7ad99'
SLABS, COPE = 'limestone_slab__b0a690', 'limestone_slab__a7a294'
SHINGLE, WOOD, IRON, DOOR = 'wood_shingle__6f6a65', 'wood_raw__7d766c', 'metal_painted__5a4540', 'wood_planks__5f4f3f'
C, R, SIDES = (-366.89, 450.22), 3.1, 24
EAVE, LEDGE, SEAT, RISE = 23.0, 20.4, 16.6, 3.2           # SEAT: where the masonry begins on the rock
FOOT, BANK = SEAT - 3, 16.3                                # of the drum; the turf at the wall on the side of the hill
WINDOW, DOOR_AT = 97.5, -52.5                              # degrees from east towards south
# The retaining wall from the watch tower to the gate tower: x, z, height of its crest.
WING = [(-364.8, 452.4, 15.5), (-361.4, 455.7, 15.3), (-359.6, 454.9, 15.4), (-357.2, 456.1, 15.5), (-355.0, 459.2, 15.6),
        (-353.4, 463.2, 15.7), (-351.9, 467.4, 15.8), (-348.3, 472.2, 15.9)]
HILL = (-345.0, 455.0)
WALL_FOOT = 1.6                                            # metres of masonry over the rock


def drum(m):
    """The wall, a little wider over the ledge, with its window and the door towards the hill."""
    sides = SIDES if m.full else 12
    dark = dict(deep=.55)
    openings = [Opening(WINDOW, EAVE - 2.05, .8, .65, **dark),
                Opening(DOOR_AT, BANK + .3, .78, 1.75, .12, back=DOOR, deep=.3)]
    if not m.full:
        openings = openings[:1]
    ring(m, LOWER, C, [(R + .08, FOOT), (R - .02, LEDGE)], sides, openings)
    ring(m, UPPER, C, [(R + .14, LEDGE), (R + .24, EAVE + .1)], sides, openings)
    annulus(m, UPPER, C, R - .1, R + .14, LEDGE, sides, DOWN)
    m.round_solid(C, R + .1, FOOT, EAVE)
    if not m.full:
        return
    for k in range(30):                                    # the ledge has lost stones, others stick out
        f = at_wall(360 * k / 30 + 5 * chance(k, 1), R + .1)
        half, high = .2 + .14 * chance(k, 2), .09 + .09 * chance(k, 3)
        f.block(m, (UPPER, LOWER, FAN)[k % 3], -half, half, LEDGE - .05, LEDGE + high, -.15, .05 + .13 * chance(k, 4))
    fan(m, EAVE - 1.4)
    for k in range(26):                                    # holes of the scaffolding and lost stones
        y = FOOT + 3 + (EAVE - FOOT - 4) * chance(k, 6)
        if abs(y - LEDGE) > .4:
            az = 7.5 + 15 * int(24 * chance(k, 5))
            f = at_wall(az, math.dist(surface(az, y)[::2], C))
            if min(abs((az - a + 180) % 360 - 180) for a in (WINDOW, 360 + DOOR_AT)) > 13:
                f.wall(m, 'plain__2a2926', -.09, .09, y, y + .13, .012)


def at_wall(az, r):
    """The tangent of the drum at an angle, seen from outside."""
    a = math.radians(az)
    (x, z), d = polar(C, r, a), (math.sin(a), -math.cos(a))
    return Frame((x - d[0], z - d[1]), (x + d[0], z + d[1]))


def surface(az, y, o=0.0):
    """A point `o` metres outside the drum, its facets and its lean counted in."""
    r = R + .08 - .1 * (y - FOOT) / (LEDGE - FOOT) if y < LEDGE else R + .14 + .1 * (y - LEDGE) / (EAVE + .1 - LEDGE)
    step = 360 / SIDES
    r *= math.cos(math.radians(step / 2)) / math.cos(math.radians((az % step) - step / 2))
    x, z = polar(C, r + o, math.radians(az))
    return x, y, z


def fan(m, y):
    """The relieving arch over the window: rough stones on edge, side by side, almost flush with the wall."""
    at = lambda s, h, o: surface(WINDOW - math.degrees(s / R), y + h, o)
    count, a = 9, math.radians(WINDOW)
    out, along = (math.cos(a), 0, math.sin(a)), (math.sin(a), 0, -math.cos(a))
    edge = [k / count * 2 - 1 + (.09 * chance(k, 31) - .045) * (0 < k < count) for k in range(count + 1)]
    for k in range(count):
        mat, high, o = (FAN, UPPER, LOWER)[k * 2 % 3], .34 + .11 * chance(k, 8), .012 + .016 * chance(k, 9)
        foot, top = [(.42 * e, .02) for e in edge[k:k + 2]], [(.57 * e, high) for e in edge[k:k + 2]]
        loop = [*foot, *top[::-1]]
        facet(m, mat, [at(*p, o) for p in loop], out)
        for p, q, way in ((loop[2], loop[3], UP), (loop[0], loop[1], DOWN), (loop[1], loop[2], along),
                          (loop[3], loop[0], tuple(-v for v in along))):
            facet(m, mat, [at(*p, o), at(*q, o), at(*q, -.03), at(*p, -.03)], way)


def roof(m):
    """The low cone of shingles and its mast."""
    curve = ((1.0, 0.0), (.78, .19), (.52, .45), (.26, .73), (.05, .97))
    turn = math.radians(7.5)
    if not m.full:
        annulus(m, WOOD, C, R, R + .5, EAVE, 12, DOWN, turn)
    cone(m, SHINGLE, C, R + .5, EAVE, RISE, 12, curve, turn, R - .1)
    tip = EAVE + RISE
    lathe(m, WOOD, C, tip - .2, [(.19, 0), (.13, 1.2), (.06, 2.7), (.01, 2.75)], 7 if m.full else 4)
    if not m.full:
        return
    d = (-.92, .39)
    at = lambda s, h: (C[0] + d[0] * s, tip + h, C[1] + d[1] * s)
    for h, reach in ((2.3, 1.15), (1.95, .7)):
        m.beam(IRON, at(-.3, h), at(reach, h), .05)
    for sign in (-1, 1):
        out = (-d[1] * sign, 0, d[0] * sign)
        m.face(IRON, [at(.12, 1.97), at(.62, 1.97), at(.62, 2.28), at(.12, 2.28)], out)
        m.face(IRON, [at(.62, 2.08), at(.95, 2.14), at(1.08, 2.28), at(.62, 2.28)], out)


def pillar(m, grade):
    """The rock under the tower, on the sides of the lane and the valley; towards the hill the turf hides it."""
    spots = []
    count = 32 if m.full else 9
    for k in range(count + 1):
        az = math.radians(222 - 196 * k / count)
        n = (math.cos(az), math.sin(az))
        open_side = max(0, -n[0] * .45 + n[1] * .9)        # south-west: towards the lane
        lobe = .9 * chance(k // 4, 13) - .45 if m.full else 0
        spots.append((polar(C, R - .35, az), n, 1.2 + 1.3 * open_side + lobe, SEAT + .3 * chance(k // 2, 2)))
    cliff(m, spots, grade, 8 if m.full else 3, least=.55)


def ray(grade, az):
    """Where the bank round the tower ends at an angle, and its heights at the wall and at the end."""
    ease = lambda t: max(0, min(1, t)) ** 2 * (3 - 2 * max(0, min(1, t)))
    top = BANK - .95 * ease((az - 5) / 39)
    if az > 31.5:                                          # up to the prow of the retaining wall
        return 8.35 - .085 * (az - 33), top, 15.27
    far = 8 + 3.6 * ease((az + 25) / 50)
    end = grade(*polar(C, far, math.radians(az))) - .2
    near = grade(*polar(C, R, math.radians(az))) - .3
    return far, near + (top - near) * ease((az + 178) / 36), end


def bank(m, grade):
    """The overgrown slope of the hill: it reaches the masonry behind the tower and the retaining wall beside it."""
    angles = [-178, -170, -162, -154, -146, *range(-135, 30, 11), 31, 33, 38.5, 44]
    parts = (0, .2, .45, .72, 1)
    if not m.full:
        angles, parts = angles[::3] + [31, 33, 44], (0, .5, 1)
        angles = sorted(set(angles))
    rows = []
    for az in angles:
        far, top, end = ray(grade, az)
        row = []
        for q, t in enumerate(parts):
            r = R - .15 + (far - R + .15) * t
            x, z = polar(C, r, math.radians(az))
            y = top + (end - top) * t ** 1.25 + (.16 * chance(az, q) - .08 if m.full and 0 < t < 1 and az < 31 else 0)
            row.append((x, y if t in (0, 1) else max(y, grade(x, z) - .1), z))
        rows.append(row)
        if m.full:
            m.deck(.42 if az < -140 else 1.0 if az < 31 else .5, *((x, z, y - .03) for x, y, z in row))
    for a, b in zip(rows, rows[1:]):
        for q in range(len(parts) - 1):
            facet(m, LAWN, [a[q], b[q], b[q + 1], a[q + 1]], UP)


def wing(m, grade):
    """The retaining wall on its rock and the turf behind it."""
    pts = refined(WING, 1.1 if m.full else 99)
    out = normals([p[:2] for p in pts], HILL)
    shift = lambda i, o: (pts[i][0] + out[i][0] * o, pts[i][1] + out[i][1] * o)
    top = [p[2] - (.28 * chance(i, 9) ** 2 if m.full else 0) for i, p in enumerate(pts)]
    base = [max(p[2] - WALL_FOOT, grade(*shift(i, .3)) + .2) - .5 for i, p in enumerate(pts)]
    cliff(m, [(shift(i, -.2), out[i], 1.1 + .7 * chance(i // 2, 4), base[i] + .5) for i in range(len(pts))], grade,
          6 if m.full else 2, least=.5)
    u, prow = 0, pts.index(WING[1]) if m.full else 1
    for i in range(len(pts) - 1):
        a, b, y0, y1 = shift(i, 0), shift(i + 1, 0), min(base[i:i + 2]), min(top[i:i + 2])
        width = math.dist(a, b)
        slit = [Hole(0, y1 - 1.3, .22, .7, deep=.4)] if m.full and i == len(pts) - 8 else []
        m.panel(SLABS, shift(i, .22), shift(i + 1, .22), y0, y1, slit, a, b, u0=u + width / 2)
        u += width
        n = Frame(a, b).n
        crest = [(*a, top[i]), (*b, top[i + 1])]
        m.face(SLABS, [(a[0], y1, a[1]), (b[0], y1, b[1]), *((x, y, z) for x, z, y in crest[::-1])], (n[0], 0, n[1]))
        inner = [(*shift(i + 1, -.75), top[i + 1]), (*shift(i, -.75), top[i])]
        facet(m, COPE, [(x, y, z) for x, z, y in crest + inner], UP)
        m.solid(shift(i, -.4), shift(i + 1, -.4), .5, y0, y1 - .1)
        m.deck(.5, *((*shift(j, -.35), top[j] - .02) for j in (i, i + 1)))
        if i >= prow:                                      # before it lies the bank round the tower
            turf(m, grade, [(shift(j, -.6), top[j] - .04, (shift(j, -4.6 if j < len(pts) - 4 else -3.0))) for j in (i, i + 1)])


def turf(m, grade, ends):
    """Grass from the crest of the retaining wall to the slope behind it."""
    (a, ya, c), (b, yb, d) = ends
    mid = [((p[0] + q[0]) / 2, max((y + grade(*q)) / 2, grade((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) + .1), (p[1] + q[1]) / 2)
           for p, y, q in ends]
    middle = lambda p, q, y: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, y - .03)
    m.deck(math.dist(a, b) / 2 + .15, middle(a, b, (ya + yb) / 2), middle(mid[0][::2], mid[1][::2], (mid[0][1] + mid[1][1]) / 2),
           middle(c, d, (grade(*c) + grade(*d)) / 2))
    facet(m, LAWN, [(a[0], ya, a[1]), (b[0], yb, b[1]), mid[1], mid[0]], UP)
    facet(m, LAWN, [mid[0], mid[1], (d[0], grade(*d) - .15, d[1]), (c[0], grade(*c) - .15, c[1])], UP)


def weeds(m, grade):
    """One mass of shrubs on the west and south-west side, from the eaves down over the rock, and thinner growth
    along the joint of masonry and rock, on the bank and behind the retaining wall."""
    for k in range(48):                                    # from the eaves down, wider and thicker below
        t = (k + chance(k, 1)) / 48
        az = 163 + (chance(k, 2) - .5) * (22 + 62 * t)
        size = .4 + .32 * chance(k, 3) + .2 * t
        clump(m, (*polar(C, R + .15 + .75 * t * chance(k, 4) + .15 * t, math.radians(az)), EAVE - .7 - 8.2 * t), size, k, 1, 18)
    for k in range(24):                                    # over the edge of the rock, with gaps
        az = 58 + 98 * chance(k, 5) ** 1.1
        if 96 < az < 106:
            continue
        size = .4 + .45 * chance(k, 6)
        p = polar(C, R + .35 + .6 * chance(k, 7), math.radians(az))
        clump(m, (*p, SEAT - .15 - 1.5 * chance(k, 8) ** 1.5), size, k, .8, 16)
    for k in range(26):                                    # the bank, but for the way to the door
        az = -172 + 212 * chance(k, 9)
        if abs(az - DOOR_AT) < 16:
            continue
        far, top, end = ray(grade, az)
        t = .08 + .8 * chance(k, 10)
        p = polar(C, R + (far - R) * t, math.radians(az))
        clump(m, (*p, max(top + (end - top) * t ** 1.25, grade(*p)) + .05), .3 + .4 * chance(k, 11), k)
    for k, (x, z, y) in enumerate(refined(WING[1:-1], .8)):
        if wave(k / 2.5, 7) > .38:
            t = .1 + .12 * chance(k, 12)
            clump(m, (x + (HILL[0] - x) * t, z + (HILL[1] - z) * t, y - .1), .3 + .4 * chance(k, 6), k)
        if chance(k, 14) > .72:                            # a tuft at the foot of the masonry
            t = -.06 - .02 * chance(k, 15)
            clump(m, (x + (HILL[0] - x) * t, z + (HILL[1] - z) * t, y - WALL_FOOT + .05), .25 + .2 * chance(k, 16), k)


def watch_tower(m, grade):
    drum(m)
    roof(m)
    pillar(m, grade)
    bank(m, grade)
    wing(m, grade)
    if m.full:
        weeds(m, grade)
        return
    for k in range(11):                                    # the shrubs from afar
        size, az = .75 + .05 * k, 163 + (15 if k % 2 else -15) * (.2 + k / 11)
        clump(m, (*polar(C, R + .2 + .05 * k, math.radians(az)), EAVE - .8 - .74 * k), size, k, 1, 0)


SIGHTS = {
    'watch-tower': Sight('Наскельна (Вартова) башта', TOWER, watch_tower, replaces=(TOWER,), reach=40),
    'mary-church-ruins': Sight('Фундаменти костелу Діви Марії і Святого Йосипа', CHURCH, ruins, reach=30),
}
