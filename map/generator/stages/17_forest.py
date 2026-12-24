# Preserve the existing mixed trees in parks and grass.
farmland_ids = {id(poly) for poly in farmland_polys}
for material, poly in green_polys:
    # farmland is open ground; its lone grid trees looked like a plantation from the air
    if material == 'green_forest' or id(poly) in farmland_ids:
        continue
    spacing = 30 if material in ('green_park', 'green_cemetery') else 46
    per_polygon_cap = 420 if material in ('green_park', 'green_cemetery') else 280
    minx, minz, maxx, maxz = poly.bounds
    seed = int(minx * 7 + minz * 13) & 0xffff
    count = 0
    for x in np.arange(minx + spacing * 0.5, maxx, spacing):
        for z in np.arange(minz + spacing * 0.5, maxz, spacing):
            jitter_x = ((seed + int(x * 3 + z * 11)) % 17 - 8) * 0.3
            jitter_z = ((seed + int(x * 5 + z * 7)) % 19 - 9) * 0.3
            px, pz = x + jitter_x, z + jitter_z
            if not poly.contains(Point(px, pz)) or blocked(px, pz):
                continue
            if material == 'green_park' and green_share(px, pz, 3.0) < 0.5:
                continue
            base = terrain_at(px, pz, heights, cell_x, cell_z)
            scale = 0.8 + ((seed + int(px + pz)) % 9) / 9 * 0.7
            kind = pick_tree_kind(px, pz, PARK_KIND_WEIGHTS) if material in ('green_park', 'green_cemetery') \
                else (seed + count) % 5
            if not add_tree(px, pz, base, scale, kind):
                continue
            trees += 1
            count += 1
            if count > per_polygon_cap:
                break
        if count > per_polygon_cap:
            break

print('sidewalks/markings/lamps/trees', markings, lamps, trees, flush=True)

# Classify the forest once, then use the same mask for trees, canopy and ground.
# Only mapped woodland (OSM landuse/natural) counts: no unlicensed imagery decides where a
# stand is planted.
mapped_forest = unary_union([poly for material, poly in green_polys if material == 'green_forest'])
forest_exclusions = unary_union([
    road_union_infill, building_union, *rail_parts, *farmland_polys,
    *(body['poly'] for body in water_bodies),
    *(Polygon(list(zip(building[:8:2], building[1:8:2]))) for building in drive_buildings
      if len(building) == 10),
]).buffer(2.8)
town_residential = unary_union([town_union, *residential_polys])
for geometry in (mapped_forest, forest_exclusions, town_residential):
    shapely.prepare(geometry)

def forest_ground(x, z):
    return terrain_at(x, z, heights, cell_x, cell_z)


FOREST_CANOPY_MIN_M = 2.5
FOREST_CANOPY_SHARE = 0.25


def forest_sample(x, z):
    """True inside mapped woodland, or where the open canopy height map shows a closed stand
    outside town and residential land (the open-data replacement for dark-green photo sampling)."""
    if shapely.intersects_xy(forest_exclusions, x, z):
        return False
    if shapely.intersects_xy(mapped_forest, x, z):
        return True
    if shapely.intersects_xy(town_residential, x, z):
        return False
    return _chm_share(x, z, 2.4, FOREST_CANOPY_MIN_M) >= FOREST_CANOPY_SHARE


def forest_pine(x, z, height, rng, detailed):
    base = forest_ground(x, z)
    width = height * rng.uniform(0.13, 0.18)
    angle = rng.uniform(0, math.tau)
    if detailed:
        tiers = ((0.27, 0.48, 1, 'tree_canopy_a'),
                 (0.47, 0.40, 0.74, 'tree_canopy_b'),
                 (0.67, 0.33, 0.43, 'tree_canopy_a'))
        sides = 7   # WT-73: was 10; the crown stays a three-tier cone
    else:
        tiers = ((0.28, 0.57, 1, 'tree_canopy_b'), (0.58, 0.42, 0.59, 'tree_canopy_a'))
        sides = 7
    lean_x, lean_z = rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7)
    # Integration adaptation (more-trees 65bfbee on the pre-W4 base): the photo-card pine
    # crown needs the W4-T foliage atlas, which is not on main yet; keep the cone tiers
    # and only the kind-5 counting from more-trees. The photo crown arrives with W4.
    if OKH_INSTANCED_TREES:
        if record_instanced_tree(x, base, z, height / 6.5, tree_kind_to_species(5)):
            tree_kind_counts[5] = tree_kind_counts.get(5, 0) + 1
        return
    if tree_cleared(x, z):   # WT-136: the mesh path asks the session `clear` zone itself
        return
    tree_kind_counts[5] = tree_kind_counts.get(5, 0) + 1
    if detailed:
        props_kit.add_trunk(add_triangle, 'tree_trunk', x, z, base, height * 0.47,
                            height * 0.027, height * 0.012, sides=3)
    for start, rise, radius, material in tiers:
        add_cone(material, x + lean_x * start, base + height * start, z + lean_z * start,
                 width * radius, height * rise, sides=sides, rotation=angle,
                 lean=(lean_x * rise, lean_z * rise))


forest_rng = random.Random(31029)
drive_kinds = SIDEWALK_KINDS | {'motorway_link', 'trunk_link', 'primary_link', 'secondary_link',
                               'tertiary_link', 'service', 'track', 'road'}
forest_roads = [(pts, width) for kind, pts, width in road_segments if kind in drive_kinds]
drive_area = unary_union([LineString(pts).buffer(width / 2) for pts, width in forest_roads])
ROAD_TREE_CLEARANCE_M = 6.0  # WT-79: no trunk closer than this to the road edge
road_guard = drive_area.buffer(ROAD_TREE_CLEARANCE_M)
shapely.prepare(road_guard)
near_drive = drive_area.buffer(10)   # WT-79: was 40 (an 80 m treeless band); forest starts ~10 m from the asphalt
deep_drive = drive_area.buffer(150)
# WT-76 lever 4: detailed pines out to ~70 m of the axis and a thinned transition ring out to 220 m.
pine_zone = drive_area.buffer(85)
outer_drive = drive_area.buffer(220)
EDGE_FIRST_ROW_M = 7.5      # WT-79: first row 7.5 m from the verge, jitter +-1.4 -> trunk >= 6 m from the asphalt
EDGE_ROWS_BASE = 4          # rows every 8 m from the verge (before WT-76 this was all)
EDGE_ROWS_FAR = 8           # WT-76: rows 4..7 reach ~62 m beyond the verge, thinned
EDGE_FAR_KEEP = 0.07
EDGE_FAR_TILE_CAP = 35      # far-row pines per 920 m tile (tile budget)
far_row_pines = {}
OUTER_RING_KEEP_DIVISOR = 8
for geometry in (near_drive, deep_drive, pine_zone, outer_drive):
    shapely.prepare(geometry)

# The detailed density is local to selected stands. Drawing every eligible
# kilometre at roadside density would exhaust the world geometry budget.
def forest_stand(x, z, size, divisor):
    i, j = math.floor(x / size), math.floor(z / size)
    return ((i * 73856093) ^ (j * 19349663)) % divisor == 0


edge_pines = 0
edge_positions = {}
site_start = len(instanced_trees)
for pts, width in forest_roads:
    for side in (-1, 1):
        for row in range(EDGE_ROWS_FAR):
            for x, z in along_line(pts, 5.6, side * (width / 2 + EDGE_FIRST_ROW_M + row * 8)):
                x += forest_rng.uniform(-1.4, 1.4)
                z += forest_rng.uniform(-1.4, 1.4)
                if row >= EDGE_ROWS_BASE and forest_rng.random() >= EDGE_FAR_KEEP:
                    continue
                far_tile = (int((x + HALF_X) // 920.0), int((z + HALF_Z) // 920.0))
                if row >= EDGE_ROWS_BASE and far_row_pines.get(far_tile, 0) >= EDGE_FAR_TILE_CAP:
                    continue
                if not (shapely.intersects_xy(mapped_forest, x, z) or forest_stand(x, z, 80, 50)):
                    continue
                if abs(x) >= HALF_X or abs(z) >= HALF_Z or not forest_sample(x, z):
                    continue
                if not shapely.intersects_xy(pine_zone, x, z) or blocked(x, z):
                    continue
                if shapely.intersects_xy(road_guard, x, z):
                    continue
                if near_center(edge_positions, x, z, 4.5):
                    continue
                slope = math.hypot(forest_ground(x + 1, z) - forest_ground(x - 1, z),
                                   forest_ground(x, z + 1) - forest_ground(x, z - 1)) / 2
                if slope > math.tan(math.radians(35)):
                    continue
                forest_pine(x, z, forest_rng.uniform(12, 18), forest_rng, detailed=True)
                if row >= EDGE_ROWS_BASE:
                    far_row_pines[far_tile] = far_row_pines.get(far_tile, 0) + 1
                edge_positions.setdefault(_center_key(x, z), []).append((x, z))
                edge_pines += 1

# The forest mask is sampled more finely than the canopy grid so the coarse proxies stay
# within observed stands. Vectorised over the whole grid (the scalar forest_sample above
# answers the same question for the few hundred edge-pine probes).
canopy_step = 12
forest_step = 8
axis = np.arange(-HALF_X, HALF_X, forest_step)
_gx = axis + forest_step / 2
_xx, _zz = np.meshgrid(_gx, _gx)
_flat_x, _flat_z = _xx.ravel(), _zz.ravel()
_excluded = shapely.intersects_xy(forest_exclusions, _flat_x, _flat_z).reshape(_xx.shape)
_mapped = shapely.intersects_xy(mapped_forest, _flat_x, _flat_z).reshape(_xx.shape)
_town = shapely.intersects_xy(town_residential, _flat_x, _flat_z).reshape(_xx.shape)
_chm_stand = np.zeros(_xx.shape, dtype=bool)
if _canopy_green is not None:
    _cover = np.zeros(_xx.shape, dtype=np.float32)
    for _dx in (-2.4, 0.0, 2.4):
        for _dz in (-2.4, 0.0, 2.4):
            _h = fetch_meta_canopy.sample_chm_grid(
                _canopy_green['chm'], _canopy_green['x0'], _canopy_green['z0'], _canopy_green['step'],
                _flat_x + _dx, _flat_z + _dz).reshape(_xx.shape)
            _cover += (_h >= FOREST_CANOPY_MIN_M)
    _chm_stand = (_cover / 9.0) >= FOREST_CANOPY_SHARE
forest_mask = ~_excluded & (_mapped | (~_town & _chm_stand))
coarse_z, coarse_x = np.nonzero(forest_mask)

canopy_axis = np.arange(-HALF_X, HALF_X - canopy_step + 1, canopy_step)
x_centers = canopy_axis + canopy_step / 2
xs, zs = np.meshgrid(x_centers, x_centers)
canopy_clearance = (canopy_step / math.sqrt(2)) - 2.8
canopy_exclusions = forest_exclusions.buffer(canopy_clearance)
shapely.prepare(canopy_exclusions)
canopy_mask = (~shapely.intersects_xy(canopy_exclusions, xs, zs)
               & ~shapely.intersects_xy(near_drive, xs, zs))
for dx, dz in ((0, 0), (-4, -4), (-4, 4), (4, -4), (4, 4)):
    i = ((xs + dx + HALF_X) // forest_step).astype(int)
    j = ((zs + dz + HALF_Z) // forest_step).astype(int)
    canopy_mask &= forest_mask[j, i]
# Lone cells and corner-only contacts become floating plates above the ground. Keep cells with at least two orthogonal neighbours and, where two stands
# only touch diagonally (checkerboard vertex), drop the weaker of the two cells.
def orthogonal_neighbours(mask):
    padded_mask = np.pad(mask, 1)
    return (padded_mask[:-2, 1:-1].astype(np.int8) + padded_mask[2:, 1:-1]
            + padded_mask[1:-1, :-2] + padded_mask[1:-1, 2:])

corner_cells_dropped = 0
for _ in range(12):
    before = int(canopy_mask.sum())
    canopy_mask &= orthogonal_neighbours(canopy_mask) >= 2
    nb = orthogonal_neighbours(canopy_mask)
    a, b = canopy_mask[:-1, :-1], canopy_mask[:-1, 1:]
    c, d = canopy_mask[1:, :-1], canopy_mask[1:, 1:]
    for first, second, f_off, s_off in ((a & d & ~b & ~c, None, (0, 0), (1, 1)),
                                        (b & c & ~a & ~d, None, (0, 1), (1, 0))):
        for jj, ii in zip(*np.nonzero(first)):
            fj, fi = jj + f_off[0], ii + f_off[1]
            sj, si = jj + s_off[0], ii + s_off[1]
            if not (canopy_mask[fj, fi] and canopy_mask[sj, si]):
                continue
            if nb[fj, fi] < nb[sj, si]:
                canopy_mask[fj, fi] = False
            else:
                canopy_mask[sj, si] = False
    if int(canopy_mask.sum()) == before:
        break
    corner_cells_dropped += before - int(canopy_mask.sum())
canopy_z, canopy_x = np.nonzero(canopy_mask)

transition_pines = 0
bx, bz = axis[coarse_x] + forest_step / 2, axis[coarse_z] + forest_step / 2
transition = shapely.intersects_xy(deep_drive, bx, bz) & ~shapely.intersects_xy(near_drive, bx, bz)
# WT-76: 150-220 m ring, every OUTER_RING_KEEP_DIVISOR-th cell only (hash of the cell index).
ring_hash = ((coarse_x.astype(np.int64) * 73856093) ^ (coarse_z.astype(np.int64) * 19349663)) % OUTER_RING_KEEP_DIVISOR == 0
transition |= (shapely.intersects_xy(outer_drive, bx, bz) & ~shapely.intersects_xy(deep_drive, bx, bz)) & ring_hash
# WT-79: the 10-40 m band is new; the crown mesh and the detailed edge rows already carry it, so
# only every WT79_BAND_KEEP_DIVISOR-th coarse cell gets a transition pine there (0 = none; tile budget).
WT79_BAND_KEEP_DIVISOR = 0
old_band = drive_area.buffer(40)
shapely.prepare(old_band)
band_keep = (np.zeros(len(bx), dtype=bool) if WT79_BAND_KEEP_DIVISOR == 0 else
             ((coarse_x.astype(np.int64) * 83492791) ^ (coarse_z.astype(np.int64) * 2654435761)) % WT79_BAND_KEEP_DIVISOR == 0)
transition &= ~shapely.intersects_xy(old_band, bx, bz) | band_keep
for x, z in zip(bx[transition], bz[transition]):
    if not (shapely.intersects_xy(mapped_forest, x, z) or forest_stand(x, z, 48, 55)):
        continue
    x += forest_rng.uniform(-1.3, 1.3)
    z += forest_rng.uniform(-1.3, 1.3)
    if shapely.intersects_xy(forest_exclusions, x, z) or blocked(x, z):
        continue
    if shapely.intersects_xy(road_guard, x, z) or shapely.intersects_xy(near_drive, x, z) or not shapely.intersects_xy(outer_drive, x, z):
        continue
    forest_pine(x, z, forest_rng.uniform(9, 15), forest_rng, detailed=False)
    transition_pines += 1

# Vertices shared by neighbouring cells keep one height. Exposed edges taper to the
# ground over CANOPY_RINGS cells (smoothstep on an octagonal distance from the edge)
# so there are no terraces and no plate floats above the ground.
CANOPY_RINGS = 2   # WT-76: was 4; a ~24 m ramp reads as a forest wall, ~48 m as a green hill
CANOPY_LUMP = 1.5  # WT-76: +-m of deterministic crown lumpiness (index hash, no random())
CANOPY_EDGE_CLEARANCE = 0.5

def terrain_plane(x, z):
    """Height of the rendered terrain triangle, not the bilinear surface."""
    gx = (x + HALF_X) / cell_x
    gz = (z + HALF_Z) / cell_z
    ix = min(max(int(gx), 0), GRID - 1)
    iz = min(max(int(gz), 0), GRID - 1)
    fx, fz = gx - ix, gz - iz
    h00, h10 = heights[iz][ix], heights[iz][ix + 1]
    h01, h11 = heights[iz + 1][ix], heights[iz + 1][ix + 1]
    if fz <= fx:
        return h00 + fx * (h10 - h00) + fz * (h11 - h10)
    return h00 + fz * (h01 - h00) + fx * (h11 - h01)

def edge_depth(mask, limit=CANOPY_RINGS + 2):
    """Octagonal erosion depth: 0 outside the mask, grows by one per ring inward."""
    def erode(diagonal):
        current, depth = mask.copy(), np.zeros(mask.shape, np.float32)
        for _ in range(limit):
            p = np.pad(current, 1)
            nxt = current & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
            if diagonal:
                nxt &= p[:-2, :-2] & p[:-2, 2:] & p[2:, :-2] & p[2:, 2:]
            depth += nxt
            current = nxt
        return depth
    return (erode(False) + erode(True)) / 2

padded_cells = np.pad(canopy_mask, 1)
vertex_inner = (padded_cells[:-1, :-1] & padded_cells[:-1, 1:]
                & padded_cells[1:, :-1] & padded_cells[1:, 1:])
vertex_depth = edge_depth(vertex_inner)
high = vertex_depth[:-1, :-1] >= 1.5
vertex_cache = {}

# WT-79: the forest now starts ~10 m from the road, which adds canopy cells to every verge. The
# budget is paid for in the INTERIOR of the mass: an aligned 2x2 block of cells whose nine
# vertices all sit on the flat crown (ramp = 1) becomes one 24 m quad (2 triangles instead of 8).
# The edge midpoints and centre are tied to the block corners so neighbouring cells stay
# watertight and canopy_surface() still sees a continuous crown.
interior_vertex = vertex_depth >= CANOPY_RINGS
merged_blocks = []   # (i, j, n): n x n aligned cells drawn as one quad
flat_vertex = {}
merged_cells = set()
def canopy_vertex(i, j):
    key = (i, j)
    if key in vertex_cache:
        return vertex_cache[key]
    if key in flat_vertex:
        x, z = -HALF_X + i * canopy_step, -HALF_Z + j * canopy_step
        y = sum(canopy_vertex(*corner)[1] * weight for corner, weight in flat_vertex[key])
        vertex_cache[key] = (x, y, z)
        return vertex_cache[key]
    x, z = -HALF_X + i * canopy_step, -HALF_Z + j * canopy_step
    noise = math.sin(x * 0.061 + z * 0.047) * math.cos(z * 0.083 - x * 0.031)
    noise += 0.48 * math.sin(x * 0.149 + z * 0.117) * math.cos(z * 0.171 - x * 0.093)
    noise += 0.22 * math.sin(x * 0.313) * math.cos(z * 0.271)
    height = max(6.0, 9.5 + 7.0 * noise)
    t = min(1.0, float(vertex_depth[j, i]) / CANOPY_RINGS)
    ramp = t * t * (3 - 2 * t)
    # WT-76: per-vertex crown lumps; the edge ramp still pulls the rim to the ground.
    lump = (math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1.0 * 2 - 1
    lump2 = (math.sin(i * 39.346 + j * 11.135) * 24634.6345) % 1.0 * 2 - 1
    height += CANOPY_LUMP * (0.65 * lump + 0.35 * lump2) * min(1.0, 0.35 + ramp)
    ground = terrain_plane(x, z)
    vertex = (x, ground + CANOPY_EDGE_CLEARANCE + (height - CANOPY_EDGE_CLEARANCE) * ramp, z)
    vertex_cache[key] = vertex
    return vertex


# WT-79: 48 m blocks first (budget), then 24 m blocks; vertices on a merged block are the bilinear
# blend of its four corners, a 48 m block must stay >= 2 m above the terrain at every vertex.
def merge_blocks(n, check_ground):
    rows, cols = canopy_mask.shape
    for bj in range(0, rows - n + 1, n):
        for bi in range(0, cols - n + 1, n):
            if not canopy_mask[bj:bj + n, bi:bi + n].all():
                continue
            if not interior_vertex[bj:bj + n + 1, bi:bi + n + 1].all():
                continue
            if any((bi + di, bj + dj) in merged_cells for di in range(n) for dj in range(n)):
                continue
            c00, c10 = canopy_vertex(bi, bj), canopy_vertex(bi + n, bj)
            c01, c11 = canopy_vertex(bi, bj + n), canopy_vertex(bi + n, bj + n)
            blend = {}
            ok = True
            for dj in range(n + 1):
                for di in range(n + 1):
                    u, v = di / n, dj / n
                    weights = (((0, 0), (1 - u) * (1 - v)), ((n, 0), u * (1 - v)),
                               ((0, n), (1 - u) * v), ((n, n), u * v))
                    blend[(bi + di, bj + dj)] = [((bi + ci, bj + cj), w) for (ci, cj), w in weights if w > 0]
                    if check_ground and 0 < di < n and 0 < dj < n or check_ground and (di in (0, n)) != (dj in (0, n)):
                        y = (c00[1] * (1 - u) * (1 - v) + c10[1] * u * (1 - v)
                             + c01[1] * (1 - u) * v + c11[1] * u * v)
                        x = -HALF_X + (bi + di) * canopy_step
                        z = -HALF_Z + (bj + dj) * canopy_step
                        if y < terrain_plane(x, z) + 2.0:
                            ok = False
            if not ok:
                continue
            merged_blocks.append((bi, bj, n))
            for key, parts in blend.items():
                if key not in ((bi, bj), (bi + n, bj), (bi, bj + n), (bi + n, bj + n)):
                    flat_vertex.setdefault(key, parts)
            for di in range(n):
                for dj in range(n):
                    merged_cells.add((bi + di, bj + dj))

merge_blocks(4, True)
merge_blocks(2, False)

canopy_cells = 0


crown_detail_zone = drive_area.buffer(30)   # four faces this close to a road, three beyond
shapely.prepare(crown_detail_zone)


def canopy_crown(i, j):
    """WT-132: one volumetric crown per 12 m canopy cell instead of a flat plate, so the forest
    reads as trees from the air and from the road. Four triangles a crown: the whole mass is
    ~35 km2, and a full tree per cell would be four times the package budget."""
    x, z = x_centers[i], x_centers[j]
    h1 = (math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1.0
    h2 = (math.sin(i * 39.346 + j * 11.135) * 24634.6345) % 1.0
    h3 = (math.sin(i * 73.156 + j * 9.511) * 38213.1597) % 1.0
    rim = min(float(vertex_depth[j + dj, i + di]) for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1))) < CANOPY_RINGS
    x += (h1 - 0.5) * 5.0
    z += (h2 - 0.5) * 5.0
    near_road = shapely.intersects_xy(crown_detail_zone, x, z)
    # crowns overlap (20 m wide on a 12 m lattice), so away from the roads every third is skipped
    # and its neighbours are wider: the same mass, a third fewer triangles and far-tile bytes
    if not near_road and (i * 7 + j * 13) % 5 in (0, 1):
        return
    size = (0.62 if rim else 0.86 if near_road else 1.1) * (0.82 + 0.36 * h3)
    if OKH_INSTANCED_TREES:
        species = canopy_tree_species(x, z)
        crown_height = (7.5 + 6.0 * h1) * (0.7 if rim else 1.0)
        record_instanced_tree(x, terrain_plane(x, z) - 0.1, z,
                              crown_height / TREE_SPECIES_BASE_HEIGHT_M[species], species)
        return
    if tree_cleared(x, z):   # WT-136: mesh path only; the instanced path asked in record_instanced_tree
        return
    shade = (math.sin(x / 370) * math.cos(z / 430) + 0.35 * math.sin(x / 118 + z / 146))
    material = 'tree_canopy_a' if shade < -0.30 else 'tree_canopy_b' if shade < 0.34 else 'tree_canopy_c'
    if rim:
        material = 'tree_canopy_a'
    add_cone(material, x, terrain_plane(x, z) - 0.5, z, canopy_step * size,
             (7.5 + 6.0 * h1) * (0.7 if rim else 1.0), sides=4 if near_road else 3, rotation=h2 * 6.283,
             lean=((h3 - 0.5) * 1.6, (h1 - 0.5) * 1.6))


site_start = note_tree_rows('edge', site_start)
for bi, bj, n in merged_blocks:
    for di in range(n):
        for dj in range(n):
            canopy_crown(bi + di, bj + dj)
    canopy_cells += n * n
for i, j in zip(canopy_x.tolist(), canopy_z.tolist()):
    if (i, j) in merged_cells:
        continue
    canopy_crown(i, j)
    canopy_cells += 1

# WT-79: was 0.14; the interior of the mass pays for the verge forest (tile 3_9 sits at the 100k cap)
EMERGENT_KEEP = 0.05
emergent_pines = 0
for i, j in zip(canopy_x, canopy_z):
    if not high[j, i] or forest_rng.random() >= EMERGENT_KEEP:
        continue
    forest_pine(x_centers[i], x_centers[j], forest_rng.uniform(16, 24), forest_rng, detailed=False)
    emergent_pines += 1
site_start = note_tree_rows('wood', site_start)

# WT-76 lever 3: understorey curtains. Where the canopy ramp leaves daylight between crown
# and ground the terrain shows through. Dense three-sided tents 2-8 m tall (3 triangles
# each, so they read from every side with back-face culling) fill the foot of the stand;
# every few carry a trunk. Candidates sit on a CURTAIN_STEP_M grid within CURTAIN_STRIP_CELLS
# canopy cells of the canopy and CURTAIN_ROAD_M of a drivable road; if there are more than
# CURTAIN_CAP the list is thinned by a fixed stride so the triangle budget holds.
CURTAIN_STRIP_CELLS = 1          # 12 m beyond the canopy mask (plus the ramp inside it)
CURTAIN_ROAD_M = 70.0
CURTAIN_STEP_M = 4.0
CURTAIN_SKIP_RAMP_M = 3.5        # one row at the crown foot: higher up the crown itself hides the gap
CURTAIN_FOOT_M = 7.0             # outside the canopy only within this distance of a canopy cell
CURTAIN_CAP = 18000
CURTAIN_STEM_EVERY = 16
curtain_zone = canopy_mask.copy()
for _ in range(CURTAIN_STRIP_CELLS):
    p_ = np.pad(curtain_zone, 1)
    curtain_zone = (curtain_zone | p_[:-2, 1:-1] | p_[2:, 1:-1] | p_[1:-1, :-2] | p_[1:-1, 2:]
                    | p_[:-2, :-2] | p_[:-2, 2:] | p_[2:, :-2] | p_[2:, 2:])
# the budget only buys one curtain row along the through roads (where the player drives)
CURTAIN_KINDS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified'}
curtain_road = unary_union([LineString(pts).buffer(width / 2 + CURTAIN_ROAD_M)
                            for kind, pts, width in road_segments if kind in CURTAIN_KINDS])
shapely.prepare(curtain_road)

def canopy_surface(x, z):
    """Height of the canopy surface at x, z, or None outside the canopy cells."""
    gi, gj = (x + HALF_X) / canopy_step, (z + HALF_Z) / canopy_step
    i, j = int(gi), int(gj)
    if not (0 <= i < canopy_mask.shape[1] and 0 <= j < canopy_mask.shape[0]) or not canopy_mask[j, i]:
        return None
    fx, fz = gi - i, gj - j
    h00, h10 = canopy_vertex(i, j)[1], canopy_vertex(i + 1, j)[1]
    h01, h11 = canopy_vertex(i, j + 1)[1], canopy_vertex(i + 1, j + 1)[1]
    return (h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz)

curtain_rng = random.Random(76076)
curtain_candidates = []
curtain_axis = np.arange(-HALF_X + CURTAIN_STEP_M / 2, HALF_X, CURTAIN_STEP_M)
col_index = np.minimum(((curtain_axis + HALF_X) // canopy_step).astype(int), curtain_zone.shape[1] - 1)
for z0 in curtain_axis:
    zi = int((z0 + HALF_Z) // canopy_step)
    if not (0 <= zi < curtain_zone.shape[0]):
        continue
    xs_row = curtain_axis[curtain_zone[zi, col_index]]
    if xs_row.size == 0:
        continue
    jit_x = xs_row + np.array([curtain_rng.uniform(-1.5, 1.5) for _ in xs_row])
    jit_z = z0 + np.array([curtain_rng.uniform(-1.5, 1.5) for _ in xs_row])
    near = shapely.intersects_xy(curtain_road, jit_x, jit_z)
    for x, z in zip(jit_x[near].tolist(), jit_z[near].tolist()):
        if abs(x) >= HALF_X - 5 or abs(z) >= HALF_Z - 5 or not forest_sample(x, z) or blocked(x, z):
            continue
        base = forest_ground(x, z)
        top = canopy_surface(x, z)
        height = curtain_rng.uniform(2.0, 8.0)
        if top is None:
            if not any(canopy_surface(x + dx * CURTAIN_FOOT_M, z + dz * CURTAIN_FOOT_M) is not None
                       for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1), (0.7, 0.7), (0.7, -0.7),
                                      (-0.7, 0.7), (-0.7, -0.7))):
                continue
        else:
            if top - base > CURTAIN_SKIP_RAMP_M:
                continue
            height = min(height, top - base - 0.4)
            if height < 1.8:
                continue
        curtain_candidates.append((x, z, base, height, curtain_rng.random(), curtain_rng.uniform(2.0, 3.0),
                                   curtain_rng.uniform(0, math.tau)))
curtain_total = len(curtain_candidates)
if curtain_total > CURTAIN_CAP:
    stride = curtain_total / CURTAIN_CAP
    curtain_candidates = [curtain_candidates[int(k * stride)] for k in range(CURTAIN_CAP)]
# a 920 m tile has a hard 100k-triangle budget: thin dense tiles by a fixed stride per tile
CURTAIN_TILE_M = 920.0
CURTAIN_TILE_CAP = 500   # WT-79: was 650 (tile 3_9 budget)
tile_buckets = {}
for item in curtain_candidates:
    tile_buckets.setdefault((int((item[0] + HALF_X) // CURTAIN_TILE_M), int((item[1] + HALF_Z) // CURTAIN_TILE_M)),
                            []).append(item)
curtain_candidates = []
for key in sorted(tile_buckets):
    bucket = tile_buckets[key]
    if len(bucket) > CURTAIN_TILE_CAP:
        stride = len(bucket) / CURTAIN_TILE_CAP
        bucket = [bucket[int(k * stride)] for k in range(CURTAIN_TILE_CAP)]
    curtain_candidates.extend(bucket)
print('curtain tiles (top)', sorted(((len(v), k) for k, v in tile_buckets.items()), reverse=True)[:5], flush=True)
curtains = 0
curtain_stems = 0
for x, z, base, height, pick, radius, rotation in curtain_candidates:
    if OKH_INSTANCED_TREES:
        if record_instanced_tree(x, base, z, max(0.35, height / 6.5), tree_kind_to_species(5)):
            curtains += 1
        continue
    if tree_cleared(x, z):   # WT-136
        continue
    add_cone('tree_canopy_b' if pick < 0.55 else 'tree_canopy_a', x, base - 0.15, z,
             radius, height + 0.15, sides=3, rotation=rotation)
    curtains += 1
    if curtains % CURTAIN_STEM_EVERY == 0:
        props_kit.add_trunk(add_triangle, 'tree_trunk', x, z, base, height * 0.5, 0.12, 0.05, sides=3)
        curtain_stems += 1
note_tree_rows('belt', site_start)
print('understorey curtains', curtains, 'of', curtain_total, 'stems', curtain_stems, flush=True)
