"""OKH-W3-B1: analytic facade relief (nha) drawn from the atlas layouts."""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_house_facades as bhf  # noqa: E402
import build_kit_atlas as bka  # noqa: E402
import facade_relief as fr  # noqa: E402


@pytest.fixture(scope='module')
def house():
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['bun', str(HERE / 'build_materials.mjs'), tmp], check=True)
        atlas, nha = bhf.build_with_relief(Path(tmp))
        again = bhf.build_with_relief(Path(tmp))[1]
    return atlas, nha, again


@pytest.fixture(scope='module')
def kit():
    import json
    registry = json.loads((HERE.parent / 'sources/kits.json').read_text(encoding='utf-8'))
    items = [item for group in registry['items'].values() for item in group]
    atlas = Image.new('RGB', (bka.SIZE, bka.SIZE), (118, 118, 118))
    nha = np.zeros((bka.SIZE, bka.SIZE, 4), np.uint8)
    for slot in range(bka.GRID * bka.GRID):
        nha[(slot // bka.GRID) * bka.CELL:(slot // bka.GRID + 1) * bka.CELL,
            (slot % bka.GRID) * bka.CELL:(slot % bka.GRID + 1) * bka.CELL] = bka.neutral_nha()
    for item in items:
        slot = item['atlas_slot']
        col, row = slot % bka.GRID, slot // bka.GRID
        color, relief = bka.draw_cell(item)
        atlas.paste(color, (col * bka.CELL, row * bka.CELL))
        nha[row * bka.CELL:(row + 1) * bka.CELL, col * bka.CELL:(col + 1) * bka.CELL] = relief
    return atlas, nha


def test_house_openings_match_glass_colour(house):
    atlas, nha, _ = house
    assert fr.opening_mask(nha).any()
    assert bhf.opening_iou(atlas, nha) >= 0.98


def test_kit_openings_match_glass_colour(kit):
    atlas, nha = kit
    assert fr.opening_mask(nha).any()
    assert bka.opening_iou(atlas, nha) >= 0.98


def test_house_relief_is_deterministic(house):
    assert np.array_equal(house[1], house[2])


def test_house_nha_shape_and_channels(house):
    atlas, nha, _ = house
    assert nha.shape == (bhf.ATLAS_H, bhf.ATLAS_W, 4) and nha.dtype == np.uint8
    assert nha[..., 3].min() >= int(fr.AO_FLOOR * 255)  # AO never reaches zero, so alpha cannot hide data


def test_window_frames_are_raised_above_glass(house):
    _, nha, _ = house
    height = nha[..., 2]
    assert height.min() <= int(fr.H_GLASS * 255) + 1
    assert (height == round(fr.H_SILL * 255)).any()  # sills stand proud of the wall face


def test_relief_normals_point_away_from_a_step():
    h = np.full((32, 32), 0.6, np.float32)
    h[:, 16:] = 0.8                                   # raised right half
    n = fr.relief(h, radii=(1.0,), gains=(1.0,))
    # Left of the step the surface leans toward -x (normal.x < 0.5); flat areas are 128.
    assert n[16, 14, 0] < 128 and n[16, 2, 0] == 128 and n[16, 2, 1] == 128
    # AO darkens the foot of the step, not the raised side.
    assert n[16, 14, 3] < n[16, 28, 3]


def test_write_read_lossless(tmp_path):
    h = np.random.default_rng(1).random((24, 40)).astype(np.float32)
    nha = fr.relief(h)
    fr.write_nha(tmp_path / 'a-nha.webp', nha)
    assert np.array_equal(fr.read_nha(tmp_path / 'a-nha.webp'), nha)
    assert fr.nha_path('x/y/house-facades.png').name == 'house-facades-nha.webp'


@pytest.mark.parametrize('spec', bhf.TYPES, ids=lambda spec: spec[0])
@pytest.mark.parametrize('face', [0, 1, 2], ids=['street', 'yard', 'end'])
def test_window_heads_match_door_frame(spec, face, tmp_path, monkeypatch):
    from unittest.mock import Mock

    width = int(bhf.WALLS_M[face] * bhf.PX_M)
    Image.new('RGB', (width, int(bhf.WALL_H_M * bhf.PX_M))).save(tmp_path / f'{spec[0]}-{width}.png')
    rectangles = Mock(wraps=bhf.rect_m)
    monkeypatch.setattr(bhf, 'rect_m', rectangles)
    bhf.draw_wall(spec, tmp_path, face)

    frames = [call.args[3:7] for call in rectangles.call_args_list
              if call.args[-1] == fr.H_FRAME and min(call.args[5:7]) >= 1.1]
    assert len(frames) == 2
    for _, y, _, height in frames:
        assert height == (1.5 if spec[0] == 'modern-2000s' else 1.2)
        assert y + height == pytest.approx(0.85 + 2.14)
    if face == 0:
        assert any(call.args[3:7] == (2.82, 0.85, 0.96, 2.14) for call in rectangles.call_args_list)
