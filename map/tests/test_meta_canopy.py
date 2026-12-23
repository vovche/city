"""Unit tests for the Meta/WRI canopy fetcher, cache and tree-height enrichment (fixtures only).

Run: python map/tests/test_meta_canopy.py
No network; writes only inside a temporary directory.
"""
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import fetch_meta_canopy as fmc  # noqa: E402


def test_local_grid_and_sampling_conventions():
    chm = np.array([[0, 10], [20, 30]], dtype=np.uint8)
    x0, z0, step = 0.0, 0.0, 10.0
    # Integer sample lands on a pixel centre.
    assert fmc.sample_chm_grid(chm, x0, z0, step, [5.0], [5.0])[0] == 0.0
    assert fmc.sample_chm_grid(chm, x0, z0, step, [15.0], [5.0])[0] == 10.0
    assert fmc.sample_chm_grid(chm, x0, z0, step, [5.0], [15.0])[0] == 20.0
    # Midpoint averages the four surrounding centres.
    mid = fmc.sample_chm_grid(chm, x0, z0, step, np.array([10.0]), np.array([10.0]))[0]
    assert abs(mid - 15.0) < 1e-6, mid
    # Outside the grid is 0 (no data -> generator fallback).
    assert fmc.sample_chm_grid(chm, x0, z0, step, [-1.0], [5.0])[0] == 0.0
    assert fmc.sample_chm_grid(chm, x0, z0, step, [20.01], [5.0])[0] == 0.0
    # bbox grid wraps the box on step multiples and gives enough pixels.
    gx0, gz0, nx, nz = fmc.grid_from_bbox(50.311, 50.312, 34.886, 34.888, 10.0)
    assert gx0 % 10.0 == 0 and gz0 % 10.0 == 0
    assert nx * 10.0 > 100 and nz * 10.0 > 100


def test_canopy_height_rule_threshold_clamp_and_fallback():
    base = fmc.TREE_SPECIES_BASE_HEIGHT_M
    assert base[0] > base[5] > 0
    # Below the 2.5 m CHM noise floor keeps the generator scale.
    assert fmc.canopy_tree_scale(1.2, 0, 0.83, base) == 0.83
    assert fmc.canopy_tree_scale(None, 4, 1.4, base) == 1.4
    # Canopy height divides by the species base height.
    got = fmc.canopy_tree_scale(12.0, 0, 0.5, base)
    assert abs(got - 12.0 / base[0]) < 1e-12
    got = fmc.canopy_tree_scale(15.0, 1, 0.5, base)
    assert abs(got - 15.0 / base[1]) < 1e-12
    # Clamped to the documented scale bounds.
    assert fmc.canopy_tree_scale(60.0, 5, 0.5, base) == fmc.CANOPY_TREE_SCALE_MAX
    assert fmc.canopy_tree_scale(2.6, 2, 0.5, base, min_scale=0.8) == 0.8


def test_apply_canopy_heights_mutates_only_covered_rows():
    # 6x6 cells at 10 m: west half = 1 m (below threshold), east half = 12 m.
    chm = np.full((6, 6), 1, dtype=np.uint8)
    chm[:, 3:] = 12
    canopy = {'chm': chm, 'x0': 0.0, 'z0': 0.0, 'step': 10.0}
    trees = [
        [5.0, 1.0, 5.0, 0.9, 0, 0.1],      # centre in low canopy -> fallback
        [35.0, 2.0, 5.0, 0.5, 0, 0.2],     # 12 m spruce -> 12/13
        [45.0, 3.0, 5.0, 0.6, 2, 0.3],     # 12 m poplar -> 12/14
        [500.0, 4.0, 500.0, 0.7, 5, 0.4],  # outside crop -> fallback
    ]
    before = [row[3] for row in trees]
    stats = fmc.apply_canopy_heights(trees, canopy)
    assert stats['total'] == 4 and stats['used'] == 2 and stats['fallback'] == 2
    assert trees[0][3] == before[0]
    assert abs(trees[1][3] - 12.0 / fmc.TREE_SPECIES_BASE_HEIGHT_M[0]) < 1e-12
    assert abs(trees[2][3] - 12.0 / fmc.TREE_SPECIES_BASE_HEIGHT_M[2]) < 1e-12
    assert trees[3][3] == before[3]
    # Metadata columns untouched, deterministic on repeat.
    assert [row[:3] + row[4:] for row in trees] == [
        [5.0, 1.0, 5.0, 0, 0.1], [35.0, 2.0, 5.0, 0, 0.2],
        [45.0, 3.0, 5.0, 2, 0.3], [500.0, 4.0, 500.0, 5, 0.4]]
    again = [row[:] for row in trees]
    fmc.apply_canopy_heights(again, canopy)
    assert again == trees


def _write_fixture_crop(crop_path, bbox, step):
    import rasterio
    from rasterio.transform import Affine
    lat_min, lat_max, lon_min, lon_max = bbox
    x0, z0, nx, nz = fmc.grid_from_bbox(lat_min, lat_max, lon_min, lon_max, step)
    x1, z1 = x0 + nx * step, z0 + nz * step
    left, top = fmc.lonlat_to_mercator(*fmc.lonlat(x0, z0))
    right, bottom = fmc.lonlat_to_mercator(*fmc.lonlat(x1, z1))
    left, top, right, bottom = float(left), float(top), float(right), float(bottom)
    pad = 12.0
    res = 2.0
    width = int(math.ceil((right - left + 2 * pad) / res))
    height = int(math.ceil((top - bottom + 2 * pad) / res))
    transform = Affine.translation(left - pad, top + pad) * Affine.scale(res, -res)
    cols = np.arange(width, dtype=np.float64)
    row_vals = np.clip(np.rint(5.0 + 18.0 * cols / max(1, width - 1)), 0, 255).astype(np.uint8)
    src = np.repeat(row_vals[None, :], height, axis=0)
    with rasterio.open(
        crop_path, 'w', driver='GTiff', height=height, width=width, count=1,
        dtype='uint8', crs='EPSG:3857', transform=transform,
    ) as ds:
        ds.write(src, 1)
    return x0, z0, nx, nz


def test_fetch_uses_cached_crop_then_cached_npz_without_network():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        out_path = tmp / 'okhtyrka-chm-v2.npz'
        crop_path = fmc.crop_path_for(out_path)
        bbox = (50.3110, 50.3120, 34.8860, 34.8880)
        step = 10.0
        x0, z0, nx, nz = _write_fixture_crop(crop_path, bbox, step)
        assert crop_path.is_file()
        kwargs = dict(out_path=out_path, step=step,
                      url='https://invalid.example/should-not-be-fetched.tif',
                      lat_min=bbox[0], lat_max=bbox[1], lon_min=bbox[2], lon_max=bbox[3])
        stats = fmc.fetch_meta_canopy(**kwargs)
        assert stats['source'] == 'crop-cache' and stats['cached'] is True
        assert stats['shape'] == (nz, nx)
        assert stats['x0'] == x0 and stats['z0'] == z0
        assert stats['min'] >= 5 and stats['max'] > stats['min']
        assert out_path.is_file() and crop_path.is_file()

        canopy = fmc.load_canopy(out_path)
        assert canopy is not None and canopy['step'] == step
        mid = canopy['chm'][:, canopy['chm'].shape[1] // 2].mean()
        left = canopy['chm'][:, :canopy['chm'].shape[1] // 4].mean()
        right = canopy['chm'][:, -canopy['chm'].shape[1] // 4:].mean()
        assert left < mid < right, (left, mid, right)

        # Drop the crop: second call must reuse the NPZ cache without network.
        first_chm = canopy['chm'].copy()
        crop_path.unlink()
        stats2 = fmc.fetch_meta_canopy(**kwargs)
        assert stats2['source'] == 'npz-cache' and stats2['cached'] is True
        assert stats2['min'] == stats['min'] and stats2['max'] == stats['max']
        assert np.array_equal(fmc.load_canopy(out_path)['chm'], first_chm)
        assert not crop_path.exists()

        # Corrupt/missing files degrade to None (generator keeps its fallback rule).
        assert fmc.load_canopy(tmp / 'missing.npz') is None
        bad = tmp / 'bad.npz'
        bad.write_bytes(b'not an npz')
        assert fmc.load_canopy(bad) is None
        try:
            fmc.load_canopy(tmp / 'missing.npz', required=True)
            raise AssertionError('required load must raise')
        except FileNotFoundError:
            pass


def test_cache_metadata_mismatch_is_ignored():
    with tempfile.TemporaryDirectory() as tmp:
        out_path = Path(tmp) / 'chm.npz'
        chm = np.full((4, 4), 7, dtype=np.uint8)
        fmc._write_npz(out_path, chm, 0.0, 0.0, 4, 4, 2.0,
                       50.268, 50.352, 34.832, 34.962, fmc.CHM_URL)
        assert fmc._cached_npz_matches(out_path, 2.0, 50.268, 50.352,
                                       34.832, 34.962, fmc.CHM_URL) is not None
        assert fmc._cached_npz_matches(out_path, 4.0, 50.268, 50.352,
                                       34.832, 34.962, fmc.CHM_URL) is None
        assert fmc._cached_npz_matches(out_path, 2.0, 50.268, 50.352,
                                       34.832, 34.962, 'https://other/tile.tif') is None


if __name__ == '__main__':
    test_local_grid_and_sampling_conventions()
    test_canopy_height_rule_threshold_clamp_and_fallback()
    test_apply_canopy_heights_mutates_only_covered_rows()
    test_fetch_uses_cached_crop_then_cached_npz_without_network()
    test_cache_metadata_mismatch_is_ignored()
    print('test_meta_canopy: OK')
