"""Parts of the manor of the commandant: its plan in metres along the walls, mouldings, windows, dormers."""
import math

from sight_kit import Frame, Hole, walls

WAY = 274565353
YELLOW, BEIGE, TRIM = 'plaster_worn__dcc88a', 'plaster_worn__ddceab', 'plaster_worn__ebe6da'
STONE, SILL = 'stone_rubble__968e7c', 'stone_plinth__a9a292'
TIN, TIN_RIB, SLATE, SLATE_RIB = 'roof_tin__a4a7a3', 'roof_tin__85898a', 'roof_slate__76817f', 'roof_slate__4f5b5b'
GREEN, BOARDS = 'roof_tin__5b6c68', 'wood_planks__a8946a'
GLASS, FRAME, DOOR = 'glass__20282e', 'wood_raw__54402f', 'wood_planks__4a3527'


class Plan:
    """Points by metres: `s` from the southern corner to the north-east, `o` from the front to the yard inwards."""

    def __init__(self):
        ring = walls(WAY)
        south = max(ring, key=lambda p: p[1])
        k = ring.index(south)
        self.ring = ring[k:] + ring[:k]
        if self.ring[1][0] < self.ring[0][0]:
            self.ring = [self.ring[0], *self.ring[:0:-1]]
        a, b, _, d = self.ring
        self.long, self.deep = math.dist(a, b), math.dist(a, d)
        self.u = tuple((b[i] - a[i]) / self.long for i in (0, 1))
        self.v = tuple((d[i] - a[i]) / self.deep for i in (0, 1))

    def __call__(self, s, o):
        return tuple(self.ring[0][i] + self.u[i] * s + self.v[i] * o for i in (0, 1))

    def p(self, s, o, y):
        x, z = self(s, o)
        return x, y, z

    def way(self, s, y, o):
        """A direction given in metres along the plan."""
        return self.u[0] * s + self.v[0] * o, y, self.u[1] * s + self.v[1] * o

    def sides(self, box):
        """The four walls of a box (s0, o0, s1, o1) as frames that look outwards: SE, NE, NW, SW."""
        s0, o0, s1, o1 = box
        c = [self(s0, o0), self(s1, o0), self(s1, o1), self(s0, o1)]
        return [Frame(a, b) for a, b in zip(c, c[1:] + c[:1])]


def sweep(m, plan, mat, box, rows):
    """A moulding round a box: rows of (out, height) from its foot to its top."""
    s0, o0, s1, o1 = box
    ring = lambda e, y: [plan.p(*q, y) for q in ((s0 - e, o0 - e), (s1 + e, o0 - e),
                                                 (s1 + e, o1 + e), (s0 - e, o1 + e))]
    looks = ((0, -1), (1, 0), (0, 1), (-1, 0))
    for (e0, y0), (e1, y1) in zip(rows, rows[1:]):
        low, high = ring(e0, y0), ring(e1, y1)
        for k, (s, o) in enumerate(looks):
            n = (k + 1) % 4
            m.face(mat, [low[k], low[n], high[n], high[k]], plan.way(s * (y1 - y0), e0 - e1, o * (y1 - y0)))


def cornice(m, plan, box, y, tin):
    """The white cornice under an eave at `y` and the edge of the sheets over it."""
    rows = ((0, -.75), (.09, -.72), (.09, -.52), (.2, -.42), (.2, -.34), (.42, -.16), (.5, -.12), (.5, 0))
    if not m.full:
        rows = ((0, -.72), (.5, -.12), (.5, 0))
    sweep(m, plan, TRIM, box, [(e, y + h) for e, h in rows])
    sweep(m, plan, tin, box, ((.5, y), (.56, y), (.56, y + .06)))


def opening(s, y, w, h, f, back=GLASS):
    """A window or a door `s` metres from the left end of the wall."""
    return Hole(s - f.length / 2, y, w, h, back=back, deep=.34)


def dress(m, f, hole, head=False, ears=False, bars=(1, 2)):
    """Frame, bars, white surround and sill of an opening; `head`: a small cornice over it."""
    if not m.full:
        return
    s, y, w, h = hole.s, hole.y, hole.w, hole.h
    a, b, top = s - w / 2, s + w / 2, y + h
    for s0, s1, y0, y1 in ((a, a + .07, y, top), (b - .07, b, y, top), (a + .07, b - .07, y, y + .08),
                           (a + .07, b - .07, top - .07, top)):
        f.block(m, FRAME, s0, s1, y0, y1, -.31, -.23)
    for k in range(bars[0]):
        c = a + w * (k + 1) / (bars[0] + 1)
        f.block(m, FRAME, c - .035, c + .035, y + .08, top - .07, -.31, -.24)
    for k in range(bars[1]):
        c = y + h * (k + 1) / (bars[1] + 1)
        f.block(m, FRAME, a + .07, b - .07, c - .025, c + .025, -.31, -.25)
    for s0, s1 in ((a - .24, a), (b, b + .24)):
        f.block(m, TRIM, s0, s1, y, top, 0, .07)
    f.block(m, TRIM, a - .24, b + .24, top, top + .24, 0, .07)
    if ears:
        for s0, s1 in ((a - .32, a - .24), (b + .24, b + .32)):
            f.block(m, TRIM, s0, s1, top - .3, top + .24, 0, .07)
    if head:
        f.block(m, TRIM, a - .3, b + .3, top + .24, top + .34, 0, .16)
        f.block(m, TRIM, a - .36, b + .36, top + .34, top + .42, 0, .22)
    f.block(m, SILL, a - .3, b + .3, y - .12, y + .02, -.33, .13)


def dormer(m, at, look, y0, width, wall, rise, back):
    """A small gabled dormer. `at(a, b)` gives (x, z) `a` metres aside and `b` inwards of the middle of its
    front; `look` is the way it faces; `back`: how far the cheeks and the ridge run into the slope."""
    h, e = width / 2, .16
    p = lambda a, b, y: (at(a, b)[0], y, at(a, b)[1])
    low, eave, top = y0 - .35, y0 + wall, y0 + wall + rise
    aside = (at(1, 0)[0] - at(0, 0)[0], 0, at(1, 0)[1] - at(0, 0)[1])
    m.face(BOARDS, [p(-h, 0, low), p(h, 0, low), p(h, 0, eave), p(0, 0, top), p(-h, 0, eave)], look)
    for k in (-1, 1):
        out = tuple(k * q for q in aside)
        m.face(BOARDS, [p(k * h, 0, low), p(k * h, back[0], low), p(k * h, back[0], eave), p(k * h, 0, eave)], out)
        slope = rise / h
        edge, drop = k * (h + e), eave - e * slope
        roof = [p(edge, -.25, drop + .05), p(0, -.25, top + .05), p(0, back[1], top + .05),
                p(edge, back[0], drop + .05)]
        up = tuple(q * slope for q in out)
        m.face(GREEN, roof, (up[0], 1, up[2]))
        if m.full:
            m.face(GREEN, [(x, y - .06, z) for x, y, z in roof], (-up[0], -1, -up[2]))
            m.face(BOARDS, [p(edge, -.25, drop - .01), p(0, -.25, top - .01), p(0, -.25, top + .05),
                            p(edge, -.25, drop + .05)], look)
    w, foot, spring = width * .27, y0 + .12, eave - .02
    curve = [(w * math.cos(q * math.pi / 4), spring + w * 1.25 * math.sin(q * math.pi / 4)) for q in (1, 2, 3)]
    ring = [(-w, foot), (w, foot), (w, spring), *curve, (-w, spring)]
    face = lambda grow, mat, b: m.face(mat, [p(a * grow, b, y) for a, y in ring], look)
    if m.full:
        face(1.28, FRAME, -.05)
        for (a0, q0), (a1, q1) in zip(ring, ring[1:] + ring[:1]):
            a0, a1 = a0 * 1.28, a1 * 1.28
            m.face(FRAME, [p(a0, -.05, q0), p(a1, -.05, q1), p(a1, .02, q1), p(a0, .02, q0)],
                   (aside[0] * (q1 - q0), a0 - a1, aside[2] * (q1 - q0)))
        m.beam(FRAME, p(0, -.09, foot), p(0, -.09, spring + w), .04)
        m.beam(FRAME, p(-w, -.09, (foot + spring) / 2), p(w, -.09, (foot + spring) / 2), .035)
    face(1, GLASS, -.07)


def chimney(m, plan, box, low):
    """The big yellow chimney across the ridge: a band, a row of vents, a cornice, a low cap."""
    s0, o0, s1, o1 = box
    band, crown = low + 2.2, low + 3.35
    for f, count in zip(plan.sides(box), (2, 5, 2, 5)):
        step = f.length * .84 / count
        holes = [Hole(step * (k - (count - 1) / 2), band + .5, step * .52, .42, deep=.25) for k in range(count)]
        f.wall(m, YELLOW, -f.length / 2, f.length / 2, low - .7, crown + .02, holes=holes if m.full else ())
    if m.full:
        sweep(m, plan, SILL, box, [(-.01, band), (.09, band + .06), (.09, band + .2), (-.01, band + .32)])
    sweep(m, plan, TRIM, box, [(-.01, crown - .2), (.08, crown - .14), (.16, crown), (.16, crown + .08)])
    sweep(m, plan, GREEN, box, [(.16, crown + .08), (.28, crown + .06), (.28, crown + .12), (-.42, crown + .55)])
    e = -.42
    m.lid(GREEN, [plan(s0 - e, o0 - e), plan(s1 + e, o0 - e), plan(s1 + e, o1 + e), plan(s0 - e, o1 + e)], crown + .55)


def clip(ring, a, d):
    """The part of the line a + t * d inside a convex polygon."""
    lo, hi = -99.0, 99.0
    turn = 1 if sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ring, ring[1:] + ring[:1])) > 0 else -1
    for p, q in zip(ring, ring[1:] + ring[:1]):
        n = (-(q[1] - p[1]) * turn, (q[0] - p[0]) * turn)
        off, run = (a[0] - p[0]) * n[0] + (a[1] - p[1]) * n[1], d[0] * n[0] + d[1] * n[1]
        if abs(run) < 1e-9:
            if off < 0:
                return None
        elif run > 0:
            lo = max(lo, -off / run)
        else:
            hi = min(hi, -off / run)
    return (lo, hi) if hi - lo > .1 else None


def ribs(m, mat, pts, along, slants, gap):
    """Raised seams on a flat slope `pts` (3D): lines `gap` apart along the eave (unit vector `along`),
    each climbing with `slants` metres aside per metre of slope."""
    if not m.full:
        return
    base = pts[0]
    edge = tuple(pts[-1][i] - base[i] for i in range(3))
    lean = sum(edge[i] * along[i] for i in range(3))
    up = tuple(edge[i] - along[i] * lean for i in range(3))
    size = math.sqrt(sum(q * q for q in up))
    up = tuple(q / size for q in up)
    flat = [tuple(sum((p[i] - base[i]) * w[i] for i in range(3)) for w in (along, up)) for p in pts]
    n = (along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0])
    n = n if n[1] > 0 else tuple(-q for q in n)
    lift = lambda q: tuple(base[i] + along[i] * q[0] + up[i] * q[1] + n[i] * .012 for i in range(3))
    wide = max(q[0] for q in flat) + 1 + max(map(abs, slants)) * max(q[1] for q in flat)
    phase = sum(base[i] * along[i] for i in range(3)) % gap
    for slant in slants:
        for k in range(round(2 * wide / gap)):
            a = (gap * (k - round(wide / gap)) - phase, 0)
            t = clip(flat, a, (slant, 1))
            if t:
                m.beam(mat, *(lift((a[0] + slant * q, q)) for q in t), .035)
