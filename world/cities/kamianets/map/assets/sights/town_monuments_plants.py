"""Plants round the town's monuments: tufts of long leaves, roses, thujas, pines, a clipped hedge, a tunnel of vine."""
import math

from sight_kit import Frame, ball, lathe, leaves
from swan_lake_parts import noise, tube
from town_monuments_parts import loft

LEAF, DEEP_LEAF = 'plain__57753a', 'plain__3c5a2f'
THUJA, PINE = ('plain__2c4a27', 'plain__3a5c2e', 'plain__4a6d36'), ('plain__55733f', 'plain__688548', 'plain__465f38')
VINE, WOOD, PIPE = ('plain__6f9238', 'plain__587c31', 'plain__3f6129'), 'plaster_worn__3b3029', 'metal_painted__2f5b41'


def tuft(m, c, y, radius, height, mat=LEAF, bloom=None):
    """Long leaves that lean out of one root, a few flowers among them."""
    count = 9 if m.full else 0
    for k in range(count):
        a, r = 2.4 * k + c[0], radius * (.45 + .55 * noise(k, c[0], c[1]))
        d, h = (math.cos(a), math.sin(a)), height * (.7 + .3 * noise(k, c[1]))
        n, w = (-d[1], d[0]), .035
        root = (c[0] + d[0] * .03, c[1] + d[1] * .03)
        low = [(root[0] + n[0] * w * s, y - .04, root[1] + n[1] * w * s) for s in (-1, 1)]
        knee = [(c[0] + d[0] * r * .5 + n[0] * w * s, y + h * .75, c[1] + d[1] * r * .5 + n[1] * w * s) for s in (1, -1)]
        tip = (c[0] + d[0] * r, y + h, c[1] + d[1] * r)
        for sign in (1, -1):
            way = (d[0] * sign, .4 * sign, d[1] * sign)
            m.face(mat, low + knee, way)
            m.face(mat, [knee[1], knee[0], tip], way)
        if bloom and k % 3 == 0:
            ball(m, bloom, (tip[0], tip[1] + .03, tip[2]), .055, 5)


def rose_bush(m, c, y, radius, height, bloom=None):
    leaves(m, c, y - .05, radius, height, DEEP_LEAF)
    for k in range(9 if m.full and bloom else 0):
        a, h = 2.4 * k + c[1], .45 + .5 * noise(k, c[0])
        r = radius * (1.0 if h < .6 else .8 if h < .85 else .4)
        ball(m, bloom, (c[0] + math.cos(a) * r, y + height * h, c[1] + math.sin(a) * r), .06, 5)


def spray(m, mat, root, way, long, wide, turn=0.0):
    """One pointed twig or leaf that grows from `root` along the unit vector `way`; seen from both sides."""
    flat = math.hypot(way[0], way[2]) or 1.0
    side = (-way[2] / flat, 0.0, way[0] / flat)
    up = (side[1] * way[2] - side[2] * way[1], side[2] * way[0] - side[0] * way[2], side[0] * way[1] - side[1] * way[0])
    c, s = math.cos(turn), math.sin(turn)
    across, out = [a * c + b * s for a, b in zip(side, up)], tuple(b * c - a * s for a, b in zip(side, up))
    at = lambda t, w: tuple(p + d * long * t + a * wide * w for p, d, a in zip(root, way, across))
    pts = [root, at(.45, .5), at(1, 0), at(.45, -.5)]
    for sign in (1, -1):
        m.face(mat, pts, tuple(sign * v for v in out))


def cypress(m, c, y, height, radius, k=0):
    """A dense thuja with a ragged outline: a dark heart under twigs that point up."""
    shape = [(0, .55), (.06, .85), (.18, .97), (.32, 1), (.46, .97), (.6, .88), (.73, .72), (.85, .5), (.94, .27), (1, .05)]
    if not m.full:
        shape = shape[::2] + shape[-1:]
    sides = 10 if m.full else 7
    loops = []
    for t, r in shape:
        turns = [(2 * math.pi * j / sides + k, 1 + .22 * (noise(j, k, t * 7) - .5)) for j in range(sides)]
        loops.append([(c[0] + radius * r * q * math.cos(a), y - .1 + (height + .1) * t, c[1] + radius * r * q * math.sin(a))
                      for a, q in turns])
    loft(m, THUJA[0] if m.full else THUJA[1], loops)
    count = round(190 * height * (radius + .1)) if m.full else 0
    for j in range(count):
        t = .015 + .97 * (j + .5) / count
        i = next(q for q in range(len(shape) - 1) if t <= shape[q + 1][0])
        (t0, r0), (t1, r1) = shape[i:i + 2]
        a, r = 2.39996 * j + k, radius * (r0 + (r1 - r0) * (t - t0) / (t1 - t0)) * .88
        rise = .75 + .5 * noise(j, k, 2)
        way = (math.cos(a) * math.cos(rise), math.sin(rise), math.sin(a) * math.cos(rise))
        long = (.17 + .2 * noise(j, k, 1)) * (.75 + .35 * radius)
        spray(m, THUJA[(j * 7 + k) % 3], (c[0] + r * math.cos(a), y + height * t - .1, c[1] + r * math.sin(a)), way, long,
              long * .48, 2.2 * (noise(j, 5, k) - .5))
    m.solid((c[0] - .12, c[1]), (c[0] + .12, c[1]), .12, y - .3, y + height * .6)


def pine(m, c, y, height, k=0):
    """A young pine: tiers of boughs that bend up, long needles at their ends."""
    if not m.full:
        lathe(m, PINE[0], c, y, [(.12, -.1), (.1, height * .15), (height * .3, height * .3), (height * .2, height * .7),
                                 (.02, height)], 6, k)
        return
    tube(m, 'wood_raw__5b4838', [((c[0], y - .3, c[1]), .09, .09), ((c[0], y + height * .6, c[1]), .05, .05),
                                 ((c[0], y + height, c[1]), .012, .012)], 7)
    for j in range(42):
        t = .14 + .84 * j / 41
        a, reach = 2.39996 * j + k, height * .34 * (1.08 - t) * (.8 + .4 * noise(j, k))
        d = (math.cos(a), math.sin(a))
        at = lambda q, h: (c[0] + d[0] * reach * q, y + height * t + h, c[1] + d[1] * reach * q)
        line = [at(0, 0), at(.55, reach * .12), at(1, reach * .5)]
        tube(m, 'wood_raw__5b4838', [(q, r, r) for q, r in zip(line, (.022, .016, .006))], 4)
        for i in range(9):
            q = .3 + .7 * i / 8
            p = [u + (v - u) * (q - .55) / .45 for u, v in zip(*line[1:])] if q > .55 else \
                [u + (v - u) * q / .55 for u, v in zip(*line[:2])]
            b, rise = a + 1.3 * (noise(i, j, k) - .5) * 2, .7 + .6 * noise(j, i)
            way = (math.cos(b) * math.cos(rise), math.sin(rise), math.sin(b) * math.cos(rise))
            spray(m, PINE[(i + j) % 3], tuple(p), way, .3 + .16 * noise(i, j), .085, i)
    m.solid((c[0] - .1, c[1]), (c[0] + .1, c[1]), .1, y - .3, y + height * .6)


def hedge(m, a, b, y0, y1, high=1.15, half=.45):
    """A clipped hedge with a slightly uneven top."""
    f = Frame(a, b)
    count = max(1, round(f.length / .6)) if m.full else 1
    for k in range(count):
        s0, s1 = (f.length * (q / count - .5) for q in (k, k + 1))
        y = y0 + (y1 - y0) * (k + .5) / count
        f.block(m, DEEP_LEAF, s0, s1, y - .4, y + high + .05 * noise(k, 5), -half - .04 * noise(k, 2),
                half + .04 * noise(k, 1))
    for k in range(round(f.length * 85) if m.full else 0):     # clipped twigs over the faces
        s, side = f.length * (noise(k, 11) - .5), k % 3 - 1
        y = y0 + (y1 - y0) * (s / f.length + .5)
        root = f.p(s, y + high + .01, (noise(k, 12) - .5) * 2 * half) if side == 0 else \
            f.p(s, y + .08 + (high - .1) * noise(k, 13), side * half)
        way = (f.out[0] * side * .75 + f.d[0] * (noise(k, 14) - .5), .66, f.out[2] * side * .75 + f.d[1] * (noise(k, 14) - .5))
        spray(m, (LEAF, DEEP_LEAF, THUJA[1], THUJA[2])[k % 4], root, way, .1 + .06 * noise(k, 15), .075, 2 * noise(k, 16) - 1)
    m.solid(a, b, half, min(y0, y1) - .3, max(y0, y1) + high)


def hoop(half, high, t):
    """A point (s, h) of the pipe, t from 0 at the left foot to 1 at the right one."""
    spring = high - half
    way = t * (2 * spring + math.pi * half)
    if way < spring:
        return -half, way
    if way > spring + math.pi * half:
        return half, 2 * spring + math.pi * half - way
    a = (way - spring) / half
    return -half * math.cos(a), spring + half * math.sin(a)


def vine_tunnel(m, f, hoops, ground, runners=15, half=1.5, high=2.8):
    """Hoops of green pipe over a path (`hoops`: metres ahead of f), twisted stems of vine that climb them from the ground
    on both sides, shoots from hoop to hoop and the leaves on them. ground(o) = height of the path."""
    for o in hoops:
        line = [hoop(half, high, k / 18) for k in range(19 if m.full else 0)]
        line = [(-half, -.3)] + line + [(half, -.3)] if line else []
        for (s0, h0), (s1, h1) in zip(line, line[1:]):
            m.beam(PIPE, f.p(s0, ground(o) + h0, o), f.p(s1, ground(o) + h1, o), .05)
        for s in (-half, half):
            m.solid(f.at(s - .1, o), f.at(s + .1, o), .1, ground(o) - .3, ground(o) + 2)
    if not m.full:
        band(m, f, hoops, ground, half, high)
        return
    for o in hoops:
        for k in range(6 if runners > 3 else 2):
            side, reach, turn = (-1, 1)[k % 2], .3 + .2 * noise(k, o), 6.28 * noise(k, o, 2)
            line = []
            for j in range(12):
                t, r = reach * j / 11, .042 - .0028 * j
                s, h = hoop(half, high, t if side < 0 else 1 - t)
                wide = .16 if j == 0 else .055 + .05 * noise(j, k, o)
                line.append((f.p(s + wide * math.cos(turn + j * .9), ground(o) + h - (.25 if j == 0 else 0),
                                 o + wide * math.sin(turn + j * .9)), r, r))
            tube(m, WOOD, line, 6)
            for j in range(3, 12):
                vine_leaves(m, line[j][0], 2, j + 20 * k + o)
    for k in range(runners):                              # shoots along the tunnel
        t = .14 + .72 * k / (runners - 1)
        o0, o1 = hoops[0] - .45, hoops[-1] + .45
        count = max(2, round((o1 - o0) / .11))
        line = []
        for j in range(count + 1):
            o = o0 + (o1 - o0) * j / count
            s, h = hoop(half + .03, high + .03, t + .022 * math.sin(o * 2.1 + k * 1.7))
            line.append(f.p(s, ground(o) + h + .03 * math.sin(o * 5 + k), o))
        tube(m, WOOD, [(q, .014, .014) for q in line[::3]], 4)
        for j, q in enumerate(line):
            vine_leaves(m, q, 2, j + 50 * k)


def vine_leaves(m, p, count, seed):
    for k in range(count):
        a, rise = 6.283 * noise(seed, k, 3), -.9 + 1.3 * noise(seed, k, 4)
        way = (math.cos(a) * math.cos(rise), math.sin(rise), math.sin(a) * math.cos(rise))
        long = .17 + .1 * noise(seed, k, 6)
        spray(m, VINE[int(3 * noise(seed, k, 7))], p, way, long, long * .85, 1.5 * (noise(seed, k, 8) - .5))


def band(m, f, hoops, ground, half, high):
    """The vine from afar: one leafy shell over the hoops."""
    o0, o1, steps = hoops[0] - .5, hoops[-1] + .5, 9
    rings = []
    for k in range(steps + 1):
        t = .12 + .76 * k / steps
        (s0, h0), (s1, h1) = hoop(half - .13, high - .13, t), hoop(half + .17, high + .17, t)
        rings.append([f.p(s, ground(o) + h, o) for s, h, o in ((s0, h0, o0), (s1, h1, o0), (s1, h1, o1), (s0, h0, o1))])
    for k, (a, b) in enumerate(zip(rings, rings[1:])):
        centre = [sum(q[i] for q in a + b) / 8 for i in range(3)]
        for i in range(4):
            j = (i + 1) % 4
            four = [a[i], a[j], b[j], b[i]]
            m.face(VINE[1 + k % 2], four, tuple(sum(q[n] for q in four) / 4 - centre[n] for n in range(3)))
    for r in (rings[0], rings[-1]):
        m.face(VINE[1], r, (0, -1, 0))
    for s in (-half, half):
        for o in hoops:
            m.beam(WOOD, f.p(s, ground(o) - .3, o), f.p(s, ground(o) + .9, o), .12)
