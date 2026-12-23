#!/usr/bin/env python3
"""Kindergarten Kalynka (way/446586600): two-storey pale tiled blocks around a yard, brown panels, tiled gables.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

OUTLINE = [(-30.1, -28.6), (-18.0, -28.6), (-17.9, -19.0), (-6.0, -19.0), (-6.0, -28.6), (6.4, -28.6), (6.4, -4.6),
           (13.4, -4.6), (13.4, 7.8), (24.5, 7.8), (24.5, -2.1), (36.7, -2.1), (36.8, 21.2), (24.3, 21.2), (24.3, 12.2),
           (12.9, 12.1), (12.9, 21.2), (-24.8, 21.2), (-24.8, 8.1), (-0.2, 8.1), (-0.2, -5.3), (-6.2, -5.3),
           (-6.2, -14.2), (-17.6, -14.2), (-17.6, -3.6), (-30.0, -3.6)]
ENTRY = ((12.9, 12.1), (24.3, 12.2))      # recessed three-bay wall with the main door (south)
EAVE = 7.0


def build(m):
    m.prism('landmark_stone', OUTLINE, SOCLE, 0.7)
    m.prism('siding_white', OUTLINE, 0.7, EAVE, top='roof_gray')
    for a, b in zip(OUTLINE, OUTLINE[1:] + OUTLINE[:1]):
        wall = Wall(b, a)
        m.slab('landmark_roof', wall, 0, wall.length, EAVE - 0.05, EAVE + 0.3, 0.12, sides='tb')
        if {a, b} == set(ENTRY) or wall.length < 4:
            continue
        for k, s in enumerate(spread(max(1, round(wall.length / 3.7)), 0.3, wall.length - 0.3)):
            m.window(wall, s, 1.5, 1.8, 1.8, frame='window_frame', trim=0.08, bars=False)
            m.window(wall, s, 4.7, 1.8, 1.8, frame='window_frame', trim=0.08, bars=False)
            if k % 2 == 0:
                m.patch('block_plinth', wall, [(s - 0.98, 3.4), (s + 0.98, 3.4), (s + 0.98, 4.6), (s - 0.98, 4.6)], 0.05)
    wall = Wall(*ENTRY)
    for s in (2.0, 5.7, 9.4):                  # brick "little houses" above the windows
        for y in (1.5, 4.7):
            if s == 5.7 and y < 4:
                continue
            m.patch('landmark_stone', wall, [(s - 1.1, y - 0.2), (s + 1.1, y - 0.2), (s + 1.1, y + 1.6), (s, y + 2.35), (s - 1.1, y + 1.6)], 0.05)
            m.window(wall, s, y, 1.6, 1.4, frame='window_frame', trim=0.08)
    x, z = ENTRY[0][0] + 5.7, 12.15
    m.box('block_plinth', x - 1.9, x - 1.4, z, z + 1.6, SOCLE, 3.7)
    m.box('block_plinth', x + 1.4, x + 1.9, z, z + 1.6, SOCLE, 3.7)
    m.box('block_plinth', x - 1.9, x + 1.9, z, z + 1.7, 3.1, 4.0, bottom=True)
    porch = Wall((x - 1.9, z + 1.7), (x + 1.9, z + 1.7))
    for s in (0.8, 1.9, 3.0):
        m.patch('landmark_trim', porch, [(s - 0.28, 3.55), (s, 3.27), (s + 0.28, 3.55), (s, 3.83)], 0.04)
    m.door(wall, 5.7, 0.5, 2.4, 2.5, leaf='window_frame', frame='window_frame')
    m.box('landmark_stone', x - 2.3, x + 2.3, z, z + 2.3, SOCLE, 0.4)
    for sx in (-3.6, 3.6):                     # white flower bowls by the path
        m.lathe('landmark_trim', x + sx, z + 5.5, [(0.4, SOCLE), (0.4, 0.1), (0.18, 0.4), (0.7, 0.95), (0.55, 0.95), (0.0, 0.8)], 8)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
