"""Wall of the Potters' tower: gun loops with their hoods, frames of dressed stone, slits, plants. See honchar_tower.py.

Azimuths in degrees from east towards south; heights of openings are metres under the eaves.
"""
import math

from sight_kit import Hole
from castle_kit import DARK, lerp, unit
from castle_parts import polar

STONE = 'stone_rubble__9b9383'
STONE_LOW = 'stone_rubble__8d8575'                        # damp foot of the wall on the slope
SHADE = 'stone_rubble__5b564b'                            # rubble at the back of the walled-up window
PALE = 'stone_plinth__b9ad96'
PALE_2 = 'stone_plinth__aa9e86'
SIGN = 'metal_painted__7d8286'
CREEPER = ('plain__5b6147', 'plain__6d6c4b')
DOOR = 173.0
SIDES, DOOR_HALF = 24, 10.6

# (rows of azimuths, sill under the eaves, width, height, rise of the arch)
LOOPS = (((110, 76, 41, 3, -39, -69, -100), 6.1, 1.25, .92, .4), ((63, 16, -27, -61, -95), 11.1, 1.3, .85, .38),
         ((31, -12), 15.5, 1.3, .8, .3), ((48, -1.5), 20.7, 1.5, 1.0, .25))
SLITS = (98, 65, 32, 1, -32, -65, -100)
# (height under the eaves, radius in the west, where the masonry curves in without a break; towards the canyon, where a
# thin parapet stands behind a crumbled edge)
CROWN = ((2.4, 6.3, 6.3), (1.8, 6.22, 6.23), (1.25, 6.06, 5.8), (.8, 5.85, None), (.2, 5.48, None), (0, 5.3, 5.3))


def chance(*key):
    v = math.sin(sum(k * f for k, f in zip(key, (127.1, 311.7, 74.7)))) * 43758.5453
    return v - math.floor(v)


def joints():
    """Azimuths where the sides of the wall meet: the side of the door is wider, the others 14 degrees."""
    a, step = DOOR + DOOR_HALF, (360 - 2 * DOOR_HALF) / SIDES
    return [a, a - 2 * DOOR_HALF] + [a - 2 * DOOR_HALF - step * k for k in range(1, SIDES)]


def away(a, b):
    return abs((a - b + 180) % 360 - 180)


def crown(k, az, full):
    """Rows (height under the eaves, radius) of the top of the wall at joint k."""
    canyon = min(1, max(0, (away(az, 180) - 45) / 30))
    edge = [CROWN[i][1] + (CROWN[i][2] - CROWN[i][1]) * canyon + (.12 * chance(k, i) - .06 if full else 0) for i in (1, 2)]
    out = []
    for i, (down, west, east) in enumerate(CROWN):
        chord = CROWN[-1][1] + (edge[1] - CROWN[-1][1]) * down / 1.25
        q = edge[i - 1] if i in (1, 2) else west if east else west + (chord - west) * canyon
        out.append((down, q))
    return out


def rows(k, az, r, foot, eave, full):
    """The whole outline of the wall at joint k: (y, radius) from the foot to the eaves."""
    body = [(foot, r + .03), (33.4, r), (38.6, r), (43.4, r - .04), (46.75, r - .1)]
    return body + [(eave - down, q) for down, q in crown(k, az, full)]


def openings(eave, sill):
    loops = [(az, Hole(0, eave - down, w, h, arch, deep=.9)) for at, down, w, h, arch in LOOPS for az in at]
    return loops + [(az, Hole(0, eave - 1.23, .5, 1.05, deep=.7)) for az in SLITS] + [
        (178.5, Hole(0, eave - .75, .95, .5, deep=.5)),
        (DOOR, Hole(0, sill, 2.0, 2.4, 1.0, back=DARK, deep=.6, trim=PALE)),
        (DOOR, Hole(0, eave - 6.4, .85, .95, back=SHADE, deep=.4)),
        (DOOR, Hole(0, eave - 4.15, .95, 1.15, back=PALE_2, deep=.14))]


def place(low, high, y0, y1):
    """at(s, y, o) on a leaning side of the wall between two pairs of corners."""
    wide = math.dist(*low)
    n = (-(low[1][1] - low[0][1]) / wide, (low[1][0] - low[0][0]) / wide)

    def at(s, y, o=0.0):
        t = (y - y0) / (y1 - y0)
        x, z = lerp(lerp(low[0], high[0], t), lerp(low[1], high[1], t), s / wide + .5)
        return x + n[0] * o, y, z + n[1] * o
    return at


def slab(m, mat, at, ring, o, back=-.05):
    """A flat stone on the wall: `ring` of (s, y), out along one edge and back along the other; its face `o` before it."""
    front, rear = [at(s, y, o) for s, y in ring], [at(s, y, back) for s, y in ring]
    mid = [sum(p[i] for p in front) / len(front) for i in range(3)]
    n = len(ring)
    for i in range(n // 2 - 1):
        part = (i, i + 1, n - 2 - i, n - 1 - i)
        m.face(mat, [front[k] for k in part], tuple(p - q for p, q in zip(front[0], rear[0])),
               [(ring[k][0], -ring[k][1]) for k in part])
    for i in range(n):
        j = (i + 1) % n
        out = tuple((front[i][q] + front[j][q]) / 2 - mid[q] for q in range(3))
        m.face(mat, [front[i], front[j], rear[j], rear[i]], out)


def bar(m, mat, at, s0, s1, y0, y1, o):
    slab(m, mat, at, [(s0, y0), (s1, y0), (s1, y1), (s0, y1)], o)


def hood(m, at, h, seed):
    """Pale stones over a loop only: four of them in a low pointed hood, now and then one more under its end."""
    inner, spring = h.top(), h.y + h.h - h.arch
    outer = []
    for i, (s, y) in enumerate(inner):
        x = math.cos(math.pi * i / 6)
        outer.append((h.s + (h.w / 2 + .2) * x, spring + (h.arch + .14) * math.sin(math.pi * i / 6) + .1 * (1 - abs(x))))
    for n, (i, j) in enumerate(((0, 1), (1, 3), (3, 5), (5, 6))):
        ring = inner[i:j + 1] + outer[i:j + 1][::-1]
        low = [(h.s + (s - h.s) * 1.035, y + .022) for s, y in ring[:j - i + 1]]
        slab(m, (PALE, PALE_2)[chance(seed, n) > .6], at, low + ring[j - i + 1:], .03 + .02 * chance(seed, n, 7))
    for sign in (-1, 1):
        if chance(seed, sign, 3) > .45:
            a, b = sorted((h.s + sign * (h.w / 2 + .022), h.s + sign * (h.w / 2 + .14 + .12 * chance(seed, sign))))
            bar(m, PALE_2, at, a, b, spring - .3, spring - .022, .03)


def frames(m, at, eave):
    """Over the door: a blank niche between two pilasters under a moulded cornice, and a walled-up window whose
    lintel, jambs and lower slab lie in the wall."""
    y = eave - 4.15
    for s0, s1, y0, y1, o in ((-.74, -.49, 0, 1.17, .06), (.49, .74, 0, 1.17, .06), (-.76, .76, 1.17, 1.27, .09),
                              (-.82, .82, 1.27, 1.42, .17), (-.74, .74, -.2, -.015, .035)):
        bar(m, PALE, at, s0, s1, y + y0, y + y1, o)
    for s0 in (-.68, .55) if m.full else ():
        bar(m, PALE_2, at, s0, s0 + .13, y + .08, y + 1.08, .085)
    y = eave - 6.4
    for s0, s1, y0, y1, mat in ((-.9, -.44, 0, .95, PALE), (.44, .9, 0, .95, PALE_2), (-1.0, .52, .965, 1.22, PALE),
                                (.535, 1.05, .985, 1.2, PALE_2), (-.68, .56, -.3, -.015, PALE)):
        bar(m, mat, at, s0, s1, y + y0, y + y1, .02)


def shell(m, c, r, foot, sill, eave):
    """The leaning wall and its rounded top, shaded as one round body."""
    line = joints()
    held = openings(eave, sill)
    for k, a in enumerate(line):
        j = (k + 1) % len(line)
        b = line[j] if j else line[0] - 360
        middle, half = (a + b) / 2, (a - b) / 2
        left, right = (rows(i, line[i], r, foot, eave, m.full) for i in (k, j))
        mine = [(az, h) for az, h in held if away(middle, az) <= half]
        skip = (8, 9) if any(az in SLITS and h.y > eave - 1.3 for az, h in mine) else ()
        kept = [i for i in range(len(left)) if i not in skip]
        for i, i1 in zip(kept, kept[1:]):
            y0, y1 = left[i][0], left[i1][0]
            low, high = ([polar(c, e[n][1], math.radians(d)) for e, d in ((left, a), (right, b))] for n in (i, i1))
            wide, at, holes = math.dist(*low), place(low, high, y0, y1), []
            for az, h in mine:
                if y0 <= h.y < y1:
                    room = max(0, wide / 2 - h.w / 2 - .1)
                    h.s = max(-room, min(room, ((middle - az + 180) % 360 - 180) / half * wide / 2))
                    holes.append(h)
                    if m.full and h.y < eave - 5 and h.y > eave - 18 and az != DOOR:
                        hood(m, at, h, k * 10 + i)
            if az_door(middle) and y0 < eave - 5 < y1:
                frames(m, at, eave)
            side(m, STONE_LOW if y1 < 34 else STONE, c, low, high, y0, y1, holes, -math.radians(middle) * r, at)


def az_door(middle):
    return away(middle, DOOR) < 1


def side(m, mat, c, low, high, y0, y1, holes, u0, at):
    """One side of one tier: smooth round shading in the light model too, its openings are dark panes there."""
    if m.full:
        m.panel(mat, *low, y0, y1, holes, *high, u0=u0, axis=c)
        return
    pts = [(*low[0][:1], y0, low[0][1]), (*low[1][:1], y0, low[1][1]),
           (*high[1][:1], y1, high[1][1]), (*high[0][:1], y1, high[0][1])]
    normals = [unit((p[0] - c[0], 0.0, p[2] - c[1])) for p in pts]
    m.face(mat, pts, normals[0], None, normals)
    for h in holes:
        if h.w * h.h > .3:
            ring = [(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y)] + h.top(steps=4)
            m.face(DARK if h.back == 'dark' else h.back, [at(s, y, .04) for s, y in ring], normals[0])


def on_wall(c, r, eave, az, down, o):
    """Point `o` before the wall at an azimuth, `down` metres under the eaves."""
    line = joints()
    k = max(i for i, a in enumerate(line) if (line[0] - az) % 360 >= line[0] - a - 1e-9)
    j = (k + 1) % len(line)
    a, b = line[k], line[j] if j else line[0] - 360
    ends = []
    for i in (k, j):
        table = rows(i, line[i], r, 20, eave, True)
        y0, q0, y1, q1 = next((*p, *q) for p, q in zip(table, table[1:]) if q[0] >= eave - down - 1e-9)
        q = q0 + (q1 - q0) * (eave - down - y0) / (y1 - y0)
        ends.append((q, math.radians(line[i])))
    p, q = (polar(c, *e) for e in ends)
    x, z = lerp(p, q, ((line[0] - az) % 360 - (line[0] - a)) / (a - b))
    d = math.radians(az)
    return x + math.cos(d) * o, eave - down, z + math.sin(d) * o


def tuft(m, p, d, size, seed):
    """Weeds hanging from a joint: a fan of thin blades, each seen from both sides. `d`: azimuth, radians."""
    along = (-math.sin(d), math.cos(d))
    for k in range(9):
        lean = -1 + k / 4 + .3 * chance(seed, k)
        long, out = size * (.6 + .7 * chance(seed, k, 2)), size * (.15 + .4 * chance(seed, k, 3))
        rise = size * .5 * chance(seed, k, 5) if k % 2 else 0
        root = [(p[0] + along[0] * size * s, p[1] + .02, p[2] + along[1] * size * s) for s in (lean * .25 - .1, lean * .25 + .1)]
        side_ = lean * size * .6
        middle = (p[0] + along[0] * side_ * .7 + math.cos(d) * out, p[1] + rise, p[2] + along[1] * side_ * .7 + math.sin(d) * out)
        tip = (p[0] + along[0] * side_ + math.cos(d) * out * .8, p[1] - long * (.35 if rise else 1),
               p[2] + along[1] * side_ + math.sin(d) * out * .8)
        front = (math.cos(d), .3, math.sin(d))
        for sign in (1, -1):
            out_ = tuple(sign * v for v in front)
            m.face(CREEPER[(seed + k) % 3 == 0], [*root, middle], out_)
            m.face(CREEPER[(seed + k) % 3 == 0], [root[1] if side_ < 0 else root[0], tip, middle], out_)


def plants(m, c, r, eave):
    """Photo 09: a few tufts in the west. Photo 11: a creeper over the top of the wall towards the canyon only."""
    for k, (az, down, size) in enumerate(((157, 1.5, .3), (170, 1.4, .2), (183, 1.55, .22), (166, 1.95, .16), (152, 1.9, .2),
                                          (171.3, 4.3, .24), (178, 3.2, .18), (139, 3.7, .26), (147, 4.9, .2), (187, 8.6, .22),
                                          (206, 6.8, .42), (213, 2.5, .3), (222, 3.3, .3), (228, 1.6, .36), (199, 2.6, .18),
                                          (216, 8.9, .24), (130, 2.3, .2), (125, 6.9, .3))):
        tuft(m, on_wall(c, r, eave, az, down, .01), math.radians(az), size, k)
    first, step, tall = -112, 3.0, .27
    wave = lambda i: .5 + .28 * math.sin(i * .37 + 1) + .22 * math.sin(i * .83)
    free = lambda i, j: all(away(first + step * i, az) > 8.5 for az in LOOPS[0][0]) or 1.3 + tall * j < 4.6
    grown = {(i, j) for i in range(73) for j in range(11)
             if j < 2.5 + 9 * wave(i) and chance(i // 2, j // 2, 4) > (.3 if j < 1 else .16 + .035 * j) and chance(i, j) > .12
             and free(i, j)}
    for i, j in sorted(grown):
        pts = []
        for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
            inside = all((a - u, b - v) in grown for u in (0, 1) for v in (0, 1))
            o = .1 + .12 * chance(a, b, 2) if inside else .025
            pts.append(on_wall(c, r, eave, first + step * (a + .7 * chance(a, b, 5) - .35),
                               1.32 + tall * (b + (.8 * chance(a, b, 6) - .4 if b else 0)), o))
        d = math.radians(first + step * (i + .5))
        out = (math.cos(d), .2, math.sin(d))
        mat = CREEPER[chance(i // 3, j // 2, 9) > .6]
        m.face(mat, [pts[0], pts[1], pts[2]], out)
        m.face(mat, [pts[0], pts[2], pts[3]], out)


def plates(m, c, r, sill):
    """Two blank plates right of the door."""
    for az, y, w, h in ((155.5, 3.35, .42, .55), (155, 2.4, .36, .28)):
        q = math.radians(az)
        m.box(SIGN if h > .3 else PALE, polar(c, r - .05, q), (math.sin(q), -math.cos(q)), w / 2, .08, sill + y,
              sill + y + h, bottom=True)
