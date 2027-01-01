# --- sidewalks, markings, lamps, trees --------------------------------------
from shapely.prepared import prep
from shapely import affinity
from shapely.geometry import Point
import road_furniture

MARKING_KINDS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary'}
STREET_TREE_KINDS = {'residential', 'secondary', 'tertiary'}

# The road polygons overlap; use a buffered union to keep trees/lamps off the asphalt.
# A paved widening is open to the street, not another traffic centreline. Keep
# kerbs, street furniture and trees out of it, and leave road UVs intact.
paved_squares = [Polygon(zone['poly']) for zone in no_infill_zones if zone.get('surface') == 'asphalt']
gravel_squares = [Polygon(zone['poly']) for zone in no_infill_zones if zone.get('surface') == 'road_gravel']
# Before a modelled front the photograph shows no shelter, lamp or pole: `"furniture": false`.
bare_fronts = [Polygon(zone['poly']) for zone in no_infill_zones if zone.get('furniture') is False]
bare_front = prep(unary_union(bare_fronts)) if bare_fronts else None
road_union_parts = paved_squares + gravel_squares
for kind, pts, width in road_segments:
    try:
        road_union_parts.append(LineString(pts).buffer(width / 2 + 1.2, cap_style=2, join_style=2))
    except Exception:
        pass
road_obstacle = prep(unary_union(road_union_parts)) if road_union_parts else None

# Exact asphalt footprint: sidewalks must never overlap another road's asphalt.
asphalt_parts = []
for kind, pts, width in road_segments:
    try:
        asphalt_parts.append(LineString(pts).buffer(width / 2, cap_style=2, join_style=2))
    except Exception:
        pass
asphalt = unary_union(asphalt_parts) if asphalt_parts else None
if paved_squares:
    square_ground = unary_union(paved_squares)
    drape_polygon('asphalt_plain', square_ground.difference(asphalt) if asphalt is not None else square_ground, 0.12)
    asphalt = unary_union([*asphalt_parts, square_ground])
if gravel_squares:
    square_ground = unary_union(gravel_squares)
    drape_polygon('road_gravel', square_ground.difference(asphalt) if asphalt is not None else square_ground, 0.12)
    asphalt = unary_union([square_ground] if asphalt is None else [asphalt, square_ground])

# WT-74: the planted median of a divided road. The two carriageways were offset from the midline
# above, so a `MEDIAN_M` strip along it is exactly the gap; subtracting the rest of the asphalt
# breaks it at junctions and crossings.
median_area = 0.0
if asphalt is not None:
    for mid_pts in divided_medians:
        median = LineString(mid_pts).buffer(MEDIAN_M / 2).difference(asphalt.buffer(-0.03))
        if median.is_empty or median.area < 25:
            continue
        inner = median.buffer(-0.15)
        if inner.is_empty:
            continue
        drape_polygon('green_park', inner, 0.20)
        drape_polygon('sidewalk', inner.buffer(0.15).difference(inner), 0.22)
        median_area += inner.area
print('road medians', len(divided_medians), 'area m2', round(median_area), flush=True)
building_obstacle = prep(unary_union(building_polys).buffer(0.4)) if building_polys else None
# Realism props: exact asphalt (no +1.2 verge buffer) and a thin safety margin, so
# kerbside cars, lamps and kiosks can stand right next to the kerb without entering it.
asphalt_guard = prep(asphalt.buffer(0.25)) if asphalt is not None else None
building_footprints = unary_union(building_polys) if building_polys else None
building_guard = prep(building_footprints.buffer(0.25)) if building_footprints is not None else None

def blocked(x, z):
    point = Point(x, z)
    if building_obstacle and building_obstacle.contains(point):
        return True
    if road_obstacle and road_obstacle.contains(point):
        return True
    return False

def off_asphalt(x, z):
    return not (asphalt_guard is not None and asphalt_guard.contains(Point(x, z)))

# Priority signs may stand on a paved square, which off_asphalt keeps free of everything else.
off_carriageway = road_furniture.clear_of_carriageways(asphalt_parts)

# Private-sector residential lanes have no paving slabs: their ribbon is a packed dirt shoulder.
# A lane is private when private plots line it and no multi-storey block is within 55 m.
private_xy = (np.array([(plot['cx'], plot['cz']) for plot in private_plots], dtype=np.float64)
              if private_plots else np.zeros((0, 2)))
block_xy = (np.array([(poly.centroid.x, poly.centroid.y) for poly, _h in block_polys],
                     dtype=np.float64) if block_polys else np.zeros((0, 2)))

def closest_dist(sq, x, z):
    if len(sq) == 0:
        return 1e9
    return float(np.sqrt(np.min((sq[:, 0] - x) ** 2 + (sq[:, 1] - z) ** 2)))

PRIVATE_SHARE = 0.7     # of the road between private plots: a block at one corner paves nothing
PRIVATE_PROBE_M = 40.0
private_road_segments = set()
for road_index, (road_kind, road_pts, road_width_m) in enumerate(road_segments):
    if road_kind not in PRIVATE_STREETS:
        continue
    road_line = LineString(road_pts)
    probe_count = max(3, int(road_line.length // PRIVATE_PROBE_M))
    probes = [road_line.interpolate(k / (probe_count - 1), normalized=True) for k in range(probe_count)]
    homely = sum(closest_dist(private_xy, p.x, p.y) <= 38.0 and closest_dist(block_xy, p.x, p.y) > 55.0
                 for p in probes)
    if homely >= PRIVATE_SHARE * probe_count:
        private_road_segments.add(road_index)


def street_walk(road_index):
    """What lies beside the asphalt: `paved` slabs, a `dirt` verge or `none`, grass up to the wheels."""
    record = way_records[road_index]
    chosen = STREET_CHOICES.get(record['id'], {}).get('walk')
    if chosen:
        return chosen
    old = in_old_quarter(record['pts'])   # its lanes are paved from wall to wall
    if record['class'] == 'lane' and not old and record['id'] not in STREET_PAVEMENT:
        return 'none'
    # «Провулок» in the name of a main road says nothing about its pavement.
    quiet = not old and record['class'] != 'main' and street_class.is_lane_name(record['name'])
    return 'dirt' if quiet or road_index in private_road_segments else 'paved'


# sidewalks: a wider ribbon under the asphalt (dirt shoulder on private lanes)
paved_sidewalks = []
for road_index, (road_kind, road_pts, road_width_m) in enumerate(road_segments):
    if road_kind not in SIDEWALK_KINDS:
        continue
    walk = way_records[road_index]['walk'] = street_walk(road_index)
    if walk == 'none':
        continue
    extra = 2.2 if road_kind in ('motorway', 'trunk', 'primary', 'secondary') else 1.6
    material = 'shoulder_dirt' if walk == 'dirt' else old_quarter_sidewalk(road_pts)
    material = STREET_PAVEMENT.get(way_records[road_index]['id'], material)
    try:
        poly = LineString(road_pts).buffer(road_width_m / 2 + extra, cap_style=2, join_style=2)
        if asphalt is not None:
            poly = poly.difference(asphalt)
        if material.startswith('sidewalk'):
            paved_sidewalks.append(poly)
        drape_polygon(material, poly, 0.09,
                      polyline_uv(road_pts, 2.4, 2.4, centre_shift=road_width_m / 2))
    except Exception:
        pass
