"""The stone gateway between Dovha street 17 and 19: a low wall, an arch with double doors, a wicket, tiled copings.

Photographs a-dov-19/01 (2007) and a-dov-17/01 (2009). Triangulated from both, the row is about 8.5 m long; the map leaves
6.9 m between the houses, so every part is a fifth narrower than measured and the heights are kept. The wicket stands open.
Behind the passage the forged gate between plastered posts of a-dov-19/00 (2017); one of its leaves is ajar.
guess: the inner side of the gateway.
"""
import math

from dovha_17_parts import RUBBLE, TIMBER, Wall, anchor, chance, diamond, leaf, opening, shade, sheet, strip, tiles
from sight_kit import DOWN, UP, leaves

BLOCK, ARCH, WICKET = (1.2, 5.45), (2.05, 4.6), (5.66, 6.5)
SPRING, APEX, TOP = 2.3, 3.08, 3.55
STONE, PLASTER = 'stone_plinth__c4b99c', 'plaster_worn__a19888'
THICK = 1.05


def gateway(m, f, grade):
    low = -2.2
    f.panel(m, RUBBLE, 0, BLOCK[0], low, 2.62)
    f.block(m, RUBBLE, 0, BLOCK[0] + .1, low, 2.6, -.5, -.01)
    coping(m, f, 0, BLOCK[0] - .02, 2.6, 2.6)
    arch(m, f, low)
    wicket(m, f, low)
    for a, b in ((0, ARCH[0]), (ARCH[1], WICKET[0]), (WICKET[1], f.length)):
        m.solid(f.at(a, -.5), f.at(b, -.5), .5, f.y + low, f.y + 3.5)
    m.solid(f.at(ARCH[0], -.6), f.at(ARCH[1], -.6), .12, f.y + low, f.y + 2.4)
    if m.full:
        for k in range(6):
            s = .4 + 1.15 * k + .3 * chance(k, 2)
            if not WICKET[0] - .2 < s < WICKET[1] + .2:
                x, z = f.at(s, .12)
                leaves(m, (x, z), grade(x, z) - .03, .1 + .08 * chance(k, 3), .14 + .16 * chance(k, 4), 'plain__55752f')


def arch(m, f, low):
    """The tall middle part."""
    s0, s1 = BLOCK
    a0, a1 = ARCH
    hole = opening(f, a0, a1, low + .02, APEX, APEX - SPRING, back='open', deep=THICK)
    hole.top = lambda grow=0.0, steps=6: type(hole).top(hole, grow, 10 if m.full else 4)
    f.panel(m, RUBBLE, s0, s1, low, TOP, [hole])
    back = Wall(f.at(s1, -THICK), f.at(s0, -THICK), f.y)
    twin = opening(back, s1 - a1, s1 - a0, low + .02, APEX, APEX - SPRING, back='open', deep=.01)
    twin.top = lambda grow=0.0, steps=6: type(twin).top(twin, grow, 10 if m.full else 4)
    back.panel(m, RUBBLE, 0, s1 - s0, low, TOP, [twin])
    for a, b in ((f.at(s0, -THICK), f.at(s0, 0)), (f.at(s1, 0), f.at(s1, -THICK))):
        m.panel(RUBBLE, a, b, f.y + low, f.y + TOP)
    if m.full:                                                 # long stones set on edge round the arch
        mid, half = (a0 + a1) / 2, (a1 - a0) / 2
        n = 29
        edge = []
        for k in range(n + 1):
            q = -1 + 2 * k / n
            slope = math.atan2(-2 * (APEX - SPRING) * q / half, 1)
            edge.append((mid + half * q, SPRING + (APEX - SPRING) * (1 - q * q), -math.sin(slope), math.cos(slope)))
        for k, ((s, y, u, v), (c, d, e, g)) in enumerate(zip(edge, edge[1:])):
            long = .3 + .12 * chance(k, 1)
            f.shape(m, shade('stone_plinth__aaa28c', .88 + .24 * chance(k, 7)),
                    [(s, y), (c, d), (c + e * long, d + g * long), (s + u * long, y + v * long)], .01 + .02 * chance(k, 5), .05)
        for s, y in ((2.6, 3.17), (3.22, 3.37), (3.9, 3.37)):
            anchor(m, f, s, y, .05)
        anchor(m, Wall(f.at(s1, 0), f.at(s1, -THICK), f.y), .5, 3.4, .04)
    cornice(m, f)
    doors(m, f)


def cornice(m, f):
    """Moulded stone on all four sides, a hipped roof of tiles with a ridge."""
    s0, s1 = BLOCK
    for y0, y1, o in ((TOP - .02, 3.66, .06), (3.66, 3.8, .16), (3.8, 3.93, .3), (3.93, 4.06, .38)) if m.full else (
            (TOP - .02, 3.8, .12), (3.8, 4.06, .36)):
        f.block(m, shade(STONE, .94 + .5 * o), s0 - o, s1 + o, y0, y1, -THICK - o, o)
    e, y = .5, 4.09
    p = [f.p(s, y, o) for s, o in ((s0 - e, e), (s1 + e, e), (s1 + e, -THICK - e), (s0 - e, -THICK - e))]
    a, b = f.p(s0 + .55, 4.92, -THICK / 2), f.p(s1 - .55, 4.92, -THICK / 2)
    for q in ((p[0], p[1], b, a), (p[1], p[2], b, b), (p[2], p[3], a, b), (p[3], p[0], a, a)):
        tiles(m, *q)
    if m.full:
        for q, r in ((a, b), (p[0], a), (p[3], a), (p[1], b), (p[2], b)):
            m.beam('roof_clay_tile__a5553f', q, r, .17, .14)


def doors(m, f):
    """Black oak: posts, a heavy lintel, a lattice in the arch, two leaves with battens in diamonds."""
    a, b = ARCH
    foot, head = -.62, 2.05
    f.block(m, TIMBER, a, a + .2, foot - .3, head, -.62, -.36)
    f.block(m, TIMBER, b - .2, b, foot - .3, head, -.62, -.36)
    f.block(m, shade(TIMBER, .9), a - .02, b + .02, head, 2.34, -.66, -.3)
    mid = (a + b) / 2
    for s0, s1 in ((a + .2, mid - .05), (mid + .05, b - .2)):
        f.block(m, shade(TIMBER, .75), s0, s1, foot, head - .06, -.62, -.52)
        for y0, y1 in ((foot + .1, .62), (.8, head - .16)):
            diamond(m, f, TIMBER, s0 + .1, s1 - .08, y0, y1, -.49, 5)
        if m.full:
            f.block(m, TIMBER, s0, s1, .62, .8, -.54, -.44)
            for k in range(4):
                for q in range(9):
                    s, y = s0 + .2 + (s1 - s0 - .36) * k / 3, foot + .22 + .26 * q
                    if not .6 < y < .82 and y < head - .2:
                        f.block(m, 'metal_painted__57534c', s - .014, s + .014, y, y + .028, -.49, -.455)
    f.block(m, TIMBER, mid - .07, mid + .07, foot, head - .04, -.56, -.44)
    if not m.full:
        return
    half = (b - a) / 2
    rise = lambda s: SPRING + (APEX - SPRING) * (1 - ((s - mid) / half) ** 2)
    n = 12
    for k in range(1, n):
        s = a + (b - a) * k / n
        f.block(m, TIMBER, s - .035, s + .035, 2.34, rise(s) - .01, -.52, -.47)
    for y in (2.5, 2.68, 2.86):
        w = half * math.sqrt(max(0, 1 - (y + .04 - SPRING) / (APEX - SPRING)))
        f.block(m, TIMBER, mid - w, mid + w, y - .03, y + .03, -.5, -.44)


def wicket(m, f, low):
    """The door for people beside the arch, under its own coping; the leaf is turned inwards."""
    s0, s1 = BLOCK[1], f.length
    a, b = WICKET
    o = -.16
    g = Wall(f.at(s0, o), f.at(s1, o), f.y)
    g.panel(m, RUBBLE, 0, s1 - s0, low, 2.9, [opening(g, a - s0, b - s0, low + .02, 1.62, 0, back='open', deep=.55)])
    h = Wall(f.at(s1, o - .55), f.at(s0, o - .55), f.y)
    h.panel(m, RUBBLE, 0, s1 - s0, low, 2.9, [opening(h, s1 - b, s1 - a, low + .02, 1.62, 0, back='open', deep=.01)])
    f.block(m, TIMBER, a - .1, b + .1, 1.46, 1.68, o - .3, o + .03)
    for s in (a + .07, b - .05):
        f.block(m, TIMBER, s - .06, s + .06, low + .3, 1.46, o - .4, o - .12)
    if m.full:
        for k in range(9):
            s, wide, lean = a - .06 + .107 * k, .107, .014
            f.shape(m, shade('stone_plinth__aaa28c', .88 + .24 * chance(k, 9)),
                    [(s, 1.69), (s + wide, 1.69), (s + wide + lean * (k - 3.5), 2.1), (s + lean * (k - 4.5), 2.1)],
                    o + .01 + .02 * chance(k, 4), .05)
    coping(m, f, s0 + .02, s1 + .05, 2.72, 2.98, o, .6)
    f.block(m, 'stone_plinth__9d9788', a - .05, b + .05, -1.2, -.42, o - .5, o + .12)
    hinge = f.at(b - .08, o - .42)
    turn = Wall(hinge, f.at(b - .3, o - 1.14), f.y)
    turn.block(m, shade(TIMBER, .8), 0, .74, -.36, 1.42, -.03, .03)
    for y0, y1 in ((-.3, .45), (.58, 1.34)):
        diamond(m, turn, TIMBER, .06, .68, y0, y1, .055, 5)


def coping(m, f, s0, s1, y0, y1, o=0.0, thick=.5):
    """A moulded course that climbs from y0 to y1 and one slope of tiles over it, falling to the street."""
    line = lambda s: y0 + (y1 - y0) * (s - s0) / (s1 - s0)
    for low, high, out in ((0, .1, .06), (.1, .2, .16)):
        front = [f.p(s, line(s) + h, o + out) for s, h in ((s0, low), (s1, low), (s1, high), (s0, high))]
        m.face(STONE, front, f.f.out)
        for h, way in ((low, DOWN), (high, UP)):
            ring = ((s0, o + out), (s1, o + out), (s1, o - thick), (s0, o - thick))
            m.face(STONE, [f.p(s, line(s) + h, q) for s, q in ring], way)
        for s, sign in ((s0, -1), (s1, 1)):
            ring = ((low, o + out), (low, o - thick), (high, o - thick), (high, o + out))
            m.face(STONE, [f.p(s, line(s) + h, q) for h, q in ring],
                   (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    y = lambda s, up: line(s) + up
    tiles(m, f.p(s0, y(s0, .23), o + .3), f.p(s1, y(s1, .23), o + .3), f.p(s1, y(s1, .62), o - thick),
          f.p(s0, y(s0, .62), o - thick))
    m.face(STONE, [f.p(s, y(s, h), o - thick) for s, h in ((s0, .1), (s1, .1), (s1, .58), (s0, .58))],
           tuple(-k for k in f.f.out))
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(STONE, [f.p(s, y(s, h), q) for h, q in ((.2, o + .16), (.2, o - thick), (.57, o - thick), (.24, o + .16))],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def yard_gate(m, a, b, grade):
    """From the corner of house 19 (a) to house 17 (b): three plastered posts, rusty leaves of flat bars, a railing."""
    y = min(grade(*a), grade(*b))
    f = Wall(a, b, y)
    rust = 'metal_painted__6b4636'
    posts = (.35, 4.15, f.length - .35)
    for s in posts:
        f.block(m, PLASTER, s - .3, s + .3, -.8, 1.95, -.3, .3)
        p = [f.p(s + u, 1.95, v) for u, v in ((-.34, .34), (.34, .34), (.34, -.34), (-.34, -.34))]
        for q in range(4):
            u, v = p[q], p[(q + 1) % 4]
            c = f.p(s, 2.2, 0)
            m.face(shade(PLASTER, .7), [u, v, c], ((u[0] + v[0]) / 2 - c[0], .5, (u[2] + v[2]) / 2 - c[2]))
        m.lid(shade(PLASTER, .7), [(q[0], q[2]) for q in p], f.y + 1.949, DOWN)
        m.solid(f.at(s - .3), f.at(s + .3), .3, f.y - .8, f.y + 2)
    grid(m, f, rust, posts[1] + .3, posts[2] - .3, False)
    m.solid(f.at(posts[1]), f.at(posts[2]), .06, f.y - .8, f.y + 1.7)
    mid = (posts[0] + posts[1]) / 2
    for hinge, tip in ((posts[0] + .3, (mid - .55, -1.35)), (posts[1] - .3, (mid + .02, -.12))):
        g = Wall(f.at(hinge), f.at(*tip), f.y)
        grid(m, g, rust, 0, g.length, True)
        m.solid(f.at(hinge), f.at(*tip), .05, f.y, f.y + 1.7)


def grid(m, f, mat, s0, s1, crossed):
    """Upright bars, on a leaf over a lattice and a strip of sheet metal."""
    f.block(m, mat, s0, s1, .12, .36 if crossed else .17, -.012, .012)
    for y in ((1.25, 1.72) if crossed else (1.6,)):
        f.block(m, mat, s0, s1, y - .02, y + .02, -.02, .02)
    for s in (s0, s1 - .04):
        f.block(m, mat, s, s + .04, .1, 1.75, -.02, .02)
    n = max(2, round((s1 - s0) / (.13 if m.full else .5)))
    for k in range(1, n):
        s = s0 + (s1 - s0) * k / n
        f.block(m, mat, s - .008, s + .008, 1.25 if crossed and m.full else .15, 1.88, -.008, .008)
    if crossed and m.full:
        w, step = .44, (s1 - s0) / 9
        for k in range(-4, 10):
            for sign in (1, -1):
                p = s0 + step * k if sign > 0 else s1 - step * k
                q = p + sign * (.89 * w / .42) * .5
                lo, hi = max(s0, min(s1, p)), max(s0, min(s1, q))
                if abs(hi - lo) > .04:
                    t = lambda s: .36 + .89 * (s - p) / (q - p)
                    strip(m, f, [(lo, t(lo)), (hi, t(hi))], .022, .006 * sign, mat)


def paving(m, f, grade, deep):
    """Old setts between the houses, on the terrain."""
    n, cols = 14, 2
    for i in range(n):
        for j in range(cols):
            s0, s1 = (2.0 + 2.2 * q / cols for q in (j, j + 1))
            o0, o1 = (-.05 - deep * q / n for q in (i, i + 1))
            pts = [f.at(*q) for q in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))]
            m.face('floor_stone_rubble__aaa595', [(x, grade(x, z) + .03, z) for x, z in pts], UP)
