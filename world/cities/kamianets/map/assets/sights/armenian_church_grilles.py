"""The forged grilles of the arcade after photographs 01, 08, 15 and 22: arches one in another, lattice and scrolls between."""
import math

from sight_kit import Frame

IRON = 'metal_painted__26221f'


def wire(m, f, pts, o, w=.03):
    """A flat bar along points (s, y) of a wall, two centimetres thick."""
    for p, q in zip(pts, pts[1:]):
        length = math.dist(p, q)
        if length < 1e-4:
            continue
        n = (-(q[1] - p[1]) / length * w / 2, (q[0] - p[0]) / length * w / 2)
        quad = [(p[0] - n[0], p[1] - n[1]), (q[0] - n[0], q[1] - n[1]), (q[0] + n[0], q[1] + n[1]), (p[0] + n[0], p[1] + n[1])]
        for sign in (-1, 1):
            m.face(IRON, [f.p(s, y, o + sign * .01) for s, y in quad], tuple(sign * k for k in f.out))


def track(c, r, low, spring):
    """A line up one side, over the arch and down the other: length and a function of the way along it."""
    rise = spring - low
    total = 2 * rise + math.pi * r

    def at(t, out=0.0):
        if t < rise:
            return c - r - out, low + t
        if t > total - rise:
            return c + r + out, low + total - t
        a = math.pi - (t - rise) / r
        return c + (r + out) * math.cos(a), spring + (r + out) * math.sin(a)
    return total, at


def arches(m, f, c, radii, low, spring, o):
    for r in radii:
        rise = [low + (spring - low) * k for k in (0, 1)]
        curve = [(c + r * math.cos(math.pi * (1 - k / 14)), spring + r * math.sin(math.pi * k / 14)) for k in range(15)]
        line = ([(c - r, rise[0])] if rise[0] < rise[1] else []) + curve + ([(c + r, rise[0])] if rise[0] < rise[1] else [])
        wire(m, f, line, o, .035)


def lattice(m, f, c, r, wide, low, spring, o, step=.3):
    """Crosses between two arches."""
    total, at = track(c, r, low, spring)
    n = round(total / step)
    for k in range(0, n, 2):
        t0, t1 = total * k / n, total * (k + 1) / n
        for a, b in ((-wide / 2, wide / 2), (wide / 2, -wide / 2)):
            wire(m, f, [at(t0, a), at(t1, b)], o, .018)


def curl(x0, y0, size, turn, way):
    """A spiral of one turn that begins at (x0, y0) and runs along `turn`."""
    out, x, y, a = [(x0, y0)], x0, y0, turn
    for k in range(7):
        step = size * (.42 - .045 * k)
        x, y = x + math.cos(a) * step, y + math.sin(a) * step
        out.append((x, y))
        a += way * (.45 + .14 * k)
    return out


def scrolls(m, f, c, r, wide, low, spring, o, step):
    """Hearts of two spirals, one after another between two arches."""
    total, at = track(c, r, low, spring)
    n = round(total / step)
    for k in range(n):
        t = total * k / n
        for way in (-1, 1):
            pts = curl(0, 0, wide * .95, math.pi / 2 - way * .95, way)
            wire(m, f, [at(min(total, max(0, t + y * step / wide / 1.1)), x) for x, y in pts], o, .022)


def lyre(m, f, c, low, high, wide, o):
    """The middle field: mirrored vines round a stem."""
    h = high - low
    wire(m, f, [(c, low), (c, high)], o, .028)
    for d in (-1, 1):
        for y, size, turn in (
                (.05, .5, .5), (.05, .34, 1.1), (.3, .62, .75), (.36, .4, 1.25), (.6, .56, .7), (.68, .34, 1.2), (.86, .3, .6),
                (.17, .42, -.3), (.46, .5, -.2), (.74, .42, -.4), (.52, .3, 1.35)):
            a = turn if d > 0 else math.pi - turn
            wire(m, f, curl(c, low + h * y, wide * size * 1.25, a, d), o, .025)


def grille(m, f, c, r, low, spring, o):
    arches(m, f, c, (r, r - .1, r - .36, r - .66, r - .75), low, spring, o)
    lattice(m, f, c, r - .05, .1, low, spring, o)
    lattice(m, f, c, r - .705, .09, low, spring, o)
    scrolls(m, f, c, r - .23, .24, low + .1, spring, o, .27)
    scrolls(m, f, c, r - .51, .28, low + .1, spring, o, .34)
    lyre(m, f, c, low + .05, spring + (r - .78), (r - .78) * 1.6, o)
    for y in (low, low + .1):
        wire(m, f, [(c - r, y), (c + r, y)], o, .035)


def gate(m, f, c, r, low, spring, o):
    """An arched border from the threshold to the crown and a round-topped wicket in it, photographs 01, 06 and 22. The wicket
    is folded back into the yard, the way through is 1.1 m wide."""
    inner = .56
    arches(m, f, c, (r, r - .1, r - .34, r - .52, inner), low, spring, o)
    lattice(m, f, c, r - .05, .1, low, spring, o)
    scrolls(m, f, c, r - .22, .22, low + .1, spring, o, .26)
    scrolls(m, f, c, r - .43, .17, low + .1, spring, o, .22)
    lattice(m, f, c, (r - .52 + inner) / 2, r - .52 - inner, low, spring, o, .22)
    wire(m, f, [(c, spring + inner), (c, spring + r)], o, .06)
    for d in (-1, 1):
        for y in (low, low + .1):
            wire(m, f, [(c + d * inner, y), (c + d * r, y)], o, .035)
        m.solid(f.at(c + d * (inner + .06), o), f.at(c + d * r, o), .05, low - .1, spring + .5)
    a = math.radians(40)
    hinge = f.at(c + inner, o - .03)
    tip = f.at(c + inner + 2 * (inner - .02) * math.cos(a), o - .03 - 2 * (inner - .02) * math.sin(a))
    wicket(m, Frame(hinge, tip), inner - .02, low + .02, spring)
    m.solid(hinge, tip, .04, low - .1, spring + .5)


def wicket(m, f, r, low, spring):
    """The leaf: a lattice round its edge, a stem with vines under the arch, a panel of crosses at the foot."""
    arches(m, f, 0, (r, r - .1), low, spring, 0)
    lattice(m, f, 0, r - .05, .1, low, spring, 0)
    lyre(m, f, 0, low + .75, spring + r - .12, 2 * r - .3, 0)
    for y in (low, low + .1, low + .62, low + .7):
        wire(m, f, [(-r, y), (r, y)], 0, .035)
    for k in range(4):
        s0, s1 = (-r + .1 + (2 * r - .2) * q / 4 for q in (k, k + 1))
        for y0, y1 in ((low + .1, low + .62), (low + .62, low + .1)):
            wire(m, f, [(s0, y0), (s1, y1)], 0, .018)
