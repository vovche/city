"""Parts of the Ruthenian magistrate: windows and their grilles, sheets of the roof, the dragon spout and the
mask hoppers. `f` counts metres from the left end of the wall."""
import math

from sight_kit import lathe

IRON, COPPER, PIPE = 'metal_painted__1d1e20', 'metal_painted__2b3533', 'metal_painted__4e2f2b'
FRAME, SILL, DARK = 'wood_planks__5a4334', 'metal_painted__4a352f', 'plain__15130f'


def window(m, f, left, right, low, top):
    """Brown casement with a cross and a thin dark sill."""
    if not m.full:
        return
    big = right - left > .8
    t = .09 if big else .06
    f.block(m, SILL, left - .03, right + .03, low - .05, low + .012, -.34, .07)
    for s in (left, right - t):
        f.block(m, FRAME, s, s + t, low + .01, top, -.35, -.27)
    for y in (low + .012, top - t):
        f.block(m, FRAME, left + t, right - t, y, y + t, -.35, -.275)
    if big:
        mid, bar = (left + right) / 2, low + (top - low) * .52
        f.block(m, FRAME, mid - .05, mid + .05, low + t, top - t, -.35, -.26)
        f.block(m, FRAME, left + t, right - t, bar - .045, bar + .045, -.35, -.265)


def grille(m, f, left, right, low, top):
    """Lattice of crossed bars; their ends stand out in a zigzag."""
    if not m.full:
        return
    wide, high = right - left - .1, top - low - .1
    step = high / 6
    run = wide / 2.5
    for sign in (1, -1):
        for k in range(-6, 3):
            u0, u1, v1 = k * run, (k + 6) * run, 6 * step
            t0, t1 = max(0, -u0 / (u1 - u0)), min(1, (wide - u0) / (u1 - u0))
            if t1 - t0 < .05:
                continue
            ends = [((u0 + (u1 - u0) * t), v1 * t) for t in (t0, t1)]
            place = [(left + .05 + (u if sign > 0 else wide - u), low + .05 + v) for u, v in ends]
            m.beam(IRON, *(f.p(s, y, -.05 - .012 * sign) for s, y in place), .024)
    for s in (left + .04, right - .04):
        m.beam(IRON, f.p(s, low + .02, -.08), f.p(s, top - .02, -.08), .024)


def clip(ring, axis, value, sign):
    """The part of a convex (u, v) polygon where sign * (p[axis] - value) >= 0."""
    out = []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        a, b = sign * (p[axis] - value), sign * (q[axis] - value)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            t = a / (a - b)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def streaks(i, rows, seed, moss):
    """Colours of one column of sheets from the eave up: an even ground, long stains down the slope, moss below."""
    chance = lambda k: math.sin(i * 12.9898 + k * 78.233 + seed * 37.7) * 43758.5453 % 1
    out = [1 if math.sin(i * .9 + seed * 2.1) > .45 else 0] * rows
    for k in range(2):
        start, length = int(chance(k) * rows), 2 + int(chance(k + 5) * 5)
        shade = 1 + int(chance(k + 9) * (1.45 if moss else 3))
        out[start:start + length] = [shade] * len(out[start:start + length])
    if moss:
        low = 1 + int(chance(20) * 2.4)
        out[:low] = [2] * low
    return out


def sheets(m, pts, colours, seed, moss=False, rust=None):
    """A roof slope of painted sheets, faded in stains that run down it. `rust`: from where to where along the
    ridge, counted from the first corner, one strip has rusted through."""
    a, b, c = pts[0], pts[1], pts[2]
    e, g = (tuple(q[k] - a[k] for k in range(3)) for q in (b, c))
    n = (e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0])
    size = math.sqrt(sum(k * k for k in n)) * (1 if n[1] > 0 else -1)
    n = tuple(k / size for k in n)
    if not m.full:
        m.face(colours[0], pts, n)
        return
    flat = math.hypot(n[0], n[2])
    u = (n[2] / flat, 0.0, -n[0] / flat)
    v = (n[1] * u[2], n[2] * u[0] - n[0] * u[2], -n[1] * u[0])
    v = v if v[1] > 0 else tuple(-k for k in v)
    dot = lambda p, q: sum((p[k] - a[k]) * q[k] for k in range(3))
    ring = [(dot(p, u), dot(p, v)) for p in pts]
    lo, hi = ([fn(p[k] for p in ring) for k in (0, 1)] for fn in (min, max))
    wide, high = .5, .88
    rows = math.ceil((hi[1] - lo[1]) / high)
    for i in range(math.ceil((hi[0] - lo[0]) / wide)):
        shades = streaks(i, rows, seed, moss)
        if rust and rust[0] < abs(lo[0] + (i + .5) * wide) < rust[1]:
            shades = [2, 4] + [3 if math.sin(k * 2.6 + i * 1.7) > -.75 else 4 for k in range(rows - 2)]
        j = 0
        while j < rows:
            k = j
            while k < rows and shades[k] == shades[j]:
                k += 1
            part = ring
            for axis, value, sign in ((0, lo[0] + i * wide, 1), (0, lo[0] + (i + 1) * wide, -1),
                                      (1, lo[1] + j * high, 1), (1, lo[1] + k * high, -1)):
                part = clip(part, axis, value, sign) if len(part) > 2 else part
            if len(part) > 2:
                m.face(colours[shades[j]], [tuple(a[k] + u[k] * p + v[k] * q for k in range(3)) for p, q in part], n)
            j = k


def tube(m, mat, f, s, rows, sides=8):
    """A body along the wall's outward plane: rows of (o, y, radius up, radius across)."""
    sides = sides if m.full else 4
    loops = []
    for k, (o, y, high, wide) in enumerate(rows):
        a, b = rows[max(k - 1, 0)], rows[min(k + 1, len(rows) - 1)]
        length = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        up = (-(b[1] - a[1]) / length, (b[0] - a[0]) / length)
        loops.append([f.p(s + wide * math.cos(t), y + up[1] * high * math.sin(t), o + up[0] * high * math.sin(t))
                      for t in (2 * math.pi * q / sides for q in range(sides))])
    mids = [f.p(s, r[1], r[0]) for r in rows]
    for k in range(len(rows) - 1):
        for q in range(sides):
            a, b, c, d = loops[k][q], loops[k][(q + 1) % sides], loops[k + 1][(q + 1) % sides], loops[k + 1][q]
            out = tuple((a[i] + b[i] + c[i] + d[i]) / 4 - (mids[k][i] + mids[k + 1][i]) / 2 for i in range(3))
            for tri in ((a, b, c), (a, c, d)):
                m.face(mat, list(tri), out)
    for loop, mid, near in ((loops[0], mids[0], mids[1]), (loops[-1], mids[-1], mids[-2])):
        m.face(mat, loop, tuple(mid[i] - near[i] for i in range(3)))


def blade(m, f, s, y, a, b, c, wide):
    """A pointed iron leaf in the plane of the tail: from a over b, where it is `wide`, to its tip c; all (o, height)."""
    o, h = c[0] - a[0], c[1] - a[1]
    size = math.hypot(o, h)
    o, h = -h / size * wide / 2, o / size * wide / 2
    ring = [a, (b[0] + o, b[1] + h), c, (b[0] - o, b[1] - h)]
    for side in (-1, 1):
        pts = [f.p(s + side * .012, y + q[1], q[0]) for q in ring]
        for tri in (pts[:3], [pts[0], pts[2], pts[3]]):
            m.face(COPPER, tri, (side * f.d[0], 0, side * f.d[1]))
    mid = tuple(sum(q[k] for q in ring) / 4 for k in (0, 1))
    for p, q in zip(ring, ring[1:] + ring[:1]):
        out = (p[0] + q[0]) / 2 - mid[0], (p[1] + q[1]) / 2 - mid[1]
        m.face(COPPER, [f.p(s + g, y + v[1], v[0]) for v, g in ((p, -.012), (q, -.012), (q, .012), (p, .012))],
               (f.n[0] * out[0], out[1], f.n[1] * out[0]))


def dragon(m, f, s, y, base):
    """The horned beast that spits rain water 2.3 m out over the street, held by two iron stays."""
    sink = lambda o: y + .1 - .15 * o                      # it hangs head down
    body = [(-.1, 0, .1, .11), (.3, -.08, .13, .13), (.6, -.17, .17, .16), (.93, -.2, .2, .19), (1.23, -.3, .25, .21),
            (1.45, -.41, .26, .2), (1.62, -.5, .16, .14), (1.77, -.56, .13, .12), (1.95, -.63, .19, .16),
            (2.12, -.66, .15, .13)]
    tube(m, COPPER, f, s, [(o, sink(o) + h, a, b) for o, h, a, b in body])
    tube(m, COPPER, f, s, [(2.1, sink(2.1) - .6, .06, .09), (2.33, sink(2.33) - .7, .035, .05)], 6)
    tail = [(.72, -.12, .13), (.5, -.03, .12), (.35, .12, .1), (.28, .31, .082), (.32, .5, .068), (.46, .635, .056),
            (.64, .66, .046), (.79, .57, .038), (.85, .42, .032), (.8, .28, .027), (.7, .2, .024), (.67, .1, .022),
            (.75, .02, .02), (.88, .04, .018), (.96, .13, .014)]
    tube(m, COPPER, f, s, [(o, y + h, r, r) for o, h, r in (tail if m.full else tail[1:-4:2])], 8)
    if not m.full:
        return
    tube(m, COPPER, f, s, [(2.08, sink(2.08) - .78, .035, .07), (2.27, sink(2.27) - .86, .02, .04)], 6)
    place = lambda q: f.p(s + q[0], sink(q[2]) + q[1], q[2])
    bar = lambda a, b, w: m.beam(COPPER, place(a), place(b), w)
    leaves = [((.81, .3), (.72, .37), (.65, .33)), ((.8, .29), (.71, .28), (.62, .24)), ((.8, .27), (.89, .24), (.94, .32)),
              ((.93, .09), (.87, .15), (.82, .12)), ((.95, .1), (1.03, .1), (1.07, .03)), ((.95, .12), (1.04, .18), (1.1, .15)),
              ((.95, .12), (.97, .22), (1.05, .29)), ((.95, .12), (.91, .2), (.88, .26))]
    for a, b, c in leaves:                                 # two sprays of iron leaves end the tail
        blade(m, f, s, y, a, b, c, .075)
    for k in range(7):                                     # comb on the back
        o = .75 + k * .12
        h = -.02 - .035 * k + (.02 if k > 2 else 0)
        bar((0, h - .04, o), (0, h + .06, o - .05), .04)
    for side in (-1, 1):
        bar((side * .12, -.3, 1.05), (side * .2, -.55, .92), .13)
        bar((side * .2, -.55, .92), (side * .22, -.76, .78), .08)
        for claw in (-.05, 0, .05):
            bar((side * .22 + claw, -.76, .78), (side * .22 + claw * 1.6, -.84, .72), .028)
        bar((side * .1, -.46, 1.92), (side * .16, -.31, 1.83), .055)         # ears
        bar((side * .05, -.62, 2.22), (side * .07, -.42, 2.33), .03)         # horns on the snout
        foot = (s + side * .22, sink(.8) - .72, .8)
        end = (s + side * .82, base + 6.42, 0)
        m.beam(IRON, f.p(*foot), f.p(*end), .03)
        c = tuple(a + (b - a) * .3 for a, b in zip(foot, end))
        for u, v in ((-.09, .06), (.09, .06), (-.09, -.06), (.09, -.06)):    # scrolls on the stays
            m.beam(IRON, f.p(*c), f.p(c[0] + u, c[1] + v, c[2]), .022)
            m.beam(IRON, f.p(c[0] + u, c[1] + v, c[2]), f.p(c[0] + u * .5, c[1] + v * 1.7, c[2]), .022)
    for k in range(4):                                     # the chain on the collar
        w = .03 if k % 2 else .012
        top = sink(1.7) - .755 - .07 * k
        f.block(m, IRON, s - w, s + w, top - .065, top, 1.7 - .042 + w, 1.7 + .042 - w)


def hopper(m, c, y, end, along, f, size):
    """A crowned mask of sheet metal that takes the water of a valley, and its brown pipe."""
    k = size
    lathe(m, COPPER, c, y, [(.1 * k, -.12), (.22 * k, -.02), (.27 * k, .12 * k), (.32 * k, .8 * k), (.05, .78 * k)], 8)
    if m.full:
        for q in range(8):
            t = math.pi * q / 4 + .2
            p = (c[0] + .3 * k * math.cos(t), c[1] + .3 * k * math.sin(t))
            m.box(COPPER, p, (-math.sin(t), math.cos(t)), .08 * k, .015, y + .74 * k, y + .95 * k)
        look = (f.n[0] - f.d[0] * -.9, f.n[1] - f.d[1] * -.9)
        size = math.hypot(*look)
        look = (look[0] / size, look[1] / size)
        side = (-look[1], look[0])
        at = lambda u, o: (c[0] + side[0] * u + look[0] * o, c[1] + side[1] * u + look[1] * o)
        for u in (-.12, .12):
            m.box(DARK, at(u * k, .29 * k), side, .05 * k, .03, y + .55 * k, y + .63 * k, bottom=True)
        m.box(DARK, at(0, .27 * k), side, .11 * k, .03, y + .24 * k, y + .31 * k, bottom=True)
        m.box(COPPER, at(0, .3 * k), side, .035 * k, .06, y + .36 * k, y + .55 * k, bottom=True)
        for u in (-1, 1):
            a, b = at(u * .2 * k, 0), at(u * .55 * k, 0)
            m.beam(COPPER, (a[0], y + .45 * k, a[1]), (b[0], y + .45 * k, b[1]), .11 * k)
    lathe(m, PIPE, c, end, [(.065, 0), (.065, y - end - .05)], 8)
    foot = (c[0] + along[0] * .75, end - .62, c[1] + along[1] * .75)
    m.beam(PIPE, (c[0], end + .06, c[1]), foot, .12)
