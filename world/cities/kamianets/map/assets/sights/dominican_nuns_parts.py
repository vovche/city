"""What the parts of the convent of the Dominican nuns share: colours, points of the outline, worn patches, sheet roofs.

Heights are map heights: the yard before the west front lies at about 54, the terrain falls to 50.5 at the other end.
"""
import math

from sight_kit import DOWN, Frame, UP, outline

WAY = 274562393
OLD, PLASTER, PALE = 'plaster_old__c6bdab', 'plaster_worn__cdc4b3', 'stone_plinth__c4bcac'
RUBBLE, DAMP, BRICK = 'stone_rubble__b0a999', 'stone_rubble__a19a8a', 'brick_old__ab8370'
CEMENT, MOSS, OCHRE = 'plaster_worn__8f908d', 'plaster_worn__b3b09a', 'plaster_worn__bfb092'
WET = 'stone_rubble__8b877c'                               # the damp corner beside the small house
ROOF, SHEET, TILE = 'roof_tin__54565c', 'roof_tin__a4afb7', 'roof_metal_tile__a04a3c'
RUST, LEAF, GREEN = 'metal_painted__7d4a30', 'wood_planks__7a2f28', 'wood_planks__5f7a5c'
GLASS, SASH, DARK = 'glass__20282e', 'wood_planks__4a3630', 'plain__15130f'
RED_BAR = 'wood_planks__612722'
TIMBER, IRON, RAIL = 'wood_raw__7a5f45', 'metal_painted__1d1e20', 'metal_painted__93a3aa'
EAVE, RIDGE = 64.4, 70.5                                   # of the church roof, where it crosses the wall and at the top

P = [tuple(p) for p in outline(WAY)]                       # numbers as on the map: 6-7 the south side, 7-8 the front
BACK = (P[6][0] + P[8][0] - P[7][0], P[6][1] + P[8][1] - P[7][1])      # the corner hidden between the wings
SOUTH, FRONT = Frame(P[6], P[7]), Frame(P[7], P[8])
NORTH, REAR = Frame(P[8], BACK), Frame(BACK, P[6])
HALF = FRONT.length / 2
HOUSE = 60.4                                               # eave of the small house
LANDING = 58.05                                            # before the upper door


def foot_of(grade, *pts):
    """Below the lowest ground along a line of points."""
    line = [(a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8) for a, b in zip(pts, pts[1:]) for k in range(9)]
    return min(grade(*p) for p in line) - 1.0


def rnd(*key):
    """A steady number from 0 to 1."""
    v = math.sin(sum(k * q for k, q in zip(key, (12.9898, 78.233, 37.719, 4.581)))) * 43758.5453
    return v - math.floor(v)


def patch(m, f, mat, s, y, w, h, o=.02):
    """An uneven spot where the plaster has gone, w x h metres round (s, y), a finger before the wall."""
    if not m.full:
        return
    n = 26
    pts = []
    for k in range(n):                                     # large bays with small teeth on them
        a = 2 * math.pi * k / n
        r = .7 + .15 * math.sin(2 * a + 9 * rnd(s, y)) + .1 * math.sin(3 * a + 7 * rnd(y, s)) + .12 * (rnd(k, s, y) - .5)
        c, q = math.cos(a), math.sin(a)
        pts.append((s + w / 2 * r * math.copysign(abs(c) ** .7, c), y + h / 2 * r * math.copysign(abs(q) ** .7, q)))
    f.shape(m, mat, pts, o)


def pierced(m, f, mat, s0, s1, y0, y1, o=0.0, holes=()):
    """Frame.wall whose arched openings stay round in the light model too."""
    f.wall(m, mat, s0, s1, y0, y1, o, [h for h in holes if m.full or not h.arch])
    for h in holes if not m.full else ():
        if h.arch:
            f.shape(m, h.back, [(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y), *h.top()], o + .04)


def sheet(m, mat, pts, thick=.1, under=TIMBER):
    """A flat piece of roof [(x, y, z), ...] with its edge and its underside."""
    m.face(mat, list(pts), UP)
    if not m.full:
        return
    low = [(x, y - thick, z) for x, y, z in pts]
    m.face(under, low, DOWN)
    cx, cz = (sum(p[k] for p in pts) / len(pts) for k in (0, 2))
    for a, b, c, d in zip(pts, pts[1:] + pts[:1], low[1:] + low[:1], low):
        n = (b[2] - a[2], 0.0, a[0] - b[0])
        turn = 1 if n[0] * ((a[0] + b[0]) / 2 - cx) + n[2] * ((a[2] + b[2]) / 2 - cz) > 0 else -1
        m.face(mat, [a, b, c, d], (n[0] * turn, 0, n[2] * turn))


def bent(m, mat, a, b, c, d, thick=.1):
    """A sheet over four corners that do not lie in one plane."""
    sheet(m, mat, [a, b, c], thick)
    sheet(m, mat, [a, c, d], thick)


def hipped(m, mat, roof, eave):
    """An old_roofs.Roof as sheets."""
    for _, pts in roof.faces():
        sheet(m, mat, [(x, eave + h, z) for x, h, z in pts])


def sash(m, f, s, y, w, h, deep, rows=3, o=0.0):
    """Brown bars before the glass: a mullion and `rows` - 1 transoms."""
    if m.full:
        f.block(m, SASH, s - .04, s + .04, y, y + h - .04, o - deep + .02, o - deep + .07)
        for e in (-1, 1):
            f.block(m, SASH, s + e * (w / 2 - .04) - .04, s + e * (w / 2 - .04) + .04, y, y + h * .72, o - deep + .02,
                    o - deep + .08)
        for k in range(1, rows):
            v = y + h * k / rows * .98
            f.block(m, SASH, s - w / 2, s + w / 2, v - .035, v + .035, o - deep + .02, o - deep + .06)


def bricked(m, f, s, y, w, h):
    """A window closed with brick, seen as a flat panel (photographs 06, 10)."""
    f.wall(m, BRICK, s - w / 2, s + w / 2, y, y + h, .025)
    if m.full:
        f.block(m, PALE, s - w / 2 - .12, s + w / 2 + .12, y - .14, y, -.05, .08)


def barrier(m, f, foot, top, s0=None, s1=None, half=.3):
    """What stops a walker along a wall line."""
    s0, s1 = -f.length / 2 if s0 is None else s0, f.length / 2 if s1 is None else s1
    m.solid(f.at(s0, -half), f.at(s1, -half), half, foot, top)


def spiral(m, f, mat, s, y, r, sign, o, thick=.09):
    """A flat scroll of the gable (photograph 04): its band winds in from below."""
    steps = 22 if m.full else 0
    at = lambda k, q: (s + sign * math.cos(a0 + k * .5) * q, y + math.sin(a0 + k * .5) * q)
    a0 = -math.pi / 2
    size = lambda k: r * (1 - .82 * k / 22)
    for k in range(steps):
        f.shape(m, mat, [at(k, size(k)), at(k + 1, size(k + 1)), at(k + 1, size(k + 1) - .11 * r / .8),
                         at(k, size(k) - .11 * r / .8)], o, thick)


def side(k):
    """Frame of the outline from point k to the next one."""
    return Frame(P[k], P[(k + 1) % len(P)])
