#!/usr/bin/env python3
"""Universal tractor monument by the college (OSM node 7109407086): grey row-crop tractor on a green plinth.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import math

from landmark_kit import SOCLE, main  # noqa: E402

METAL, DARK = 'metal_trim', 'balcony_rail'


def build(m):
    """The tractor faces -x; the plinth is a slab on two splayed supports."""
    m.box('landmark_stone', -3.1, 3.1, -1.6, 1.6, SOCLE, 0.08)
    for x in (-1.55, 1.55):
        low, high = (x - 0.95, x + 0.95, 0.95), (x - 0.65, x + 0.65, 0.75)
        for y0, y1, a, b, mat in ((0.08, 0.35, low, low, 'fence_green'), (0.35, 1.6, low, high, 'siding_white')):
            for sign in (-1, 1):
                m.face(mat, [(a[0], y0, sign * a[2]), (a[1], y0, sign * a[2]), (b[1], y1, sign * b[2]), (b[0], y1, sign * b[2])], (0, 0, sign))
            for i, sign in ((0, -1), (1, 1)):
                m.face(mat, [(a[i], y0, -a[2]), (a[i], y0, a[2]), (b[i], y1, b[2]), (b[i], y1, -b[2])], (sign, 0, 0))
    m.box('fence_green', -2.7, 2.7, -1.15, 1.15, 1.6, 1.95, bottom=True)
    base = 1.95
    rear, front = (1.35, base + 0.72), (-1.55, base + 0.48)
    for z in (-0.85, 0.85):
        m.wheel(DARK, *rear, z, 0.72, 0.24, 14, 8)
        for k in range(7):                     # lugs on the rear wheels
            a = 2 * math.pi * k / 7
            m.beam(DARK, (rear[0] + 0.72 * math.cos(a), rear[1] + 0.72 * math.sin(a), z - 0.12),
                   (rear[0] + 0.72 * math.cos(a), rear[1] + 0.72 * math.sin(a), z + 0.12), 0.08)
    for z in (-0.42, 0.42):
        m.wheel(DARK, *front, z, 0.48, 0.12, 12, 6)
    m.beam(METAL, (*rear, -0.85), (*rear, 0.85), 0.14)
    m.beam(METAL, (*front, -0.42), (*front, 0.42), 0.1)
    m.beam(METAL, (front[0], front[1], 0), (front[0], base + 1.0, 0), 0.12)
    m.beam(METAL, (-1.6, base + 0.85, 0), (1.5, base + 0.8, 0), 0.4, 0.22)
    m.box(METAL, -1.75, -1.4, -0.32, 0.32, base + 0.75, base + 1.6)            # radiator
    m.box(METAL, -1.0, 0.0, -0.2, 0.2, base + 0.7, base + 1.2, bottom=True)    # engine
    m.box(METAL, -1.4, 0.55, -0.24, 0.24, base + 1.25, base + 1.55, bottom=True)   # fuel tank
    m.box(METAL, 0.6, 1.7, -0.3, 0.3, base + 0.55, base + 1.05, bottom=True)   # gear case
    m.lathe(METAL, -1.15, 0.14, [(0.07, base + 1.5), (0.07, base + 2.1), (0.12, base + 2.15), (0.12, base + 2.35), (0.0, base + 2.4)], 8)
    m.beam(METAL, (-0.45, base + 1.5, -0.14), (-0.45, base + 2.2, -0.14), 0.07)
    m.beam(DARK, (0.4, base + 1.4, 0), (1.05, base + 1.65, 0), 0.05)           # steering column and wheel
    m.lathe(DARK, 1.05, 0, [(0.26, base + 1.62), (0.26, base + 1.68), (0.0, base + 1.68)], 10)
    m.beam(METAL, (1.5, base + 1.0, 0), (1.75, base + 1.35, 0), 0.08)
    m.box(DARK, 1.6, 1.95, -0.22, 0.22, base + 1.35, base + 1.42, bottom=True)  # seat
    for z in (-0.85, 0.85):                    # curved fenders
        arc = [(rear[0] + 0.86 * math.cos(math.radians(t)), rear[1] + 0.86 * math.sin(math.radians(t))) for t in (-10, 25, 60, 95)]
        for p, q in zip(arc, arc[1:]):
            m.beam(METAL, (*p, z), (*q, z), 0.3, 0.04)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
