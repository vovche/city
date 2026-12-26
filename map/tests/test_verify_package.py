"""verify_package.py against a synthetic one-tile package.

Plain python (also collectable by pytest):  python3 map/tests/test_verify_package.py

The fixture GLBs are header + JSON chunk only: the verifier reads accessor
counts and material names from that chunk, so a 102001-triangle "tile" costs
no buffer bytes. Each mutation case rebuilds a fresh package and expects the
verifier to fail with the invariant's own message.
"""
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
VERIFY = HERE / 'verify_package.py'
PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'
ALL_KINDS = {'spruce': 3, 'oak': 2, 'poplar': 2, 'birch': 5, 'linden': 4,
             'pine': 9, 'apple': 1, 'chestnut': 2}


def write_glb(path, materials, triangles, nodes=()):
    doc = {
        'asset': {'version': '2.0'},
        'materials': [{'name': name} for name in materials],
        'nodes': [{'name': name} for name in nodes],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0}, 'material': 0}]}],
        'accessors': [{'type': 'VEC3', 'componentType': 5126, 'count': triangles * 3}],
    }
    body = json.dumps(doc).encode('utf-8')
    body += b' ' * (-len(body) % 4)
    total = 12 + 8 + len(body)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, total)
                     + struct.pack('<I4s', len(body), b'JSON') + body)


def build_package(root, *, near_tris=3, far_mats=('tree_canopy_b',), panel_tile_m=(6.0, 6.0),
                  kinds=None, heightfield_png=True, tile_id='0_0', allowlisted=None,
                  near_nodes=(), write_heroes=True):
    pkg, build = root / 'package', root / 'build'
    pkg.mkdir(parents=True)
    build.mkdir()
    write_glb(pkg / 't0.glb', ['tree_canopy_c', 'tree_trunk'], near_tris, nodes=near_nodes)
    write_glb(pkg / 't0-far.glb', list(far_mats), 3)
    near_bytes = (pkg / 't0.glb').stat().st_size
    far_bytes = (pkg / 't0-far.glb').stat().st_size
    (pkg / 'chunks.json').write_text(json.dumps({
        'format': 1, 'world': 'test-world', 'grid': 1, 'tileSize': 920,
        'origin': [-4600, -4600], 'atlases': [], 'reliefs': [],
        'chunks': [{'id': tile_id, 'glb': 't0.glb', 'bytes': near_bytes, 'triangles': near_tris,
                    'far': {'glb': 't0-far.glb', 'bytes': far_bytes, 'triangles': 3}}],
    }), encoding='utf-8')
    budget = {'tier': 'low', 'bytesMax': 2550000, 'trianglesMax': 102000, 'ok': True}
    if allowlisted is not None:
        budget['allowlisted'] = allowlisted
    (pkg / 'tile-report.json').write_text(json.dumps([{
        'id': tile_id, 'bytes': near_bytes, 'triangles': near_tris, 'budget': budget,
    }]), encoding='utf-8')
    (pkg / 'heightfield.json').write_text(json.dumps(
        {'format': 1, 'image': 'heightfield.png', 'size': 4}), encoding='utf-8')
    (pkg / 'water-bed.bin').write_bytes(b'\x1f\x8b')
    if heightfield_png:
        (pkg / 'heightfield.png').write_bytes(PNG_SIGNATURE + b'\x00' * 16)
    (pkg / 'crossings.json').write_text('{}', encoding='utf-8')
    if write_heroes:
        (pkg / 'heroes.json').write_text(json.dumps({'format': 1, 'heroes': []}), encoding='utf-8')
    (pkg / 'minimap.jpg').write_bytes(b'\xff\xd8\xff\xe0')
    (pkg / 'world.version').write_text('test-world\n', encoding='utf-8')
    (build / 'brick-textures-report.json').write_text(json.dumps({
        'panel_tile_m': list(panel_tile_m), 'passed': True, 'errors': [],
        'textures': [{'name': 'panel-gray.png', 'source': 'photo:/tiles/panel-gray.png',
                      'tile_m': list(panel_tile_m)}],
    }), encoding='utf-8')
    (build / 'data.log').write_text(
        f"tree kinds final {dict(ALL_KINDS if kinds is None else kinds)}\n", encoding='utf-8')
    return pkg, build


def run_verify(pkg, build):
    proc = subprocess.run([sys.executable, '-B', str(VERIFY), '--package', str(pkg),
                           '--build-dir', str(build)], capture_output=True, text=True)
    return proc.returncode, proc.stdout + proc.stderr


def expect_failure(name, needle, **kwargs):
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp), **kwargs)
        rc, out = run_verify(pkg, build)
        assert rc != 0, f'{name}: verifier passed a spoiled package\n{out}'
        assert needle in out, f'{name}: expected {needle!r} in verifier output\n{out}'


def test_pristine_package_passes():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp))
        rc, out = run_verify(pkg, build)
        assert rc == 0, out


def test_over_budget_tile_fails_even_when_report_says_ok():
    expect_failure('budget', 'over the low budget', near_tris=102001)


def test_hero_tile_over_plain_low_budget_fails():
    # The old panel9-int allowlist is gone: a hero tile over the plain low cap fails.
    expect_failure('hero tile budget', 'over the low budget', tile_id='5_5', near_tris=209068)


def test_allowlisted_budget_record_fails():
    expect_failure('unexpected allowlist', 'unexpected allowlisted budget record',
                   allowlisted=True)


def _write_hero(pkg, *, sha=None, triangles=117600, lod_triangles=3540, with_file=True,
                with_node=True):
    import hashlib
    hid = 'peremohy-11'
    heroes_dir = pkg / 'heroes'
    heroes_dir.mkdir(exist_ok=True)
    blob_sha = sha
    if with_file:
        write_glb(heroes_dir / f'{hid}.glb', ['concrete'], triangles)
        blob = (heroes_dir / f'{hid}.glb').read_bytes()
        blob_sha = sha or hashlib.sha256(blob).hexdigest()
        blob_bytes = len(blob)
    else:
        blob_bytes = 10
        blob_sha = sha or ('0' * 64)
    entry = {
        'id': hid, 'position': [875.758, 16.5938, 177.825], 'yaw': -0.240117,
        'full': {'url': f'heroes/{hid}.glb', 'sha256': blob_sha, 'bytes': blob_bytes,
                 'triangles': triangles},
        'lod': {'sha256': 'a' * 64, 'bytes': 378736, 'triangles': lod_triangles},
        'switch': {'preloadM': 250, 'showFullM': 120, 'hideFullM': 140, 'unloadM': 400},
    }
    (pkg / 'heroes.json').write_text(json.dumps({'format': 1, 'heroes': [entry]}), encoding='utf-8')
    return entry


def _hero_package(tmp, *, near_nodes=('hero_lod_peremohy-11',), **hero_kwargs):
    pkg, build = build_package(Path(tmp), near_nodes=near_nodes)
    _write_hero(pkg, **hero_kwargs)
    return pkg, build


def test_hero_manifest_valid_passes():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = _hero_package(tmp)
        rc, out = run_verify(pkg, build)
        assert rc == 0, out


def test_hero_bad_sha256_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = _hero_package(tmp, sha='0' * 64)
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'sha256 does not match' in out, out


def test_hero_missing_full_file_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = _hero_package(tmp, with_file=False)
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'missing from package' in out, out


def test_hero_without_tile_node_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = _hero_package(tmp, near_nodes=())
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'no hero_lod_peremohy-11 node' in out, out


def test_hero_lod_over_budget_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = _hero_package(tmp, lod_triangles=6001)
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'outside the LOD budget' in out, out


def test_missing_heroes_json_fails():
    expect_failure('heroes.json missing', 'heroes.json: missing', write_heroes=False)


def test_far_foliage_and_trunk_materials_fail():
    expect_failure('far foliage', 'forbidden materials', far_mats=('foliage_tree', 'tree_canopy_a'))
    expect_failure('far trunk', 'forbidden materials', far_mats=('tree_trunk', 'tree_canopy_b'))


def test_far_light_canopy_fails():
    expect_failure('far light canopy', 'non-dark canopy', far_mats=('tree_canopy_c',))


def test_missing_heightfield_png_fails():
    expect_failure('heightfield', 'heightfield.png: missing', heightfield_png=False)


def test_procedural_panel_tile_fails():
    expect_failure('photo 3x3', 'panel_tile_m', panel_tile_m=(3.0, 3.0))


def test_missing_tree_kind_fails():
    kinds = {k: v for k, v in ALL_KINDS.items() if k != 'apple'}
    expect_failure('tree kinds', 'tree kinds', kinds=kinds)


def _write_parts(pkg, build, footprints, parts):
    (pkg / 'drive.json').write_text(json.dumps({
        'spawn': {'x': 0, 'z': 0, 'yaw': 0}, 'terrain': {},
        'buildings': [[0, 0, 10, 0, 10, 10, 0, 10, 0, 3]],
        'buildingParts': parts,
    }), encoding='utf-8')
    (build / 'building-footprints.json').write_text(json.dumps(footprints), encoding='utf-8')


def test_building_parts_inside_footprint_pass():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp))
        _write_parts(pkg, build, [[0, 0, 0, 10, 0, 10, 10, 0, 10]],
                     [[0, 0, 0, 5, 0, 5, 10, 0, 10]])
        rc, out = run_verify(pkg, build)
        assert rc == 0, out


def test_building_part_protruding_outside_footprint_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp))
        _write_parts(pkg, build, [[0, 0, 0, 10, 0, 10, 10, 0, 10]],
                     [[0, 0, 0, 12, 0, 12, 10, 0, 10]])
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'extends more than 0.5 m outside its footprint' in out, out


def test_building_parts_over_cap_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp))
        parts = [[0, 0, 0, 2, 0, 2, 2, 0, 2]] * 9
        _write_parts(pkg, build, [[0, 0, 0, 10, 0, 10, 10, 0, 10]], parts)
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'has 9 parts' in out, out


def test_building_parts_malformed_row_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp))
        _write_parts(pkg, build, [[0, 0, 0, 10, 0, 10, 10, 0, 10]],
                     [[0, 0, 0, 5, 0, 5, 10, 0]])
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'malformed part row' in out, out


def test_building_part_without_footprint_fails():
    with tempfile.TemporaryDirectory() as tmp:
        pkg, build = build_package(Path(tmp))
        _write_parts(pkg, build, [], [[0, 0, 0, 5, 0, 5, 10, 0, 10]])
        rc, out = run_verify(pkg, build)
        assert rc != 0 and 'has no footprint to verify' in out, out


if __name__ == '__main__':
    test_pristine_package_passes()
    test_over_budget_tile_fails_even_when_report_says_ok()
    test_hero_tile_over_plain_low_budget_fails()
    test_allowlisted_budget_record_fails()
    test_hero_manifest_valid_passes()
    test_hero_bad_sha256_fails()
    test_hero_missing_full_file_fails()
    test_hero_without_tile_node_fails()
    test_hero_lod_over_budget_fails()
    test_missing_heroes_json_fails()
    test_far_foliage_and_trunk_materials_fail()
    test_far_light_canopy_fails()
    test_missing_heightfield_png_fails()
    test_procedural_panel_tile_fails()
    test_missing_tree_kind_fails()
    test_building_parts_inside_footprint_pass()
    test_building_part_protruding_outside_footprint_fails()
    test_building_parts_over_cap_fails()
    test_building_parts_malformed_row_fails()
    test_building_part_without_footprint_fails()
    print('verify_package fixture: all probes passed')
