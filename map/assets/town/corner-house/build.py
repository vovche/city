#!/usr/bin/env python3
"""Corner house at 13 Nezalezhnosti street (way/184779952): pink one-storey facade with a gable and columns.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, main, spread, walls_of  # noqa: E402

X, Z = 8.8, 6.45
EAVE = 5.4


def build(m):
    south, east, north, west = walls_of(-X, X, -Z, Z)
    m.box('car_dark', -X - 0.1, X + 0.1, -Z - 0.1, Z + 0.1, SOCLE, 0.8)
    m.box('landmark_rose', -X, X, -Z, Z, 0.8, EAVE, top='roof_gray')
    m.cornice('landmark_trim', -X, X, -Z, Z, EAVE - 0.5, 0.5, 0.35)
    m.box('landmark_rose', -X, -X + 0.6, -Z, Z, EAVE, EAVE + 0.9)
    m.hip_roof('landmark_roof', -X + 0.6, X, -Z, Z, EAVE, 2.4, over=0.0)
    # West street facade: arched openings, twin columns at the door, gable over the north bay.
    m.pediment('landmark_trim', west, 0.2, 4.0, EAVE, 1.3, o=0.4, depth=1.6, roof='landmark_roof')
    for s in (0.35, 3.9, 6.5, 9.3, 12.55):
        for k in range(5):
            m.patch('landmark_trim', west, [(s - 0.3, 1.0 + k * 0.78), (s + 0.3, 1.0 + k * 0.78), (s + 0.3, 1.68 + k * 0.78), (s - 0.3, 1.68 + k * 0.78)], 0.08)
    m.windows(west, [2.1, 5.2, 11.0], 1.2, 1.4, 2.9, arch=0.7, trim=0.24)
    m.door(west, 7.9, 0.5, 1.4, 3.2, arch=0.6)
    for s in (7.0, 8.8):
        x, _, z = west.at(s, 0, 0.55)
        m.column('landmark_trim', x, z, 0.5, 4.1, 0.2)
    m.box('landmark_stone', -X - 1.9, -X, 0.4, 2.6, SOCLE, 0.5)
    for k in range(3):
        m.box('landmark_stone', -X - 2.3 - k * 0.35, -X - 1.9, 0.4, 2.6, SOCLE, 0.36 - k * 0.13)
    for s in (5.2, 11.6):        # attic posts and the small dormer
        x, _, z = west.at(s, 0, -0.4)
        m.box('landmark_rose', x - 0.4, x + 0.5, z - 0.8, z + 0.8, EAVE + 0.8, EAVE + 1.9)
        m.box('landmark_trim', x - 0.5, x + 0.6, z - 0.9, z + 0.9, EAVE + 1.9, EAVE + 2.1, bottom=True)
    m.pediment('landmark_roof', west, 7.0, 8.8, EAVE + 0.9, 1.7, o=0.1, depth=2.5)
    for wall, count in ((south, 6), (north, 6), (east, 3)):
        m.windows(wall, spread(count, 0.8, wall.length - 0.8), 1.4, 1.2, 2.5, trim=0.22, bars=wall is not east)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
