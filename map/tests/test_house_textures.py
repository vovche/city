"""Private-sector house textures (house_textures.py): roofs and the fence atlas."""
import hashlib
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
sys.path.insert(0, str(HERE))
import house_textures as ht  # noqa: E402


def write(tmp_path):
    ht.write(tmp_path)
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(tmp_path.glob('*.png'))}


def test_writes_expected_textures_deterministically(tmp_path):
    a = write(tmp_path / 'a')
    b = write(tmp_path / 'b')
    expected = {'roof-slate.png', 'roof-metal-red.png', 'roof-metal-brown.png',
                'roof-metal-green.png', 'roof-metal-blue.png', 'fence-atlas.png'}
    assert set(a) == expected
    assert a == b
    for name in expected:
        assert (tmp_path / 'a' / name).stat().st_size > 10_000


def test_fence_atlas_strips_and_mesh_alpha(tmp_path):
    ht.write(tmp_path)
    img = Image.open(tmp_path / 'fence-atlas.png')
    assert img.size == (512, ht.FENCE_H) and img.mode == 'RGBA'
    arr = np.asarray(img)
    # The chain-link strip is strip 2: its openings are transparent and its wire coverage stays
    # above half so the alpha-mask material survives mip levels at street distance.
    mesh = [i for i, row in enumerate(ht.FENCE_STRIP_ORDER) if row[1] == 'mesh'][0]
    y0 = mesh * ht.STRIP_PX
    alpha = arr[y0:y0 + ht.STRIP_PX, :, 3] / 255.0
    assert 0.45 <= float((alpha > 0.5).mean()) <= 0.70
    # The other strips are opaque.
    for strip, row in enumerate(ht.FENCE_STRIP_ORDER):
        if row[1] == 'mesh':
            continue
        ys = slice(strip * ht.STRIP_PX, (strip + 1) * ht.STRIP_PX)
        assert float((arr[ys, :, 3] == 255).mean()) == 1.0


def _seam_within_edges(img, axis):
    """The wrap seam is no sharper than the sharpest interior texel step (a joint or board gap)."""
    seam = np.abs(img.take(0, axis=axis) - img.take(-1, axis=axis)).mean()
    steps = np.abs(np.diff(img, axis=axis)).mean(axis=tuple(a for a in range(img.ndim) if a != axis))
    return float(seam), float(steps.max())


def test_fence_and_roof_atlas_is_periodic(tmp_path):
    ht.write(tmp_path)
    arr = np.asarray(Image.open(tmp_path / 'fence-atlas.png').convert('RGB'), np.float32)
    for strip in (0, 1, 2, 3, 4, 5, 8):
        ys = slice(strip * ht.STRIP_PX + 2, (strip + 1) * ht.STRIP_PX - 2)
        seam, sharpest = _seam_within_edges(arr[ys], axis=1)
        assert seam <= max(12.0, sharpest)
    slate = np.asarray(Image.open(tmp_path / 'roof-slate.png').convert('RGB'), np.float32)
    for axis in (0, 1):
        # The slate tile repeats one sheet of the reference photograph: its edges are the sheet
        # joints (a dark shadow line), so the seam is a joint contrast, not a random cut.
        seam, _ = _seam_within_edges(slate, axis)
        assert seam <= 60.0
    metal = np.asarray(Image.open(tmp_path / 'roof-metal-red.png').convert('RGB'), np.float32)
    assert np.abs(metal[:, 0] - metal[:, -1]).mean() < 25.0
    assert np.abs(metal[0] - metal[-1]).mean() < 12.0


def test_build_glb_maps_roof_and_fence_materials():
    src = (HERE / 'build_glb.py').read_text()
    for name in ('roof_slate_tex', 'roof_metal_red', 'roof_metal_brown', 'roof_metal_green',
                 'roof_metal_blue', 'fence_tex'):
        assert f"'{name}':" in src
    assert "ALPHA_MASK = ('sign_face', 'fence_tex', 'river_atlas')" in src
    data = build_data.source()
    assert 'house_textures.write(ROOT)' in data
    assert "house_path" in data and 'add_chimney' in data and 'add_roof_props' in data
