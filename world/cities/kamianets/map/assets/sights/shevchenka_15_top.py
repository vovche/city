"""Cornice, bands, attics, roof, chimneys, downpipes and the aerial of the apartment house on Shevchenka street 15.

Photograph a-shev-15/00: cornice from 11.1 to 11.6 m over the ground, it breaks round the staircases and
stops at the arched attic (top 13.3 m); a low straight attic over the corner block (12.75 m); long narrow chimneys
across the house, 14.5 m high.
"""
from old_roofs import Roof
from shevchenka_15_parts import NICHE, PINK, PIPE, WHITE, ZINC
from shevchenka_17_kit import arc
from shevchenka_35_parts import course
from sight_kit import UP, shade

EAVE, OVER, PITCH = 11.56, .46, .22
CORNICE = [(0, 11.06), (.07, 11.06), (.07, 11.24), (.12, 11.27), (.12, 11.31), (.22, 11.37), (.27, 11.37), (.27, 11.42),
           (.38, 11.47), (.44, 11.47), (.44, 11.53)]
GUTTER = [(.44, 11.52), (.5, 11.52), (.5, 11.585), (.34, 11.588)]
UPPER = [(0, 3.28), (.05, 3.3), (.05, 3.37), (.13, 3.43), (.13, 3.52), (0, 3.55)]
LOWER = [(0, 2.62), (.06, 2.63), (.06, 2.78), (0, 2.81)]
MIDDLE = [(0, 5.08), (.05, 5.1), (.05, 5.2), (.2, 5.32), (.26, 5.33), (.26, 5.42), (0, 5.47)]
SOFFIT = shade(PINK, .86)                                    # sooty, as in the photograph
STONE, SOOT = 'plaster_worn__bdb6a6', 'plaster_worn__8f897d'
# Chimneys of the street wing: metres from the eastern corner, half width, near and far end behind the front, top.
SMOKE = ((3.4, .3, -1.2, -3.2, 14.4), (8.4, .3, -9.3, -11.2, 14.2), (16.9, .3, -1.2, -3.3, 14.5),
         (21.3, .4, -8.8, -10.3, 14.3), (26.8, .3, -1.2, -3.3, 14.5), (30.1, .3, -1.2, -3.6, 14.5),
         (33.0, .35, -9.0, -10.9, 14.3), (34.9, .48, -1.2, -2.5, 13.9))
SMOKE_WEST = ((7.9, .3, -1.3, -3.2, 14.4), (12.3, .3, -9.8, -11.9, 14.3), (18.6, .3, -1.3, -3.2, 14.5),
              (26.4, .45, -9.6, -11.0, 14.2))


def paths(fronts, stops, back=0.0):
    """Polylines (x, z) along the planes of the pieces round the house, broken where `stops` holds
    (each end turns `back` metres into the niche there); a single ring without its last point when nothing breaks it."""
    out, line = [], []
    for f, pieces in fronts:
        for p in pieces:
            if stops(p):
                out.append(line + ([f.at(p.s0, -back)] if back else []))
                line = [f.at(p.s1, -back)] if back else []
                continue
            o = 0 if p.niche else p.o
            for q in (f.at(p.s0, o), f.at(p.s1, o)):
                if not line or max(abs(q[k] - line[-1][k]) for k in (0, 1)) > .02:
                    line.append(q)
    if not out:
        return [line[:-1]]
    out[0] = line + [q for q in out[0] if not line or max(abs(q[k] - line[-1][k]) for k in (0, 1)) > .02]
    return [p for p in out if len(p) > 1]


def straight(line):
    """Without the points in the middle of a straight run."""
    keep = [line[0]]
    for p, q in zip(line[1:], line[2:]):
        a = keep[-1]
        if abs((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])) > 1e-3:
            keep.append(p)
    return [*keep, line[-1]]


def mouldings(m, fronts, streets, y):
    for line in paths(fronts, lambda p: p.vault and m.full, NICHE):
        line = straight(line)
        course(m, WHITE, line, y, CORNICE if m.full else [CORNICE[k] for k in (0, 2, 7, 10)], not m.full)
        course(m, ZINC, line, y, GUTTER if m.full else GUTTER[1:], not m.full)
    for profile in (UPPER, LOWER):
        first, last = ((f, [_gap(pieces[k])]) for (f, pieces), k in ((streets[0], 0), (streets[-1], -1)))
        for line in paths([first, *streets, last], lambda p: p.niche):
            course(m, WHITE, straight(line), y, profile if m.full else [profile[0], profile[2], profile[-1]])


def _gap(piece):
    """A break before the first and after the last wall, so that the bands do not run on into the yard."""
    return type(piece)(piece.s0, piece.s1, niche=True)


def roof(m, rings, y, gaps):
    """Low slopes from every wall; `gaps` (wall, s0, s1, depth): the arched attics, where the eave is left out."""
    for ring in rings:
        for _, pts in Roof(ring, [(0, 0), (30, 30 * PITCH)], OVER).faces():
            parts = [[(x, y + EAVE + OVER * PITCH + h, z) for x, h, z in pts]]
            for gap in gaps:
                parts = [q for p in parts for q in around(p, *gap)]
            for p in parts:
                m.face('roof_tin__9aa1a4', p, UP)


def around(pts, f, s0, s1, deep):
    """A convex sloping face without the strip of the eave between s0 and s1 of a wall."""
    a, d, n = f.at(0), f.f.d, f.f.n
    along = lambda p: (p[0] - a[0]) * d[0] + (p[2] - a[1]) * d[1]
    out = lambda p: (p[0] - a[0]) * n[0] + (p[2] - a[1]) * n[1]
    middle = clip(clip(pts, lambda p: along(p) - s0), lambda p: s1 - along(p))
    if len(middle) < 3 or max(map(out, middle)) < -deep or min(map(out, middle)) > 3:
        return [pts]
    parts = (clip(pts, lambda p: s0 - along(p)), clip(pts, lambda p: along(p) - s1),
             clip(middle, lambda p: -deep - out(p)))
    return [p for p in parts if len(p) > 2]


def clip(pts, value):
    """The part of a face in space where the linear `value` is not negative."""
    out = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        u, v = value(p), value(q)
        if u >= 0:
            out.append(p)
        if u * v < 0:
            out.append(tuple(a + (b - a) * u / (u - v) for a, b in zip(p, q)))
    return out


def staircase_lid(m, f, p):
    """The cornice before a staircase stands out: sheet metal between it and the eave."""
    f.block(m, ZINC, p.s0 - .44, p.s1 + .44, EAVE - .05, EAVE + .035, 0, p.o + .48)


def vault(m, f, p):
    """The attic over a niche of balconies, .45 m wider to the left and .6 m to the right: the niche runs up between the
    returns of the cornice and ends in an arch."""
    s0, s1, top, spring, half, c = p.s0 - .45, p.s1 + .6, 13.3, 12.0, (p.s1 - p.s0) / 2, (p.s0 + p.s1) / 2
    if not m.full:
        f.block(m, PINK, s0, s1, 11.0, top, -.95, .02)
    else:
        curve = [(p.s1, 11.1), *arc(c, spring, half, .85), (p.s0, 11.1)]
        f.shape(m, PINK, [(s0, 11.1), (s0, top), (s1, top), (s1, 11.1), *curve], 0)
        d = f.f.d
        for (a, y0), (b, y1) in zip(curve, curve[1:]):
            m.face(SOFFIT, [f.p(a, y0), f.p(b, y1), f.p(b, y1, -NICHE - .03), f.p(a, y0, -NICHE - .03)],
                   (d[0] * (c - a - b + c), -1 if y0 > spring else 0, d[1] * (c - a - b + c)))
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(PINK, [f.p(s, 11.1, -NICHE - .03), f.p(s, 11.1), f.p(s, top), f.p(s, top, -NICHE - .03)],
                   (d[0] * sign, 0, d[1] * sign))
        f.block(m, PINK, s0, s1, 11.4, top, -NICHE - .5, -NICHE - .02)
        for s, e, inner in ((s0 - .02, p.s0 + .46, p.s0 - .02), (p.s1 - .46, s1 + .02, p.s1 + .02)):  # over the returns
            f.block(m, ZINC, s, e, 11.5, EAVE + .045, 0, .49)
            f.block(m, ZINC, *((inner, e) if s < s0 else (s, inner)), 11.5, EAVE + .045, -NICHE, 0)
    f.block(m, ZINC, s0 - .05, s1 + .05, top - .01, top + .06, -NICHE - .55, .06)


def corner_attic(m, line, y):
    """The low straight attic round the corner block."""
    course(m, PINK, line, y, [(-.02, 11.4), (-.02, 12.7), (-.5, 12.7), (-.5, 11.4)])
    course(m, ZINC, line, y, [(-.52, 12.69), (.04, 12.69), (.04, 12.75), (-.56, 12.76)])


def chimneys(m, f, rows):
    """Long plastered chimneys that stand across the house, with a stepped, sooty head."""
    for s, half, near, far, top in rows:
        f.block(m, STONE, s - half, s + half, 11.8, top - .34, far, near)
        f.block(m, SOOT, s - half + .02, s + half - .02, top - .34, top - .14, far + .02, near - .02)
        f.block(m, STONE, s - half - .06, s + half + .06, top - .14, top, far - .06, near + .06)


def pipe(m, f, s, o=0.0):
    """A downpipe: from the gutter back to the wall, dark above, new zinc below."""
    if not m.full:
        return
    f.tube(m, PIPE, [(s, 11.53, o + .5), (s, 11.3, o + .48), (s, 10.9, o + .14), (s, 5.6, o + .14)], .13)
    f.tube(m, ZINC, [(s, 5.62, o + .14), (s, 5.35, o + .27), (s, 5.0, o + .27), (s, 4.7, o + .14)], .13)
    f.tube(m, ZINC, [(s, 4.72, o + .15), (s, 3.6, o + .15), (s, 3.4, o + .24), (s, 1.2, o + .24)], .13)


def aerials(m, f):
    """The aerial mast over the middle and the rods with a wire along the eave."""
    if not m.full:
        return
    grey, y, o = 'metal_painted__6f7375', EAVE + .2, -.4
    m.beam(grey, f.p(24.9, 11.8, -2.2), f.p(24.9, 17.6, -2.2), .05)
    for h, long in ((14.6, .9), (15.6, .9)):
        m.beam(grey, f.p(24.9, h, -2.2), f.p(24.9 - long * 1.6, h + .02, -2.2), .035)
        for k in range(5):
            m.beam(grey, f.p(24.7 - k * .3, h, -2.45), f.p(24.7 - k * .3, h, -1.95), .02)
    rods = [q for q in range(1, 37, 3) if not 19.8 < q < 24.5]
    for q in rods:
        m.beam(grey, f.p(q, y - .15, o), f.p(q, y + .4, o), .025)
    for a, b in zip(rods, rods[1:]):
        if b - a == 3:
            m.beam(grey, f.p(a, y + .4, o), f.p(b, y + .4, o), .014)
