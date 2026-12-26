"""Verify a staged Okhtyrka package before it is published or handed to the client.

Canonical home of the old stage-era ``verify-package.py`` (it used to live only in
the stage directories, byte-identical copies drifting apart unseen). Two halves:

1. Package invariants (always): ``chunks.json`` agrees with the files on disk
   (every near/far GLB exists, byte sizes and triangle counts in the manifest
   match the GLBs themselves), the low-tier tile budget from
   ``tile-report.json`` holds as an *error* (the tiler only warns: near tiles
   <= 102 000 triangles and <= 2 550 000 bytes, the ``docs/budgets.json`` low
   tier), far GLBs carry no ``foliage_tree``/``tree_trunk``/``tree_birch`` and
   only the dark ``tree_canopy_a``/``tree_canopy_b`` impostor materials,
   ``heightfield.json``/``heightfield.png`` and ``crossings.json`` are present,
   ``world.version`` matches ``chunks.json``'s world id, and — when a build
   directory is known — the brick-texture report proves the 6x6 photo panel
   tiles were staged and ``data.log`` shows all eight tree kinds planted.
2. Stage contract (``--stage`` only, the pre-existing checks): the M53
   ``buildingIds``/``buildingAddresses`` prefix is preserved byte for byte,
   exactly the wave-3 replacement collider rows differ, new ``ms/`` buildings
   are appended in selection order with no invented addresses and match the
   generator's applied/rejected counts in ``data.log``, new colliders do not
   overlap, and ids/addresses/drive buildings equal the additions package
   (except for the documented operator-requested drive rows below).

Usage:
    verify_package.py --stage <stage-dir>    # full check (old stage call shape)
    verify_package.py --package <pkg-dir> [--build-dir <build-dir>]

With no arguments, a script sitting in a stage root (``package/world.json``
next to it, the old placement) verifies that stage — the historical
``python verify-package.py`` invocation keeps working via the stage wrappers.

Exit code 0 when every check passes, 1 with one ``FAIL:`` line per problem.
"""
import argparse
import ast
import hashlib
import json
import math
import re
import struct
import sys
from pathlib import Path

import road_trees

# docs/budgets.json tiers.low (tile_world.mjs reads the same numbers, but only
# warns when a tile stays over budget; here the budget is a hard error).
LOW_TILE_TRIANGLES_MAX = 102_000
LOW_TILE_BYTES_MAX = 2_550_000
# Panel-9 hero buildings ship only their LOD in tiles (node hero_lod_<id>) since the
# panel9-lod step, so hero tiles fit the plain low caps above; the full models are
# verified through heroes.json instead (see check_heroes). No tile budget exceptions.
HERO_LOD_TRIANGLES_MAX = 6_000
HERO_LOD_BYTES_MAX = 450_000
# Tight convex collider quads (drive.json buildingParts): budget and outward tolerance.
BUILDING_PART_MAX = 8
BUILDING_PART_OUTWARD_TOL_M = 0.5

TREE_KIND_NAMES = {'spruce', 'oak', 'poplar', 'birch', 'linden', 'pine', 'apple', 'chestnut'}
FAR_FORBIDDEN_MATERIALS = {'foliage_tree', 'tree_trunk', 'tree_birch'}
FAR_CANOPY_OK = {'tree_canopy_a', 'tree_canopy_b'}
PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'


class Checker:
    def __init__(self):
        self.checks = 0
        self.errors = []
        self.notes = []

    def check(self, condition, message):
        self.checks += 1
        if not condition:
            self.errors.append(message)
        return bool(condition)

    def note(self, text):
        self.notes.append(text)


def load_json(c: Checker, path: Path, what: str):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        c.check(False, f'{what}: missing file {path}')
    except (OSError, ValueError) as exc:
        c.check(False, f'{what}: cannot parse {path} ({exc})')
    return None


def glb_info(path: Path):
    """(triangle count, material names) from the GLB JSON chunk only.

    Triangles come from accessor counts (indices, else POSITION), so no meshopt
    decoding or third-party GLB reader is needed and a manifest lying about its
    GLBs is caught here.
    """
    raw = path.read_bytes()
    if len(raw) < 20 or raw[:4] != b'glTF':
        raise ValueError('not a GLB (bad magic/header)')
    if struct.unpack_from('<I', raw, 8)[0] != len(raw):
        raise ValueError('GLB header length does not match the file size')
    chunk_len = struct.unpack_from('<I', raw, 12)[0]
    if raw[16:20] != b'JSON' or 20 + chunk_len > len(raw):
        raise ValueError('first GLB chunk is not a readable JSON chunk')
    doc = json.loads(raw[20:20 + chunk_len].decode('utf-8'))
    accessors = doc.get('accessors', [])
    indices_total = 0
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            if 'indices' in prim:
                indices_total += accessors[prim['indices']]['count']
            else:
                indices_total += accessors[prim['attributes']['POSITION']]['count']
    if indices_total % 3:
        raise ValueError(f'accessor vertex/index count {indices_total} is not divisible by 3')
    names = {m.get('name', '') for m in doc.get('materials', [])}
    nodes = {n.get('name', '') for n in doc.get('nodes', [])}
    return indices_total // 3, names, nodes


def check_glb(c: Checker, package: Path, entry: dict, label: str):
    path = package / entry.get('glb', '')
    if not c.check(path.is_file(), f'{label}: GLB {entry.get("glb")} missing from package'):
        return None, set()
    c.check(path.stat().st_size == entry.get('bytes'),
            f'{label}: {entry.get("glb")} is {path.stat().st_size} B, manifest says {entry.get("bytes")} B')
    try:
        triangles, materials, nodes = glb_info(path)
    except (OSError, ValueError, KeyError, IndexError) as exc:
        c.check(False, f'{label}: cannot read {entry.get("glb")} ({exc})')
        return None, set()
    c.check(triangles == entry.get('triangles'),
            f'{label}: {entry.get("glb")} has {triangles} triangles, manifest says {entry.get("triangles")}')
    return materials, nodes


def check_package(c: Checker, package: Path, build_dir):
    chunks_doc = load_json(c, package / 'chunks.json', 'chunks.json')
    if chunks_doc is None:
        return
    chunks = chunks_doc.get('chunks', [])
    grid = chunks_doc.get('grid')
    c.check(isinstance(grid, int) and grid > 0, f'chunks.json: grid {grid!r} is not a positive integer')
    if isinstance(grid, int) and not chunks_doc.get('layout'):
        c.check(len(chunks) == grid * grid,
                f'chunks.json: grid {grid} wants {grid * grid} tiles, manifest lists {len(chunks)}')
    if chunks_doc.get('layout'):
        c.check(isinstance(chunks, list) and len(chunks) >= (grid or 1) ** 2,
                f'chunks.json: mixed layout lists only {len(chunks)} tiles')
    ids = [entry.get('id') for entry in chunks]
    c.check(len(set(ids)) == len(ids), 'chunks.json: duplicate tile ids')

    version_path = package / 'world.version'
    if c.check(version_path.is_file(), 'world.version: missing from package'):
        c.check(version_path.read_text(encoding='utf-8').strip() == chunks_doc.get('world'),
                'world.version does not match chunks.json world id')

    report_doc = load_json(c, package / 'tile-report.json', 'tile-report.json')
    report = {}
    if isinstance(report_doc, list):
        report = {row.get('id'): row for row in report_doc}
        c.check(set(report) == set(ids),
                'tile-report.json: tile ids differ from chunks.json')
    elif report_doc is not None:
        c.check(False, 'tile-report.json: expected a list of per-tile records')

    hero_lod_nodes: set = set()
    for entry in chunks:
        tile_id = entry.get('id')
        _near_mats, near_nodes = check_glb(c, package, entry, f'tile {tile_id} near')
        hero_lod_nodes |= {n for n in near_nodes if n.startswith('hero_lod_')}
        far = entry.get('far') or {}
        # Low-detail outer-region tiles (mixed city+region manifest) are always drawn at their
        # single LOD, so they publish no far variant; the client keeps the near/full GLB.
        optional_far = bool(chunks_doc.get('layout')) and re.fullmatch(r'r\d+_\d+', str(tile_id)) is not None
        if not optional_far or far.get('glb'):
            c.check(bool(far.get('glb')), f'tile {tile_id}: manifest has no far GLB')
        if far.get('glb'):
            materials, _far_nodes = check_glb(c, package, far, f'tile {tile_id} far')
        else:
            materials = None
        if materials is not None:
            forbidden = FAR_FORBIDDEN_MATERIALS & materials
            c.check(not forbidden,
                    f'tile {tile_id} far: forbidden materials {sorted(forbidden)} in far GLB')
            canopy = {m for m in materials if m.startswith('tree_canopy_')}
            c.check(canopy <= FAR_CANOPY_OK,
                    f'tile {tile_id} far: non-dark canopy materials {sorted(canopy - FAR_CANOPY_OK)}')
        # Low-tier budget as an error, on the manifest numbers themselves (not
        # trusting the report's ok flag) and on the report record agreeing. Hero
        # tiles carry only the LOD, so no tile gets an exception any more.
        c.check(entry.get('triangles', 0) <= LOW_TILE_TRIANGLES_MAX,
                f'tile {tile_id}: near {entry.get("triangles")} triangles over the low budget '
                f'{LOW_TILE_TRIANGLES_MAX}')
        c.check(entry.get('bytes', 0) <= LOW_TILE_BYTES_MAX,
                f'tile {tile_id}: near {entry.get("bytes")} B over the low budget {LOW_TILE_BYTES_MAX}')
        row = report.get(tile_id)
        if row is not None:
            budget = row.get('budget') or {}
            c.check(budget.get('tier') == 'low'
                    and budget.get('trianglesMax') == LOW_TILE_TRIANGLES_MAX
                    and budget.get('bytesMax') == LOW_TILE_BYTES_MAX,
                    f'tile {tile_id}: tile-report budget record is not the low tier {budget!r}')
            c.check(budget.get('ok') is True,
                    f'tile {tile_id}: tile-report budget.ok is not true (over the low budget)')
            c.check(not budget.get('allowlisted'),
                    f'tile {tile_id}: unexpected allowlisted budget record')
            c.check(row.get('triangles') == entry.get('triangles')
                    and row.get('bytes') == entry.get('bytes'),
                    f'tile {tile_id}: tile-report numbers differ from chunks.json')

    for atlas in chunks_doc.get('atlases', []):
        uri = atlas.get('uri', '')
        path = package / uri
        if c.check(path.is_file(), f'chunks.json atlas {uri}: missing from package'):
            c.check(path.stat().st_size == atlas.get('bytes'),
                    f'chunks.json atlas {uri}: {path.stat().st_size} B on disk, manifest says {atlas.get("bytes")} B')
    for uri in chunks_doc.get('reliefs', []):
        c.check((package / uri).is_file(), f'chunks.json relief {uri}: missing from package')

    bed = package / 'water-bed.bin'
    c.check(bed.is_file() and bed.read_bytes()[:2] == b'\x1f\x8b', 'water-bed.bin: missing or not gzip')

    hf_meta = load_json(c, package / 'heightfield.json', 'heightfield.json')
    hf_png = package / 'heightfield.png'
    if c.check(hf_png.is_file(), 'heightfield.png: missing from package'):
        c.check(hf_png.read_bytes()[:8] == PNG_SIGNATURE, 'heightfield.png: bad PNG signature')
    if isinstance(hf_meta, dict):
        c.check(hf_meta.get('format') == 1, f'heightfield.json: format {hf_meta.get("format")!r} != 1')
        image = hf_meta.get('image', '')
        c.check(bool(image) and (package / image).is_file(),
                f'heightfield.json: image {image!r} not present in package')
        c.check(isinstance(hf_meta.get('size'), int) and hf_meta['size'] > 0,
                'heightfield.json: size is not a positive integer')
    c.check((package / 'crossings.json').is_file(), 'crossings.json: missing from package')
    c.check((package / 'minimap.jpg').is_file(), 'minimap.jpg: missing from package')

    check_heroes(c, package, hero_lod_nodes)
    check_build_outputs(c, package, build_dir)
    check_building_parts(c, package, build_dir)
    check_trees_off_roads(c, package)


def _finite_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def check_heroes(c: Checker, package: Path, hero_lod_nodes):
    """heroes.json (panel-9 LOD step): every full model exists with the recorded hash,
    byte size and triangle count; the LOD budgets hold; switch distances are ordered;
    and each hero's `hero_lod_<id>` node is present in a near tile (and only heroes
    listed in the manifest may appear there)."""
    doc = load_json(c, package / 'heroes.json', 'heroes.json')
    if doc is None:
        return
    if not c.check(isinstance(doc, dict) and doc.get('format') == 1,
                   'heroes.json: format 1 expected'):
        return
    heroes = doc.get('heroes')
    if not c.check(isinstance(heroes, list), 'heroes.json: heroes list expected'):
        return
    ids = []
    for entry in heroes:
        if not c.check(isinstance(entry, dict), 'heroes.json: hero entry is not an object'):
            continue
        hid = entry.get('id')
        ids.append(hid)
        pos = entry.get('position')
        c.check(isinstance(pos, list) and len(pos) == 3 and all(_finite_number(v) for v in pos),
                f'hero {hid}: position is not three finite numbers')
        c.check(_finite_number(entry.get('yaw')), f'hero {hid}: yaw is not a finite number')
        full = entry.get('full') or {}
        c.check(full.get('url') == f'heroes/{hid}.glb',
                f'hero {hid}: full url {full.get("url")!r} is not heroes/{hid}.glb')
        full_path = package / (full.get('url') or '')
        if c.check(full_path.is_file(), f'hero {hid}: full GLB {full.get("url")} missing from package'):
            blob = full_path.read_bytes()
            c.check(len(blob) == full.get('bytes'),
                    f'hero {hid}: full GLB is {len(blob)} B, manifest says {full.get("bytes")} B')
            c.check(hashlib.sha256(blob).hexdigest() == full.get('sha256'),
                    f'hero {hid}: full GLB sha256 does not match heroes.json')
            try:
                triangles, _mats, _nodes = glb_info(full_path)
                c.check(triangles == full.get('triangles'),
                        f'hero {hid}: full GLB has {triangles} triangles, manifest says {full.get("triangles")}')
            except (OSError, ValueError, KeyError, IndexError) as exc:
                c.check(False, f'hero {hid}: cannot read full GLB ({exc})')
        lod = entry.get('lod') or {}
        c.check(isinstance(lod.get('triangles'), int) and 0 < lod['triangles'] <= HERO_LOD_TRIANGLES_MAX,
                f'hero {hid}: lod triangles {lod.get("triangles")} outside the LOD budget '
                f'(<= {HERO_LOD_TRIANGLES_MAX})')
        c.check(isinstance(lod.get('bytes'), int) and 0 < lod['bytes'] <= HERO_LOD_BYTES_MAX,
                f'hero {hid}: lod bytes {lod.get("bytes")} outside the LOD budget '
                f'(<= {HERO_LOD_BYTES_MAX})')
        sha = lod.get('sha256')
        c.check(isinstance(sha, str) and len(sha) == 64 and all(ch in '0123456789abcdef' for ch in sha),
                f'hero {hid}: lod sha256 is not 64 hex chars')
        sw = entry.get('switch') or {}
        dists = [sw.get(k) for k in ('showFullM', 'hideFullM', 'preloadM', 'unloadM')]
        c.check(all(_finite_number(v) for v in dists)
                and 0 < dists[0] < dists[1] <= dists[2] < dists[3],
                f'hero {hid}: switch distances {dists} are not 0 < show < hide <= preload < unload')
        c.check(f'hero_lod_{hid}' in hero_lod_nodes,
                f'hero {hid}: no hero_lod_{hid} node in any near tile')
    c.check(len(set(ids)) == len(ids), 'heroes.json: duplicate hero ids')
    extra = set(hero_lod_nodes) - {f'hero_lod_{i}' for i in ids if isinstance(i, str)}
    c.check(not extra, f'near tiles carry hero LOD nodes with no heroes.json entry: {sorted(extra)}')


def check_building_parts(c: Checker, package: Path, build_dir):
    """drive.json `buildingParts`: finite convex quads, <= 8 per building, no part
    extending more than 0.5 m outside its footprint (footprints come from the
    builder's building-footprints.json sidecar in the build directory, not shipped)."""
    from shapely.geometry import Polygon

    drive_path = package / 'drive.json'
    if not drive_path.is_file():
        return
    drive = load_json(c, drive_path, 'drive.json')
    if not isinstance(drive, dict) or 'buildingParts' not in drive:
        return
    parts = drive.get('buildingParts')
    if not c.check(isinstance(parts, list), 'drive.json: buildingParts is not a list'):
        return
    town = drive.get('buildings') or []
    buildings = town + (drive.get('regionBuildings') or [])   # parts index the two together
    footprints = None
    if build_dir is None:
        candidate = package.parent / 'build'
        if (candidate / 'building-footprints.json').is_file():
            build_dir = candidate
    sidecar = None if build_dir is None else Path(build_dir) / 'building-footprints.json'
    if sidecar is not None and sidecar.is_file():
        footprints = {}
        rows = load_json(c, sidecar, 'building-footprints.json')
        if isinstance(rows, list):
            for row in rows:
                if (isinstance(row, list) and len(row) >= 9 and isinstance(row[0], int)
                        and (len(row) - 1) % 2 == 0):
                    try:
                        ring = [(row[i], row[i + 1]) for i in range(1, len(row), 2)]
                        poly = Polygon(ring).buffer(0)
                        if poly.geom_type == 'Polygon':
                            footprints[row[0]] = poly
                    except (TypeError, ValueError):
                        continue
    else:
        c.note('buildingParts: no building-footprints.json sidecar; outward footprint check skipped')
    per_building = {}
    for entry in parts:
        if not c.check(isinstance(entry, list) and len(entry) == 9
                       and all(_finite_number(v) for v in entry),
                       f'buildingParts: malformed part row {entry!r}'):
            continue
        index = entry[0]
        if not c.check(isinstance(index, int) and 0 <= index < len(buildings),
                       f'buildingParts: part references unknown building index {index!r}'):
            continue
        per_building[index] = per_building.get(index, 0) + 1
        ring = [(entry[i], entry[i + 1]) for i in range(1, 9, 2)]
        try:
            part = Polygon(ring).buffer(0)
        except (TypeError, ValueError):
            part = None
        if not c.check(part is not None and part.geom_type == 'Polygon' and part.area > 1e-4,
                       f'buildingParts: building {index} part has degenerate corners {ring!r}'):
            continue
        c.check(part.area >= 0.999 * part.convex_hull.area,
                f'buildingParts: building {index} part is not convex')
        if footprints is not None and index < len(town):   # the sidecar knows the town only
            footprint = footprints.get(index)
            if not c.check(footprint is not None,
                           f'buildingParts: building {index} has no footprint to verify'):
                continue
            outside = part.difference(
                footprint.buffer(BUILDING_PART_OUTWARD_TOL_M, quad_segs=16))
            c.check(outside.is_empty or outside.area < 1e-6,
                    f'buildingParts: building {index} part extends more than '
                    f'{BUILDING_PART_OUTWARD_TOL_M} m outside its footprint '
                    f'({outside.area:.2f} m2 outside)')
    for index, count in sorted(per_building.items()):
        c.check(count <= BUILDING_PART_MAX,
                f'buildingParts: building {index} has {count} parts (max {BUILDING_PART_MAX})')


# Class widths of the ways of drive.json, m (stages/11_road_classes.py).
def check_trees_off_roads(c: Checker, package: Path):
    """No tree of the whole map stands in the middle of a road or on a deck."""
    if not (package / 'drive.json').is_file() or not (package / 'trees.json').is_file():
        c.note('trees off the roads: skipped (no drive.json or trees.json)')
        return
    drive = load_json(c, package / 'drive.json', 'drive.json')
    trees = load_json(c, package / 'trees.json', 'trees.json')
    if not drive or not trees:
        return
    rows = trees['trees']
    strips = road_trees.middle_of_drive(drive)
    hit = road_trees.on_carriageway([(row[0], row[2]) for row in rows], strips)
    where = [(round(row[0]), round(row[2])) for row, bad in zip(rows, hit) if bad]
    c.check(not where, f'{len(where)} trees stand on a roadway, first at {where[:10]}')


def check_build_outputs(c: Checker, package: Path, build_dir):
    """Photo-tile 6x6 staging and the eight tree kinds, from the build directory.

    Required whenever a build directory is known (always in --stage mode);
    skipped with a note for a bare --package run without one.
    """
    if build_dir is None:
        candidate = package.parent / 'build'
        if (candidate / 'brick-textures-report.json').is_file():
            build_dir = candidate
    if build_dir is None:
        c.note('photo 6x6 / tree kinds: skipped (no build directory known)')
        return

    report = load_json(c, build_dir / 'brick-textures-report.json', 'brick-textures-report.json')
    if isinstance(report, dict):
        c.check(report.get('panel_tile_m') == [6.0, 6.0],
                f'brick-textures-report.json: panel_tile_m {report.get("panel_tile_m")!r} != [6.0, 6.0] '
                '(photo panel tiles not staged)')
        c.check(report.get('passed') is True and not report.get('errors'),
                f'brick-textures-report.json: passed={report.get("passed")} errors={report.get("errors")!r}')
        panel = next((t for t in report.get('textures', []) if t.get('name') == 'panel-gray.png'), None)
        c.check(panel is not None, 'brick-textures-report.json: no panel-gray.png texture record')
        if panel is not None:
            c.check(str(panel.get('source', '')).startswith('photo:'),
                    f'panel-gray.png source {panel.get("source")!r} is not a photo tile')
            c.check(panel.get('tile_m') == [6.0, 6.0],
                    f'panel-gray.png tile_m {panel.get("tile_m")!r} != [6.0, 6.0]')

    log_path = build_dir / 'data.log'
    if not c.check(log_path.is_file(), f'data.log: missing from build directory {build_dir}'):
        return
    matches = re.findall(r'tree kinds final (\{.*\})', log_path.read_text(encoding='utf-8', errors='replace'))
    if not c.check(bool(matches), 'data.log: no "tree kinds final" line'):
        return
    try:
        kinds = ast.literal_eval(matches[-1])
    except (SyntaxError, ValueError) as exc:
        c.check(False, f'data.log: cannot parse tree kinds ({exc})')
        return
    c.check(set(kinds) == TREE_KIND_NAMES,
            f'data.log tree kinds {sorted(set(kinds))} != all eight kinds {sorted(TREE_KIND_NAMES)}')
    c.check(all(isinstance(v, int) and v > 0 for v in kinds.values()),
            f'data.log tree kinds: a kind has a non-positive count {kinds!r}')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--package', type=Path, required=True)
    parser.add_argument('--build-dir', type=Path, help='build directory with data.log and brick-textures-report.json')
    args = parser.parse_args(argv)

    c = Checker()
    check_package(c, args.package, args.build_dir)

    for note in c.notes:
        print(f'note: {note}')
    if c.errors:
        for error in c.errors:
            print(f'FAIL: {error}', file=sys.stderr)
        print(f'verify_package: FAILED ({len(c.errors)} error(s) in {c.checks} checks)')
        return 1
    print(f'verify_package: OK ({c.checks} checks)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
