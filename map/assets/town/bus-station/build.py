#!/usr/bin/env python3
"""Okhtyrka bus station (way/200155713): pale siding with three dark red bands and a red sign.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main  # noqa: E402
from lettering import write  # noqa: E402

OUTLINE = [(-11.1, -6.2), (12.3, -7.2), (12.3, 3.4), (6.9, 4.0), (6.7, 7.6), (-12.0, 7.0)]
EAVE = 5.0


def build(m):
    m.prism('landmark_stone', OUTLINE, SOCLE, 0.45)
    m.prism('siding_white', OUTLINE, 0.45, EAVE, top='roof_metal')
    walls = [Wall(b, a) for a, b in zip(OUTLINE, OUTLINE[1:] + OUTLINE[:1])]
    for wall in walls:
        for y0, y1 in ((0.95, 1.3), (1.75, 2.1), (3.35, 3.8)):
            m.patch('awning_red', wall, [(0, y0), (wall.length, y0), (wall.length, y1), (0, y1)], 0.03)
        m.slab('awning_red', wall, -0.2, wall.length + 0.2, EAVE - 0.05, EAVE + 0.2, 0.3)
    street, _, _, _, yard, west = walls       # north: Shyroka street; south: the platforms
    for wall, letters in ((street, 1.0), (yard, 0.8)):
        length = wall.length
        m.windows(wall, [length * 0.18, length * 0.4], 1.35, 1.7, 1.5, frame='window_frame')
        m.window(wall, length * 0.88, 1.35, 1.3, 1.5, frame='window_frame')
        door = length * 0.68
        m.door(wall, door, 0.3, 1.5, 2.5, leaf='landmark_glass', frame='metal_trim')
        a, b = wall.at(door - 1.3, 0, 1.5), wall.at(door + 1.3, 0, 1.5)
        for p in (a, b):
            m.beam('metal_trim', (p[0], SOCLE, p[2]), (p[0], 2.95, p[2]), 0.08)
        m.slab('roof_metal', wall, door - 1.5, door + 1.5, 2.95, 3.08, 1.7)
        m.slab('landmark_stone', wall, door - 1.4, door + 1.4, SOCLE, 0.25, 1.5)
        m.patch('siding_white', wall, [(0.5, 3.85), (length - 0.5, 3.85), (length - 0.5, 4.9), (0.5, 4.9)], 0.05)
        write(m, 'awning_red', wall, 'АВТОСТАНЦІЯ', length / 2, 3.95, letters * 0.85, 0.1)
    m.windows(west, [3.2, 7.2, 10.8], 1.35, 1.5, 1.5, frame='window_frame')
    m.windows(walls[1], [3.0, 7.5], 1.35, 1.5, 1.5, frame='window_frame')


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
