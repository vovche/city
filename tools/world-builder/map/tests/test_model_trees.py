"""No tree grows through the roof of a model (map/generator/model_trees.py)."""
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import model_trees  # noqa: E402


def roof(path, height):
    """A GLB of one slab, 10 m along x and 4 m along z."""
    points = np.array([(0, height, 0), (10, height, 0), (10, height, 4), (0, height, 4)], '<f4').tobytes()
    blob = points + np.array([0, 1, 2, 0, 2, 3], '<u2').tobytes()
    doc = {'asset': {'version': '2.0'}, 'meshes': [{'primitives': [{'attributes': {'POSITION': 0}, 'indices': 1}]}],
           'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': 4, 'type': 'VEC3'},
                         {'bufferView': 1, 'componentType': 5123, 'count': 6, 'type': 'SCALAR'}],
           'bufferViews': [{'buffer': 0, 'byteOffset': 0, 'byteLength': 48},
                           {'buffer': 0, 'byteOffset': 48, 'byteLength': 12}], 'buffers': [{'byteLength': 60}]}
    text = json.dumps(doc).encode()
    text += b' ' * (-len(text) % 4)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob))
                     + struct.pack('<II', len(text), 0x4E4F534A) + text
                     + struct.pack('<II', len(blob), 0x004E4942) + blob)
    return path


def test_a_tree_under_a_roof_is_found_and_one_beside_it_or_on_a_low_terrace_is_not(tmp_path):
    place = {'x': 100, 'y': 50, 'z': 200, 'yaw': 0}
    house, terrace = roof(tmp_path / 'a.glb', 8), roof(tmp_path / 'b.glb', 1)
    rows = [[105, 50, 202, 1, 0, 0], [105, 50, 206, 1, 0, 0]]
    assert model_trees.under(rows, [(house, place)]) == [True, False]
    assert model_trees.under(rows, [(terrace, place)]) == [False, False]


def test_the_model_turns_with_its_placement(tmp_path):
    place = {'x': 0, 'y': 0, 'z': 0, 'yaw': math.pi / 2}
    house = roof(tmp_path / 'a.glb', 8)
    assert model_trees.under([[-2, 0, 5, 1, 0, 0], [5, 0, 2, 1, 0, 0]], [(house, place)]) == [True, False]
