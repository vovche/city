"""What the two old schools share: mouldings swept round a whole outline, windows with bars, pipes, spans."""
import math

from sight_kit import UP, Frame, Hole

GLASS, PIPE = 'glass__3a444c', 'metal_painted__8d9092'


def offset(ring, o):
    """An outward turned ring pushed out by `o`, corners mitred."""
    out = []
    for i, p in enumerate(ring):
        u, v = Frame(ring[i - 1], p).n, Frame(p, ring[(i + 1) % len(ring)]).n
        k = o / max(.2, 1 + u[0] * v[0] + u[1] * v[1])
        out.append((p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k))
    return out


def band(m, mat, ring, profile, gaps=()):
    """A moulding round the ring; `profile`: [(metres out, height), ...] from its foot to its top. The sides numbered in
    `gaps` stay free, the ends beside them are closed (the profile starts and ends on the wall then)."""
    loops = [offset(ring, o) for o, _ in profile]
    for (o0, y0), (o1, y1), low, high in zip(profile, profile[1:], loops, loops[1:]):
        for i in range(len(ring)):
            if i in gaps:
                continue
            j = (i + 1) % len(ring)
            n = Frame(ring[i], ring[j]).n
            m.face(mat, [(low[i][0], y0, low[i][1]), (low[j][0], y0, low[j][1]), (high[j][0], y1, high[j][1]),
                         (high[i][0], y1, high[i][1])], (n[0] * (y1 - y0), o0 - o1, n[1] * (y1 - y0)))
    for i in gaps:
        f = Frame(ring[i], ring[(i + 1) % len(ring)])
        for k in (-1, 1):
            m.face(mat, [f.p(k * f.length / 2, y, o) for o, y in profile], (-k * f.d[0], 0, -k * f.d[1]))


def quad(m, f, mat, s0, s1, y0, y1, o):
    """A flat strip on a wall."""
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.out)


def arc(s, y, r, steps):
    """A half circle in a wall, from its right end over the top to the left one."""
    return [(s + r * math.cos(math.pi * k / steps), y + r * math.sin(math.pi * k / steps)) for k in range(steps + 1)]


def archivolt(m, f, mat, s, y, r0, r1, o):
    """A round band over an arched opening."""
    steps = 8 if m.full else 3
    inner, outer = arc(s, y, r0, steps), arc(s, y, r1, steps)
    for k in range(steps):
        m.face(mat, [f.p(*q, o) for q in (inner[k], outer[k], outer[k + 1], inner[k + 1])], f.out)
        for (a, b), sign in (((outer[k], outer[k + 1]), 1), ((inner[k], inner[k + 1]), -1)) if m.full else ():
            c, d = (a[0] + b[0]) / 2 - s, (a[1] + b[1]) / 2 - y
            m.face(mat, [f.p(*a, o), f.p(*b, o), f.p(*b, 0), f.p(*a, 0)], (f.d[0] * c * sign, d * sign, f.d[1] * c * sign))


def pane(m, f, s, y, w, h, arch=0.0, deep=.2, bars='plaster_worn__e8e6e0', transom=.62):
    """A glazed opening; its bars are drawn at once, the hole goes to the wall."""
    o, top = -deep + .05, y + h - arch
    if m.full:
        quad(m, f, bars, s - .035, s + .035, y, y + h - .02, o)
        quad(m, f, bars, s - w / 2, s + w / 2, y + h * transom - .04, y + h * transom + .04, o + .005)
        quad(m, f, bars, s - w / 2, s + w / 2, y, y + .07, o + .005)
        for k in (-1, 1):
            quad(m, f, bars, s + k * (w / 2 - .035) - .035, s + k * (w / 2 - .035) + .035, y, top, o + .01)
    return Hole(s, y, w, h, arch, back=GLASS, deep=deep)


def spans(low, high, taken):
    """What is left of a wall between `low` and `high` beside the [(from, to), ...] taken."""
    out, at = [], low
    for a, b in sorted(taken):
        if a - at > .08:
            out.append((at, a))
        at = max(at, b)
    return out + ([(at, high)] if high - at > .08 else [])


def pipe(m, f, s, low, high):
    """A rainwater pipe that bends round the cornice up to the gutter."""
    tube(m, PIPE, [f.p(s, low, .14), f.p(s, high - 1.45, .14), f.p(s, high - .62, .67), f.p(s, high - .02, .67)])


def tube(m, mat, points):
    for a, b in zip(points, points[1:]) if m.full else ():
        m.beam(mat, a, b, .13)


def slopes(m, mat, roof, y):
    """The faces of an old_roofs.Roof whose walls end at the height y."""
    for _, face in roof.faces():
        m.face(mat, [(x, y + h, z) for x, h, z in face], UP)


def guard(m, ring, y0, y1):
    """Nobody walks through the outer walls."""
    inner = offset(ring, -.3)
    for a, b in zip(inner, inner[1:] + inner[:1]):
        m.solid(a, b, .3, y0, y1)
