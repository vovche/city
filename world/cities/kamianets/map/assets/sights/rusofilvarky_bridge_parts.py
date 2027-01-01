"""Parts of the footbridge by the Ruski Filvarky stairs (rusofilvarky_bridge.py): its axes and colours, the pipe, the
piers, the posts with feet of lamps, the plants."""
import math
import random

from sight_kit import DOWN, UP, bush, lathe, shade, sprout

START, END = (-214.65, 841.15), (-194.45, 822.10)
LONG = math.dist(START, END)
ALONG = tuple((b - a) / LONG for a, b in zip(START, END))
ACROSS = -ALONG[1], ALONG[0]
ENDS = 9.6, 11.1                                               # the deck of the map at both ends
PARAPET = 10.21                                                # the top of the parapet by the landing of the stairs
MIDDLE, PANEL, LAST = 13.9, 2.3, 1.61                          # the truss: eight panels and two short ones
SIDE, CHORD = 1.17, -.28                                       # its plane; top of the lower chord under the deck
RISE = tuple(3.6 * k for k in (0, .36, .635, .838, .956, 1, .956, .838, .635, .36, 0))
NODES = tuple([MIDDLE - 4 * PANEL - LAST] + [MIDDLE + PANEL * k for k in range(-4, 5)] + [MIDDLE + 4 * PANEL + LAST])
GREEN, PALE, SHADE = 'metal_painted__3c7a66', 'metal_painted__6f9f8b', 'metal_painted__2c5c4d'
CROWN, RUST, LOW = 'metal_painted__6c6a62', 'metal_painted__74503f', 'metal_painted__6f6a5c'
PIPE, BLUE, INK = 'metal_painted__83bda4', 'plain__3a9fd2', 'plain__2b2f2c'
BOARDS = tuple(f'wood_planks__{c}' for c in ('aca7a0', 'a19b93', 'b5b0a9'))
BEAM, GAP = 'wood_raw__5a4c3e', 'plain__2a241e'
CONCRETE, STONE, DARK = 'stone_plinth__b3ada0', 'stone_rubble__988b82', 'stone_rubble__7b6f5e'
FOOT, LEAF, POLE = 'metal_painted__2f7468', 'metal_painted__4b9482', 'metal_painted__6b4036'
REED, JOINT = 'plain__5d8a35', 'stone_rubble__57504a'


def at(s, w=0.0):
    return START[0] + ALONG[0] * s + ACROSS[0] * w, START[1] + ALONG[1] * s + ACROSS[1] * w


def road(s):
    """The surface that people walk on."""
    return ENDS[0] + (ENDS[1] - ENDS[0]) * min(max(s / LONG, 0), 1)


def p(s, w, y):
    """A point `y` metres over the deck."""
    x, z = at(s, w)
    return x, road(s) + y, z


def turned(ds, dw, dy=0.0):
    """A direction of the bridge in the directions of the map."""
    return ALONG[0] * ds + ACROSS[0] * dw, dy, ALONG[1] * ds + ACROSS[1] * dw


def block(m, mat, s0, s1, w0, w1, low, high):
    m.box(mat, at((s0 + s1) / 2, (w0 + w1) / 2), ALONG, (s1 - s0) / 2, (w1 - w0) / 2, low, high, bottom=True)


def pipe(m):
    """Downstream, inside the truss, on short brackets; it goes into the bushes at both ends."""
    line = [(.3, 1.45, -1.3), (.3, 1.45, .1), (.75, .92, .32), (LONG - .2, .92, .32), (LONG + .7, 1.0, .2),
            (LONG + 2.4, 1.6, -.6)]
    if not m.full:
        m.beam(PIPE, p(*line[2]), p(*line[3]), .26)
        return
    line[3:3] = [(s, .92, .32) for s in (*NODES[1:-1], 25, 26.4)]              # short lengths between the brackets
    rows = []
    for k, c in enumerate(line):
        a, b = line[max(k - 1, 0)], line[min(k + 1, len(line) - 1)]
        d = [q - o for o, q in zip(a, b)]
        size = math.sqrt(sum(v * v for v in d))
        d = [v / size for v in d]
        flat = math.hypot(d[0], d[1]) or 1
        side = (-d[1] / flat, d[0] / flat, 0) if flat > .05 and k else (1, 0, 0)
        up = (d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0])
        rows.append([([c[q] + .09 * (side[q] * math.cos(t) + up[q] * math.sin(t)) for q in range(3)],
                      [side[q] * math.cos(t) + up[q] * math.sin(t) for q in range(3)])
                     for t in (math.pi * n / 5 for n in range(10))])
    for a, b in zip(rows, rows[1:]):
        for n in range(10):
            q = [a[n], a[(n + 1) % 10], b[(n + 1) % 10], b[n]]
            m.face(PIPE, [p(*c) for c, _ in q], turned(*(sum(v[k] for _, v in q) for k in range(3))),
                   normals=[turned(*v) for _, v in q])
    for s in NODES[1:-1]:
        m.beam(GREEN, p(s, .84, .205), p(s, SIDE, .205), .06, .05)


# --- stone and concrete ---
def pier(m, grade, mat, s0, s1, w0, w1, cut, seed, drop=0.0):
    """Battered masonry; the corners of the far one are cut off; `drop` lowers the top to that of a footing."""
    top = min(road(s0), road(s1)) + CHORD - .2 - drop
    foot = min(grade(*at(s, w)) for s in (s0, s1) for w in (w0, w1)) - 1.2
    lean = (top - foot) * .035
    ring = [(s0, w0 + cut), (s0 + cut, w0), (s1, w0), (s1, w1), (s0 + cut, w1), (s0, w1 - cut)]
    ring = [q for k, q in enumerate(ring) if q != ring[k - 1]]
    c = (s0 + s1) / 2, (w0 + w1) / 2
    low = [(s + math.copysign(lean, s - c[0]), w + math.copysign(lean, w - c[1])) for s, w in ring]
    m.lid(mat, [at(*q) for q in ring], top)
    r = random.Random(seed)
    for k in range(len(ring)):
        q = (k + 1) % len(ring)
        m.panel(JOINT if m.full else mat, at(*low[q]), at(*low[k]), foot, top, a1=at(*ring[q]), b1=at(*ring[k]))
        if m.full:
            courses(m, r, mat, ring[k], ring[q], lean, foot, top)
    if m.full:
        m.solid(at(s0 - .05, c[1]), at(s1 + .05, c[1]), (w1 - w0) / 2 + .05, foot, top - .1)


def courses(m, r, mat, a, b, lean, foot, top):
    """Squared stones in courses a foot high with open joints, laid on the darker body of the pier."""
    long = math.dist(a, b)
    d = (b[0] - a[0]) / long, (b[1] - a[1]) / long
    rows = round((top - foot) / .3)
    high = (top - foot) / rows
    for n in range(rows):
        y, t = foot + high * n, -r.random() * .3
        while t < long:
            wide = .36 + r.random() * .42
            t0, t1, out = max(t, 0) + .012, min(t + wide, long) - .012, .02 + r.random() * .03
            t += wide
            if t1 - t0 < .08:
                continue
            tone = shade(mat, r.choice((.9, .97, 1.04, 1.12)))
            pts = []
            for o, h in ((t0, y + .012), (t1, y + .012), (t1, y + high - .012), (t0, y + high - .012)):
                push = out + lean * (top - h) / (top - foot)
                x, z = at(a[0] + d[0] * o + d[1] * push, a[1] + d[1] * o - d[0] * push)
                pts.append((x, h, z))
            m.face(tone, pts, turned(d[1], -d[0]))


def stonework(m, grade):
    pier(m, grade, STONE, 1.6, 3.15, -1.5, 1.6, 0, 0)
    pier(m, grade, STONE, 1.5, 3.3, -1.66, 1.75, 0, 2, 2.3)                     # its footing stands out (01)
    pier(m, grade, DARK, 24.3, 26.0, -1.55, 2.5, .45, 1)
    for s0, s1, mat in ((.05, .7, STONE), (27.1, LONG - .03, DARK)):            # the ends rest on walls of the bank
        low = min(grade(*at(s, w)) for s in (s0, s1) for w in (-1.2, 1.2)) - 1
        block(m, mat, s0, s1, -1.15, 1.15, low, min(road(s0), road(s1)) - .5)
    # A guess: the parapet of the stairs goes on to the railing; on 01 and on the map the elder hides its end.
    low = min(grade(*at(s, w)) for s in (.94, 1.26) for w in (-1.95, -1.12)) - .6
    block(m, 'stone_rubble__989284', .94, 1.26, -1.95, -1.12, low, PARAPET - .03)
    block(m, 'stone_plinth__a8a294', .94, 1.26, -1.95, -1.12, PARAPET - .03, PARAPET)
    if m.full:
        m.solid(at(1.2, -1.95), at(1.2, -1.12), .27, low, PARAPET + .4)


def lamp_post(m, grade, u):
    """A post of coarse concrete with the cast-iron foot of a lamp and its column (04, 05)."""
    s, w, y = 27.45, u * 1.37, road(27.45)
    low = min(grade(*at(s + a, w + b)) for a in (-.3, .3) for b in (-.3, .3)) - .8
    c = at(s, u * 1.3)
    if not m.full:
        block(m, CONCRETE, s - .25, s + .25, w - .28, w + .28, low, y + 1.0)
        lathe(m, POLE, c, y + .98, [(.17, 0), (.15, .5), (.09, .56), (.08, 3.3), (.01, 3.4)])
        return
    ring = [(-.25, -.27), (.19, -.27), (.25, -.2), (.25, .17), (.16, .28), (-.14, .28), (-.25, .18)]
    ring = [at(s + a, w + b * u) for a, b in ring][::u]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.panel(CONCRETE, b, a, low, y + .9)
    inner = [(q[0] + (at(s, w)[0] - q[0]) * .13, q[1] + (at(s, w)[1] - q[1]) * .13) for q in ring]
    for k in range(len(ring)):
        j = (k + 1) % len(ring)
        mid = [(ring[k][n] + ring[j][n]) / 2 - at(s, w)[n] for n in (0, 1)]
        edge = [(c[0], y + h, c[1]) for c, h in ((ring[k], .9), (ring[j], .9), (inner[j], 1.0), (inner[k], 1.0))]
        m.face(CONCRETE, edge, (mid[0], .3, mid[1]))
    m.lid(CONCRETE, inner, y + 1.0)
    r = random.Random(5)
    for _ in range(44):                                                         # coarse stones and broken spots
        k = r.randrange(len(ring))
        a, b = ring[k], ring[(k + 1) % len(ring)]
        t, h, wide = .1 + r.random() * .8, y + .05 + r.random() * .76, .02 + r.random() * .045
        side = math.dist(a, b)
        if side < .3 or k == (2 if u < 0 else 0) and h < y + .6:
            continue
        d = (b[0] - a[0]) / side, (b[1] - a[1]) / side
        away = a[0] - at(s, w)[0], a[1] - at(s, w)[1]
        out = (-d[1], d[0]) if d[0] * away[1] > d[1] * away[0] else (d[1], -d[0])
        pts = [(a[0] + d[0] * (t * side + wide * o) + out[0] * .008, h + wide * v, a[1] + d[1] * (t * side + wide * o)
                + out[1] * .008) for o, v in ((-.5, .1), (-.1, -.5), (.5, -.3), (.55, .4), (0, .7))]
        m.face(shade(CONCRETE, r.choice((.84, .91, 1.07))), pts, (out[0], 0, out[1]))
    y += .98
    turn = math.atan2(ALONG[1], ALONG[0]) + math.pi / 8
    lathe(m, FOOT, c, y, [(.19, 0), (.19, .065), (.15, .1), (.125, .14), (.125, .155), (.118, .2), (.15, .215),
                          (.152, .25), (.118, .28)], 8, turn)
    lathe(m, 'metal_painted__5f6f58', c, y, [(.112, .275), (.116, .33), (.104, .42), (.112, .49), (.12, .5)], 12)
    lathe(m, POLE, c, y, [(.124, .5), (.126, .54), (.095, .56), (.088, .6), (.078, 3.25), (.1, 3.27), (.1, 3.32),
                          (.01, 3.42)], 12)
    for k in range(6):                                                          # leaves with a rib, curled at the tip
        a = math.pi * k / 3
        q = lambda t, r, h: (c[0] + math.cos(a + t) * r, y + h, c[1] + math.sin(a + t) * r)
        rib = [q(0, .13, .285), q(0, .134, .36), q(0, .134, .43), q(0, .14, .475)]
        for t in (-1, 1):
            rim = [q(.2 * t, .122, .285), q(.5 * t, .127, .35), q(.42 * t, .127, .42), q(.2 * t, .137, .465)]
            for n in range(3):
                m.face(LEAF if n else FOOT, [rib[n], rib[n + 1], rim[n + 1], rim[n]],
                       (math.cos(a + .25 * t), 0, math.sin(a + .25 * t)))
    m.round_solid(at(s, w), .32, low, y + 2)


# --- round it ---
def elder(m, grade):
    """The elder in flower that leans over the near pier (01), clear of the stairs beside it."""
    r, foot = random.Random(3), grade(*at(1.2, -2.1)) - .1
    boughs = ((1.25, -2.1, .55, .55, .7), (1.35, -2.75, 1.0, .5, .6), (1.3, -1.9, 1.6, .5, .6),
              (1.35, -2.5, 2.3, .5, .55),
              (1.45, -1.85, 2.75, .45, .4), (1.45, -3.05, 1.9, .4, .4))     # s, w, height, spread, half its height
    for s, w, high, wide, half in boughs:
        root, tip = at(1.2, -2.25), at(s, w)
        m.beam('plain__5b4a38', (root[0], foot, root[1]), (tip[0], foot + high, tip[1]), .05)
        for k in range(34 if m.full else 6):
            up, a, out = 1 - 2 * r.random(), 2.4 * k, .5 + .5 * r.random()
            flat = wide * out * math.sqrt(1 - up * up)
            c, y = at(s + math.cos(a) * flat * .8, w + math.sin(a) * flat), foot + high + half * out * up
            size = (.2 + .1 * r.random()) * (1 if m.full else 2)
            sprout(m, ('plain__3f642d', 'plain__54803a', 'plain__345a2a')[k % 3], c, y, size * 1.25, size * .35, 5, a)
            if m.full and up > .25 and k % 3:                                   # flat heads of small flowers
                ring = [(c[0] + math.cos(v) * .08, y + .09 + math.sin(v) * .02, c[1] + math.sin(v) * .08)
                        for v in (math.pi * n / 3.5 for n in range(7))]
                m.face('plain__dfe3bd', ring, UP)
                m.face('plain__7f9a55', ring, DOWN)


def plants(m, grade):
    r = random.Random(11)
    elder(m, grade)
    for s, w, high in ((1.6, 3.2, 2.6), (27.4, -3.0, 1.5), (29.6, 2.9, 1.6), (24.6, 5.2, 2.2)):
        bush(m, at(s, w), high)
    if not m.full:
        return
    top = road(0) + CHORD - .22
    for s, w, high, y in ((3.0, -1.35, .5, top), (2.7, -1.4, .4, top), (1.9, -1.4, .3, top), (2.4, -1.62, .35, 6.95),
                          (2.9, -1.62, .45, 6.95), (1.9, -1.62, .4, 6.95), (2.2, -1.58, .4, 7.9), (2.8, -1.6, .35, 7.6),
                          (24.5, -1.4, .45, road(24.5) - .5), (25.3, -1.45, .5, road(25.3) - .5),
                          (24.6, 2.1, .4, road(24.6) - .5)):
        sprout(m, 'plain__55793a', at(s, w), y, .28, high, 8, s * 3)
    for _ in range(900):                                                        # reeds along the meadow's edge
        s, w = 11.5 + r.random() * 6, -12 + r.random() * 19
        y = grade(*at(s, w))
        if 5.3 < y < 5.95:
            tone, high = r.choice((REED, REED, 'plain__4c7630')), .6 + r.random() * .6
            sprout(m, tone, at(s, w), y - .1, .26, high, 5, r.random() * 6)
