"""The outline of the Kushnirska tower, its heights and the places of its openings: see kushnir_tower.py."""
import math
from functools import lru_cache

from sight_kit import Frame, Hole
from castle_kit import BRICK, DARK, lerp
from kushnir_tower_parts import TOWN, WHITE

BELT, EAVE, RIDGE, APEX = 49.5, 52.9, 57.9, 4.15
C, R = (17.0, -447.15), 8.85                              # the drum
FIRST, LAST = -5.5, -213.0                                # degrees from east towards south: east to west over north
SIDE, ROUND = 10.2, 1.4                                   # the blunt corner to the east, `s` of TOWN
WALL_WEST = [(11.52, -439.89), (16.55, -430.77)]


def polar(r, degrees):
    a = math.radians(degrees)
    return C[0] + r * math.cos(a), C[1] + r * math.sin(a)


def blunt():
    """The rounded south-eastern corner: how far it turns, its centre and radius."""
    u = Frame(TOWN.at(SIDE), polar(R, FIRST))
    turn = math.acos(TOWN.d[0] * u.d[0] + TOWN.d[1] * u.d[1])
    r = ROUND / math.tan(turn / 2)
    return turn, TOWN.at(SIDE - ROUND, -r), r


@lru_cache(None)
def plan(o, full):
    """The outline moved out by `o`: [(point, name of the side that begins there)], left to right seen from outside."""
    out = [(TOWN.at(-.9 - o, o), 'front')]
    turn, c, r = blunt()
    start, steps = math.atan2(TOWN.n[1], TOWN.n[0]), 5 if full else 2
    for k in range(steps + 1):
        a = start - turn * k / steps
        out.append(((c[0] + (r + o) * math.cos(a), c[1] + (r + o) * math.sin(a)), f'corner{k}' if k < steps else 'east'))
    steps = 22 if full else 11
    for k in range(steps + 1):
        out.append((polar(R + o, FIRST + (LAST - FIRST) * k / steps), 'drum' if k < steps else 'west0'))
    for k, p in enumerate(WALL_WEST):
        out.append(((p[0] - .875 * o, p[1] + .484 * o), f'west{k + 1}'))
    return out


def tops(m):
    """Height of the wall under the roof for every point of the plan: the eaves climb to the gable round the corner."""
    names = [n for _, n in plan(0, m.full)]
    count = sum(n.startswith('corner') for n in names)
    climb = {f'corner{k}': .95 * (1 - k / count) for k in range(count)}
    return [EAVE + climb.get(n, 0) for n in names]


# --- openings: side of the plan, metres from its left end (degrees on the drum), middle, width, height, arch, frame ---
FRONT = [(2.45, 50.45, 1.25, 1.5, .3, None), (7.7, 50.45, 1.25, 1.5, .3, None), (2, 45.92, .7, .85, .3, None),
         (8.8, 45.7, 1, 1.05, .25, None), (6.2, 42.8, 1.35, .9, .4, None), (2.1, 43.75, .7, .75, .25, None),
         (3.3, 40.4, .8, .85, 0, WHITE), (7.8, 40.15, 1.05, 1.15, .4, None), (7.75, 37.9, 1.05, 1.5, .3, None)]
HEADS = (0, 1, 3, 4, 5, 7, 8)                               # those of FRONT with a head of bricks
WEST = [(6.3, 47.7, .8, .85, 0, BRICK), (2.5, 44.95, .6, .6, 0, BRICK), (9.5, 45.9, .3, .7, 0, WHITE),
        (5.3, 51.5, .14, .85, 0, None), (9.9, 51.5, .14, .85, 0, None)]
EASTERN = [(1.6, 45.9, .8, 1, .35, None), (3.1, 48.4, .6, .6, 0, BRICK), (7.8, 48.6, .55, .6, 0, BRICK),
           (8.85, 45.9, .55, .55, 0, BRICK), (2.75, 43.35, 1.2, .9, .5, WHITE), (11.4, 43.4, .95, 1, .45, BRICK),
           *((s, 51.5, .14, .85, 0, None) for s in (.7, 4.05, 8.1, 12.2))]
SIDES = {'front': FRONT, 'east': EASTERN, 'west0': [(1.1, 50.5, .42, .42, .21, None)], 'west1': WEST,
         'west2': [(2.8, 51.7, .14, .85, 0, None)]}
DRUM = [(-9, 45.4, .55, .6, 0, BRICK), (-36.3, 48.25, .55, .55, 0, BRICK), (-58.5, 45.4, .55, .6, 0, BRICK),
        (-32.5, 42.5, .55, .6, 0, BRICK), (-36.2, 39.9, .65, .7, 0, None), (-17.3, 36.75, 1.1, .7, .35, WHITE),
        (-130, 50.35, .8, .6, 0, BRICK), (-161, 45.4, .6, .6, 0, BRICK), (-119, 46.4, .5, .6, 0, BRICK),
        (-137, 43, .55, .5, 0, BRICK), (-155, 40.8, .3, .65, 0, WHITE), (-167, 40.5, .75, .75, 0, BRICK),
        (-197, 47.6, .6, .6, 0, BRICK), (-198, 45, .6, .75, .2, BRICK), (-188.5, 42.7, .6, .65, 0, BRICK),
        (-192.4, 36.75, 1.2, .75, .38, WHITE), (-22.4, 51.4, .14, .85, 0, None), (-180, 51.4, .14, .85, 0, None)]
# Bricks that patch the stone: degrees, middle, width, height.
PATCHES = [(-147, 38.5, .8, 1), (-65, 37.6, .7, .7), (-161, 47, .9, .4), (-198, 46.3, .5, .9), (-150, 49, 1.6, .3),
           (-28, 43.8, .7, .5), (-120, 47.4, .8, .35), (-198, 48.5, .9, .4), (-100, 45.2, .6, .4)]


def hole(s, row):
    _, y, w, h, bend, trim = row
    deep = .04 if w < .2 else .5 if trim is None else .32      # a slit is black from every side
    return Hole(s, y - h / 2, w, h, bend, back=DARK, deep=deep, trim=None if trim == BRICK else trim)


def spot(d, width):
    """Where an opening of the drum is cut: the number of its flat side in the full plan and metres along it."""
    step, sides = (LAST - FIRST) / 22, plan(0, True)
    k = min(21, int((d - FIRST) / step))
    first = [n for _, n in sides].index('drum') + k
    wide = math.dist(sides[first][0], sides[first + 1][0])
    return first, max(width / 2 + .06, min(wide - width / 2 - .06, wide * ((d - FIRST) / step - k)))


def on_wall(k, s, y, foot, out):
    """Point `out` before the leaning wall, `s` metres from the left end of side k; it goes on round the corners."""
    base = plan(0, True)
    size = lambda i: math.dist(base[i][0], base[(i + 1) % len(base)][0])
    while s < -1e-6:
        k -= 1
        s += size(k)
    while s > size(k) + 1e-6:
        s, k = s - size(k), k + 1
    o = -.4 * (y - foot) / (BELT - foot) if y < BELT else -.4 - .05 * (y - BELT) / (EAVE - BELT)
    line = plan(o + out, True)
    return lift(lerp(line[k][0], line[(k + 1) % len(line)][0], s / size(k)), y)


def lift(p, y):
    return p[0], y, p[1]


def chance(*key):
    v = math.sin(sum(k * f for k, f in zip(key, (127.1, 311.7, 74.7)))) * 43758.5453
    return v - math.floor(v)


def on_front(s, y, foot, out):
    """Point of the leaning front, `s` from its left end as the openings count it."""
    y0, y1, lean, more = (foot, BELT, 0, .4) if y < BELT else (BELT, EAVE, .4, .05)
    inset, wide = lean + more * (y - y0) / (y1 - y0), SIDE - ROUND + .9
    return TOWN.p(inset - .9 + s * (wide - inset) / (wide - lean), y, out - inset)
