#!/usr/bin/env python3
"""College on Sumska street (way/189512012): three-storey brick block with an arched centre and a balcony porch.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

OUTLINE = [(-20.6, -12.3), (26.0, -12.3), (26.0, 8.25), (10.4, 8.25), (10.4, 1.0), (-6.3, 1.0), (-6.3, 20.5), (-20.6, 20.5)]
FLOORS = (1.6, 5.2, 8.8)
EAVE = 12.2


def build(m):
    m.prism('landmark_stone', [(x + (0.12 if x > 0 else -0.12), z + (0.12 if z > 0 else -0.12)) for x, z in OUTLINE], SOCLE, 1.0)
    m.prism('brick_red_tex', OUTLINE, 1.0, EAVE)
    m.prism('landmark_stone', [(x + (0.5 if x > 0 else -0.5), z + (0.5 if z > 0 else -0.5)) for x, z in OUTLINE], EAVE, EAVE + 0.4, bottom=True)
    m.hip_roof('roof_gray', -20.6, 26.0, -12.3, 1.0, EAVE + 0.4, 2.6)
    m.hip_roof('roof_gray', -20.6, -6.3, -12.3, 20.5, EAVE + 0.4, 2.6)
    m.hip_roof('roof_gray', 10.4, 26.0, -12.3, 8.25, EAVE + 0.4, 2.6)
    front = Wall((26.0, -12.3), (-20.6, -12.3))      # Sumska street (west), s runs south
    c0, c1, o = 9.0, 21.0, 0.55
    x0, x1 = 26.0 - c1, 26.0 - c0
    m.box('brick_red_tex', x0, x1, -12.3 - o, -6, 1.0, EAVE + 1.4, top='roof_gray')
    m.box('landmark_stone', x0 - 0.1, x1 + 0.1, -12.45 - o, -12, SOCLE, 1.05)
    m.cornice('landmark_stone', x0, x1, -12.3 - o, -6, EAVE + 1.4, 0.45, 0.55)
    centre = Wall((x1, -12.3 - o), (x0, -12.3 - o))
    for s in (2.0, 6.0, 10.0):
        m.window(centre, s, FLOORS[2], 1.7, 3.5, arch=0.85, trim=0.42, frame='landmark_stone')
        m.window(centre, s, FLOORS[1], 1.7, 2.1)
    for s in (2.0, 10.0):
        m.window(centre, s, FLOORS[0], 1.7, 2.1)
    m.slab('landmark_stone', centre, 0, 12.0, 7.9, 8.4, 0.12)
    # Porch: four piers, slab, balustrade.
    px = (x0 + x1) / 2
    front_z = -12.3 - o
    for dx in (-2.2, 2.2):
        for dz in (0.35, 2.0):
            m.box('landmark_rose', px + dx - 0.35, px + dx + 0.35, front_z - dz - 0.35, front_z - dz + 0.35, SOCLE, 3.9)
    m.box('landmark_rose', px - 2.8, px + 2.8, front_z - 2.6, front_z, 3.9, 4.3, bottom=True)
    m.box('landmark_trim', px - 2.7, px + 2.7, front_z - 2.5, front_z - 2.25, 5.05, 5.2, bottom=True)
    for k in range(9):
        m.box('landmark_trim', px - 2.6 + k * 0.62, px - 2.4 + k * 0.62, front_z - 2.45, front_z - 2.3, 4.3, 5.05, top=False)
    m.door(centre, 6.0, 0.3, 1.8, 2.9, leaf='landmark_glass')
    m.box('landmark_stone', px - 2.6, px + 2.6, front_z - 2.9, front_z, SOCLE, 0.25)
    for stations in ([1.6, 4.0, 6.6], spread(8, 21.6, 46.0)):
        for y in FLOORS:
            m.windows(front, stations, y, 1.5, 2.1)
        m.slab('landmark_stone', front, stations[0] - 1.2, stations[-1] + 1.2, 7.9, 8.4, 0.08)
    ring = OUTLINE[1:] + OUTLINE[:1]
    for a, b in zip(ring, ring[1:]):
        wall = Wall(b, a)
        count = max(1, round(wall.length / 3.6))
        for y in FLOORS:
            m.windows(wall, spread(count, 0.4, wall.length - 0.4), y, 1.5, 2.1, bars=False)
    for x in (-12, 2, 9, 14, 21):
        m.box('chimney_brick', x - 0.5, x + 0.5, -6.5, -5.5, EAVE + 0.4, EAVE + 4.0)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
