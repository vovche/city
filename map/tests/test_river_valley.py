"""Self-checks for the river valley worker: bank profile, atlas cards, one tiny synthetic valley.

Run: python map/tests/test_river_valley.py
No files outside a temporary directory; no network; deterministic.
"""
import json
import math
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from shapely.geometry import LineString, Point

import river_atlas
import river_bank


def check_bank():
    d = np.array([-1.6, 0.0, 0.35, 1.5, 4.0, 9.0, 15.0, 22.0, 26.0])
    low = river_bank.bank_ground(np.full(len(d), 12.0), 13.0, d)
    high = river_bank.bank_ground(np.full(len(d), 14.5), 13.0, d)
    assert abs(low[-1] - 12.0) < 1e-6, 'fade returns to terrain by the outer edge'
    assert np.allclose(high, 14.5), 'terrain above the bank profile is untouched'
    dense = np.linspace(-1.6, 26.0, 800)
    slope = np.max(np.abs(np.diff(river_bank.bank_ground(12.0, 13.0, dense)) / np.diff(dense)))
    assert slope < 0.25, f'bank stays gentle and walkable, max slope {slope:.2f}'
    banks = [{'halfWidth': 7.5, 'stations': [[-60.0, 0.0, 13.0], [0.0, 0.0, 13.0], [60.0, 0.0, 13.0]]}]
    g = river_bank.apply_banks(np.array([0.0, 0.0, 0.0]), np.array([0.0, 16.5, 40.0]),
                               np.array([12.0, 12.0, 12.0]), banks)
    assert abs(g[1] - (13.0 + 0.48)) < 0.02 and g[2] == 12.0, g
    assert river_bank.mesh_y(12.0, 13.0, 9.0) > river_bank.bank_ground(12.0, 13.0, 9.0)


def check_atlas(out):
    sizes = river_atlas.build(out)
    assert sizes['river-atlas.png'] > 100_000
    atlas = Image.open(out / 'river-atlas.png')
    assert atlas.size == (1024, 1024) and atlas.mode == 'RGBA'
    alpha = np.asarray(atlas)[..., 3]
    for name in river_atlas.CELLS:
        col, row = river_atlas.CELL_INDEX[name] % river_atlas.COLS, river_atlas.CELL_INDEX[name] // river_atlas.COLS
        cell = alpha[row * 512:(row + 1) * 512, col * 256:(col + 1) * 256]
        cover = float((cell > 128).mean())
        assert 0.25 < cover < 0.85, (name, cover)
        assert cell[0, :].max() == 0 and cell[:, 0].max() == 0, f'{name}: gutter must be transparent'
        u0, u1, v0, v1 = river_atlas.cell_uv(name)
        assert 0.0 <= u0 < u1 <= 1.0 and 0.0 <= v0 < v1 <= 1.0
    for name in ('ground-detail-meadow.png', 'ground-detail-path-gravel.png', 'ground-detail-path-dirt.png',
                 'river-wood.png'):
        im = Image.open(out / name)
        assert im.width == im.height and im.width in (128, 256), (name, im.size)


def check_valley(out):
    import river_valley
    half, grid = 4600.0, 28
    cell = 2 * half / grid
    heights = [[10.0] * (grid + 1) for _ in range(grid + 1)]
    pts = [(-200.0 + i * 1.5, -20.0) for i in range(180)]
    line = LineString(pts)
    body = {'id': 'merged-okhtyrka', 'poly': line.buffer(7.5), 'kind': 'river', 'width': 15.0,
            'pts': pts, 'level_at': lambda x, z: 10.0 + (x + 200) * 0.0005}
    groups, uvs = {}, {}

    def add_triangle(mat, a, b, c, uv=None):
        groups.setdefault(mat, []).append((a, b, c))
        if uv is not None:
            uvs.setdefault(mat, []).append([tuple(p) for p in uv])

    def terrain_at(x, z, *rest):
        gx, gz = (x + half) / cell, (z + half) / cell
        ix = min(max(int(gx), 0), grid - 1)
        iz = min(max(int(gz), 0), grid - 1)
        fx, fz = min(max(gx - ix, 0), 1), min(max(gz - iz, 0), 1)
        h00, h10, h01, h11 = heights[iz][ix], heights[iz][ix + 1], heights[iz + 1][ix], heights[iz + 1][ix + 1]
        return h00 + (h10 - h00) * fx + (h11 - h10) * fz if fz <= fx else h00 + (h01 - h00) * fz + (h11 - h01) * fx

    road = [('residential', [(20, -160), (20, 160)], 7.0), ('residential', [(-40, -160), (-40, 160)], 7.0)]
    banks = river_valley.build({
        'work': out, 'heights': heights, 'cell_x': cell, 'cell_z': cell, 'terrain_at': terrain_at,
        'half_x': half, 'half_z': half, 'water_bodies': [body], 'add_triangle': add_triangle,
        'group_uvs': uvs, 'road_segments': road,
        'drive_kinds': {'primary', 'secondary', 'tertiary', 'residential', 'unclassified',
                        'living_street', 'pedestrian', 'service'},
        'bridge_records': [{'corridor': LineString([(20, -160), (20, 160)]).buffer(5.0)}],
        'building_union': Point(1e8, 1e8).buffer(1), 'surface_polys': {'park': []},
        'mapped_forest': Point(1e8, 1e8).buffer(1),
    })
    assert len(banks) == 1 and len(banks[0]['stations']) > 5
    for mat in ('water', 'ground_wet_bank', 'green_meadow_a', 'path_river_gravel', 'river_atlas',
                'river_wood', 'pier_post', 'tree_trunk'):
        assert groups.get(mat), f'missing {mat} geometry'
    for mat, list_uvs in uvs.items():
        assert len(list_uvs) == len(groups[mat]), f'{mat}: UV list is out of step with triangles'
    manifest = json.loads((out / 'river-valley.json').read_text())
    assert manifest['format'] == 1 and manifest['bodies'][0]['halfWidthM'] == 7.5
    assert manifest['paths'] and manifest['path' if False else 'stats']['plant_cards'] > 0
    assert manifest['walk']['bankBandM'] == river_bank.BAND_M
    for tri in groups['green_meadow_a'][:20]:
        for x, y, z in tri:
            assert y >= 10.0 + river_bank.LIFT - 1e-6, 'overlay never sinks below the terrain'


if __name__ == '__main__':
    check_bank()
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        check_atlas(out)
        check_valley(out)
    print('test_river_valley: OK')
