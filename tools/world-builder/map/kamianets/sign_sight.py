"""Can the street see a board? Crowns of trees and other houses stand between it and the reader."""
import math

import numpy as np
import shapely

# Height of a tree of scale 1 and half of its crown over that height: app/src/render/city/water/tree-tops.ts.
TREES = {'spruce': (13, 0.17), 'oak': (10.2, 0.27), 'poplar': (14, 0.1), 'birch': (11, 0.19), 'linden': (11, 0.27), 'willow': (9.4, 0.27)}
CROWN_FROM = 0.2              # of the height: below it there is only a trunk
EYE_M, BOARD_M = 1.6, 3.2     # above the ground
READERS = [(away * math.sin(a), away * math.cos(a)) for away in (8, 13, 19) for a in (-0.65, 0, 0.65)]
HALF_HIDDEN, COST = 0.5, 14.0


class Sight:
    def __init__(self, town, trees):
        kinds = np.array([TREES.get(name, (11, 0.27)) for name in trees['species']])
        rows = np.array([t[:5] for t in trees['trees']], float).reshape(-1, 5)
        height = rows[:, 3] * kinds[rows[:, 4].astype(int), 0]
        self.at, self.radius = rows[:, (0, 2)], height * kinds[rows[:, 4].astype(int), 1]
        self.low, self.high = rows[:, 1] + CROWN_FROM * height, rows[:, 1] + height
        self.town = town

    def hidden(self, wall, s, own):
        """Share of the readers before the point `s` of the wall who cannot see a board there."""
        board, ground = wall.at(s, 0.3), wall.base
        near = np.flatnonzero(((self.at - board) ** 2).sum(1) < 24 ** 2)
        blocked = 0
        for side, away in READERS:
            eye = wall.at(s + side, away)
            line = shapely.LineString([board, eye])
            if any(self.town.houses[i][1] is not own and self.town.houses[i][1].intersects(line) for i in self.town.tree.query(line)) \
                    or shapely.LineString([wall.at(s, 1.0), eye]).intersects(own):
                blocked += 1
                continue
            step = eye - board
            t = np.clip((self.at[near] - board) @ step / (step @ step), 0, 1)
            gap = np.hypot(*(self.at[near] - board - t[:, None] * step).T)
            y = ground + BOARD_M + (EYE_M - BOARD_M) * t
            blocked += bool(((gap < 0.8 * self.radius[near]) & (y > self.low[near]) & (y < self.high[near])).any())
        return blocked / len(READERS)

    def along(self, wall, own):
        """Metres along the wall and what a board there costs: nothing while half of the readers see it."""
        at = np.linspace(0, wall.length, max(2, int(wall.length / 1.5) + 1))
        return at, np.array([COST * max(0.0, self.hidden(wall, s, own) - HALF_HIDDEN) for s in at])
