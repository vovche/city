#!/usr/bin/env python3
"""Former district school (way/443081844): long yellow one-storey house with a four-column portico.

Usage: python3 build.py [--out other.glb]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from landmark_kit import SOCLE, Wall, main, spread  # noqa: E402

OUTLINE = [(-22.9, 7.1), (18.4, 7.1), (18.5, -9.7), (3.8, -9.7), (0.3, -7.6), (-0.2, -4.1), (-14.9, -4.8), (-22.9, -1.9)]
EAVE = 5.0


def build(m):
    m.prism('landmark_brick', [(x + (0.12 if x > 0 else -0.12), z + (0.12 if z > 0 else -0.12)) for x, z in OUTLINE], SOCLE, 0.75)
    m.prism('landmark_plaster', OUTLINE, 0.75, EAVE)
    m.prism('landmark_trim', [(x + (0.35 if x > 0 else -0.35), z + (0.35 if z > 0 else -0.35)) for x, z in OUTLINE],
            EAVE - 0.1, EAVE + 0.3, bottom=True)
    m.hip_roof('roof_brown', -22.9, 6, -3.6, 7.1, EAVE + 0.3, 2.7, gables='e')
    m.hip_roof('roof_brown', 1.5, 18.4, -9.7, 7.1, EAVE + 0.3, 4.1)
    front = Wall((-22.9, 7.1), (18.4, 7.1))      # Uspenska square
    # Two end pavilions of the old part: one tall arched window under a small pediment.
    for s0, s1 in ((0.0, 5.8), (21.4, 25.2)):
        m.slab('landmark_plaster', front, s0, s1, 0.75, EAVE + 0.2, 0.3)
        m.slab('landmark_trim', front, s0, s1, EAVE - 0.05, EAVE + 0.35, 0.5)
        m.pediment('landmark_trim', front, s0 - 0.2, s1 + 0.2, EAVE + 0.35, 1.25, o=0.5, depth=2.4, roof='roof_brown')
        mid = (s0 + s1) / 2
        w = 0.75
        m.patch('landmark_trim', front, [(mid - w, 1.2), (mid + w, 1.2), (mid + w, 3.5), (mid + 0.5, 4.2), (mid - 0.5, 4.2), (mid - w, 3.5)], 0.36)
        m.patch('landmark_glass', front, [(mid - 0.5, 1.45), (mid + 0.5, 1.45), (mid + 0.5, 3.4), (mid + 0.3, 3.9), (mid - 0.3, 3.9), (mid - 0.5, 3.4)], 0.4)
    # Portico on the axis of the old part.
    p0, p1, depth = 9.0, 17.6, 2.6
    x0, x1, z = -22.9 + p0, -22.9 + p1, 7.1
    m.box('landmark_brick', x0 - 0.4, x1 + 0.4, z, z + depth + 0.5, SOCLE, 0.6)
    m.box('landmark_brick', x0 + 2, x1 - 2, z + depth, z + depth + 1.3, SOCLE, 0.3)
    for k in range(4):
        m.column('landmark_trim', x0 + 0.5 + k * (p1 - p0 - 1.0) / 3, z + depth - 0.2, 0.6, 4.75, 0.33)
    m.box('landmark_trim', x0 - 0.1, x1 + 0.1, z, z + depth + 0.25, 4.93, 5.6, bottom=True)
    m.pediment('landmark_plaster', front, p0 - 0.2, p1 + 0.2, 5.6, 1.7, o=depth + 0.3, depth=depth + 4.0, roof='roof_brown')
    m.door(front, 13.3, 0.6, 1.8, 3.2)
    m.windows(front, [10.6, 16.0], 1.5, 1.2, 2.4)
    m.windows(front, [7.4, 19.5], 1.5, 1.2, 2.4)
    m.windows(front, spread(5, 26.0, 41.0), 1.5, 2.0, 2.3)
    for wall, count in ((Wall((18.4, 7.1), (18.5, -9.7)), 5), (Wall((18.5, -9.7), (3.8, -9.7)), 4),
                        (Wall((-0.2, -4.1), (-14.9, -4.8)), 4), (Wall((-22.9, -1.9), (-22.9, 7.1)), 2)):
        m.windows(wall, spread(count, 0.3, wall.length - 0.3), 1.5, 1.3, 2.3, bars=False)


if __name__ == '__main__':
    main(Path(__file__).resolve().parent, build)
