"""Parts of a street front drawn bay by bay: rows of windows, mitred mouldings, downpipes, stains, balconies.

Bays are metres from the middle of a wall seen from outside, minus to the left.
"""
import math

from town_kit import DOWN, GLASS, PALE, UP, WHITE, Frame, Hole

ZINC, TIN = 'metal_painted__7c7f80', 'metal_painted__8d9090'
WALNUT, UMBER = 'wood_planks__60372b', 'wood_planks__4b4038'
PANES = (GLASS, 'glass__2f3a41', GLASS, 'glass__3d484e')


def beside(f, span, bays, w, y, h, deep=.2):
    """Openings of the bays inside a span, counted from its own middle."""
    middle = (span[0] + span[1]) / 2
    return [Hole(s - middle, y, w, h, back=PANES[int(abs(s) * 7 + y) % 4], deep=deep)
            for s in bays if span[0] < s < span[1]]


def sash(m, f, s, y, w, h, deep, mat, rows=()):
    """Timber frame with a transom; the post stands below it, `rows` are extra glazing bars."""
    if not m.full:
        return
    left, right, top, cross = s - w / 2, s + w / 2, y + h, y + h * .68
    bars = [(left, left + .08, y, top), (right - .08, right, y, top), (left, right, y, y + .08), (left, right, top - .08, top),
            (left, right, cross - .04, cross + .05), (s - .045, s + .045, y, cross)]
    for a, b, low, high in bars:
        f.block(m, mat, a, b, low, high, -deep, -deep + .08)
    for k in rows:
        f.block(m, mat, left, right, y + h * k - .02, y + h * k + .02, -deep, -deep + .05)


def storey(m, f, mat, span, y0, y1, windows, edge=None, frame=UMBER, rows=(), extra=()):
    """A strip of wall with one row of windows: (bays, width, sill, height, depth)."""
    bays, w, y, h, deep = windows
    holes = beside(f, span, bays, w, y, h, deep)
    middle = (span[0] + span[1]) / 2
    more = [Hole(s - middle, *rest, back=back, deep=deep) for s, *rest, back in extra if span[0] < s < span[1]]
    m.panel(mat, f.at(span[0]), f.at(span[1]), y0, y1, holes + more, edge=edge)
    for s in bays:
        if span[0] < s < span[1]:
            sash(m, f, s, y, w, h, deep, frame, rows)
            f.block(m, TIN, s - w / 2 - .06, s + w / 2 + .06, y - .05, y - .015, -.05, .07)


def shifted(line, o):
    """A chain of wall corners moved outwards with mitred turns; a closed one ends where it begins."""
    sides = [Frame(a, b) for a, b in zip(line, line[1:])]
    out, closed = [], line[0] == line[-1]
    for i, p in enumerate(line):
        n = [side.n for side in sides[max(i - 1, 0):i + 1]]
        if closed and i in (0, len(sides)):
            n = [sides[-1].n, sides[0].n]
        k = o / (1 + n[0][0] * n[1][0] + n[0][1] * n[1][1]) if len(n) == 2 else o
        out.append((p[0] + sum(v[0] for v in n) * k, p[1] + sum(v[1] for v in n) * k))
    return out


def course(m, mat, line, *steps):
    """Mouldings (bottom, top, projection), listed upwards, that run round the corners of `line`; a ledge
    is drawn only where one course stands out over its neighbour."""
    over = [(high, o) for _, high, o in steps]
    under = [(low, o) for low, _, o in steps]
    for i, (low, high, o) in enumerate(steps):
        edge = shifted(line, o)
        ledges = [(low, DOWN, over[i - 1][1] if i and over[i - 1][0] == low else 0),
                  (high, UP, under[i + 1][1] if i + 1 < len(steps) and under[i + 1][0] == high else 0)]
        for y, out, inner in ledges:
            if inner < o:
                back = shifted(line, inner)
                for a, b, p, q in zip(back, back[1:], edge, edge[1:]):
                    m.face(mat, [(a[0], y, a[1]), (b[0], y, b[1]), (q[0], y, q[1]), (p[0], y, p[1])], out)
        for p, q in zip(edge, edge[1:]):
            m.panel(mat, p, q, low, high)
        if line[0] != line[-1]:
            m.panel(mat, line[0], edge[0], low, high)
            m.panel(mat, edge[-1], line[-1], low, high)


def downpipe(m, f, s, low, eave, mat=ZINC):
    """Funnel under the gutter, a knee to the wall, clamps and a shoe over the pavement."""
    if not m.full:
        return
    m.beam(mat, f.p(s, eave - .3, .48), f.p(s, eave - .95, .16), .1)
    m.beam(mat, f.p(s, eave - .9, .16), f.p(s, low + .3, .16), .1)
    m.beam(mat, f.p(s, low + .34, .16), f.p(s, low + .14, .34), .1)
    f.block(m, mat, s - .13, s + .13, eave - .38, eave - .2, .38, .6)
    for k in range(int((eave - low - 1.5) / 1.9) + 1):
        f.block(m, mat, s - .075, s + .075, low + .7 + 1.9 * k, low + .76 + 1.9 * k, 0, .23)


def patch(m, f, mat, s, y, half, rise, o=.02):
    """Aged plaster: an uneven flat stain a little proud of the wall."""
    wave = lambda k: .84 + .11 * math.sin(k + s * 3.7 + y) + .05 * math.sin(3 * k + s)
    round_off = lambda v: math.copysign(abs(v) ** .7, v)
    f.shape(m, mat, [(s + half * wave(k) * round_off(math.cos(k * math.pi / 8)),
                      y + rise * wave(k) * round_off(math.sin(k * math.pi / 8))) for k in range(16)], o)


def hooded(m, f, s, y, w, h):
    """White surround with ears, a hood on two consoles and a deep sill."""
    a, b, top = s - w / 2, s + w / 2, y + h
    for l, r, low, high, o in ((a - .2, a, y, top, .07), (b, b + .2, y, top, .07), (a - .2, b + .2, top, top + .2, .075),
                               (a - .32, b + .32, top + .2, top + .33, .17), (a - .3, b + .3, y - .16, y - .04, .15)):
        f.block(m, WHITE, l, r, low, high, -.03, o)
    f.block(m, TIN, a - .36, b + .36, top + .33, top + .36, -.02, .21)
    for u in (a - .29, b + .29) if m.full else ():
        f.block(m, WHITE, u - .08, u + .08, top - .12, top + .2, -.03, .14)
        f.block(m, WHITE, u - .06, u + .06, top - .3, top - .12, -.03, .1)


def steps(m, f, s, half, floor, foot, ground):
    """Treads down to the pavement."""
    for k in range(max(1, round((floor - ground) / .16))):
        f.block(m, PALE, s - half, s + half, foot, floor - .02 - .16 * k, .07 + .3 * k, .37 + .3 * k)


def flat_balcony(m, f, s, y, glazed, eave):
    """Soviet balcony: a plank parapet, or a white one under a glazed veranda."""
    a, b, deep = s - 1.32, s + 1.32, 1.05
    f.block(m, 'stone_plinth__8d857c', a, b, y - .14, y, -.03, deep)
    if glazed:
        f.block(m, WHITE, a + .02, b - .02, y, y + 1, 0, deep - .03)
        f.block(m, 'glass__4c5a63', a + .06, b - .06, y + 1, eave - .72, 0, deep - .09)
        f.block(m, WHITE, a, b, eave - .72, eave - .64, 0, deep)
        for k in range(6) if m.full else ():
            u = a + .06 + (b - a - .12) * k / 5
            f.block(m, WHITE, u - .04, u + .04, y + 1, eave - .72, deep - .12, deep - .05)
        return
    m.panel(WALNUT, f.at(a, deep), f.at(b, deep), y + .1, y + .95)
    m.panel(WALNUT, f.at(b, deep - .05), f.at(a, deep - .05), y + .1, y + .95)
    for u, v in ((a, a + .05), (b - .05, b)):
        f.block(m, WALNUT, u, v, y, y + .95, 0, deep - .05)
    f.block(m, UMBER, a - .02, b + .02, y + .95, y + 1.01, deep - .1, deep + .04)
    for k in range(18) if m.full else ():
        u = a + .07 + (b - a - .14) * k / 17
        f.block(m, 'wood_planks__4d2d23', u - .045, u + .045, y + .06, y + .93, deep + .005, deep + .03)
