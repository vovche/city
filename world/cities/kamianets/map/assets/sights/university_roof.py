"""Mouldings that run round the university, the low tin roofs, the pediment, the observatory, the pipes."""
import math

from sight_kit import DOWN, UP, Frame, lathe
from university_parts import PL, RED, WHITE, GLASS, Side

ROOF, GUTTER, PIPE = 'roof_tin__7d8082', 'metal_painted__74787b', 'metal_painted__a3a7a9'
FIELD = .2                                               # the red field of the pediment before the wall below
SILVER, YELLOW = 'metal_painted__c3c7c9', 'brick_old__b79c62'
ORIGIN, TURN = (919.38, 155.55), math.atan2(2.94, 51.76)  # local plan: u to the east from the front, v to the south
EAVE, SLOPE = 17.84, .25
FULL_CORNICE = (
    [(0, 2.98), (.08, 2.98), (.08, 3.2), (.2, 3.34), (.2, 3.5), (0, 3.6)],
    [(0, 11.86), (.1, 11.86), (.1, 12.06), (.24, 12.16), (.24, 12.3), (0, 12.38)],
    [(0, 13.36), (.08, 13.36), (.08, 13.52), (0, 13.57)],
    [(0, 16.44), (.09, 16.44), (.09, 16.6), (0, 16.64)],
    [(0, 16.92), (.12, 16.92), (.12, 17.08), (.38, 17.22), (.38, 17.38), (.66, 17.54), (.66, 17.72)])
# eaves of the roofs in the local plan (u0, u1, v0, v1) and which end stands upright against the next roof
ROOFS = ((-15.44, 10, -29.36, -14.67, 'end'), (10, 54.44, -29.36, -15.53, 'start'), (-15.82, 10, 14.68, 29.47, 'end'),
         (10, 55.4, 16.13, 29.47, 'start'), (-.74, 20.2, -29.06, 29.17, ''), (0, 52.61, -9.37, 7.34, ''),
         (36.43, 54.74, -56.36, -15.83, ''), (34.45, 55.73, 16.43, 50.21, ''))

# where the eaves stand out farther than the roof behind: the northern yard and the stair bay; (u, v, height over the
# eaves) of a line in the slope, of the edge at the gutter and of the old edge under it
TONGUES = ((((9.73, -15.9, 2.62), (9.73, -9.0, 2.62)), ((20.95, -15.9, 0), (20.95, -9.0, 0)),
            ((20.2, -15.9, 0), (20.2, -9.0, 0))),
           (((-1.98, -23.0, 1.59), (2.38, -23.0, 1.59)), ((-1.98, -29.92, 0), (2.38, -29.92, 0)),
            ((-1.98, -29.36, 0), (2.38, -29.36, 0))))
DOME = (12.2, 1.1)                                       # the observatory in the local plan


def place(u, v):
    c, s = math.cos(TURN), math.sin(TURN)
    return ORIGIN[0] + u * c - v * s, ORIGIN[1] + u * s + v * c


def offset(ring, o):
    """The ring moved outwards by o, corners mitred."""
    sides, out = [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])], []
    for k, p in enumerate(ring):
        n0, n1 = sides[k - 1].n, sides[k].n
        t = o / (1 + n0[0] * n1[0] + n0[1] * n1[1])
        out.append((p[0] + (n0[0] + n1[0]) * t, p[1] + (n0[1] + n1[1]) * t))
    return out


def profile(m, mat, ring, sides, rows):
    """A moulding along the chosen sides of the ring: rows of (metres outwards, height over the plinth)."""
    lines, count = [offset(ring, o) for o, _ in rows], len(ring)
    at = lambda i, k: (lines[i][k % count][0], PL + rows[i][1], lines[i][k % count][1])
    for k in sides:
        n = Frame(ring[k], ring[(k + 1) % count]).n
        for i in range(len(rows) - 1):
            (o0, h0), (o1, h1) = rows[i], rows[i + 1]
            m.face(mat, [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], (n[0] * (h1 - h0), o0 - o1, n[1] * (h1 - h0)))
        d = Frame(ring[k], ring[(k + 1) % count]).d
        for end, step, sign in ((k, k - 1, -1), (k + 1, k + 1, 1)):
            if step % count not in sides:
                for i in range(len(rows) - 1):
                    inner = lambda j: (ring[end % count][0], PL + rows[j][1], ring[end % count][1])
                    m.face(mat, [inner(i), at(i, end), at(i + 1, end), inner(i + 1)], (d[0] * sign, 0, d[1] * sign))


def hip(m, u0, u1, v0, v1, upright):
    """A low hipped roof over a rectangle; one end may be cut upright."""
    long = u1 - u0 > v1 - v0
    half = min(u1 - u0, v1 - v0) / 2
    y, top = PL + EAVE, PL + EAVE + half * SLOPE
    p = lambda u, v, h: (*place(u, v)[:1], h, place(u, v)[1])
    a, b, c, d = p(u0, v0, y), p(u1, v0, y), p(u1, v1, y), p(u0, v1, y)
    if long:
        ends = u0 + (0 if upright == 'start' else half), u1 - (0 if upright == 'end' else half)
        r0, r1 = (p(u, v0 + half, top) for u in ends)
        faces = ([a, b, r1, r0], [d, c, r1, r0], [a, d, r0], [b, c, r1])
    else:
        r0, r1 = p(u0 + half, v0 + half, top), p(u0 + half, v1 - half, top)
        faces = ([a, d, r1, r0], [b, c, r1, r0], [a, b, r0], [d, c, r1])
    east = (math.cos(TURN), 0, math.sin(TURN))
    for k, pts in enumerate(faces):
        cut = {('start', 2): -1, ('end', 3): 1}.get((upright, k)) if long else None
        m.face(ROOF, pts, tuple(cut * v for v in east) if cut else UP)


def tongue(m, top, low, old):
    """A strip of roof laid over a slope which ends too early, closed at both sides."""
    at = lambda q: (place(*q[:2])[0], PL + EAVE + q[2], place(*q[:2])[1])
    m.face(ROOF, [at(top[0]), at(top[1]), at(low[1]), at(low[0])], UP)
    for k in (0, 1):
        a, b = at(top[1 - k]), at(top[k])
        m.face(ROOF, [at(top[k]), at(low[k]), at(old[k])], (b[0] - a[0], 0, b[2] - a[2]))


def pediment(m, f):
    """The gable over the break: red field, white raking mouldings, a festoon in place of the relief with letters."""
    w, rise, h = f.length / 2 + .52, 1.86, 17.72
    m.face(RED, [f.p(-w + .3, h - .1, FIELD), f.p(w - .3, h - .1, FIELD), f.p(0, h + rise - .1, FIELD)], f.out)
    m.face(WHITE, [f.p(-w - .14, h, 0), f.p(w + .14, h, 0), f.p(w + .14, h, .66), f.p(-w - .14, h, .66)], UP)
    for k in (-1, 1):
        for t, o in ((.17, .64), (.36, .5)) if m.full else ((.36, .64),):
            line = [(k * w, h - .02), (k * w, h + .06), (0, h + .06 + rise)]
            f.ribbon(m, WHITE, [(k * (w - .02), h - .02), (k * (w - t * w / rise), h - .02), (0, h + .06 + rise - t)], line, o)
        back = -10.5
        m.face(ROOF, [f.p(k * (w + .1), h + .12, .78), f.p(0, h + .16 + rise, .78), f.p(0, h + .16 + rise, back),
                      f.p(k * (w + .1), h + .12, back)], UP)
        a = [(k * (w + .1), h + .04), (0, h + .08 + rise)]
        m.face(GUTTER, [f.p(*a[0], .78), f.p(*a[1], .78), f.p(0, h + .16 + rise, .78), f.p(k * (w + .1), h + .12, .78)], f.out)
        m.face(GUTTER, [f.p(*a[0], .78), f.p(*a[1], .78), f.p(*a[1], .6), f.p(*a[0], .6)], DOWN)
    if m.full:
        festoon(m, f, h)


def festoon(m, f, h):
    h -= .1
    for k in (-1, 1):
        line = [(k * s, h + y) for s, y in ((0, .62), (.5, .42), (1.0, .5), (1.35, .78), (1.75, .62), (2.0, .3))]
        f.ribbon(m, WHITE, line, [(s, y + .17) for s, y in line], FIELD + .07)
        f.ribbon(m, WHITE, [(0, h + .95), (k * .7, h + .8), (k * 1.1, h + 1.0)],
                 [(0, h + 1.12), (k * .7, h + 1.0), (k * 1.1, h + 1.12)], FIELD + .07)
    for r, o in ((.42, FIELD + .09), (.26, FIELD + .15)):
        ring = [(r * math.cos(t * math.pi / 4), h + .88 + r * math.sin(t * math.pi / 4)) for t in range(8)]
        f.shape(m, WHITE, ring, o, .1)


def dome(m):
    """The silver dome of the observatory on its railed platform behind the pediment, the mast in front of it."""
    c, y, r = place(*DOME), PL + 22.4, 2.1
    d = (math.cos(TURN), math.sin(TURN))
    m.box(WHITE, place(DOME[0], DOME[1] - .7), d, 2.75, 3.4, PL + 19.2, y)
    lathe(m, SILVER, c, y - .05, [(r, 0), (r, .4)], 16)
    shell = [(r * math.cos(t * math.pi / 10), r * math.sin(t * math.pi / 10)) for t in range(1, 5)]
    lathe(m, SILVER, c, y + .35, [(r + .07, -.12), (r + .07, 0), *shell, (.02, r)], 16)
    at = lambda u, v, h: (*place(DOME[0] + u, DOME[1] + v)[:1], h, place(DOME[0] + u, DOME[1] + v)[1])
    m.beam(PIPE, at(-3.0, .1, PL + 19.4), at(-3.0, .1, PL + 31.6), .09 if m.full else .14)
    if not m.full:
        return
    m.beam(PIPE, at(.2, .3, y + 2.3), at(.2, 2.6, y + 2.75), .1)
    for p in ((-2.65, -4.0), (0, -4.0), (2.65, -4.0), (2.65, -.7), (2.65, 2.6), (0, 2.6), (-2.65, 2.6), (-2.65, -.7)):
        m.beam(GUTTER, at(*p, y - .05), at(*p, y + 1.05), .05)
    corners = [(-2.65, -4.0), (2.65, -4.0), (2.65, 2.6), (-2.65, 2.6)]
    for p, q in zip(corners, corners[1:] + corners[:1]):
        for h in (.55, 1.03):
            m.beam(GUTTER, at(*p, y + h), at(*q, y + h), .035)


def attic(m):
    """A dormer of yellow brick and a chimney on the northern wing."""
    d = (math.cos(TURN), math.sin(TURN))
    y = PL + 18.8
    m.box(YELLOW, place(-3.6, -19.8), d, 1.1, .9, y - .6, y + 1.55, top=ROOF)
    m.box(YELLOW, place(-1.5, -19.9), d, .35, .35, y - .6, y + 1.9)
    m.box(YELLOW, place(-1.5, -19.9), d, .45, .45, y + 1.9, y + 2.02, bottom=True)
    f = Side(place(-4.7, -18.9), place(-2.5, -18.9))
    for s in (-.5, .5):
        m.face(GLASS, [f.p(s + a, h, .02) for a, h in ((-.3, 19.35), (.3, 19.35), (.3, 20.1), (-.3, 20.1))], f.out)


def pipe(m, f, s, grade):
    """A drain pipe with its bend under the eaves."""
    o = .32
    foot = grade(*f.at(s, o)) - PL + .25
    m.beam(PIPE, f.p(s, foot, o), f.p(s, 16.3, o), .11)
    m.beam(PIPE, f.p(s, 16.3, o), f.p(s, 17.62, .72), .11)
    m.beam(PIPE, f.p(s, foot, o), f.p(s, foot - .1, o + .25), .11)


def railing(m, f, s0, s1):
    """Thin snow guard over the eaves."""
    n = max(1, round((s1 - s0) / 3))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        m.beam(GUTTER, f.p(s, EAVE, .2), f.p(s, EAVE + .5, .2), .03)
    m.beam(GUTTER, f.p(s0, EAVE + .48, .2), f.p(s1, EAVE + .48, .2), .025)


def crown(m, ring, kinds, grade):
    profile(m, GUTTER, ring, set(range(len(ring))) - {kinds.index('break')}, [(.66, 17.72), (.74, 17.72), (.74, EAVE)])
    for row in ROOFS:
        hip(m, *row)
    for rows in TONGUES:
        tongue(m, *rows)
    dome(m)
    attic(m)
    for k, kind in enumerate(kinds):
        f = Side(ring[k], ring[(k + 1) % len(ring)])
        h = f.length / 2
        if kind == 'break':
            pediment(m, f)
        if not m.full:
            continue
        if kind == 'middle':
            for s in (-h + .3, h - .3):
                pipe(m, f, s, grade)
        if kind == 'wing' and f.d[1] > .5:
            for s in (-h + .2, h - .2):
                pipe(m, f, s, grade)
        if kind in ('wing', 'middle'):
            railing(m, f, -h + .3, h - .3)
