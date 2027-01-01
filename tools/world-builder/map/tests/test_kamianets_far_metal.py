"""Far tiles leave out `metal_`: what stands on top of a landmark of Kamianets must not be named so in its light model."""
import json
import re
import struct
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[4]
ASSETS = REPO / 'world/cities/kamianets/map/assets'
SKIPPED = re.compile(re.search(r'const FAR_SKIP = /(.+)/;', (
    REPO / 'tools/world-builder/map/generator/tile_world.mjs').read_text(encoding='utf-8'))[1])
sys.path.insert(0, str(ASSETS / 'old-castle'))


def tops(file):
    """Height of every material of a model."""
    blob = file.read_bytes()
    doc = json.loads(blob[20:20 + struct.unpack_from('<I', blob, 12)[0]])
    return {doc['materials'][p['material']]['name']: doc['accessors'][p['attributes']['POSITION']]['max'][1]
            for p in doc['meshes'][0]['primitives']}


@pytest.mark.parametrize('aid', [
    'sights/protection-church', 'sights/nevsky-cathedral', 'sights/george-cathedral', 'old-town/cathedral',
    'old-town/cathedral-belfry', 'old-town/trinity-church', 'old-town/trinitarian-church', 'sights/cross-church',
    'sights/nicholas-church', 'sights/petropavlivska-church', 'sights/dominican-monastery', 'sights/park-wheel'])
def test_top_stays_in_far_tiles(aid):
    heights = tops(ASSETS / aid / 'model_lod.glb')
    kept = max(top for name, top in heights.items() if not SKIPPED.match(name))
    assert kept >= max(heights.values()) - 1      # smaller tips are no more than a dot there


def test_metal_roofs_stay_in_far_tiles():
    for aid in ('special-school', 'sport-school', 'school-1', 'lyceum'):
        file, = ASSETS.glob(f'*/{aid}/model_lod.glb')
        assert any(name.startswith('far_metal_profiled') for name in tops(file)), aid


def test_a_cross_shares_no_corner_and_stays_one_piece():
    from far_metal import apart, pieces
    corners = [(3.009, 80.0, -7.5), (3.21, 80.0, -7.5), (3.21, 84.99, -7.51), (3.009, 84.99, -7.51)]
    up, flat = (0, 1, 0), (0, 0)
    quads = [tuple((corners[k], up, flat) for k in tri) for tri in ((0, 1, 2), (0, 2, 3), (2, 1, 0), (3, 2, 0))] * 3
    out = apart(quads)
    places = [p for tri in out for p, _, _ in tri]
    assert len(set(places)) == len(places)
    assert len(pieces(out)) == 1
