# --- river greenery (WT-131) --------------------------------------------------------
# Operator's decision (2026-12-11): the green along the river is objects (trees, bushes), not a
# colour fill. The 50 m band is free of buildings by the WT-129 limit, so only roads and the
# water itself cut it. Full trees and bushes where a road reaches (the player's range), light
# crowns further out so a tile stays inside `--budget low`.
RIVER_BAND_INNER_M = 3.0        # far crowns keep the full band
RIVER_NEAR_INNER_M = 22.0       # near full trees start outside the willow/alder card bank (river_valley.py)
RIVER_TREE_REACH_M = 25.0       # full detail within this distance of a drivable road (package budget)
RIVER_TREE_STEP_NEAR = 9.0
RIVER_TREE_STEP_FAR = 14.0
RIVER_FAR_KEEP_DIVISOR = 2      # every second far crown is dropped: no grid look from above
river_green = {'trees': 0, 'crowns': 0, 'bushes': 0}
river_band = river_limit.difference(river_union.buffer(RIVER_BAND_INNER_M)).difference(drive_area.buffer(2.0))
shapely.prepare(river_band)
river_near = drive_area.buffer(RIVER_TREE_REACH_M)
shapely.prepare(river_near)


def river_hash(ix, iz):
    """Deterministic 16-bit value per grid cell (works on arrays)."""
    return (ix.astype(np.int64) * 73856093 ^ iz.astype(np.int64) * 19349663) & 0xFFFF


def river_bush(x, z):
    base = terrain_at(x, z, heights, cell_x, cell_z)
    if OKH_INSTANCED_TREES:
        if not record_instanced_tree(x, base, z, 0.45, tree_kind_to_species(5)):
            return
    elif tree_cleared(x, z):   # WT-136
        return
    else:
        add_cone('tree_canopy_c', x, base - 0.2, z, 1.5, 1.7, sides=4, rotation=x * 0.37)
    river_green['bushes'] += 1


def river_crown(x, z, h):
    """Light tree for the far band: two crowns, no trunk."""
    base = terrain_at(x, z, heights, cell_x, cell_z)
    if OKH_INSTANCED_TREES:
        record_instanced_tree(x, base, z, max(0.5, 9.0 * h / 6.5), tree_kind_to_species(5))
    elif tree_cleared(x, z):   # WT-136
        return
    else:
        # small crowns: wide ones closed the river from the road (operator, 2026-12-11)
        add_cone('tree_canopy_b', x, base - 0.3, z, 3.8 * h, 9.0 * h, sides=4, rotation=h * 1.3)


river_band_near = river_band.difference(river_union.buffer(RIVER_NEAR_INNER_M))
shapely.prepare(river_band_near)
for step, near in ((RIVER_TREE_STEP_NEAR, True), (RIVER_TREE_STEP_FAR, False)):
    band = river_band_near if near else river_band
    minx, minz, maxx, maxz = river_band.bounds
    axis_x = np.arange(minx, maxx, step)
    axis_z = np.arange(minz, maxz, step)
    gx, gz = np.meshgrid(axis_x + step / 2, axis_z + step / 2)
    # floor, not round: the band's origin is not on the lattice, and rounding would make every
    # index even, so a parity test on the hash would drop everything
    ix = np.floor((gx - minx) / step).astype(np.int64)
    iz = np.floor((gz - minz) / step).astype(np.int64)
    keep = shapely.intersects_xy(river_band, gx, gz) & (shapely.intersects_xy(river_near, gx, gz) == near)
    if near:
        keep &= shapely.intersects_xy(river_band_near, gx, gz)
    else:
        keep &= ((ix * 73856093 ^ iz * 19349663) % RIVER_FAR_KEEP_DIVISOR) != 0
    for x0, z0, k in zip(gx[keep], gz[keep], (river_hash(ix, iz) % 100000)[keep]):
        # deterministic jitter of +-35% of the step, same for every build
        x = x0 + ((k & 0xFF) / 255.0 - 0.5) * 0.7 * step
        z = z0 + (((k >> 8) & 0xFF) / 255.0 - 0.5) * 0.7 * step
        if not shapely.intersects_xy(band, x, z):
            continue
        if near:
            base = terrain_at(x, z, heights, cell_x, cell_z)
            scale = 0.85 + ((k >> 3) & 7) / 7 * 0.5
            # more-trees: near-road river trees are all photo cards now (was 1 in 5 full
            # trees + trunkless cones); species by the river weights, positions unchanged
            if add_tree(x, z, base, scale, pick_tree_kind(x, z, RIVER_KIND_WEIGHTS)):
                river_green['trees'] += 1
            # bushes fill the gaps between trees on both sides along the band
            for side in (-1, 1):
                bx, bz = x + step * 0.5 * side, z + step * 0.42 * side
                if ((k >> 9) & 3) == (1 if side > 0 else 2) and shapely.intersects_xy(band, bx, bz):
                    river_bush(bx, bz)
        else:
            river_crown(x, z, 0.85 + ((k >> 4) & 7) / 7 * 0.45)
            river_green['crowns'] += 1
print('river greenery', river_green, flush=True)

# Roundabout aprons: fill the wedge gaps between the ring road and its approaches.
roundabout_islands = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] != 'way' or tags.get('junction') != 'roundabout':
        continue
    pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
    if len(pts) < 5:
        continue
    cx = sum(x for x, z in pts) / len(pts)
    cz = sum(z for x, z in pts) / len(pts)
    radius = sum(math.hypot(x - cx, z - cz) for x, z in pts) / len(pts)
    width = ROAD_WIDTH.get(tags.get('highway'), 15)
    inner = max(2.0, radius - width / 2)
    outer = radius + width / 2 + 14.0
    island = Point(cx, cz).buffer(inner)
    roundabout_islands.append(island)
    apron = Point(cx, cz).buffer(outer).difference(island)
    material = 'asphalt_plain'
    # 6 mm above the road surface (0.209 for a major road) keeps the apron stable at distance.
    drape_polygon(material, apron, 0.215)
roundabout_island_mask = unary_union(roundabout_islands)
print('roundabout aprons filled', flush=True)
