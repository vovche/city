import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import water_bed as wb  # noqa: E402


def test_profile_starts_shallow_and_reaches_the_full_depth():
    d = wb.profile(np.array([0.0, 0.5, 4.0, 8.0, 20.0]), 2.0, 8.0)
    assert d[0] == 0 and d[1] < 0.05 and d[2] == 1.0 and d[3] == d[4] == 2.0


def test_river_has_riffles_and_pools_and_holds_measured_depths():
    along = np.arange(0.0, 6000.0, 5.0)
    d = wb.river_centre_depth(along, 1.8, 3.5, 0.7, 35.0, 1.0)
    assert 0.69 < d.min() < 0.8 and 2.8 < d.max() <= 3.5 and 1.5 < d.mean() < 2.2
    x = np.array([0.0, 100.0, 2000.0])
    held = wb.with_points(np.full(3, 3.0), x, np.zeros(3), [(0.0, 0.0, 1.3)])
    assert np.allclose(held, [1.3, 1.3, 3.0])


def test_grid_survives_the_file():
    tile = np.zeros((wb.TILE_CELLS, wb.TILE_CELLS), np.uint8)
    tile[1, 2] = 40
    back = wb.decode(wb.encode({(-1, 3): tile}))
    assert np.array_equal(back[(-1, 3)], tile)
    x = (-wb.TILE_CELLS + 2.5) * wb.CELL_M
    z = (3 * wb.TILE_CELLS + 1.5) * wb.CELL_M
    assert wb.depth_at(back, x, z) == 40 * wb.STEP_M


def test_projection_is_the_one_of_the_generator():
    import build_water_bed

    setup = (Path(build_water_bed.__file__).parent / 'stages' / '01_setup.py').read_text()
    assert f'M_PER_DEG_LAT = {build_water_bed.M_PER_LAT}' in setup


def test_sounding_survives_shore_slope_and_interpolation_across_tiles():
    from types import SimpleNamespace
    from shapely.geometry import box
    from build_water_bed import rasterise

    rule = {'id': 'test', 'mean': {'value': 0.8}, 'max': {'value': 1.8},
            'river': ['test'], 'riffle': {'value': 0.6}}
    body = SimpleNamespace(geom=box(-20, -5, 20, 5), rank=1, width=10, rule=rule)
    points = {'test': [(0, 0, 2.5)]}
    tiles, _ = rasterise([body], {}, points, [])
    assert wb.depth_at(tiles, 0, 0) == 2.5
    assert 0 < wb.depth_at(tiles, 0, 4.5) < 1
    tiles, _ = rasterise([body], {}, points, [(0, 0)])
    assert np.isclose(wb.depth_at(tiles, 0, 0), wb.FORD_M)
