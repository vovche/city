#!/usr/bin/env python3
"""Old assembly house (way/446588025): red two-storey corner block with white rusticated trim.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, main, spread, walls_of  # noqa: E402

X, Z = 29.45, 9.3
FLOOR, EAVE = 5.4, 10.4


def facade(m, wall, count, full, door=None):
    """Arched windows in white surrounds between rusticated pilasters."""
    stations = spread(count, 0.9, wall.length - 0.9)
    m.windows(wall, [s for k, s in enumerate(stations) if k != door], 1.7, 1.25, 2.5, arch=0.45, trim=0.34, bars=full)
    m.windows(wall, stations, FLOOR + 1.3, 1.25, 2.9, arch=0.45, trim=0.34, bars=full)
    if door is not None:
        m.door(wall, stations[door], 0.4, 1.5, 3.4, arch=0.4)
    if not full:
        return
    for s in stations:
        m.slab('landmark_trim', wall, s - 0.8, s + 0.8, FLOOR + 0.62, FLOOR + 0.92, 0.2, sides='tb')
    half = (stations[1] - stations[0]) / 2
    for s in [0.45, *(a + half for a in stations[1:-1:2]), wall.length - 0.45]:
        for k in range(4):
            for y0 in (1.2 + k * 0.98, FLOOR + 0.65 + k * 1.08):
                m.patch('landmark_trim', wall, [(s - 0.42, y0), (s + 0.42, y0), (s + 0.42, y0 + 0.86), (s - 0.42, y0 + 0.86)], 0.08)


def build(m):
    south, east, north, west = walls_of(-X, X, -Z, Z)
    m.box('landmark_stone', -X - 0.15, X + 0.15, -Z - 0.15, Z + 0.15, SOCLE, 1.1)
    m.box('landmark_brick', -X, X, -Z, Z, 1.1, EAVE, top=False)
    m.box('landmark_trim', -X - 0.25, X + 0.25, -Z - 0.25, Z + 0.25, FLOOR - 0.25, FLOOR + 0.35, bottom=True)
    m.box('landmark_trim', -X - 0.12, X + 0.12, -Z - 0.12, Z + 0.12, EAVE - 0.7, EAVE, top=False)
    m.cornice('landmark_trim', -X, X, -Z, Z, EAVE, 0.4, 0.55)
    m.hip_roof('roof_gray', -X, X, -Z, Z, EAVE + 0.4, 3.0, over=0.6)
    facade(m, east, 5, True)       # short street front on Yaroslavskoho street
    facade(m, north, 17, True, door=8)     # long side along the lane
    facade(m, south, 17, False)
    facade(m, west, 5, False)
    for x in (-18, 2, 17):
        m.box('chimney_brick', x - 0.45, x + 0.45, -0.5, 0.5, EAVE + 2.2, EAVE + 4.6)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
