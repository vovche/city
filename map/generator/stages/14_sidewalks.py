# --- sidewalks, markings, lamps, trees --------------------------------------
from shapely.prepared import prep
from shapely import affinity
from shapely.geometry import Point

MARKING_KINDS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary'}
STREET_TREE_KINDS = {'residential', 'secondary', 'tertiary'}

# The road polygons overlap; use a buffered union to keep trees/lamps off the asphalt.
road_union_parts = []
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

private_road_segments = set()
for road_index, (road_kind, road_pts, road_width_m) in enumerate(road_segments):
    if road_kind not in PRIVATE_STREETS:
        continue
    probes = [road_pts[0], road_pts[len(road_pts) // 2], road_pts[-1]]
    if all(closest_dist(private_xy, x, z) <= 38.0
           and closest_dist(block_xy, x, z) > 55.0 for x, z in probes):
        private_road_segments.add(road_index)

# sidewalks: a wider ribbon under the asphalt (dirt shoulder on private lanes)
for road_index, (road_kind, road_pts, road_width_m) in enumerate(road_segments):
    if road_kind not in SIDEWALK_KINDS:
        continue
    extra = 2.2 if road_kind in ('motorway', 'trunk', 'primary', 'secondary') else 1.6
    material = 'shoulder_dirt' if road_index in private_road_segments else 'sidewalk'
    try:
        poly = LineString(road_pts).buffer(road_width_m / 2 + extra, cap_style=2, join_style=2)
        if asphalt is not None:
            poly = poly.difference(asphalt)
        drape_polygon(material, poly, 0.09,
                      polyline_uv(road_pts, 2.4, 2.4, centre_shift=road_width_m / 2))
    except Exception:
        pass
