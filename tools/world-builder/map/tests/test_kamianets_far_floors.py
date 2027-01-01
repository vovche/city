"""The game stands people on every `floor_` of a tile: the coarse far models of Kamianets must have none."""
import json
import struct
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[4] / 'world/cities/kamianets/map/assets'


def test_far_models_have_no_walkable_floor():
    files = sorted(ASSETS.glob('*/*/model_lod.glb'))
    assert files
    walked = []
    for file in files:
        blob = file.read_bytes()
        doc = json.loads(blob[20:20 + struct.unpack_from('<I', blob, 12)[0]])
        if any(m['name'].startswith('floor_') for m in doc['materials']):
            walked.append(file.parent.name)
    assert not walked
