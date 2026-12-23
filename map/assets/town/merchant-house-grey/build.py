#!/usr/bin/env python3
"""Merchant's town house (way/398590493): grey three-storey facade with balconies and a blind wall.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

X0, X1, Z0, Z1 = -14.5, 11.7, -10.35, 5.65
F1, F2, EAVE = 4.5, 9.1, 13.0


def balcony(m, wall, s0, s1, y):
    m.slab('balcony_slab', wall, s0, s1, y - 0.2, y, 1.25)
    for a, b, oa, ob in ((s0, s1, 1.2, 1.2), (s0, s0, 0, 1.2), (s1, s1, 0, 1.2)):
        m.beam('balcony_rail', wall.at(a, y + 1.0, oa), wall.at(b, y + 1.0, ob), 0.08)
        m.beam('balcony_rail', wall.at(a, y + 0.15, oa), wall.at(b, y + 0.15, ob), 0.05)
    for k in range(9):
        s = s0 + (s1 - s0) * k / 8
        m.beam('balcony_rail', wall.at(s, y, 1.2), wall.at(s, y + 1.0, 1.2), 0.05)


def build(m):
    front = Wall((X1, Z0), (X0, Z0))             # Kharkivskyi lane (north), s runs west
    m.box('landmark_stone', X0, X1, Z0, Z1, SOCLE, EAVE)
    m.box('landmark_plaster', -0.2, X1, Z1, 14.1, SOCLE, EAVE - 1.2)
    m.patch('siding_white', Wall((X0, Z0), (X0, Z1)), [(0, 0), (16, 0), (16, EAVE), (0, EAVE)], 0.05)
    m.patch('landmark_plaster', Wall((X1, Z1), (X1, Z0)), [(0, 0), (16, 0), (16, EAVE), (0, EAVE)], 0.05)
    left, right, depth = (0.0, 4.2), (18.6, 26.2), 0.45
    for s0, s1 in (left, right):
        m.slab('landmark_stone', front, s0, s1, 0.0, EAVE + 0.3, depth)
    for y, h in ((0.9, 0.2), (F1 - 0.2, 0.45), (F2 - 0.2, 0.45), (EAVE - 0.1, 0.5)):
        m.slab('landmark_trim', front, 0.0, 26.2, y, y + h, 0.3)
        for s0, s1 in (left, right):
            m.slab('landmark_trim', front, s0, s1, y, y + h, depth + 0.25)
    middle = spread(6, *(left[1] + 0.2, right[0] - 0.2))
    m.windows(front, middle, 1.5, 1.15, 2.4, trim=0.2)
    m.windows(front, middle, F1 + 0.9, 1.25, 2.8, arch=0.62, trim=0.26)
    m.windows(front, middle, F2 + 0.9, 1.15, 2.1, trim=0.2)
    m.door(front, 2.1, 0.2, 1.5, 3.2, leaf='door_wood')
    for y, h in ((1.4, 2.6), (F1 + 0.4, 3.4), (F2 + 0.8, 2.2)):
        for s in (*spread(3, right[0] + 0.7, right[1] - 0.7), *((2.1,) if y > 2 else ())):
            m.patch('landmark_trim', front, [(s - 0.75, y - 0.15), (s + 0.75, y - 0.15), (s + 0.75, y + h + 0.2), (s - 0.75, y + h + 0.2)], depth + 0.05)
            m.patch('landmark_glass', front, [(s - 0.52, y), (s + 0.52, y), (s + 0.52, y + h), (s - 0.52, y + h)], depth + 0.09)
    balcony(m, front, left[0] + 0.5, left[1] - 0.5, F1 + 0.35)
    balcony(m, front, right[0] + 1.6, right[1] - 1.6, F1 + 0.35)
    m.hip_roof('roof_gray', X0, X1, Z0, Z1, EAVE + 0.4, 3.0, gables='w', gable_mat='siding_white')
    m.hip_roof('roof_gray', -0.2, X1, -2.0, 14.1, EAVE - 1.2, 2.6, gables='n')
    m.pediment('landmark_trim', front, 10.4, 12.6, EAVE + 0.4, 1.3, o=0.3, depth=2.5, roof='roof_gray')
    for s in (0.7, 3.6, 19.2, 25.6):             # attic posts over the bays
        x = X1 - s
        m.box('landmark_trim', x - 0.45, x + 0.45, Z0 - 0.5, Z0 + 0.4, EAVE + 0.3, EAVE + 1.4)
    for x, z in ((-12.0, 2.5), (-6.0, 0.0), (4.0, 1.0), (8.0, 9.0)):
        m.box('chimney_brick', x - 0.5, x + 0.5, z - 0.4, z + 0.4, EAVE, EAVE + 4.4)
    for wall in (Wall((X1, 14.1), (X1, Z0)), Wall((-0.2, 14.1), (X1, 14.1)), Wall((X0, Z1), (-0.2, Z1))):
        for y in (1.5, F1 + 0.9, F2 + 0.5):
            m.windows(wall, spread(max(3, round(wall.length / 3.4)), 0.5, wall.length - 0.5), y, 1.2, 1.9, bars=False)
    for y in (F1 + 1.0, F2 + 0.9):
        m.window(Wall((X0, Z0), (X0, Z1)), 9.0, y, 0.9, 1.6, bars=False)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
