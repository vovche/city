# Integration adaptation (more-trees 65bfbee on the pre-W4 base): species, weights and the
# kind picker are carried over; the W4-T crossed-plane crowns (foliage_atlas, TREE_CROWNS,
# add_foliage_crown) are not on main yet and arrive with the W4 merge, so kinds 0-4 keep
# their cone/octahedra crowns in add_tree below and kinds 5-7 get cone/octahedra crowns.
TREE_KIND_NAMES = {0: 'spruce', 1: 'oak', 2: 'poplar', 3: 'birch', 4: 'linden',
                   5: 'pine', 6: 'apple', 7: 'chestnut'}
tree_kind_counts = {}

# Shared instanced-tree export contract (consumed by client/src/render/volumetric-trees.ts).
TREE_SPECIES = ['spruce', 'oak', 'poplar', 'birch', 'linden', 'willow']
TREE_KIND_TO_SPECIES = {0: 0, 5: 0, 1: 1, 7: 1, 2: 2, 3: 3, 4: 4, 6: 4}
# Species base heights at scale 1 match the client's volumetric tree shapes.
TREE_SPECIES_BASE_HEIGHT_M = fetch_meta_canopy.TREE_SPECIES_BASE_HEIGHT_M
CANOPY_CHM_PATH = Path(os.environ.get('OKHTYRKA_CANOPY_CHM',
                                      str(fetch_meta_canopy.DEFAULT_OUT)))
instanced_trees = []
# Rows [start, end) of the woods, field belts and river banks. Most of them are written as spruces
# and none is one: the game looks here to plant what really grows in such a place.
tree_row_ranges = {}


def note_tree_rows(name, start):
    """Rows from `start` to the last one stand in this kind of place; returns where the next begin."""
    tree_row_ranges[name] = [start, len(instanced_trees)]
    return len(instanced_trees)


def canopy_tree_species(x, z):
    """Deterministic mixed forest species for an instanced 12 m canopy crown."""
    r = (math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1.0
    return 0 if r < 0.55 else 1 if r < 0.85 else 3


def tree_kind_to_species(kind):
    """Map generator tree kinds 0..7 to trees.json species indices 0..5 (legacy -> linden)."""
    return TREE_KIND_TO_SPECIES.get(kind, 4)


def instanced_tree_yaw(x, z):
    """Deterministic yaw in [0, 2*pi) from a world position hash."""
    return ((math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1.0) * math.tau


# WT-136: `trees[] clear` polygons of the session. A generator tree (yard, garden, street, park,
# forest, canopy lattice, curtain, river) inside one is never placed; session trees (`add`,
# `scatter`) are exempt. Every place that makes a point tree ends in `add_tree` or
# `record_instanced_tree`, and both ask `tree_cleared` (the few non-instanced mesh-only paths
# at the end of this list ask it too). The river willows/alders (river_valley.py) make their own
# trees and get `tree_cleared` through the `river_valley.build` input.
_tree_clears = [Polygon(ring) for _id, ring in edit_tree_clears]
for _record in SITE_RECORDS:       # nor in the water, on the floors and stairs of a model that lists them
    _site = _record['site'] or {}
    if 'clear' in _site:
        _tree_clears += [Polygon(zip(row[::2], row[1::2])).buffer(0.4) for row in _site['clear']]
        _tree_clears += [LineString(zip(row[1::3], row[2::3])).buffer(row[0] + 0.4) for row in _site['decks']]
import clearings

SITES = {record['id']: record['site'] or {} for record in SITE_RECORDS}
_tree_clears += clearings.shapes(city_site.CLEARINGS, SITES)
tree_clear_zone = prep(unary_union(_tree_clears)) if _tree_clears else None
tree_clear_stats = {'cleared': 0}


# No tree on a raised road or its slopes (map/sources/embankments).
_embankment_ids = {i for entry in sources.entries('embankments')
                   for i in entry['wayIds'] + entry.get('lanes', [])}
_embankment_strip = unary_union([
    LineString([xy(lon, lat) for lon, lat in way_points(el.get('geometry'))]).buffer(13.0)
    for el in osm['elements'] if el.get('type') == 'way' and el.get('id') in _embankment_ids])
_embankment_strip = prep(_embankment_strip) if not _embankment_strip.is_empty else None


def tree_cleared(x, z):
    strip = globals().get('_embankment_strip')   # absent where a test takes this function alone
    if strip is not None and strip.contains(Point(x, z)):
        return True
    if tree_clear_zone is not None and tree_clear_zone.contains(Point(x, z)):
        tree_clear_stats['cleared'] += 1
        return True
    return False


# Open-data greenery gate (replaces photographic colour sampling): mapped green polygons
# (woodland, parks, lawns, cemeteries) always pass; elsewhere the Meta/WRI Canopy Height Map v2
# says whether a tree crown already stands in the 3 x 3 neighbourhood of the candidate spot.
_canopy_green = fetch_meta_canopy.load_canopy(CANOPY_CHM_PATH)
_mapped_green_union = unary_union([poly for _material, poly in green_polys]) if green_polys else None
_mapped_green = prep(_mapped_green_union) if _mapped_green_union is not None else None


def _chm_at(x, z):
    """Scalar bilinear sample of the local CHM grid, matching sample_chm_grid exactly.

    The vectorised helper costs a numpy round-trip per probe; tree gating asks it hundreds of
    thousands of times, so the hot path reads the same grid with plain floats.
    """
    if _canopy_green is None:
        return 0.0
    arr = _canopy_green['chm']
    x0, z0, step = _canopy_green['x0'], _canopy_green['z0'], _canopy_green['step']
    h, w = arr.shape
    if x < x0 or x > x0 + w * step or z < z0 or z > z0 + h * step:
        return 0.0
    col = min(max((x - x0) / step - 0.5, 0.0), w - 1.0)
    row = min(max((z - z0) / step - 0.5, 0.0), h - 1.0)
    if h > 1 and w > 1:
        c0 = min(int(math.floor(col)), w - 2)
        r0 = min(int(math.floor(row)), h - 2)
        tc, tr = col - c0, row - r0
        v00 = float(arr[r0, c0])
        v10 = float(arr[r0, c0 + 1])
        v01 = float(arr[r0 + 1, c0])
        v11 = float(arr[r0 + 1, c0 + 1])
        return (v00 * (1.0 - tc) + v10 * tc) * (1.0 - tr) + (v01 * (1.0 - tc) + v11 * tc) * tr
    return float(arr[min(max(int(round(row)), 0), h - 1), min(max(int(round(col)), 0), w - 1)])


def _chm_share(x, z, radius, min_height):
    if _canopy_green is None:
        return 0.0
    covered = 0
    for dx in (-radius, 0.0, radius):
        for dz in (-radius, 0.0, radius):
            if _chm_at(x + dx, z + dz) >= min_height:
                covered += 1
    return covered / 9.0


def green_share(x, z, radius=2.6):
    """Share (0..1) of green/canopy samples in a small square around (x, z)."""
    if _mapped_green is not None and _mapped_green.contains(Point(x, z)):
        return 1.0
    if _canopy_green is None:
        return 1.0
    return _chm_share(x, z, radius, fetch_meta_canopy.CANOPY_MIN_TREE_HEIGHT_M)


def record_instanced_tree(x, base, z, scale, species_idx, yaw=None, session=False):
    """Append one instanced tree; False when a session `clear` polygon removes it."""
    if not session and tree_cleared(x, z):
        return False
    if yaw is None:
        yaw = instanced_tree_yaw(x, z)
    instanced_trees.append([float(x), float(base), float(z), float(scale),
                            int(species_idx), float(yaw)])
    return True


def trees_doc_errors(doc):
    """Schema errors for trees.json documents; empty list when valid."""
    errors = []
    if not isinstance(doc, dict):
        return ['root is not an object']
    if doc.get('format') != 'bell-trees':
        errors.append(f"format {doc.get('format')!r} != 'bell-trees'")
    version = doc.get('version')
    if version != 1 or isinstance(version, bool):
        errors.append(f'version {version!r} != 1')
    if doc.get('species') != TREE_SPECIES:
        errors.append(f"species {doc.get('species')!r} != {TREE_SPECIES!r}")
    trees = doc.get('trees')
    if not isinstance(trees, list):
        errors.append('trees is not a list')
        return errors
    for i, row in enumerate(trees):
        if not isinstance(row, list) or len(row) != 6:
            errors.append(f'trees[{i}] is not a 6-element list')
            continue
        x, base, z, scale, species_idx, yaw = row
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
                   for v in (x, base, z, scale, yaw)):
            errors.append(f'trees[{i}] has a non-finite numeric field')
            continue
        if not isinstance(species_idx, int) or isinstance(species_idx, bool) \
                or not 0 <= species_idx < len(TREE_SPECIES):
            errors.append(f'trees[{i}] species index {species_idx!r} out of range')
        if scale <= 0:
            errors.append(f'trees[{i}] scale {scale!r} is not positive')
        if not 0.0 <= yaw < math.tau:
            errors.append(f'trees[{i}] yaw {yaw!r} outside [0, 2*pi)')
    return errors


def validate_trees_doc(doc):
    return not trees_doc_errors(doc)


def pick_tree_kind(x, z, weights):
    """Deterministic species by locality: weights = ((kind, weight), ...); no RNG state."""
    total = sum(w for _, w in weights)
    r = ((math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1.0) * total
    for kind, w in weights:
        if r < w:
            return kind
        r -= w
    return weights[-1][0]


# Species by place (more-trees): streets get linden/birch/chestnut/poplar, gardens apple,
# parks oak/linden, the river birch/poplar, apartment yards a mixed courtyard set.
STREET_KIND_WEIGHTS_MAIN = ((7, 30), (4, 25), (2, 20), (3, 15), (1, 10))          # chestnut linden poplar birch oak
STREET_KIND_WEIGHTS_RESIDENTIAL = ((4, 25), (3, 25), (7, 15), (2, 15), (1, 10), (6, 5), (0, 5))
PARK_KIND_WEIGHTS = ((1, 30), (4, 25), (3, 20), (7, 15), (0, 10))
YARD_KIND_WEIGHTS = ((6, 45), (4, 20), (1, 15), (3, 10), (7, 5), (0, 5))
GARDEN_KIND_WEIGHTS = ((6, 40), (1, 20), (4, 20), (3, 20))
COURTYARD_KIND_WEIGHTS = ((3, 30), (4, 25), (7, 15), (1, 15), (6, 10), (0, 5))
RIVER_KIND_WEIGHTS = ((3, 35), (2, 20), (1, 20), (4, 15), (7, 10))


# Per-tile tree budgets (920 m tiles; low tier caps near tiles at 102000 tris /
# 2550000 B). The 60/tile global cap (2026-12-15) fitted the budget but thinned the
# centre: street trees filled it first, so park/river/garden passes got almost
# nothing in dense tiles. The measured excess at the original 360 cap was tile 3_9
# alone (109150 tris, +7150 over) and almost all of it garden/yard trees (apple
# 135 of its 360 add_tree successes). So the caps are targeted where the excess
# lives: street/garden/yard get per-tile caps, courtyard keeps its own tile cap,
# park/river stay uncapped, and 360 remains only as a backstop. Editor trees
# (WT-112) bypass every cap: they are explicit user data, never a budget filler.
ADD_TREE_TILE_CAP = 420 if globals().get('OKH_INSTANCED_TREES', True) else 180
# Measured on the stage2 full build (2026-12-15): at street120/garden25/yard25 only
# tile 3_9 was over the low budget (103864 tris; bytes fine), and its probe counts
# were street 120 + garden 25 + yard 25 (all saturated, park/river/courtyard 0), so
# the street cap carries most of the cut: 60/10/10 removes ~90 trees there (~2.5k
# tris) while the centre tile 5_5 sat at 93140 tris with the wider caps.
STREET_TILE_CAP = 120 if globals().get('OKH_INSTANCED_TREES', True) else 60
GARDEN_TILE_CAP = 10
YARD_TILE_CAP = 10
ADD_TREE_PASS_CAPS = {'street': STREET_TILE_CAP, 'garden': GARDEN_TILE_CAP,
                      'yard': YARD_TILE_CAP}
add_tree_tile_counts = {}
add_tree_pass_counts = {}
add_tree_rejected = {}


def add_tree_tile_key(x, z):
    return (int(math.floor(x / 920.0)), int(math.floor(z / 920.0)))


def add_tree_pass_count(group, x, z):
    return add_tree_pass_counts.get((group, add_tree_tile_key(x, z)), 0)


tree_sites = []

def add_tree(x, z, base, scale, kind, group=None, editor=False):
    tile_key = add_tree_tile_key(x, z)
    if not editor:
        # WT-136: session `clear` zone (looked up like record_instanced_tree: isolated probes lack it).
        _cleared = globals().get('tree_cleared')
        if _cleared is not None and _cleared(x, z):
            return False
        if add_tree_tile_counts.get(tile_key, 0) >= ADD_TREE_TILE_CAP:
            add_tree_rejected['backstop'] = add_tree_rejected.get('backstop', 0) + 1
            return False
        pass_cap = ADD_TREE_PASS_CAPS.get(group) if group else None
        if pass_cap is not None and add_tree_pass_count(group, x, z) >= pass_cap:
            add_tree_rejected[group] = add_tree_rejected.get(group, 0) + 1
            return False
        add_tree_tile_counts[tile_key] = add_tree_tile_counts.get(tile_key, 0) + 1
        if group:
            key = (group, tile_key)
            add_tree_pass_counts[key] = add_tree_pass_counts.get(key, 0) + 1
    tree_kind_counts[kind] = tree_kind_counts.get(kind, 0) + 1
    tree_sites.append((x, z))
    if globals().get('OKH_INSTANCED_TREES', False):
        _record = globals().get('record_instanced_tree')
        if _record is not None:
            _species = globals().get('tree_kind_to_species')
            _record(x, base, z, scale, _species(kind) if _species is not None else 4, session=editor)
        return True
    trunk = 'tree_birch' if kind == 3 else 'tree_trunk'
    # Integration adaptation (more-trees 65bfbee on the pre-W4 base): kinds 5-7 keep the
    # incoming species and trunk sizes, but their crowns are cone/octahedra here; the
    # photo-card crowns (W4-T crossed planes) arrive with the W4 merge. Materials stay
    # tree_canopy_* so the tile_world far impostors (perf-tree-lod) still apply.
    # Tree-lite: every species except birch gets the dark tapered trunk; the trunk
    # keeps rising into the crown centre so there is no bare pole under the foliage.
    if kind == 0:
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 2.2 * scale, 0.15 * scale, 0.06 * scale)
        add_cone('tree_canopy_a', x, base + 1.6 * scale, z, 2.0 * scale, 3.6 * scale, sides=6)
        add_cone('tree_canopy_b', x, base + 3.0 * scale, z, 1.45 * scale, 2.8 * scale, sides=6)
        add_cone('tree_canopy_a', x, base + 4.2 * scale, z, 0.9 * scale, 2.2 * scale, sides=6)
    elif kind == 1:
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 3.1 * scale, 0.17 * scale, 0.07 * scale)
        add_octa('tree_canopy_b', x, base, z, 2.3 * scale, 2.0 * scale, 3.0 * scale)
        add_octa('tree_canopy_a', x + 1.2 * scale, base, z + 0.5 * scale, 1.5 * scale, 1.4 * scale, 3.4 * scale)
        add_octa('tree_canopy_a', x - 1.1 * scale, base, z - 0.4 * scale, 1.4 * scale, 1.3 * scale, 2.6 * scale)
    elif kind == 2:
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 4.2 * scale, 0.15 * scale, 0.055 * scale)
        add_octa('tree_canopy_c', x, base, z, 1.15 * scale, 2.3 * scale, 4.0 * scale)
        add_octa('tree_canopy_c', x, base, z, 0.9 * scale, 1.7 * scale, 5.6 * scale)
    elif kind == 3:
        props_kit.add_trunk(add_triangle, 'tree_birch', x, z, base, 3.4 * scale, 0.12 * scale, 0.05 * scale)
        add_octa('tree_canopy_d', x, base, z, 1.9 * scale, 1.7 * scale, 3.4 * scale)
        add_octa('tree_canopy_d', x + 0.7 * scale, base, z - 0.4 * scale, 1.25 * scale, 1.2 * scale, 4.1 * scale)
    elif kind == 5:  # pine (more-trees): tall narrow spruce of cones
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 2.7 * scale, 0.16 * scale, 0.07 * scale)
        add_cone('tree_canopy_a', x, base + 1.5 * scale, z, 1.7 * scale, 3.8 * scale, sides=6)
        add_cone('tree_canopy_b', x, base + 2.9 * scale, z, 1.25 * scale, 3.0 * scale, sides=6)
        add_cone('tree_canopy_a', x, base + 4.1 * scale, z, 0.75 * scale, 2.4 * scale, sides=6)
    elif kind == 6:  # apple (more-trees): low wide crown
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 1.9 * scale, 0.14 * scale, 0.06 * scale)
        add_octa('tree_canopy_e', x, base, z, 2.0 * scale, 1.2 * scale, 2.2 * scale)
        add_octa('tree_canopy_a', x + 0.8 * scale, base, z + 0.4 * scale, 1.2 * scale, 0.9 * scale, 2.8 * scale)
    elif kind == 7:  # chestnut (more-trees): broad oak-like crown
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 2.9 * scale, 0.17 * scale, 0.07 * scale)
        add_octa('tree_canopy_b', x, base, z, 2.4 * scale, 1.9 * scale, 2.9 * scale)
        add_octa('tree_canopy_a', x + 1.1 * scale, base, z - 0.4 * scale, 1.6 * scale, 1.4 * scale, 3.3 * scale)
        add_octa('tree_canopy_a', x - 1.0 * scale, base, z + 0.4 * scale, 1.3 * scale, 1.2 * scale, 2.7 * scale)
    else:  # kind 4 (linden) and any legacy kind from edits
        props_kit.add_trunk(add_triangle, trunk, x, z, base, 2.4 * scale, 0.15 * scale, 0.06 * scale)
        add_octa('tree_canopy_e', x, base, z, 1.7 * scale, 1.5 * scale, 2.4 * scale)
        add_octa('tree_canopy_a', x + 0.7 * scale, base, z + 0.3 * scale, 1.0 * scale, 0.9 * scale, 3.0 * scale)
    return True

# street trees along residential/secondary roads (more-trees: both sides, 32 m,
# green-gated, species by street class; per-tile cap protects the heavy centre tiles)
STREET_TREE_CAP = 5000
# STREET_TILE_CAP (per-tile street cap) is defined with the other add_tree caps above.
for kind, pts, width in road_segments:
    if trees >= STREET_TREE_CAP:
        break
    if kind not in STREET_TREE_KINDS:
        continue
    weights = STREET_KIND_WEIGHTS_MAIN if kind in ('secondary', 'tertiary') else STREET_KIND_WEIGHTS_RESIDENTIAL
    for side in (1, -1):
        for index, (x, z) in enumerate(along_line(pts, 32, side * (width / 2 + 3.8))):
            if trees >= STREET_TREE_CAP:
                break
            x += ((int(abs(x * 3 + z * 11)) % 9) - 4) * 0.35
            z += ((int(abs(x * 5 + z * 7)) % 9) - 4) * 0.35
            # Cheap cap pre-check (after the jitter, in add_tree's tile grid) before the
            # blocked() gate: a saturated tile must not pay for it per candidate. Street trees
            # stand along mapped residential/secondary streets regardless of canopy height.
            if add_tree_pass_count('street', x, z) >= STREET_TILE_CAP:
                continue
            if blocked(x, z):
                continue
            if any(math.hypot(x - lx, z - lz) < 1.5 for lx, lz in lamp_sites):
                continue
            base = terrain_at(x, z, heights, cell_x, cell_z)
            scale = 0.85 + ((int(x * 13 + z * 7) & 7) / 7) * 0.5
            if not add_tree(x, z, base, scale, pick_tree_kind(x, z, weights), group='street'):
                continue
            trees += 1

# WT-112: trees planted in the editor session; the size comes from the position, like street trees.
# Explicit user data: planted outside every per-tile cap (editor=True), never dropped
# because an earlier pass filled the tile.
editor_trees_planted = 0
for _tx, _tz, _kind, *_scale in edit_trees:
    if add_tree(_tx, _tz, terrain_at(_tx, _tz, heights, cell_x, cell_z),
                _scale[0] if _scale else 0.85 + ((int(abs(_tx * 13 + _tz * 7)) & 7) / 7) * 0.5, _kind, editor=True):
        trees += 1
        editor_trees_planted += 1
print('editor trees planted', editor_trees_planted, 'of', len(edit_trees), flush=True)

# WT-136: `trees[] scatter`. Points are deterministic (`scatter_points`); roads, buildings, water and
# rails are skipped (not replaced). Like `add`, these trees ignore the per-tile caps and `clear` zones.
scatter_stats = {'wanted': 0, 'planted': 0, 'skipped': 0}
# The private-sector infill houses never reach `building_polys` (only their drive rows), so `blocked()`
# does not know them; a scatter would plant trees inside them.
infill_house_polys = [Polygon([(_row[_k], _row[_k + 1]) for _k in (0, 2, 4, 6)]) for _row in infill_house_rows]
infill_house_obstacle = prep(unary_union(infill_house_polys).buffer(0.4)) if infill_house_polys else None


def scatter_site_blocked(x, z):
    """True where a `scatter` point is skipped: road, any building (OSM, added or infill), water, rails."""
    if blocked(x, z):
        return True
    pt = Point(x, z)
    return any(obstacle is not None and obstacle.contains(pt)
               for obstacle in (infill_house_obstacle, water_obstacle_infill, rail_obstacle_infill))


for _sid, _ring, _kind, _per_ha in edit_tree_scatters:
    for _tx, _tz in scatter_points(_sid, _ring, _per_ha):
        scatter_stats['wanted'] += 1
        if scatter_site_blocked(_tx, _tz):
            scatter_stats['skipped'] += 1
            continue
        if add_tree(_tx, _tz, terrain_at(_tx, _tz, heights, cell_x, cell_z),
                    0.85 + ((int(abs(_tx * 13 + _tz * 7)) & 7) / 7) * 0.5, _kind, editor=True):
            trees += 1
            scatter_stats['planted'] += 1
print('session tree scatter', scatter_stats, flush=True)
