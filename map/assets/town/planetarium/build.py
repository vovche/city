#!/usr/bin/env python3
"""Planetarium (way/443081838): round blue pavilion, wide flat eave, big pale dome with a spire.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import math

from landmark_kit import SOCLE, Wall, main  # noqa: E402
from lettering import write  # noqa: E402

SIDES = 20
RADIUS = 8.3


def build(m):
    """The model is built in world axes (placement.yaw undoes the arbitrary axis of a round outline)."""
    ring = [(RADIUS * math.cos(2 * math.pi * i / SIDES), RADIUS * math.sin(2 * math.pi * i / SIDES))
            for i in range(SIDES)]
    m.lathe('landmark_stone', 0, 0, [(RADIUS + 0.2, SOCLE), (RADIUS + 0.2, 0.55), (RADIUS, 0.55)], SIDES)
    for i in range(SIDES):
        a, b = ring[i], ring[(i + 1) % SIDES]
        wall = Wall(b, a)
        width = wall.length
        m.patch('house_trim_blue', wall, [(0, 0.55), (width, 0.55), (width, 3.5), (0, 3.5)])
        if i in (11, 12):       # the double door left of the sign, as on the photo
            m.door(wall, width / 2, 0.6, 1.7, 2.4, leaf='awning_blue', frame='house_trim_blue')
            continue
        m.patch('window_frame', wall, [(0.08, 1.45), (width - 0.08, 1.45), (width - 0.08, 3.2), (0.08, 3.2)], 0.05)
        for k in range(2):
            s = width * (0.27 + 0.46 * k)
            m.patch('landmark_glass', wall, [(s - 0.5, 1.6), (s + 0.5, 1.6), (s + 0.5, 3.05), (s - 0.5, 3.05)], 0.09)
    m.lathe('siding_white', 0, 0, [(RADIUS, 3.45), (9.7, 3.5), (9.7, 3.75)], SIDES)
    m.lathe('roof_metal', 0, 0, [(9.7, 3.75), (6.1, 4.5)], SIDES)
    dome = [(6.0 * math.cos(t * math.pi / 14), 4.4 + 5.6 * math.sin(t * math.pi / 14)) for t in range(7)]
    m.lathe('siding_white', 0, 0, [*dome, (0.9, 9.95)], SIDES)
    # Planet-like finial: a ball with a flat ring, then the spire.
    m.lathe('roof_metal', 0, 0, [(0.7, 9.9), (0.6, 10.3), (1.7, 10.55), (1.7, 10.7), (0.9, 11.1), (0.25, 11.5),
                                 (0.16, 13.6), (0.3, 13.8), (0.0, 15.2)], 8)
    # Sign on the eave, facing Sumska street (west).
    board = Wall((-9.1, -4.6), (-9.1, 4.6))
    m.box('metal_trim', -9.1, -8.9, -4.6, 4.6, 3.7, 5.25)
    write(m, 'shop_sign', board, 'ПЛАНЕТАРІЙ', board.length / 2, 4.0, 0.9, 0.06)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
