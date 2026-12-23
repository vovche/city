#!/usr/bin/env python3
"""Lyceum No. 1, the former girls' gymnasium (way/184779915): 120 m of blue two-storey facade.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, main, spread, walls_of  # noqa: E402

X, Z = 59.95, 8.6
FLOOR, EAVE = 4.7, 9.0
TOWER = (36.0, 47.5)      # entrance block, metres from the east end of the street facade


def build(m):
    south, east, north, west = walls_of(-X, X, -Z, Z)
    m.box('landmark_stone', -X - 0.12, X + 0.12, -Z - 0.12, Z + 0.12, SOCLE, 0.9)
    m.box('school_blue', -X, X, -Z, Z, 0.9, EAVE, top=False)
    m.box('landmark_trim', -X - 0.14, X + 0.14, -Z - 0.14, Z + 0.14, FLOOR - 0.2, FLOOR + 0.2, bottom=True)
    m.cornice('landmark_trim', -X, X, -Z, Z, EAVE)
    m.hip_roof('roof_gray', -X, X, -Z, Z, EAVE + 0.35, 2.9)
    s0, s1 = TOWER
    m.box('school_blue', X - s1, X - s0, -Z - 1.1, -Z + 4, 0.0, EAVE + 1.5, top=False)
    m.cornice('landmark_trim', X - s1, X - s0, -Z - 1.1, -Z + 4, EAVE + 1.5)
    m.hip_roof('roof_gray', X - s1, X - s0, -Z - 1.1, -Z + 4, EAVE + 1.85, 1.3)
    # Street side (north): arched ground floor east of the entrance, straight windows west of it.
    left, right = spread(13, 0.6, s0 - 0.4), spread(26, s1 + 0.4, 2 * X - 0.6)
    m.windows(north, left, 1.4, 1.5, 2.6, arch=0.75)
    m.windows(north, right, 1.5, 1.3, 2.3)
    m.windows(north, left + right, FLOOR + 0.9, 1.3, 2.6)
    for s in [0.3, *(a + 1.36 for a in left[2::3]), *(a + 1.38 for a in right[1::3])]:
        m.slab('landmark_trim', north, s - 0.22, s + 0.22, 0.9, EAVE, 0.16, sides='lr')
    offset = 1.1
    for k in range(6):
        s = s0 + 1.7 + k * 1.62
        m.patch('landmark_trim', north, [(s - 0.55, FLOOR + 0.9), (s + 0.55, FLOOR + 0.9), (s + 0.55, 8.9), (s - 0.55, 8.9)], offset + 0.05)
        m.patch('landmark_glass', north, [(s - 0.4, FLOOR + 1.05), (s + 0.4, FLOOR + 1.05), (s + 0.4, 8.75), (s - 0.4, 8.75)], offset + 0.09)
    m.box('landmark_trim', X - s1 - 0.1, X - s0 + 0.1, -Z - 1.2, -Z, FLOOR - 0.2, FLOOR + 0.2, bottom=True)
    door = s0 + 2.8
    m.patch('landmark_trim', north, [(door - 1.3, 0.2), (door + 1.3, 0.2), (door + 1.3, 3.9), (door - 1.3, 3.9)], offset + 0.05)
    m.patch('door_wood', north, [(door - 1.0, 0.2), (door + 1.0, 0.2), (door + 1.0, 3.0), (door + 0.6, 3.6), (door - 0.6, 3.6), (door - 1.0, 3.0)], offset + 0.09)
    m.box('awning_blue', X - door - 1.6, X - door + 1.6, -Z - 2.5, -Z - 1.1, 3.9, 4.05, bottom=True)
    for s in (s0 + 6.6, s0 + 9.4):
        m.patch('landmark_trim', north, [(s - 0.8, 1.35), (s + 0.8, 1.35), (s + 0.8, 3.95), (s - 0.8, 3.95)], offset + 0.05)
        m.patch('landmark_glass', north, [(s - 0.62, 1.5), (s + 0.62, 1.5), (s + 0.62, 3.8), (s - 0.62, 3.8)], offset + 0.09)
    for wall, count in ((south, 32), (east, 4), (west, 4)):
        for s in spread(count, 0.4, wall.length - 0.4):
            m.window(wall, s, 1.5, 1.35, 2.3, bars=False)
            m.window(wall, s, FLOOR + 0.9, 1.35, 2.6, bars=False)
    for x in (-44, -20, 2, 34, 50):
        m.box('chimney_brick', x - 0.4, x + 0.4, -0.4, 0.4, EAVE + 2.2, EAVE + 4.2)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
