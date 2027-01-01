"""The balconies of Danyla Halytskoho street 2: open iron ones and closed-in ones, all on rough concrete slabs."""
import math

from halytskoho_2_parts import IRON
from sight_kit import shade

CONCRETE, GLASS = 'stone_plinth__8b867c', 'glass__39434a'
OUT, THICK, RAIL = .92, .15, 1.02


def slab(m, f, s0, s1, floor, o):
    """The slab with a broken edge on two steel beams."""
    f.block(m, CONCRETE, s0, s1, floor - THICK, floor, o - .02, o + OUT)
    if not m.full:
        return
    for k in range(11):
        a, b = (s0 - .02 + (s1 - s0 + .04) * q / 11 for q in (k, k + 1))
        rough = .02 + .03 * abs(math.sin(k * 3.7 + s0))
        f.block(m, shade(CONCRETE, 1.08), a, b, floor - THICK - .02 + rough, floor - .03 - rough / 2, o + OUT - .03,
                o + OUT + rough)
    for s in (s0 + .35, s1 - .35):
        f.block(m, 'metal_painted__5b3a30', s - .05, s + .05, floor - THICK - .14, floor - THICK + .01, o - .02,
                o + OUT - .12)


def edges(f, s0, s1, o):
    """The three free sides as (point at t from 0 to 1, length, outward direction)."""
    d, n = f.f.d, f.f.n
    return ((lambda t, y, q=0: f.p(s0 + (s1 - s0) * t, y, o + OUT - .06 + q), s1 - s0, (n[0], 0, n[1])),
            (lambda t, y, q=0: f.p(s0 + .06 - q, y, o + OUT * t - .06 * t), OUT - .06, (-d[0], 0, -d[1])),
            (lambda t, y, q=0: f.p(s1 - .06 + q, y, o + OUT * t - .06 * t), OUT - .06, (d[0], 0, d[1])))


def sheet(m, mat, at, out, y0, y1, q=0.0, t0=0.0, t1=1.0):
    """A thin infill seen from both sides."""
    for sign in (1, -1):
        m.face(mat, [at(t0, y0, q), at(t1, y0, q), at(t1, y1, q), at(t0, y1, q)], tuple(sign * k for k in out))


def iron(m, f, s0, s1, floor, paint, infill, o=0.0, poles=False):
    """A railing of upright bars between three rails, sheets behind the bars; `poles`: two posts for washing lines."""
    slab(m, f, s0, s1, floor, o)
    for at, long, out in edges(f, s0, s1, o):
        for y in (.1, .8) if m.full else ():
            m.beam(paint, at(0, floor + y), at(1, floor + y), .035)
        m.beam(IRON, at(0, floor + RAIL), at(1, floor + RAIL), .05)
        sheet(m, infill, at, out, floor + .06, floor + .86, -.05)
        count = max(2, round(long / .155)) if m.full else 0
        for k in range(count + 1) if count else ():
            m.beam(paint, at(k / count, floor), at(k / count, floor + RAIL), .02)
    m.solid(f.at(s0, o + OUT - .08), f.at(s1, o + OUT - .08), .08, f.y + floor, f.y + floor + RAIL)
    for s, turn in ((s0 + .12, .3), (s1 - .12, -.3)) if poles and m.full else ():
        top = floor + 1.95
        m.beam(IRON, f.p(s, floor, o + OUT - .1), f.p(s, top, o + OUT - .1), .035)
        m.beam(IRON, f.p(s - .3, top, o + OUT - .1 - turn), f.p(s + .3, top, o + OUT - .1 + turn), .035)


def boards_round(m, f, s0, s1, y0, y1, mat, o):
    """Narrow upright boards on the three sides of a parapet, flush, with closed corners."""
    near, far, wide = o + OUT + .06, o + OUT + .085, .115
    f.block(m, shade(mat, .82), s0 - .01, s1 + .01, y0 + .01, y1 - .01, o - .02, near)
    tone = lambda k: shade(mat, .96 if k % 2 else 1.04)
    count = round((s1 - s0 + .07) / wide)
    for k in range(count):
        a, b = (s0 - .035 + (s1 - s0 + .07) * q / count for q in (k, k + 1))
        f.block(m, tone(k), a, b - (.008 if k < count - 1 else 0), y0, y1, near - .01, far)
    count = round((near - .01 - o) / wide)
    for k in range(count):
        a, b = (o + (near - .01 - o) * q / count for q in (k, k + 1))
        for u, v in ((s0 - .035, s0), (s1, s1 + .035)):
            f.block(m, tone(k), u, v, y0, y1, a, b - .008)


def glazed(m, f, s0, s1, floor, cladding, frame, o=0.0, battens=False):
    """A closed-in balcony: a boarded parapet, glass in frames with a crossbar over it, a flat sheet-metal roof."""
    slab(m, f, s0, s1, floor, o)
    sill, bar, top = floor + 1.02, floor + 2.0, floor + 2.5
    if battens or not m.full:
        f.block(m, cladding, s0 + .05, s1 - .05, floor - .01, sill, o - .02, o + OUT - .05)
    else:
        boards_round(m, f, s0, s1, floor - THICK - .02, sill, cladding, o)
    f.block(m, GLASS, s0 + .1, s1 - .1, sill - .02, top, o - .02, o + OUT - .1)
    f.block(m, 'roof_tin__7c8486', s0 - .06, s1 + .06, top + .06, top + .1, o - .02, o + OUT + .1)
    for at, long, out in edges(f, s0, s1, o):
        for y in (sill + .03, bar, top + .03):
            m.beam(frame, at(0, y), at(1, y), .08)
        count = max(1, round(long / .52))
        for k in range(count + 1):
            m.beam(frame, at(k / count, sill), at(k / count, top), .085)
        if not m.full:
            continue
        if not battens:
            continue
        laths = max(2, round(long / .2))
        for k in range(laths + 1):
            m.beam(shade(cladding, 1.15), at(k / laths, floor + .02, .02), at(k / laths, sill - .02, .02), .03)
        for y in (.12, .86):
            m.beam(shade(cladding, 1.15), at(0, floor + y, .03), at(1, floor + y, .03), .045)
