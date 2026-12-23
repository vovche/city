#!/usr/bin/env python3
"""Oil pump jack monument beside the Naftovyk hotel (OSM node 12309608220), yellow and black, in a low fence.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import math

from landmark_kit import SOCLE, main  # noqa: E402

YELLOW, BLACK = 'gas_pipe', 'balcony_rail'
HX, HZ = 4.2, 2.3


def build(m):
    m.box('landmark_stone', -HX, HX, -HZ, HZ, SOCLE, 0.2)
    m.box(YELLOW, -2.9, 3.0, -0.75, 0.75, 0.2, 0.75)
    # Samson post: four legs with cross bars.
    top = (-0.7, 4.3)
    for sx in (-1.5, 0.1):
        for sz in (-0.6, 0.6):
            m.beam(YELLOW, (sx, 0.75, sz), (top[0] + (0.12 if sx > -0.7 else -0.12), top[1], sz * 0.35), 0.16)
    for k in range(4):
        y = 1.3 + k * 0.72
        half = 0.72 - k * 0.15
        for z in (-0.5 + k * 0.07, 0.5 - k * 0.07):
            m.beam(BLACK, (top[0] - half, y, z), (top[0] + half, y, z), 0.1)
    # Walking beam, tilted towards the well, with the horse head.
    tilt = math.radians(20)
    c, s = math.cos(tilt), math.sin(tilt)

    def on_beam(along, up=0.0):
        return top[0] + along * c - up * s, top[1] + 0.2 - along * -s + up * c
    a, b = on_beam(-2.35), on_beam(2.3)
    m.beam(BLACK, (*a, 0), (*b, 0), 0.24, 0.42)
    arc = [(-1.75 - 0.95 * math.cos(math.radians(t)), 1.35 * math.sin(math.radians(t))) for t in range(-75, 76, 25)]
    inner = [(-1.75 - 0.45 * math.cos(math.radians(t)), 1.1 * math.sin(math.radians(t))) for t in range(-75, 76, 25)]
    for (p, q, r, t) in zip(arc, arc[1:], inner[1:], inner):
        quad = [on_beam(*v) for v in (p, q, r, t)]
        for z in (-0.2, 0.2):
            m.face(YELLOW, [(x, y, z) for x, y in quad], (0, 0, z))
        for u, v in ((quad[0], quad[1]), (quad[2], quad[3])):
            m.face(YELLOW, [(*u, -0.2), (*v, -0.2), (*v, 0.2), (*u, 0.2)], (-1, 0, 0) if u is quad[0] else (1, 0, 0))
    # Rod line down to the well head.
    head = on_beam(-2.7)
    for z in (-0.1, 0.1):
        m.beam(BLACK, (head[0], head[1] - 0.6, z), (head[0], 1.6, z), 0.04)
    m.lathe(BLACK, head[0], 0, [(0.22, 0.2), (0.22, 1.1), (0.1, 1.2), (0.1, 1.7), (0.0, 1.7)], 8)
    # Gear box, cranks with counterweights, pitman arms.
    m.box(YELLOW, 1.0, 2.1, -0.35, 0.35, 0.75, 1.9)
    crank = (1.55, 1.6)
    for z in (-0.55, 0.55):
        m.beam(BLACK, (*crank, z), (crank[0] + 1.0, crank[1] + 0.45, z), 0.12, 0.3)
        weight = [(crank[0] + 0.25, crank[1] - 0.45), (crank[0] + 1.35, crank[1] - 0.1), (crank[0] + 1.45, crank[1] + 0.8), (crank[0] + 0.3, crank[1] + 0.65)]
        for dz in (-0.12, 0.12):
            m.face(YELLOW, [(x, y, z + dz) for x, y in weight], (0, 0, dz))
        for u, v in zip(weight, weight[1:] + weight[:1]):
            m.face(YELLOW, [(*u, z - 0.12), (*v, z - 0.12), (*v, z + 0.12), (*u, z + 0.12)],
                   ((u[0] + v[0]) / 2 - crank[0] - 0.85, (u[1] + v[1]) / 2 - crank[1] - 0.2, 0))
        m.beam(BLACK, (crank[0] + 0.9, crank[1] + 0.4, z), (*b, z * 0.6), 0.09)
    m.beam(BLACK, (*b, -0.4), (*b, 0.4), 0.14)
    # Fence with taller posts.
    for x0, z0, x1, z1 in ((-HX, -HZ, HX, -HZ), (HX, -HZ, HX, HZ), (HX, HZ, -HX, HZ), (-HX, HZ, -HX, -HZ)):
        length = math.hypot(x1 - x0, z1 - z0)
        for y in (0.35, 1.1, 1.3):
            m.beam(YELLOW if y < 1.2 else BLACK, (x0, y, z0), (x1, y, z1), 0.05)
        count = round(length / 0.42)
        for k in range(count):
            t = k / count
            x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
            m.beam(YELLOW, (x, 0.2, z), (x, 1.45 if k % 5 == 0 else 1.25, z), 0.16 if k % 5 == 0 else 0.035)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
