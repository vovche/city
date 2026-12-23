"""Forest-floor gate: the solid green_forest floor may only stand where planned canopy crowns
cover the ground.

Regression for the large flat lime patches on high overviews (integrate compare2,
2026-12-15): pick-probe pixel colours of the patches hit `green_forest` on near tiles
4_4/4_5/5_4/5_5, over ground where almost no canopy triangles exist. The floor mask
(forest raster / dark-green regions) is wider than the crown mask (road and water
clearances, neighbour erosion), so bare floor triangles were left exposed.
`ground_regions.canopy_coverage` is the pure measurement build_data.py gates both
floor paths with; the far-tile half of the class (simplification merging the 33 m
floor grid into >10k m2 facets) is covered end-to-end in okh-g3.test.ts.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import ground_regions

HALF = 20.0
STEP = 10.0


def mask():
    m = np.zeros((4, 4), dtype=bool)
    m[1:3, 1:3] = True
    return m


def test_coverage_inside_and_bare_cells():
    xz = np.array([
        [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0)],        # one covered cell
        [(-20.0, -20.0), (-10.0, -20.0), (-20.0, -10.0)],  # corner cell, no crowns
    ])
    cov = ground_regions.canopy_coverage(mask(), xz, HALF, HALF, STEP)
    assert cov.tolist() == [1.0, 0.0]


def test_coverage_partial_across_the_stand_edge():
    xz = np.array([
        [(-10.0, -10.0), (10.0, -10.0), (10.0, 10.0)],  # bbox is the covered 2x2 block
        [(-20.0, -10.0), (10.0, -10.0), (10.0, 10.0)],  # 3x2 cells, 4 covered
    ])
    cov = ground_regions.canopy_coverage(mask(), xz, HALF, HALF, STEP)
    assert cov[0] == 1.0
    assert cov[1] == 4 / 6


def test_coverage_box_edge_on_a_cell_line_does_not_count_the_next_cell():
    # a 33 m terrain triangle ending exactly on a 12 m canopy grid line must not be
    # diluted by the empty cell beyond the line
    xz = np.array([[(0.0, 0.0), (10.0, 0.0), (10.0, 10.0)]])
    assert ground_regions.canopy_coverage(mask(), xz, HALF, HALF, STEP)[0] == 1.0
    assert ground_regions.canopy_coverage(mask(), np.zeros((0, 3, 2)), HALF, HALF, STEP).shape == (0,)
