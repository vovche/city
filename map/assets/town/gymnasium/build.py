#!/usr/bin/env python3
"""Gymnasium (way/398592909): two-storey pale brick school of the 1900s with three stepped gables.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

OUTLINE = [(25.2, -9.6), (9.1, -9.6), (9.1, -13.2), (-7.1, -13.2), (-7.1, -9.6), (-25.1, -9.6), (-25.1, 10.9), (25.2, 10.9)]
FLOOR, EAVE = 5.3, 10.2


def gable(m, wall, s0, s1, rise):
    """Brick gable above the eave with a corbelled row under the slope."""
    m.pediment('brick_white_tex', wall, s0, s1, EAVE + 0.3, rise, o=0.25, depth=2.2, roof='roof_gray')
    mid, step = (s0 + s1) / 2, (s1 - s0) / 9
    for k in (-2, -1, 0, 1, 2):
        top = EAVE + 0.35 + rise * (1 - abs(k) * 0.36) * 0.72
        m.slab('landmark_trim', wall, mid + k * step - 0.22, mid + k * step + 0.22, top - 0.9, top, 0.4, sides='lr')


def bays(m, wall, stations, grey=True):
    for s in stations:
        m.window(wall, s, 1.7, 1.25, 2.5, arch=0.25)
        m.window(wall, s, FLOOR + 1.1, 1.25, 3.0, arch=0.62)
        if grey:
            for y0, y1 in ((1.3, 4.7), (FLOOR + 0.7, EAVE - 0.6)):
                m.patch('landmark_stone', wall, [(s + 0.95, y0), (s + 1.6, y0), (s + 1.6, y1), (s + 0.95, y1)], 0.04)


def build(m):
    m.prism('landmark_stone', [(x * 1.006, z * 1.012) for x, z in OUTLINE], SOCLE, 1.0)
    m.prism('brick_white_tex', OUTLINE, 1.0, EAVE)
    for y, h, out in ((FLOOR - 0.15, 0.4, 0.14), (EAVE, 0.4, 0.4)):
        m.prism('landmark_trim', [(x + (out if x > 0 else -out), z + (out if z > 0 else -out)) for x, z in OUTLINE],
                y, y + h, bottom=True)
    m.hip_roof('roof_gray', -25.1, 25.2, -9.6, 10.9, EAVE + 0.4, 4.2)
    m.hip_roof('roof_gray', -7.1, 9.1, -13.2, 4.5, EAVE + 0.4, 3.9, gables='n', gable_mat='brick_white_tex')
    front = Wall((25.2, -9.6), (9.1, -9.6))      # Sumska street, left of the centre
    bays(m, front, [2.0, 4.4])
    bays(m, front, spread(4, 6.4, 16.0))
    gable(m, front, 0.0, 6.2, 2.9)
    right = Wall((-7.1, -9.6), (-25.1, -9.6))
    bays(m, right, spread(4, 0.4, 11.4))
    bays(m, right, [13.6, 16.0])
    gable(m, right, 11.8, 18.0, 2.9)
    centre = Wall((9.1, -13.2), (-7.1, -13.2))
    for s, w in ((3.4, 1.9), (8.1, 2.5), (12.8, 1.9)):
        m.window(centre, s, FLOOR + 0.9, w, 3.6, arch=w / 2, trim=0.28)
    for s in (2.4, 4.4, 11.8, 13.8):
        m.window(centre, s, 1.7, 1.2, 2.5, arch=0.25)
    m.door(centre, 8.1, 0.9, 1.8, 3.0, arch=0.4)
    m.box('awning_blue', -0.7, 2.7, -15.2, -13.2, 4.2, 4.4, bottom=True)
    gable(m, centre, 1.6, 14.6, 4.3)
    for wall, count in ((Wall((25.2, 10.9), (25.2, -9.6)), 6), (Wall((-25.1, -9.6), (-25.1, 10.9)), 6),
                        (Wall((-25.1, 10.9), (25.2, 10.9)), 15)):
        for s in spread(count, 0, wall.length):
            m.window(wall, s, 1.7, 1.25, 2.5, bars=False)
            m.window(wall, s, FLOOR + 1.1, 1.25, 3.0, bars=False)
    for x in (-17, -9, 12, 19):
        m.box('chimney_brick', x - 0.45, x + 0.45, -0.4, 0.6, EAVE + 2.5, EAVE + 5.6)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
