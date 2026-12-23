"""OKH-W3-HF: the city height map gives a building's height in its own pixels, deterministically."""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import build_heightfield as hf

SIZE = 512
STEP = 2 * hf.HALF_M / SIZE


def pixel(x, z):
    return int((z + hf.HALF_M) / STEP), int((x + hf.HALF_M) / STEP)  # row, col


def quad(cx, cz, half, base, top):
    return [cx - half, cz - half, cx + half, cz - half, cx + half, cz + half, cx - half, cz + half, base, top]


def decode(rgba, meta):
    return rgba[..., 0].astype(np.float64) * meta['heightScale']


def test_building_height_in_its_pixels():
    building = quad(100.0, -200.0, 40.0, 0.0, 17.3)
    height, ground, top = hf.rasterise([building], hf.flat_terrain(0.0), SIZE)
    rgba, meta = hf.encode(height, ground, top)
    h = decode(rgba, meta)
    row, col = pixel(100.0, -200.0)
    assert abs(h[row, col] - 17.3) <= 0.5
    inside = h[row - 1:row + 2, col - 1:col + 2]
    assert np.all(np.abs(inside - 17.3) <= 0.5)
    assert h[pixel(100.0, -100.0)] == 0 and h[pixel(500.0, 500.0)] == 0


def test_height_is_above_the_terrain_not_absolute():
    slope = [[60.0 + 0.01 * j for j in range(5)] for _ in range(5)]
    terrain = {'grid': 4, 'cellX': 2300.0, 'cellZ': 2300.0, 'heights': slope}
    building = quad(0.0, 0.0, 30.0, 61.0, 61.0 + 12.0)
    height, ground, top = hf.rasterise([building], terrain, SIZE)
    rgba, meta = hf.encode(height, ground, top)
    row, col = pixel(0.0, 0.0)
    assert abs(decode(rgba, meta)[row, col] - 12.0) <= 0.5
    elevation = meta['groundMin'] + rgba[row, col, 1] / 255.0 * meta['groundRange']
    assert abs(elevation - ground[row, col]) <= meta['groundRange'] / 255.0


def test_small_footprint_still_marks_a_pixel_and_rotated_quad_fills():
    tiny = quad(-300.0, 300.0, 1.0, 0.0, 4.0)
    rotated = [0.0, -60.0, 60.0, 0.0, 0.0, 60.0, -60.0, 0.0, 0.0, 9.0]
    height, _, _ = hf.rasterise([tiny, rotated], hf.flat_terrain(0.0), SIZE)
    assert height[pixel(-300.0, 300.0)] == pytest.approx(4.0)
    assert height[pixel(0.0, 0.0)] == pytest.approx(9.0)
    assert height[pixel(50.0, 50.0)] == 0  # outside the diamond


def test_deterministic_bytes(tmp_path):
    buildings = [quad(i * 37.0 - 500, i * 11.0, 12.0 + i % 5, 0.0, 6.0 + i) for i in range(40)]
    height, ground, top = hf.rasterise(buildings, hf.flat_terrain(80.0), SIZE)
    rgba, meta = hf.encode(height, ground, top)
    a = hf.write(tmp_path / 'a', rgba, meta)
    b = hf.write(tmp_path / 'b', rgba, meta)
    assert a == b
    assert (tmp_path / 'a/heightfield.png').read_bytes() == (tmp_path / 'b/heightfield.png').read_bytes()
    assert (tmp_path / 'a/heightfield.json').read_bytes() == (tmp_path / 'b/heightfield.json').read_bytes()
    image = Image.open(tmp_path / 'a/heightfield.png')
    assert image.size == (SIZE, SIZE) and image.mode == 'RGBA'
    assert a['sha256'] == hashlib.sha256((tmp_path / 'a/heightfield.png').read_bytes()).hexdigest()


def _write_glb(path, material, positions, indices):
    """Minimal flat GLB: one node, one triangle mesh."""
    import struct as _struct
    pos = np.asarray(positions, dtype=np.float32).tobytes()
    idx = np.asarray(indices, dtype=np.uint32).tobytes()
    doc = {
        'asset': {'version': '2.0'},
        'buffers': [{'byteLength': len(pos) + len(idx)}],
        'bufferViews': [{'buffer': 0, 'byteOffset': 0, 'byteLength': len(pos)},
                        {'buffer': 0, 'byteOffset': len(pos), 'byteLength': len(idx)}],
        'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(positions), 'type': 'VEC3'},
                      {'bufferView': 1, 'componentType': 5125, 'count': len(indices), 'type': 'SCALAR'}],
        'materials': [{'name': material}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0}, 'indices': 1, 'material': 0}]}],
        'nodes': [{'mesh': 0, 'name': 'static/okhtyrka/x'}],
    }
    js = json.dumps(doc).encode()
    js += b' ' * (-len(js) % 4)
    binary = pos + idx
    binary += b'\0' * (-len(binary) % 4)
    out = b'glTF' + _struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(binary))
    out += _struct.pack('<I', len(js)) + b'JSON' + js + _struct.pack('<I', len(binary)) + b'BIN\0' + binary
    Path(path).write_bytes(out)


def test_glb_roof_marks_the_pixels_it_covers(tmp_path):
    # a 40 x 40 m flat roof at 12 m: every pixel under it reads 12 m, a road material is ignored
    roof = [[0, 12, 0], [40, 12, 0], [40, 12, 40], [0, 12, 40]]
    _write_glb(tmp_path / 'roof.glb', 'panel_gray_tex', roof, [0, 1, 2, 0, 2, 3])
    height, _, top = hf.rasterise_glb(tmp_path / 'roof.glb', hf.flat_terrain(0.0), size=512)
    step = 2 * hf.HALF_M / 512
    inner = height[int((5 + hf.HALF_M) / step):int((35 + hf.HALF_M) / step),
                   int((5 + hf.HALF_M) / step):int((35 + hf.HALF_M) / step)]
    assert inner.size and np.allclose(inner, 12.0, atol=0.01) and abs(top - 12.0) < 0.01
    _write_glb(tmp_path / 'road.glb', 'road_major', roof, [0, 1, 2, 0, 2, 3])
    assert hf.rasterise_glb(tmp_path / 'road.glb', hf.flat_terrain(0.0), size=512)[2] == 0.0


def test_wetness_keeps_water_and_fades_in_three_rings():
    mask = np.zeros((SIZE, SIZE), dtype=bool)
    mask[pixel(0.0, 0.0)] = True
    wet = hf.wetness(mask)
    row, col = pixel(0.0, 0.0)
    assert wet[row, col] == 1.0
    assert wet[row, col + 1] == hf.WET_FALLOFF[0]
    assert wet[row, col + 2] == hf.WET_FALLOFF[1]
    assert wet[row, col + 3] == hf.WET_FALLOFF[2]
    assert wet[row, col + 4] == 0.0
    assert wet[pixel(1000.0, 1000.0)] == 0.0


def test_surface_visibility_darkens_ground_next_to_a_building():
    building = quad(100.0, -200.0, 40.0, 0.0, 17.3)
    height, ground, _ = hf.rasterise([building], hf.flat_terrain(0.0), SIZE)
    sky = hf.surface_visibility(height, ground)
    at_building = sky[pixel(150.0, -200.0)]
    at_edge = sky[pixel(165.0, -200.0)]
    far = sky[pixel(-1500.0, 1500.0)]
    assert at_building < 0.92
    assert at_edge < 0.99
    assert at_building <= at_edge < far
    assert far == pytest.approx(1.0, abs=1e-4)
    rgba, meta = hf.encode(height, ground, 17.3, wet=np.ones_like(sky), sky=sky)
    assert meta['wet'] is True and meta['skyVisibility'] is True
    row, col = pixel(150.0, -200.0)
    assert rgba[row, col, 2] == 255
    assert rgba[row, col, 3] == round(float(at_building) * 255.0)
