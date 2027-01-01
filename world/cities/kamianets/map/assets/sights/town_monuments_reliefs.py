"""The two carved stones of the park in Ohiienka street: low reliefs as height fields over the face of a raw slab.

From photograph monuments/36. Right stone: a bare head in a round flat medallion, folds of cloth that fan out below it.
Left stone: a clothed figure that fills the slab, one hand raised to the shoulder, the other arm across the lap; what the
vine hides there is a guess. Plain features, no likeness.
"""
import math

LEFT = [(-.6, 0), (.45, 0), (.93, .62), (.66, 1.45), (.3, 1.7), (0, 1.95), (-.42, 1.62), (-.92, .9)]
RIGHT = [(-.5, 0), (.5, 0), (.76, .3), (.92, .78), (.4, 1.62), (0, 2.0), (-.34, 1.76), (-.76, 1.36), (-.93, .7)]


def dome(s, h, c, rs, rh, top):
    return top * math.sqrt(max(0, 1 - ((s - c[0]) / rs) ** 2 - ((h - c[1]) / rh) ** 2))


def rod(s, h, a, b, r0, r1, top):
    """Half a limb from a to b that gets thinner from r0 to r1."""
    d = (b[0] - a[0], b[1] - a[1])
    t = min(1, max(0, ((s - a[0]) * d[0] + (h - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)))
    r = r0 + (r1 - r0) * t
    return top * math.sqrt(max(0, 1 - (math.hypot(s - a[0] - d[0] * t, h - a[1] - d[1] * t) / r) ** 2))


def bump(s, h, c, r, high):
    return high * math.exp(-((s - c[0]) ** 2 + (h - c[1]) ** 2) / r ** 2)


def ridge(x):
    """0..1: narrow crests of cloth, one in every pi."""
    return (.5 + .5 * math.cos(2 * x)) ** 2


def face(s, h, c, wide, high):
    """A head seen from the front, `c` its middle."""
    z = max(dome(s, h, c, wide, high, .085), dome(s, h, (c[0], c[1] - high * .5), wide * .68, high * .55, .08))
    if z <= 0:
        return 0
    z += bump(s, (h - c[1]) * .45, (c[0], -.012), .026, .034)
    for side in (-1, 1):
        z -= bump(s, h, (c[0] + side * wide * .42, c[1] + high * .1), .034, .022)
        z += bump(s * .6, h, ((c[0] + side * wide * .42) * .6, c[1] + high * .32), .026, .012)
    return z - bump(s * .5, h, (c[0] * .5, c[1] - high * .5), .02, .014)


def portrait(s, h):
    """The right stone."""
    c = (-.03, 1.32)
    r, turn = math.hypot(s - c[0], h - c[1]), math.atan2(s - c[0], c[1] + .25 - h)
    z = 0.0
    if r < .4:
        z = .014
    elif h < c[1] + .1:
        fold = .016 + .05 * ridge(turn * 6.5 + .35 * math.sin(h * 6)) + .012 * ridge(turn * 2.5 + 1)
        z = fold * min(1, (r - .4) / .08) * min(1, max(0, (1.12 - r) / .15)) * min(1, (c[1] + .1 - h) / .25)
    z = max(z, .05 * math.exp(-((r - .4) / .034) ** 2))
    if h < c[1]:
        z = max(z, .062 * math.exp(-((r - .56) / .032) ** 2) * min(1, (c[1] - h) / .2))
    neck = max(rod(s, h, (c[0], c[1] - .14), (c[0], c[1] - .27), .085, .1, .05),
               *(rod(s, h, (c[0] + k * .2, c[1] - .3), (c[0], c[1] - .24), .05, .045, .055) for k in (-1, 1)))
    hair = dome(s, h, (c[0], c[1] + .1), .165, .125, .1)
    hair = hair and hair + .012 * math.sin(s * 70) * math.cos(h * 55)
    return max(z, neck, hair if h > c[1] + .085 + .03 * math.cos((s - c[0]) * 22) or abs(s - c[0]) > .125 else 0,
               face(s, h, c, .135, .19))


def figure(s, h):
    """The left stone."""
    body = max(dome(s, h, (-.02, .7), .8, .85, .075), dome(s, h, (-.08, 1.05), .55, .42, .085))
    if body > 0:
        body += .034 * ridge(s * 4 + h * 8.5 + 1.1 * math.sin(s * 3.5 + 1)) * min(1, body / .05) - .012
    head = (-.12, 1.5)
    shawl = dome(s, h, (head[0], head[1] - .04), .2, .27, .052)
    sleeve = rod(s, h, (.5, .82), (.27, 1.12), .15, .1, .125)
    hand = max(rod(s, h, (.27, 1.12), (.19, 1.24), .07, .065, .125),
               *(rod(s, h, (.17 + .035 * k, 1.24), (.1 + .045 * k, 1.36 + .012 * k), .024, .018, .135) for k in range(4)))
    lap = max(rod(s, h, (-.55, .72), (-.1, .52), .14, .1, .115), rod(s, h, (-.1, .52), (.28, .5), .075, .05, .12),
              *(rod(s, h, (.26, .53 - .035 * k), (.42, .5 - .04 * k), .022, .016, .115) for k in range(3)))
    for arm in (sleeve, lap):
        if arm > .03:
            body = max(body, arm + .012 * ridge((s + h * .4) * 19))
    return max(body, shawl, face(s, h, head, .13, .175), hand, lap)


def margin(s, h, ring):
    """Metres from the edge of the slab, 0 outside of it."""
    inside, near = False, 9.0
    for a, b in zip(ring, ring[1:] + ring[:1]):
        d = (b[0] - a[0], b[1] - a[1])
        t = min(1, max(0, ((s - a[0]) * d[0] + (h - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)))
        near = min(near, math.hypot(s - a[0] - d[0] * t, h - a[1] - d[1] * t))
        if (a[1] > h) != (b[1] > h) and s < a[0] + (h - a[1]) / (b[1] - a[1]) * d[0]:
            inside = not inside
    return near if inside else 0.0


def draw_in(s, h, ring):
    """The point itself, or the nearest one towards the middle that is safely on the slab."""
    k = 1.0
    while margin(s * k, .9 + (h - .9) * k, ring) < .075:
        k -= .02
    return s * k, .9 + (h - .9) * k


def carve(m, mat, f, y, o, ring, shape):
    """The relief `shape` on the face of a slab `o` metres before f; where nothing is carved the raw stone shows."""
    step = .025 if m.full else .1
    count, rows = round(1.9 / step), round(1.85 / step)
    field = lambda s, h: -.02 + (shape(s, h) + .02) * min(1, max(0, margin(s, h, ring) - .09) / .07)
    grid = [[(-.95 + step * i, .12 + step * j) for i in range(count + 1)] for j in range(rows + 1)]
    grid = [[draw_in(*q, ring) for q in row] for row in grid]
    lift = [[field(*q) for q in row] for row in grid]

    def normal(i, j):
        i0, i1, j0, j1 = max(i - 1, 0), min(i + 1, count), max(j - 1, 0), min(j + 1, rows)
        a, b = (lift[j][i1] - lift[j][i0]) / (step * (i1 - i0)), (lift[j1][i] - lift[j0][i]) / (step * (j1 - j0))
        n = math.sqrt(a * a + b * b + 1)
        return (f.out[0] - f.d[0] * a) / n, -b / n, (f.out[2] - f.d[1] * a) / n
    for j in range(rows):
        for i in range(count):
            four = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))
            if max(lift[b][a] for a, b in four) <= 0:
                continue
            pts = [f.p(grid[b][a][0], y + grid[b][a][1], o + lift[b][a]) for a, b in four]
            turned = [normal(a, b) for a, b in four]
            for tri in ((0, 1, 2), (0, 2, 3)):
                m.face(mat, [pts[q] for q in tri], f.out, normals=[turned[q] for q in tri] if m.full else None)
