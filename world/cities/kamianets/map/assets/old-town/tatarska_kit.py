"""Shared by the houses of Tatarska and Hospitalna: finding a wall of the outline, long stones, hoods, gates."""
import math

from old_roofs import edges
from pink_parts import wall
from piatnytska_kit import gouge
from town_kit import IRON, WHITE, Frame


def side(m, ring, middle, eave):
    """The wall whose middle is nearest to a point of the map, stripped of all the generator drew on it."""
    a, b = min(edges(ring), key=lambda e: math.dist(((e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2), middle))[:2]
    f = Frame(a, b)
    gouge(m, f, eave)
    return f


def part(f, s0, s1, o0, o1):
    """A rectangle of the plan between two marks of a wall, as an outline for a roof."""
    return [f.at(s0, o1), f.at(s1, o1), f.at(s1, o0), f.at(s0, o0)]


def stones(m, f, s0, s1, y0, y1, mat=WHITE, step=.36, out=.06):
    """A corner strip of long flat stones with open joints."""
    f.block(m, mat, s0, s1, y0, y1, -.03, out)
    n = round((y1 - y0) / step)
    for k in range(n) if m.full else ():
        y = y0 + (y1 - y0) * k / n
        f.block(m, mat, s0 + .02, s1 - .02, y + .025, y + (y1 - y0) / n - .025, 0, out + .035)


def hood(m, f, s, y, half, mat=WHITE, drop=.3, out=.14):
    """A small cornice on two hanging ears; with its top at y."""
    f.block(m, mat, s - half, s + half, y - .14, y, -.03, out + .06)
    if m.full:
        f.block(m, mat, s - half + .05, s + half - .05, y - .24, y - .13, -.03, out - .04)
        for u in (-1, 1):
            c = s + u * (half - .14)
            f.block(m, mat, c - .07, c + .07, y - .24 - drop, y - .22, -.03, .05)


def leaf_gate(m, f, s0, s1, tall, mat, grade, o=-.2, frame=IRON, scrolls=True):
    """Two sheet-metal leaves between posts, with a row of iron rings on top."""
    ground = min(grade(*f.at(s, o)) for s in (s0, s1))
    top = max(grade(*f.at(s, o)) for s in (s0, s1)) + tall
    f.block(m, mat, s0, s1, ground - .2, top, o - .03, o + .03)
    mid = (s0 + s1) / 2
    for s in (s0, mid, s1):
        f.block(m, frame, s - .06, s + .06, ground - .3, top + (.3 if s != mid else 0), o - .07, o + .07)
    m.solid(f.at(s0, o), f.at(s1, o), .1, ground - .3, top)
    if not m.full:
        return
    n = round((s1 - s0) / .16)
    for k in range(1, n):
        s = s0 + (s1 - s0) * k / n
        f.block(m, mat, s - .015, s + .015, ground, top - .03, o - .03, o + .06)
    for k in range(round((s1 - s0) / .5)) if scrolls else ():
        c, r = s0 + .25 + .5 * k, .2
        turn = [(c + r * math.cos(t * math.pi / 6), top + r * math.sin(t * math.pi / 6)) for t in range(7)]
        for (a, y), (b, z) in zip(turn, turn[1:]):
            m.beam(frame, f.p(a, y, o), f.p(b, z, o), .025)


def fence(m, f, s0, s1, tall, mat, grade, o=-.25, half=.22, step=2.5):
    """A rough wall that follows the ground in short steps."""
    n = max(1, round((s1 - s0) / step))
    for k in range(n):
        a, b = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n
        g = [grade(*f.at(s, o)) for s in (a, b)]
        f.block(m, mat, a, b, min(g) - .5, max(g) + tall, o - half, o + half)
    m.solid(f.at(s0, o), f.at(s1, o), half, grade(*f.at(s0, o)) - 1, grade(*f.at(s0, o)) + tall)


def plain(m, f, mat, y0, y1, holes=(), wood='wood_planks__e6e4de'):
    """A whole storey of one colour."""
    wall(m, f, mat, -f.length / 2, f.length / 2, y0, y1, holes, wood)
