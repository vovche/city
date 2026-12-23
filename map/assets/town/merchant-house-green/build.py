#!/usr/bin/env python3
"""Merchant's trading house (way/626864285): green two-storey corner house with white trim.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

MAIN = (-26.8, 23.4, -8.0, 7.0)
OUTLINE = [(-26.8, -8.0), (23.4, -8.0), (23.4, 11.2), (10.7, 11.2), (10.6, 7.0), (-21.5, 7.0), (-21.7, 2.5), (-26.8, 2.7)]
FLOOR, EAVE = 4.4, 8.9


def facade(m, wall, count, doors=()):
    stations = spread(count, 0.9, wall.length - 0.9)
    for k, s in enumerate(stations):
        if k in doors:
            m.door(wall, s, 0.3, 1.4, 3.0)
        else:
            m.window(wall, s, 1.3, 1.25, 2.1)
        m.slab('landmark_trim', wall, s - 0.95, s + 0.95, 3.5, 4.0, 0.16, sides='b')
        m.window(wall, s, FLOOR + 1.1, 1.3, 2.5, trim=0.3)
        m.slab('landmark_trim', wall, s - 1.0, s + 1.0, FLOOR + 3.85, FLOOR + 4.1, 0.28, sides='tb')
    half = (stations[1] - stations[0]) / 2
    for s in [0.35, *(a + half for a in stations[1:-1:2]), wall.length - 0.35]:
        m.slab('landmark_trim', wall, s - 0.3, s + 0.3, FLOOR + 0.25, EAVE, 0.14, sides='lr')
    s = 0.7
    while s < wall.length:         # dentils under the cornice
        m.patch('landmark_trim', wall, [(s, EAVE - 0.42), (s + 0.3, EAVE - 0.42), (s + 0.3, EAVE - 0.05), (s, EAVE - 0.05)], 0.12)
        s += 1.1


def build(m):
    m.prism('landmark_stone', [(x + (0.12 if x > 0 else -0.12), z + (0.12 if z > 0 else -0.12)) for x, z in OUTLINE], SOCLE, 0.7)
    m.prism('school_turquoise', OUTLINE, 0.7, FLOOR, top=False)
    m.prism('lyceum_wall_mint', OUTLINE, FLOOR, EAVE)
    for y, h, out in ((FLOOR - 0.2, 0.45, 0.16), (EAVE, 0.4, 0.5)):
        m.prism('landmark_trim', [(x + (out if x > 0 else -out), z + (out if z > 0 else -out)) for x, z in OUTLINE], y, y + h, bottom=True)
    m.hip_roof('roof_gray', *MAIN, EAVE + 0.4, 2.8)
    m.hip_roof('roof_gray', 10.7, 23.4, -8.0, 11.2, EAVE + 0.4, 2.8)
    front, side = Wall((23.4, 11.2), (23.4, -8.0)), Wall((23.4, -8.0), (-26.8, -8.0))
    facade(m, front, 6, doors=(1, 3))          # Kharkivskyi lane (north)
    facade(m, side, 15, doors=(4, 9))          # market side (west)
    m.box('landmark_trim', 21.6, 23.7, -8.3, -6.2, EAVE + 0.4, EAVE + 1.9)      # attic block on the corner
    for wall, count in ((Wall((-21.5, 7.0), (10.6, 7.0)), 9), (Wall((10.7, 11.2), (23.4, 11.2)), 4)):
        for s in spread(count, 0.5, wall.length - 0.5):
            m.window(wall, s, 1.3, 1.25, 2.1, bars=False)
            m.window(wall, s, FLOOR + 1.1, 1.3, 2.4, bars=False)
    for mat, x0, x1 in (('awning_blue', 15.5, 21.0), ('awning_cream', 9.4, 14.6), ('awning_green', 2.4, 8.4), ('awning_red', -7.5, -1.5)):
        m.box(mat, x0, x1, -10.2, -8.0, 2.75, 2.9, bottom=True)
        for x in (x0 + 0.15, x1 - 0.15):
            m.box('metal_trim', x - 0.05, x + 0.05, -10.1, -10.0, SOCLE, 2.75, top=False)
        m.box('siding_white', x0 + 0.3, x1 - 0.3, -9.7, -8.6, SOCLE, 0.95)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
