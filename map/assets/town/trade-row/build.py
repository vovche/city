#!/usr/bin/env python3
"""Shops at 14-18 Nezalezhnosti street (way/495860511): beige, green and blue houses in one row.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

Z0, Z1 = -8.5, 13.2
A, B, C, D = -20.45, -3.0, 9.4, 23.1       # house borders along the street, south to north


def beige(m):
    m.box('landmark_stone', A, B, Z0, Z1, SOCLE, 3.6, top=False)
    m.box('landmark_plaster', A, B, Z0, Z1, 3.6, 7.6, top='roof_gray')
    wall = Wall((A, Z1), (B, Z1))
    m.windows(wall, spread(5, 0.6, 16.8), 4.5, 1.25, 2.2, arch=0.35, trim=0.28)
    m.slab('landmark_trim', wall, 0, wall.length, 7.2, 7.5, 0.3)
    m.slab('landmark_plaster', wall, 0, wall.length, 7.5, 8.1, 0.12)
    m.slab('landmark_plaster', wall, 6.4, 11.0, 8.1, 8.9, 0.12)
    m.slab('landmark_trim', wall, 6.2, 11.2, 8.9, 9.1, 0.25)
    m.box('landmark_trim', A, A + 1.3, Z1 - 1.3, Z1 + 0.15, 7.6, 9.3)
    for s, w in ((2.0, 2.6), (5.4, 2.2), (8.6, 1.6)):
        m.patch('landmark_glass', wall, [(s - w / 2, 0.4), (s + w / 2, 0.4), (s + w / 2, 2.7), (s - w / 2, 2.7)], 0.06)
    m.windows(wall, [12.3, 15.2], 0.7, 1.5, 2.2, frame='door_wood', arch=0.75)
    m.box('awning_red', A + 7.0, B - 0.4, Z1, Z1 + 1.3, 3.0, 3.2, bottom=True)
    m.box('awning_blue', A + 0.4, A + 6.6, Z1, Z1 + 1.0, 3.0, 3.2, bottom=True)
    side = Wall((A, Z0), (A, Z1))
    m.windows(side, [16.0, 19.0], 4.5, 1.1, 2.0, arch=0.3, trim=0.24)


def green(m):
    m.box('lyceum_wall_mint', B, C, Z0, Z1 - 0.3, SOCLE, 4.6, top='roof_gray')
    wall = Wall((B, Z1 - 0.3), (C, Z1 - 0.3))
    length = wall.length
    m.slab('lyceum_wall_mint', wall, 0, length, 4.6, 5.3, 0.0, sides='t')
    m.slab('landmark_trim', wall, 0, length, 4.3, 4.6, 0.3)
    m.slab('landmark_trim', wall, 0, length, 5.3, 5.45, 0.15)
    m.slab('lyceum_wall_mint', wall, 4.4, 8.0, 5.3, 6.2, 0.1)
    m.slab('landmark_trim', wall, 4.3, 8.1, 6.2, 6.4, 0.2)
    for s in (0.3, 4.2, 8.2, length - 0.3):
        m.slab('landmark_trim', wall, s - 0.25, s + 0.25, 0.3, 4.3, 0.12, sides='lr')
    for s, w in ((2.25, 2.9), (10.3, 3.0)):
        m.patch('landmark_glass', wall, [(s - w / 2, 0.6), (s + w / 2, 0.6), (s + w / 2, 2.9), (s - w / 2, 2.9)], 0.06)
    m.door(wall, 6.2, 0.2, 1.6, 2.6, leaf='landmark_glass')
    m.slab('shop_sign', wall, 0.7, length - 0.7, 3.2, 3.95, 0.16)


def blue(m):
    m.box('school_blue', C, D, Z0, Z1, SOCLE, 4.2, top=False)
    m.box('house_trim_blue', C, D, Z0, Z1, 4.2, 8.4, top=False)
    m.box('landmark_trim', C - 0.1, D + 0.12, Z0 - 0.1, Z1 + 0.12, 4.05, 4.3, bottom=True)
    m.cornice('landmark_trim', C, D, Z0, Z1, 8.2, 0.35, 0.3)
    m.hip_roof('roof_brown', C, D, Z0, Z1, 8.55, 5.4, over=0.25, gables='ns')
    # The broad pale gable looks north, over the side street.
    north = Wall((D, Z1), (D, Z0))
    m.windows(north, [4.0, 8.0, 14.0, 18.0], 5.2, 1.2, 2.3, trim=0.2)
    m.windows(north, [4.0, 8.0, 14.0, 18.0], 1.1, 1.3, 2.1, trim=0.2)
    front = Wall((C, Z1), (D, Z1))
    m.patch('school_blue', front, [(0, 4.3), (4.7, 4.3), (4.7, 8.2), (0, 8.2)], 0.03)
    m.windows(front, [6.6, 9.1, 11.6], 1.2, 1.4, 2.2, trim=0.2)
    m.windows(front, [6.6, 11.6], 5.1, 1.2, 2.4, trim=0.24)
    m.door(front, 9.1, 4.5, 1.1, 3.0, leaf='landmark_glass')
    m.slab('balcony_slab', front, 7.9, 10.3, 4.3, 4.45, 1.0)
    for y in (4.75, 5.4):
        m.beam('balcony_rail', front.at(7.9, y, 0.95), front.at(10.3, y, 0.95), 0.07)
    for k in range(7):
        m.beam('balcony_rail', front.at(7.95 + k * 0.38, 4.45, 0.95), front.at(7.95 + k * 0.38, 5.4, 0.95), 0.05)
    m.door(front, 1.3, 0.2, 1.3, 2.6, leaf='awning_blue')
    m.door(front, 3.3, 0.2, 1.5, 2.9, leaf='landmark_glass', arch=0.6)
    # Bay window with a witch-hat roof above the entrance.
    x, z = C + 2.9, Z1 - 0.1
    m.lathe('school_blue', x, z, [(0.8, 4.1), (1.55, 4.7), (1.55, 8.4)], 8, 0.3927)
    m.lathe('landmark_trim', x, z, [(1.75, 8.3), (1.75, 8.6)], 8, 0.3927)
    m.lathe('roof_brown', x, z, [(1.8, 8.6), (0.0, 11.3)], 8, 0.3927)
    for a, b in (((-0.6, 1.43), (0.6, 1.43)), ((0.6, 1.43), (1.43, 0.6)), ((-1.43, 0.6), (-0.6, 1.43))):
        pane = Wall((x + a[0], z + a[1]), (x + b[0], z + b[1]))
        m.window(pane, pane.length / 2, 5.3, 0.6, 2.2, trim=0.1, bars=False)
    # Round-topped dormer on the street slope.
    m.box('school_blue', D - 5.5, D - 3.5, Z1 - 3.0, Z1 - 0.2, 8.6, 10.4)
    dormer = Wall((D - 5.5, Z1 - 0.2), (D - 3.5, Z1 - 0.2))
    m.patch('landmark_trim', dormer, [(0, 10.4), (2, 10.4), (1.6, 11.0), (1.0, 11.25), (0.4, 11.0)], 0.0)
    m.window(dormer, 1.0, 9.0, 1.0, 1.8, arch=0.5)
    m.box('chimney_brick', C + 0.6, C + 1.8, 2.0, 3.0, 9.0, 13.2)


def build(m):
    beige(m)
    green(m)
    blue(m)
    m.box('landmark_plaster', -15.2, -0.7, -19.5, Z0, SOCLE, 4.0, top='roof_gray')
    for wall in (Wall((-0.7, -19.5), (-15.2, -19.5)), Wall((D, Z0), (C, Z0))):
        m.windows(wall, spread(4, 0.5, wall.length - 0.5), 1.3, 1.3, 1.8, bars=False)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
