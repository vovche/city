#!/usr/bin/env python3
"""First city power station (way/495860532): peach two-storey house with two castle turrets.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import math

from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

Z = 10.3
X0, X1 = -19.0, 3.0       # the turreted part; the plain shop wing continues south of it
FLOOR, EAVE = 4.6, 9.2


def turret(m, x):
    m.lathe('landmark_plaster', x, Z - 0.5, [(1.9, SOCLE), (1.9, 11.2)], 10)
    for y in (0.0, FLOOR, 8.4):
        m.lathe('landmark_trim', x, Z - 0.5, [(1.9, y + 0.9), (2.05, y + 0.95), (2.05, y + 1.25), (1.9, y + 1.3)], 10)
    m.lathe('siding_white', x, Z - 0.5, [(1.9, 11.0), (2.3, 11.5), (2.3, 13.0), (1.9, 13.0), (1.9, 12.6), (0.0, 12.6)], 10)
    for i in range(8):
        a = math.pi * (i + 0.5) / 4
        cx, cz = x + 2.1 * math.cos(a), Z - 0.5 + 2.1 * math.sin(a)
        m.box('siding_white', cx - 0.36, cx + 0.36, cz - 0.36, cz + 0.36, 13.0, 13.75)
    for y in (2.0, 6.6):
        m.box('landmark_brick', x - 0.35, x + 0.35, Z + 1.0, Z + 1.5, y, y + 1.7)


def build(m):
    front = Wall((X0, Z), (X1, Z))               # Nezalezhnosti street (west)
    m.box('landmark_brick', X0 - 0.1, X1 + 0.1, -Z, Z + 0.12, SOCLE, 0.95)
    m.box('landmark_plaster', X0, X1, -Z, Z, 0.95, EAVE, top='roof_gray')
    m.cornice('landmark_trim', X0, X1, -Z, Z, EAVE, 0.35, 0.25)
    m.hip_roof('roof_gray', X0 + 1, X1 - 1, -Z + 1, Z - 1, EAVE + 0.35, 1.6, over=0.0)
    m.slab('landmark_plaster', front, 7.4, 14.6, EAVE, EAVE + 1.0, 0.2)
    m.slab('landmark_trim', front, 0.0, 22.0, FLOOR + 0.35, FLOOR + 0.65, 0.12)
    turret(m, X0 + 0.9)
    turret(m, X1 - 0.9)
    m.windows(front, [5.0, 7.0, 15.0, 17.0], FLOOR + 1.4, 1.1, 2.4)
    m.windows(front, [9.9, 11.0, 12.1], FLOOR + 1.4, 0.85, 2.6)
    m.windows(front, [4.4, 7.0, 15.2], 1.7, 1.3, 2.3)
    # Oval frame around the twin window on the axis.
    oval = [(11.0 + 1.9 * math.cos(math.pi * i / 6), 2.9 + 1.75 * math.sin(math.pi * i / 6)) for i in range(12)]
    m.patch('landmark_trim', front, oval, 0.05)
    inner = [(11.0 + 1.6 * math.cos(math.pi * i / 6), 2.9 + 1.45 * math.sin(math.pi * i / 6)) for i in range(12)]
    m.patch('landmark_brick', front, inner, 0.07)
    m.windows(front, [10.4, 11.6], 1.8, 0.9, 2.3, trim=0.08)
    m.door(front, 18.2, 0.2, 1.8, 3.2, leaf='landmark_glass', arch=0.6)
    m.box('awning_green', X0 + 17.0, X0 + 19.4, Z, Z + 1.3, 3.7, 3.85, bottom=True)
    for wall in (Wall((X1, -Z), (X0, -Z)), Wall((X0, -Z), (X0, Z - 3))):
        m.windows(wall, spread(6, 0.6, wall.length - 0.6), FLOOR + 1.4, 1.2, 2.3, bars=False)
    # Lower annex set back on the north side.
    m.box('landmark_plaster', -23.7, X0, -Z, 5.5, SOCLE, 4.0, top='roof_gray')
    m.cornice('landmark_trim', -23.7, X0 - 0.3, -Z, 5.5, 4.0, 0.2, 0.15)
    m.window(Wall((-23.7, 5.5), (X0, 5.5)), 2.3, 1.2, 1.0, 2.0, arch=0.5)
    # Plain grey shop wing to the south.
    m.box('landmark_stone', X1, 23.7, -Z, Z - 0.4, SOCLE, 6.2)
    m.hip_roof('roof_metal', X1, 23.7, -Z, Z - 0.4, 6.2, 3.4, gables='we', gable_mat='landmark_stone')
    shop = Wall((X1, Z - 0.4), (23.7, Z - 0.4))
    m.windows(shop, spread(6, 1.6, 20.2), 0.8, 2.2, 2.4, frame='siding_white')
    m.slab('shop_sign', shop, 2.0, 19.8, 3.7, 4.4, 0.15)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
