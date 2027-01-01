"""The falling water of canyon_waterfall.py: a compact jet, loose bunches of short runs beside it, films on the tufa, foam.

After park-main/05 and 07: the jet is a narrow, almost closed band from the lip to the grass ledge and fans out only below it;
the side streams hang in uneven bunches with bare wet rock between them, break, jump aside and split on the way down.
"""
import math

from canyon_waterfall_parts import BASE, FALL, NOTCH, SHELF
from swan_lake_parts import noise

WHITE, FOAM, PALE, VEIL = 'plain__ebf0f2', 'plain__d3dcdf', 'plain__b4bfc4', 'plain__7f8c91'
BRIGHT, DIM, FILM = (WHITE, FOAM, WHITE, PALE), (FOAM, PALE, WHITE, FOAM), (FOAM, WHITE, FOAM, PALE)
LIP, POOL, STEP = 32.1, 18.4, .1
LIGHT = (-.6, .8, 0)                                     # drops shine with the light of the sky
# middle z, spread to each side, courses, top, end, throw, width, colours, share of runs left out, drift outwards, forks,
# looseness: how far the breaks throw it aside
BUNCHES = ((-234.0, .8, 30, 34.4, 32.0, .04, .075, (WHITE, PALE, FOAM), .1, 0, 0, 1),         # over the hump
           (-234.0, 1.2, 22, 34.2, 31.6, .04, .035, BRIGHT + DIM, .25, 0, 0, 1),
           (-236.3, .3, 11, LIP, SHELF, .1, .034, BRIGHT + DIM, .25, -.03, 1, .7),            # the fan to the left, in bunches
           (-235.5, .42, 22, LIP, SHELF, .12, .038, BRIGHT + DIM, .22, -.02, 1, .7),
           (-234.8, .12, 8, LIP, SHELF, .16, .032, BRIGHT + DIM, .25, -.01, 1, .5),
           (-236.1, .2, 9, SHELF + .1, POOL, .1, .032, DIM + BRIGHT, .3, -.03, 0, .8),        # on from the grass ledge
           (-235.2, .2, 10, SHELF + .1, POOL, .1, .032, DIM + BRIGHT, .3, -.01, 0, .8),
           (-232.0, .1, 20, LIP, POOL, .16, .042, BRIGHT + BRIGHT + DIM, .1, 0, 1, .35),      # the thin one to the right
           (-237.2, .5, 6, BASE + .1, POOL, .25, .036, BRIGHT + DIM, .2, 0, 0, 1),            # over the low step
           (-235.3, .6, 9, BASE + .1, POOL, .25, .036, BRIGHT + DIM, .2, 0, 0, 1),
           (-232.3, .4, 5, BASE + .1, POOL, .25, .036, BRIGHT + DIM, .2, 0, 0, 1))
FORKS = 28.5, 27.0, 25.5                                 # beds on which a thread may split in two
# tufa under the water: middle z, half width, top, height, courses
DRAPES = ((-236.3, 1.3, NOTCH + .15, 1.7, 48), (-235.6, .85, SHELF + .12, 2.0, 44), (FALL, .95, SHELF + .1, 1.9, 60),
          (-234.8, 1.5, LIP + .1, .8, 16))


def strand(m, mat, points, wide, seed, turn=0.0):
    """One short run of water: full for two thirds of its length, then frayed to a point. `turn`: which way it faces."""
    half, last, rows = min(wide, .08 if m.full else .12) / 2, len(points) - 1, []
    for j, (x, y, z) in enumerate(points):
        t = j / last
        w = half * min(.45 + 2 * t, 1, (1 - t) / .36) * (.8 + .2 * noise(seed, j, 1))
        dx, dz = w * math.sin(turn), w * math.cos(turn)
        rows.append(((x - dx, y, z - dz), (x + dx - .2 * w, y, z + dz)))
    for j, ((a, b), (c, d)) in enumerate(zip(rows, rows[1:])):
        m.face(mat, [a, b, c] if j == last - 1 else [a, b, d, c], (-math.cos(turn), .3, math.sin(turn)))


def thin(points):
    """A run of the far model on three points."""
    last = len(points) - 1
    return [points[j] for j in sorted({0, round(last * .62), last})]


def drop(m, mat, points, wide, seed):
    """One drop or a short thread of water: a sliver, pointed above, blunt and slanting below."""
    (x, y, z), (u, v, w) = points[0], points[-1]
    turn, half = 1.4 * (noise(seed, 2) - .5), min(wide, .007 + .05 * (y - v)) / 2
    side, slant = (half * math.sin(turn), half * math.cos(turn)), 1.5 * half * (noise(seed, 3) - .5)
    pts = [(x, y, z), (u - side[0], v - slant, w - side[1]), (u + side[0], v + slant, w + side[1])]
    m.face(mat, pts, (-math.cos(turn), .3, math.sin(turn)), [(p[2], -p[1]) for p in pts], [LIGHT] * 3)


def course(front, z, y, end, throw, seed, loose=1.0, away=0.0, fine=True):
    """The way of one drop down the rock: it slides aside over the relief, leaves every lip in an arc, breaks and goes on a
    little to the side. Returns its runs, `fine` ones not longer than 0.45 m, and the places where it struck the rock."""
    x = front(z, y) - .04
    x0, y0, side, k, rest, done, hits = x, y, away, 0, 0, [], []
    run, left = [(x, y, z)], (1 + int(3 * noise(seed, 6)) if fine else 3 + int(10 * noise(seed, 6)))
    lean = loose * (.08 + .16 * noise(seed, 1)) * (1 if noise(seed, 2) > .5 else -1)
    while y > end:
        y, k, left = y - STEP, k + 1, left - 1
        n = lambda q: noise(seed, k, q)
        wall, free = front(z, y) - .035, x0 - throw * math.sqrt(y0 - y)
        if wall <= free:
            if wall < x - .13:                              # a ledge: over it to its lip
                hits.append((wall + .05, y + STEP, z))
                if x - wall > .4:                           # a wide one: only foam lies on it
                    done, run = done + [run], []
                run.append((wall, y + .8 * STEP, z))
                side, throw = side + loose * 1.1 * (n(2) - .5), .05 + .16 * n(3)
            slope = max(-.4, min(.4, front(z + .12, y) - front(z - .12, y)))
            side = .75 * side + .25 * (lean + away) + .12 * loose * slope
            x, x0, y0 = wall, wall, y
        else:
            x, side = free, away + .92 * (side - away)
        side = max(-.4, min(.4, side))
        z += side * STEP + .015 * loose * (n(4) - .5)
        if rest > 0:
            rest -= 1
            continue
        run.append((x, y, z))
        if left <= 0:                                       # it breaks here and goes on beside itself
            done, run, left = done + [run], [], 1 + int(3.5 * n(6) ** 1.3) if fine else 4 + int(9 * n(6))
            rest, jump = int(3.4 * n(7)), (.02 + .07 * n(8) if fine else .05 + .12 * n(8)) * (1 if n(9) > .5 - 2 * away else -1)
            z, lean = z + loose * jump, loose * (.08 + .18 * n(10)) * (1 if n(11) > .5 else -1)
            wall = front(z, y) - .035
            x = min(x, wall) if x < wall - .15 else wall
            x0, y0 = (x, y) if x == wall else (x0, y0)
    if front(z, end) - x < .1 or end < POOL + .1:
        hits.append((x, end, z))
    return [run for run in done + [run] if len(run) > (1 if fine else 2)], hits


def flow(m, front, start, wide, seed, mats, skip=0.0, fine=None, **how):
    """Draws a course from start = (z, top, end, throw), without the `skip` share of its runs; returns where it struck."""
    fine = m.full if fine is None else fine
    runs, hits = course(front, *start, seed, fine=fine, **how)
    for k, run in enumerate(runs):
        n = lambda q: noise(seed, k, q)
        if n(21) >= skip:
            mat, broad = mats[int(len(mats) * n(22))], wide * (.55 + .9 * n(23) ** 2)
            if fine:
                drop(m, mat, run, broad, seed + k)
            else:
                strand(m, mat, thin(run), broad * (1 if m.full else 1.4), seed + k, 1.2 * (n(24) - .5))
    return hits


def press(front, p):
    """The point pushed back until it lies on the rock under it."""
    return max(p[0], front(p[2], p[1] - .06) - .03), p[1], p[2]


def foam(m, c, r, count, seed, high=.12, big=1.0, front=None):
    """White water where a stream breaks: a heap of small pale facets, no two alike; on the rock of `front` or on the pool."""
    for k in range(count if m.full else max(1, count // 9)):
        n = lambda q: noise(seed, k, q)
        a, d, size = 6.283 * n(1), r * n(2) ** .8, big * (.022 + .05 * n(3) ** 2) * (1 if m.full else 2.2)
        p = c[0] + .6 * d * math.cos(a), c[1] + high * n(4) ** 2 * (1.2 - d / r), c[2] + d * math.sin(a)
        x, y, z = press(front, p) if front else p
        if x - c[0] > r + .15:                               # beside the ledge there is nothing to lie on
            continue
        tilt = (1.6 if not front else 1.1) * n(9) - .3
        facet = [(x + size * .8 * math.cos(b), y + size * tilt * math.cos(b), z + size * math.sin(b))
                 for b in (6.283 * (j + .7 * n(5 + j)) / 3 for j in range(3))]
        m.face((WHITE, FOAM, WHITE, PALE)[k % 4], facet, (-.8, .6, 0))


def jet(m, front):
    """The compact stream from the lip to the grass ledge: a pale film under many narrow runs, half round, 0.45 m wide at the
    lip and 0.8 m at the ledge. Returns the point where it strikes."""
    x0, high = min((front(FALL, LIP + .1 - STEP * k) - .04, LIP + .1 - STEP * k) for k in range(8))    # the edge of the lip
    line = []
    while len(line) < 4 or line[-1][0] < front(FALL, line[-1][1]) - .06 and line[-1][1] > SHELF - 1.3:
        y = high - STEP * len(line)
        line.append((x0 - .64 * math.sqrt(high - y), y, FALL))
    strike = line[-1]
    ys = [high + STEP * k for k in range(15, 0, -1)]
    line = [(max(x0, front(FALL, y) - .06), y, FALL) for y in ys] + line           # down the hump to the lip
    for k in range(1, 7):                                    # and a little way down the tufa
        y = strike[1] - STEP * k
        line.append((min(strike[0] - .05 * k, front(FALL, y) - .05), y, FALL))
    last = len(line) - 1

    def at(i, u, out=0.0):
        x, y, z = line[i]
        half = (.2 + .2 * i / last) * (1 + out)
        return x - .55 * half * math.sqrt(max(0, 1 - u * u)), y, z + half * u
    rows = sorted({*range(0, last - 11, 5 if m.full else 6), last - 10})
    film = [[at(i, u * (.62 + .3 * noise(i, u, 31)) * (1 if m.full else 1.25)) for u in (-1, -.3, .4, 1)] for i in rows]
    film[-1] = [(x, y - .55 * noise(k, 32), z) for k, (x, y, z) in enumerate(film[-1])]      # it ends in a torn edge
    for a, b in zip(film, film[1:]):
        for i in range(3):
            m.face((PALE, FOAM, PALE)[i], [a[i], a[i + 1], b[i + 1], b[i]], (-1, .3, i - 1))
        m.face(PALE, [a[0], a[3], b[3], b[0]], (1, .3, 0))
    for k in range(155 if m.full else 26):
        n = lambda q: noise(k, q, 33)
        size = 5 + int(8 * n(1))
        i, u = int((last + 4) * n(2)) - 4, 2 * n(3) - 1
        i, j = max(i, 0), min(max(i, 0) + size, last)
        if j - i > 2:
            drift, out = .4 * (n(4) - .5), .04 + .22 * n(5)
            points = [at(p, max(-1, min(1, u + drift * t)), out) for t, p in ((0, i), (.35, i + (j - i) // 3),
                                                                             (.7, i + 2 * (j - i) // 3), (1, j))]
            wide = (.03 + .05 * n(7) ** 1.5) * (1 if m.full else 1.6)
            strand(m, (FOAM, WHITE, FOAM, PALE, PALE, VEIL)[int(6 * n(6))], points, wide, k, 1.1 * u)
    for k in range(34 if m.full else 5):                     # its loose edge, at most 0.3 m wide
        n = lambda q: noise(k, q, 34)
        i, side = int((last - 9) * n(1) ** .7), 1 if k % 2 else -1
        far = side * (1.05 + .75 * n(2) * i / last)
        points = [at(p, 0)[:2] + (at(p, far)[2] + .06 * side * t,) for t, p in ((0, i), (.5, i + 4), (1, i + 8))]
        strand(m, BRIGHT[k % 4] if k % 3 else VEIL, points, .03, k, .5 * side)
    for k in range(60 if m.full else 0):                    # single drops beside it
        x, y, z = line[int(last * (.15 + .85 * noise(k, 35)))]
        z, x, h = z + 1.3 * (noise(k, 36) - .5), x - .25 * noise(k, 37), .02 + .04 * noise(k, 38)
        m.face((PALE, WHITE)[k % 2], [(x, y + h, z), (x, y - .4 * h, z - .009), (x, y - .4 * h, z + .009)], (-1, .1, 0))
    return strike


def water(m, front):
    """The falling water, from the hump to the pool."""
    share, hits = 1 if m.full else 3, []
    more = 2.5 if m.full else 1
    for g, (middle, spread, count, top, end, throw, wide, mats, skip, away, forks, loose) in enumerate(BUNCHES):
        count = round(count * more)
        for k in range(math.ceil(count / share)):
            seed = 1000 * g + 17 * k + 3
            n = lambda q: noise(seed, q)
            u = 2 * (k * share + share * n(12)) / count - 1
            u = .5 * u + .5 * u ** 3 if g > 1 else u         # closest in the middle of the bunch
            if m.full and g > 1:                             # drops of one veil keep together in small groups
                u = .2 * u + .8 * (2 * noise(g, k // 6, 17) - 1)
            stop = end + .02
            if g == 7 and k % 2:                            # half of the thin fall frays out on the rust wall
                stop = 20.5 + 3 * n(15)
            drift = away * (.5 + n(16)) + (.15 if m.full else .05) * u * (g > 1)
            ways = [(middle + spread * u, top - .25 * n(13), stop, throw * (.8 + .4 * n(14)), drift)]
            for y in FORKS if forks and m.full else ():
                if noise(seed, y) < .3:
                    side = 1 if noise(seed, y, 1) > .5 else -1
                    ways.append((middle + spread * u + side * (.1 + .12 * noise(seed, y, 2)), y, y - .8 - 1.6 * noise(seed, y, 3),
                                 .05, .1 * side))
            for w, (*start, aside) in enumerate(ways):
                hits += flow(m, front, start, wide * (.8 if w else 1), seed + 7 * w, mats, skip, away=aside, loose=loose)
    strike = x, y, z = jet(m, front)
    for k in range(50 if m.full else 24):                    # below the grass ledge the jet opens into a fan
        n = lambda q: noise(k, q, 41)
        u = 2 * (k + n(1)) / (50 if m.full else 24) - 1
        hits += flow(m, front, (z + .4 * u, y - .1 - .5 * n(2), POOL + .02, .2 + .25 * n(3)), .07 if k % 3 else .035,
                     7000 + 13 * k, FILM + (PALE, VEIL) if k % 3 else BRIGHT + DIM, .08, m.full and k % 3 == 0,
                     away=.06 * u, loose=.8)
    for g, (middle, half, top, high, count) in enumerate(DRAPES):
        for k in range(count if m.full else count // 3):    # films over the lumps of tufa, from the crown over the shoulders
            n = lambda q: noise(k, q, 50 + g)
            u, y = 2 * (k + n(1)) / (count if m.full else count // 3) - 1, top - .08 - .75 * high * n(2)
            flow(m, front, (middle + half * u * .92, y, y - .25 - .45 * n(3), .03), .035 + .04 * n(4), 8000 + 100 * g + k,
                 (PALE, FOAM, VEIL, VEIL, PALE, WHITE), away=.3 * u)
        for k in range(5 if m.full else 1):
            w = middle + half * .8 * ((k + .5) / 2.5 - 1 if m.full else 0)
            foam(m, (front(w, top - .15) + .1, top - .06, w), .22, 9, 60 * g + k, .05, 1.0, front)
    splashes(m, front, hits)
    mist(m, front, strike)
    foam(m, press(front, (strike[0], strike[1] + .1, FALL)), .5, 55, 5, .2, 1.5, front)                 # where the jet strikes
    foam(m, (329.75, LIP + 2.38, FALL + .1), .65, 45, 7, .06, 1.5, front)            # where the trough meets the hump


def splashes(m, front, hits):
    """Foam where the courses struck, one heap for all that landed close together."""
    heaps = {}
    for x, y, z in hits:
        heaps.setdefault((round(z / .3), round(y / .3)), []).append((x, y, z))
    for (u, v), at in heaps.items():
        middle = [sum(p[i] for p in at) / len(at) for i in range(3)]
        size, low = min(math.ceil(len(at) / (3 if m.full else 1)), 6), middle[1] < POOL + .2
        if low:
            foam(m, middle, .12 + .05 * size, 5 + 4 * size, 31 * u + v, .08 + .02 * size, 1.15 if m.full else 1.9)
        elif size > 1 and not SHELF + .5 < middle[1] < NOTCH - .8:
            high = .05 if middle[1] > LIP - 1 else .06 + .015 * size
            foam(m, press(front, middle), .1 + .035 * size, 2 + 2 * size, 31 * u + v, high, 1.0, front)


def mist(m, front, strike):
    """Spray at the feet of the streams: many tiny pale drops, closest low down, and slivers that fly off the stones."""
    if not m.full:
        return
    for g, (x, y, z, r, high, count) in enumerate(((324.9, POOL, FALL, 1.25, 1.5, 380), (325.2, POOL, -236.0, .8, .9, 130),
                                                   (325.3, POOL, -232.1, .6, .8, 90), (*strike, .55, .7, 110))):
        for k in range(count):
            n = lambda q: noise(k, g, q, 91)
            a, d, h = 6.283 * n(1), r * n(2) ** .7, high * n(3) ** 2.3
            w = z + d * math.sin(a) * (1 - .4 * h / high)
            low = y + .03 + h
            p, size = (min(x + d * math.cos(a), front(w, low) - .05), low, w), .011 + .02 * n(4) ** 2 + .012 * (h < .2)
            turns = [6.283 * (n(5) + j / 3) for j in range(3)]
            pts = [(p[0], p[1] + size * math.sin(b), p[2] + size * math.cos(b)) for b in turns]
            m.face((WHITE, FOAM, PALE)[k % 3], pts, (-1, .2, 0), [(q[2], -q[1]) for q in pts], [LIGHT] * 3)
    for g, (x, y, z, r) in enumerate(((323.9, POOL + 1.15, -233.0, .5), (324.6, POOL + .1, FALL, .9), strike + (.5,))):
        for k in range(45):
            n = lambda q: noise(k, g, q, 92)
            a, t = 6.283 * n(1), .15 + .85 * n(2)
            d, h, long = r * t, r * (1.5 * t - 1.6 * t * t) * (.4 + .9 * n(3)), .03 + .07 * n(4)
            w = z + d * math.sin(a)
            p = min(x + d * math.cos(a), front(w, y + h) - .05), y + h, w
            q = p[0] + long * math.cos(a), p[1] + long * (1.5 - 3.2 * t), p[2] + long * math.sin(a)
            pts = [p, q, (q[0], q[1] - .012, q[2] + .008)]
            m.face((WHITE, FOAM)[k % 2], pts, (-1, .2, .1), [(v[2], -v[1]) for v in pts], [LIGHT] * 3)
