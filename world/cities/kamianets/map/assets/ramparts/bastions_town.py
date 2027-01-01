"""The Armenian and the Turkish bastion of the Old Town, the wall of niches by the Polish gate."""
import math

from castle_kit import STONE, STONE_DARK, STONE_PALE, Hole, lerp
from castle_walls import Wall, offset, spaced
from rampart_kit import CORDON, GRASS, OLD, OLD_DARK, UP, chance, lay_turf, outward, plateau, rock, ruin, scarp

# OpenStreetMap ways 274557693, 274572866, 234868860, 234868865, 807922776, 274557694, map metres.
FRONT = [(-380.0, 300.6), (-405.5, 293.5), (-425.7, 297.9), (-430.3, 307.6), (-423.5, 323.1), (-402.0, 329.1),
         (-396.7, 324.8), (-386.6, 326.7)]
STREET = [(-386.6, 326.7), (-369.4, 339.9), (-352.2, 339.0), (-321.3, 313.3), (-317.2, 306.9), (-297.2, 298.7),
          (-279.8, 291.3), (-268.1, 271.8)]
PAVEMENT = [(-440.0, 316.5), (-433.0, 321.5), (-424.0, 329.5), (-412.0, 335.3), (-400.0, 337.6), (-389.0, 336.0)]
GATE_HOUSE = [(-466.0, 314.8), (-446.4, 311.2), (-447.8, 303.3), (-467.5, 306.9)]
LOWER = [(-421.0, 347.5), (-432.0, 340.8), (-441.0, 335.6), (-450.0, 331.3), (-461.0, 329.0), (-460.7, 345.7),
         (-430.6, 347.0)]
LOWER_REST = [(-430.6, 347.0), (-423.2, 364.4), (-392.0, 364.8)]
ROAD_SIDE = [(-512.8, 321.6), (-493.3, 318.4), (-478.7, 315.0), (-469.4, 312.4), (-468.2, 308.3), (-441.8, 302.7),
             (-438.4, 296.7)]
RIM = [(-438.4, 296.7), (-416.7, 282.4), (-403.5, 271.4), (-379.0, 239.8), (-367.9, 232.2)]
PLATFORM, CREST = 39.1, 41.3


def armenian(m, ground):
    """A blunt head of field stone on a ledge of rock, two broad merlons to every side."""
    line = outward(FRONT, (-405.0, 310.0))
    scarp(m, line, [PLATFORM] * len(line), ground, OLD, 0.75, turf=None)
    plateau(m, [*FRONT, (-376.0, 318.0)], PLATFORM + 0.06, [[13.0, (-425.0, 311.0), (-392.0, 310.0)], [8.0, (-392.0, 312.0), (-379.0, 312.0)]])
    for a, b in zip(line, line[1:]):
        length = math.dist(a, b)
        gaps = (0.42, 0.88) if length > 19 else (0.5,) if length > 9 else ()
        at = 0.0
        for g in (*gaps, None):
            end = 1.0 if g is None else g - 0.65 / length
            if (end - at) * length > 0.8:
                p, q = lerp(a, b, at), lerp(a, b, end)
                body = offset([p, q], -1.05)
                y = CREST - 0.35 * chance(p[0], p[1])
                Wall(body, 2.1, PLATFORM - 0.1, y, OLD, coping=None).build(m, solid=False)
                m.lid(OLD, [p, q, offset([p, q], -2.1)[1], offset([p, q], -2.1)[0]], y)
                m.solid(*body, 1.05, PLATFORM - 1, y)
            at = 1.0 if g is None else g + 0.65 / length
    front = [p for p in line if p[1] > 297 and p[0] < -400]
    rock(m, front, 33.8, ground, 4.0)
    ruin(m, outward(PAVEMENT, (-405.0, 310.0)), 0.5, 1.15, ground, STONE_PALE, lean=0.05)


def armenian_street(m, ground):
    """The wall goes on up the street and holds the monastery hill."""
    line = outward(STREET, (-330.0, 290.0))
    tops = {-386.6: PLATFORM, -369.4: 43.0, -352.2: 45.6, -321.3: 49.6, -317.2: 50.2, -297.2: 51.4, -279.8: 52.2, -268.1: 53.0}
    scarp(m, line, [min(tops[p[0]], ground(*q) + 6.5) for p, q in zip(line, offset(line, 1.5))], ground, OLD_DARK, 0.7, turf=6.0)


def lower_gate(m, ground):
    """The town gate below the bastion and the low battery across the street from it."""
    ring = [(x, z) for x, z in GATE_HOUSE]
    line = ring + ring[:1]
    base, top = 28.6, 35.0
    middle = (sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4)
    line = outward(line, middle)
    for a, b in zip(line, line[1:]):
        length = math.dist(a, b)
        south = (a[1] + b[1]) / 2 > middle[1] + 2
        holes = ([Hole(s, 29.6, 2.9, 3.3, 1.45, deep=1.6, trim=STONE_PALE) for s in (-5.6, 0.0, 5.6)] if south and length > 15 else [])
        m.panel(OLD, b, a, base - 2, top, holes)
        m.panel(CORDON, offset([a, b], 0.18)[1], offset([a, b], 0.18)[0], top - 1.3, top - 1.0)
        m.solid(*offset([a, b], -0.4), 0.4, base - 2, top)
    m.lid(OLD, ring, top)
    m.solid(lerp(ring[0], ring[3], 0.5), lerp(ring[1], ring[2], 0.5), 4.0, base - 2, top)
    battery = outward(LOWER + LOWER[:1], (-440.0, 341.0))
    scarp(m, battery, [35.8] * len(battery), ground, OLD, 0.9, 1.3, turf=None)
    m.lid(GRASS, offset(LOWER, -0.6, True) if inside(LOWER) else offset(LOWER, 0.6, True), 35.75)
    m.deck(5.2, (-460.0, 337.6, 35.75), (-442.0, 340.9, 35.75))
    m.deck(3.2, (-442.5, 341.1, 35.75), (-431.5, 343.1, 35.75))
    line = outward(LOWER_REST, (-400.0, 350.0))
    scarp(m, line, [35.6, 35.6, 36.4] if line[0][0] == -430.6 else [36.4, 35.6, 35.6], ground, OLD_DARK, 0.8, turf=5.0)


def inside(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) > 0


def road_walls(m, ground):
    """Breast walls along the street from the bridge up to the gate, and along the rim of the canyon."""
    ruin(m, outward(ROAD_SIDE[:4], (-490.0, 330.0)), 1.2, [1.3, 1.9, 2.4, 3.0], ground, STONE)
    ruin(m, outward(ROAD_SIDE[4:], (-450.0, 320.0)), 1.2, 3.0, ground, STONE)
    ruin(m, outward(RIM, (-380.0, 290.0)), 1.3, [3.2, 2.6, 2.2, 2.0, 1.6], ground, OLD_DARK)


# Ways 274535779, 800123665 and 274749770.
TURKISH = [(3.8, -416.8), (-4.4, -432.9), (-12.5, -428.8), (-9.2, -423.2), (-38.4, -404.3), (-41.0, -406.8),
           (-68.3, -380.9), (-54.8, -368.5)]
NICHES = [(-277.5, -281.2), (-269.1, -289.0), (-262.5, -290.0), (-237.7, -327.7)]


def turkish(m, ground):
    """A tall corner block, a curtain with small ports, a flank and a side of deep arches."""
    line = outward(TURKISH, (-30.0, -385.0))
    line = line if line[0][0] > 0 else line[::-1]
    flip = outward(TURKISH, (-30.0, -385.0)) != line
    thick = 2.6
    parts = [((0, 1, 2, 3), 40.6, STONE_DARK), ((3, 4), 38.4, OLD), ((4, 5), 39.4, STONE_DARK), ((5, 6, 7), 39.6, OLD_DARK)]
    for ids, top, mat in parts:
        path = [line[i] for i in ids]
        holes = {}
        for k, (a, b) in enumerate(zip(path, path[1:])):
            length = math.dist(a, b)
            if top == 38.4:
                holes[k] = [Hole(s, 35.6, 0.75, 0.75, 0.37, deep=0.9, trim=STONE_PALE) for s in spaced(length, 6.4, 3.0)]
            elif top == 39.6 and length > 30:
                floor = [ground(*lerp(a, b, 0.5 - s / length)) for s in spaced(length, 7.2, 4.0)]
                holes[k] = [Hole(s, f + 0.1, 3.0, 5.0, 1.5, back=STONE_DARK, deep=2.1, trim=STONE_PALE)
                            for s, f in zip(spaced(length, 7.2, 4.0), floor)]
            elif top == 40.6 and length > 8:
                holes[k] = [Hole(0.6, 37.4, 0.5, 0.95, deep=0.7, trim=STONE_PALE)]
        path = path[::-1] if flip else path
        if flip:
            holes = {len(path) - 2 - k: v for k, v in holes.items()}
        ruin(m, offset(path, -thick / 2), thick, [top] * len(path), ground, mat, holes, 0.9 if top == 40.6 else 0.45, level=True)
        if m.full:
            crown = offset(path, -thick / 2)
            for a, b in zip(crown, crown[1:]):
                n = max(2, round(math.dist(a, b) / 3))
                for i in range(n):
                    p, q = lerp(a, b, i / n), lerp(a, b, (i + 1) / n)
                    s = offset([p, q], 1.0), offset([p, q], -1.0)
                    h = 0.12 + 0.3 * chance(p[0], p[1], 5)
                    c = lerp(p, q, 0.5)
                    for u, v in ((s[0][0], s[0][1]), (s[0][1], s[1][1]), (s[1][1], s[1][0]), (s[1][0], s[0][0])):
                        m.face(GRASS, [(u[0], top, u[1]), (v[0], top, v[1]), (c[0], top + h, c[1])], UP)
    line = outward(TURKISH, (-30.0, -385.0))
    rest = [p for p in line if p in TURKISH[3:]]
    lay_turf(m, offset(rest, -thick), [35.2] * len(rest), 11.0, ground)
    plateau(m, [(2.0, -417.4), (-5.0, -431.0), (-10.8, -428.0), (-8.0, -423.4), (-11.0, -417.0), (-3.0, -412.0)], 35.2)
    prop(m, (-12.6, -421.0), (-0.543, -0.839), 1.5, 3.4, ground, 38.3)


def prop(m, at, n, wide, out, ground, top):
    """A buttress that leans on a wall: `out` metres deep at its foot, `n` points away from the wall."""
    d = (n[1], -n[0])
    corner = lambda s, o: (at[0] + d[0] * s * wide / 2 + n[0] * o, at[1] + d[1] * s * wide / 2 + n[1] * o)
    low = min(ground(*corner(s, out)) for s in (-1, 1)) - 1.0
    foot, head = [corner(s, out) for s in (-1, 1)], [corner(s, 0.5) for s in (-1, 1)]
    wall = [corner(s, -0.6) for s in (-1, 1)]
    put = lambda p, y: (p[0], y, p[1])
    m.face(STONE_DARK, [put(foot[0], low), put(foot[1], low), put(head[1], top - 0.8), put(head[0], top - 0.8)], (n[0], 0.4, n[1]))
    m.face(STONE_DARK, [put(head[0], top - 0.8), put(head[1], top - 0.8), put(wall[1], top), put(wall[0], top)], (n[0], 1.0, n[1]))
    for k, s in enumerate((-1, 1)):
        side = (d[0] * s, 0, d[1] * s)
        m.face(STONE_DARK, [put(wall[k], low), put(foot[k], low), put(head[k], top - 0.8), put(wall[k], top)], side)
    m.solid(at, (at[0] + n[0] * out * 0.75, at[1] + n[1] * out * 0.75), wide / 2, low, low + 4.5)


def niches(m, ground):
    """The wall by the river at the Polish gate: a dozen low arched niches towards the street."""
    line = outward(NICHES, (-300.0, -320.0))
    holes = {}
    for k, (a, b) in enumerate(zip(line, line[1:])):
        length = math.dist(a, b)
        if length > 20:
            holes[k] = [Hole(s, min(ground(*lerp(a, b, 0.5 - s / length)), 40) + 0.15, 1.15, 1.2, 0.55, back=STONE_DARK, deep=0.8,
                             trim=STONE_PALE) for s in spaced(length, 3.6, 1.8)]
    ruin(m, line, 1.4, 3.0, ground, STONE, holes, 0.1)

