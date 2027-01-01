"""Parts of the yellow and grey fronts on the west side of the Polskyi Rynok (market_fourteen.py, market_sixteen.py)."""
import math

from pink_parts import Arch, band, mould, wall
from town_kit import GLASS, WHITE, Frame

YELLOW, OCHRE, JOINT = 'plaster_worn__e0c99d', 'plaster_worn__dbb87f', 'plaster_worn__a98748'
PINK, LEDGE, WOOD = 'plaster_worn__d9a585', 'stone_plinth__8f8b82', 'wood_planks__5a2f26'


class Round(Arch):
    """A broad opening whose head needs more steps to look round."""

    def top(self, grow=0.0, steps=6):
        return super().top(grow, 12 if steps >= 6 else 4)


def part(f, s0, s1, o=0.0):
    """A stretch of a front as a frame of its own, `o` metres before the wall."""
    return Frame(f.at(s0, o), f.at(s1, o))


def pane(s, y, w, h, arch=0.0):
    return Arch(s, y, w, h, arch, GLASS, .2)


def half_at(h, y, grow):
    """Half the width of an opening, widened by `grow`, at the height `y`."""
    spring = h.y + h.h - h.arch
    if y <= spring:
        return h.w / 2 + grow
    k = (y - spring) / (h.arch + grow)
    return (h.w / 2 + grow) * math.sqrt(1 - k * k) if k < 1 else 0.0


def rustic(m, f, mat, y0, y1, holes, step=.5, out=.035):
    """Broad courses between joints that follow the round heads. `holes`: [(opening, width of its surround)]."""
    n, h = round((y1 - y0) / step), f.length / 2
    step = (y1 - y0) / n
    for k in range(n) if m.full else ():
        low, high = y0 + step * k + .02, y0 + step * (k + 1) - .02
        rows = [low, low + step * .3, low + step * .6, high]
        cut = sorted((x for x in holes if x[0].y < high and x[0].y + x[0].h + x[1] > low), key=lambda x: x[0].s)
        left = [(-h, low), (-h, high)]
        for x, grow in cut + [(None, 0)]:
            tall = x and high > x.y + x.h - x.arch
            line = [(x.s - half_at(x, y, grow), y) for y in (rows if tall else (low, high))] if x else [(h, low), (h, high)]
            if line[0][0] - left[0][0] > .05:
                f.shape(m, mat, line + left[::-1], out, out)
            if x and low + .05 < x.y:
                f.block(m, mat, x.s - x.w / 2 - grow, x.s + x.w / 2 + grow, low, x.y, -.02, out)
            left = [(2 * x.s - s, y) for s, y in line] if x else None


def split(holes, y):
    """Openings that cross the height `y`, cut into a lower and an upper row."""
    under = [Arch(h.s, h.y, h.w, y - h.y, 0, h.back, h.deep) for h in holes if h.y < y]
    return under, [h if h.y >= y else type(h)(h.s, y, h.w, h.y + h.h - y, h.arch, h.back, h.deep) for h in holes]


def clear_seam(m, f, holes, y):
    """Take out the two level faces that `split` leaves across an opening at the height `y`."""
    def inside(tri):
        for (px, py, pz), _, _ in tri:
            u, v = px - f.c[0], pz - f.c[1]
            s, o = u * f.d[0] + v * f.d[1], u * f.n[0] + v * f.n[1]
            if abs(py - y) > .001 or o > .001 or not any(abs(s - h.s) < h.w / 2 + .001 and o > -h.deep - .001 for h in holes):
                return False
        return True
    for tris in m.groups.values() if m.full else ():
        tris[:] = [t for t in tris if not inside(t)]


def key(m, f, s, y, high=.36, half=.11, out=.09, mat=WHITE):
    f.shape(m, mat, [(s - half * .75, y), (s + half * .75, y), (s + half, y + high), (s - half, y + high)], out,
            .1 if m.full else 0)


def ledge(m, f, l, r, y, out=.13):
    f.block(m, LEDGE, l, r, y - .1, y - .01, -.04, out)


def ground_floor(m, f, foot, floor, belt, holes, wide, edge=None):
    """Pink foot, ochre courses, a keystone over every opening, the string course."""
    h, base = f.length / 2, floor + .1
    under, over = split(holes, base)
    m.panel(PINK, f.a, f.b, foot, base, under, edge=edge)
    back = JOINT if m.full else OCHRE
    if edge:
        m.panel(back, f.a, f.b, base, belt, over, edge=edge)
    else:
        wall(m, f, back, -h, h, base, belt, over, WOOD)
    clear_seam(m, f, [h for h in holes if h.y < base], base)
    rustic(m, f, OCHRE, base, belt - .14, list(zip(holes, wide)))
    for x, w in zip(holes, wide):
        if x.back == GLASS:
            key(m, f, x.s, x.y + x.h + .02, .34, .13, .07, OCHRE)
    mould(m, f, -h, h, belt, [(-.15, -.03, .08), (-.04, .07, .15)])


def carved(m, f, x, wide=.34):
    """The broad ornamented frame of an arch."""
    band(m, f, x, 0, wide, x.y, .1)
    if m.full:
        band(m, f, x, wide - .07, wide, x.y, .14)
        spring, r = x.y + x.h - x.arch, x.w / 2 + wide * .45
        low = [(x.s + u * r, x.y + .25 + .26 * k) for u in (-1, 1) for k in range(int((spring - x.y - .2) / .26))]
        arc = [(x.s + r * math.cos(a), spring + r * math.sin(a)) for a in (math.pi * k / 15 for k in range(16))]
        for s, y in low + arc:
            f.block(m, WHITE, s - .07, s + .07, y - .07, y + .07, .08, .135)


def crown(m, f, eave, turn=(0, 0)):
    """Architrave, dentils and the deep cornice under the edge of the roof."""
    h = f.length / 2
    mould(m, f, -h, h, eave, [(-1.0, -.9, .08), (-.9, -.8, .13)], turn)
    mould(m, f, -h, h, eave, [(-.52, -.42, .1), (-.42, -.33, .27), (-.34, -.2, .39)], turn)
    n = round(f.length / .4)
    for k in range(n) if m.full else ():
        s = -h + f.length * (k + .5) / n
        f.block(m, WHITE, s - .09, s + .09, eave - .53, eave - .41, .08, .2)


def pilaster(m, f, s, half, low, eave, base=.75):
    f.block(m, WHITE, s - half, s + half, low + .06, eave - .98, -.03, .1)
    f.block(m, WHITE, s - half - .05, s + half + .05, low + .06, low + base, -.03, .14)
    if m.full:
        for y0, y1, o in ((1.42, 1.34, .14), (1.24, 1.1, .16), (1.1, .98, .22)):
            f.block(m, WHITE, s - half - o + .1, s + half + o - .1, eave - y0, eave - y1, -.03, o)


def lintel(m, f, l, r, y):
    """A thin shelf over a window on small square blocks."""
    f.block(m, WHITE, l, r, y, y + .1, -.03, .13)
    n = max(1, round((r - l) / 1.1))
    for k in range(n + 1) if m.full else ():
        s = l + .12 + (r - l - .24) * k / n
        f.block(m, WHITE, s - .08, s + .08, y - .14, y + .01, -.03, .09)
