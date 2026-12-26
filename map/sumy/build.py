"""Build Sumy + N-12 survey tiles. Run from the directory containing local.osm.pbf and DEM tiles."""

import heapq
import itertools
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import osmium
import rasterio
import shapely as s
from rasterio.enums import Resampling
from rasterio.merge import merge as merge_rasters
from scipy.ndimage import map_coordinates

from geo_layers import (
    SIZE,
    build_tile,
    features,
    fill_buildings,
    project,
    project_geom,
    unproject,
)

OUT = Path("sumy")
PBF = Path("local.osm.pbf")
PLACES = (
    ("Суми", 50e6, 200e6, "city"),
    ("Тростянець", 10e6, 80e6, "town"),
    ("Боромля", 5e6, 50e6, "town"),
)
PLACE_NAMES = {name for name, *_ in PLACES}
SUMY_CENTER = (34.7981, 50.9077)
CORRIDOR_BUFFER_M = 150
DEM_PATTERN = re.compile(r"^Copernicus_DSM_COG_10_([NS])(\d+)_00_([EW])(\d+)_00_DEM\.tif$")
ROUTE_CLASSES = (
    "trunk", "primary", "secondary", "tertiary",
    "trunk_link", "primary_link", "secondary_link", "residential", "unclassified",
)


def is_h12(ref_value):
    norm = ref_value.upper()
    for ch in ("-", "–", "—", "−", " "):
        norm = norm.replace(ch, "")
    return "Н12" in norm or "H12" in norm


def select_place(candidates, name, min_area, max_area, prefer_place):
    sized = [item for item in candidates if min_area < item[0].area < max_area]
    preferred = [
        item for item in sized
        if item[1].get("place") == prefer_place or item[1].get("boundary") == "administrative"
    ]
    pool = preferred or sized
    if not pool:
        raise RuntimeError(
            f"No '{name}' boundary in {min_area / 1e6:.0f}..{max_area / 1e6:.0f} km² "
            f"(saw {len(candidates)} candidate(s))"
        )
    geom, tags, oid, from_way = max(pool, key=lambda item: item[0].area)
    kind = "way" if from_way else "rel"
    print(
        f"Selected {name}: {kind} {oid}, area={geom.area / 1e6:.2f} km², "
        f"boundary={tags.get('boundary')} admin_level={tags.get('admin_level')} place={tags.get('place')}",
        flush=True,
    )
    return geom


def extent():
    graph = defaultdict(list)
    candidates = defaultdict(list)
    factory = osmium.geom.WKBFactory()
    for obj in osmium.FileProcessor(str(PBF)).with_areas():
        if obj.is_area():
            names = {obj.tags.get("name"), obj.tags.get("name:uk")} & PLACE_NAMES
            if names:
                try:
                    geom = project_geom(s.from_wkb(factory.create_multipolygon(obj)))
                except RuntimeError:
                    print(f"Place skipped (invalid) id={obj.orig_id()} names={sorted(names)}", flush=True)
                    continue
                geom = geom if geom.is_valid else geom.buffer(0)
                tags = dict(obj.tags)
                for pname in names:
                    candidates[pname].append((geom, tags, obj.orig_id(), obj.from_way()))
        if not obj.is_way() or obj.tags.get("highway") not in ROUTE_CLASSES:
            continue
        h12 = is_h12(obj.tags.get("ref", ""))
        weight = 1 if h12 else 5
        pts = [project(n.lon, n.lat) for n in obj.nodes]
        for a, b in itertools.pairwise(pts):
            raw_len = math.dist(a, b)
            graph[a].append((b, raw_len * weight, raw_len, h12))
            graph[b].append((a, raw_len * weight, raw_len, h12))

    selected = [select_place(candidates[name], name, lo, hi, pref) for name, lo, hi, pref in PLACES]
    if not graph:
        raise RuntimeError("Routing graph is empty")
    start_target, end_target = (0.0, 0.0), project(*SUMY_CENTER)
    start = min(graph, key=lambda p: math.dist(p, start_target))
    end = min(graph, key=lambda p: math.dist(p, end_target))
    print(f"Route snap: start={math.dist(start, start_target):.1f} m, end={math.dist(end, end_target):.1f} m", flush=True)

    queue, dist, parent = [(0.0, start)], {start: 0.0}, {}
    while queue:
        score, a = heapq.heappop(queue)
        if a == end:
            break
        if score > dist[a]:
            continue
        for b, cost, raw_len, h12 in graph[a]:
            new_score = score + cost
            if new_score < dist.get(b, math.inf):
                dist[b] = new_score
                parent[b] = (a, raw_len, h12)
                heapq.heappush(queue, (new_score, b))
    if end != start and end not in parent:
        raise RuntimeError("No continuous road path found from Okhtyrka (0, 0) to Sumy centre")

    path, h12_len, total_len = [end], 0.0, 0.0
    while path[-1] != start:
        prev, raw_len, h12 = parent[path[-1]]
        total_len += raw_len
        h12_len += raw_len if h12 else 0.0
        path.append(prev)
    path.reverse()

    route = s.LineString(path)
    share = (h12_len / total_len * 100.0) if total_len else 0.0
    mask = s.union_all([*selected, route.buffer(CORRIDOR_BUFFER_M, quad_segs=16)])
    print(
        f"Route: {route.length / 1000:.2f} km ({len(path)} pts), H-12={h12_len / 1000:.2f} km ({share:.1f}%), "
        f"buffer={CORRIDOR_BUFFER_M} m, mask={mask.area / 1e6:.2f} km²",
        flush=True,
    )
    waypoints = [
        tuple(round(v, 4) for v in unproject(p.x, p.y))
        for p in (route.interpolate(m) for m in range(0, int(route.length) + 1, 5000))
    ]
    print(f"Waypoints (5 km): {waypoints}", flush=True)
    Path("route.json").write_text(json.dumps(path))
    return mask, path


def discover_dem_tiles(directory=Path(".")):
    tiles = {}
    for path in sorted(directory.glob("Copernicus_DSM_COG_10_*_DEM.tif")):
        match = DEM_PATTERN.match(path.name)
        if not match:
            continue
        ns, lat_s, ew, lon_s = match.groups()
        lat_deg = int(lat_s) if ns == "N" else -int(lat_s)
        lon_deg = int(lon_s) if ew == "E" else -int(lon_s)
        tiles[(lat_deg, lon_deg)] = path
    if not tiles:
        raise FileNotFoundError("No Copernicus_DSM_COG_10_*_DEM.tif tiles found in current directory")
    return tiles


def load_dem(bounds_proj, directory=Path(".")):
    """Merge discovered Copernicus GLO-30 tiles covering bounds_proj for seam-free sampling."""
    available = discover_dem_tiles(directory)
    x0, z0, x1, z1 = bounds_proj
    tx0, tz0 = math.floor(x0 / SIZE) * SIZE, math.floor(z0 / SIZE) * SIZE
    tx1, tz1 = math.ceil(x1 / SIZE) * SIZE, math.ceil(z1 / SIZE) * SIZE
    min_lon, max_lat = unproject(tx0, tz0)
    max_lon, min_lat = unproject(tx1, tz1)
    needed = [
        (lat_d, lon_d)
        for lat_d in range(math.floor(min_lat), math.ceil(max_lat))
        for lon_d in range(math.floor(min_lon), math.ceil(max_lon))
    ]
    missing = [key for key in needed if key not in available]
    if missing:
        raise FileNotFoundError(f"Missing DEM tile(s) {missing}; available: {sorted(available)}")

    pad = 0.005
    datasets = [rasterio.open(available[key]) for key in needed]
    try:
        for ds in datasets:
            print(
                f"DEM tile {Path(ds.name).name}: shape={ds.shape}, res={ds.res}, "
                f"bounds={tuple(round(v, 5) for v in ds.bounds)}",
                flush=True,
            )
        raw_bounds = (
            max(min(ds.bounds.left for ds in datasets), min_lon - pad),
            max(min(ds.bounds.bottom for ds in datasets), min_lat - pad),
            min(max(ds.bounds.right for ds in datasets), max_lon + pad),
            min(max(ds.bounds.top for ds in datasets), max_lat + pad),
        )
        rx, ry = datasets[0].res
        ox, oy = datasets[0].bounds.left, datasets[0].bounds.top
        req_bounds = (
            ox + math.floor((raw_bounds[0] - ox) / rx) * rx,
            oy - math.ceil((oy - raw_bounds[1]) / ry) * ry,
            ox + math.ceil((raw_bounds[2] - ox) / rx) * rx,
            oy - math.floor((oy - raw_bounds[3]) / ry) * ry,
        )
        mosaic, out_transform = merge_rasters(
            datasets, bounds=req_bounds, resampling=Resampling.bilinear, nodata=np.nan, dtype="float32"
        )
    finally:
        for ds in datasets:
            ds.close()

    data = np.asarray(mosaic[0], dtype=float)
    if np.isnan(data).any():
        raise ValueError(f"DEM mosaic contains {int(np.isnan(data).sum())} NaN pixels in {req_bounds}")
    inv = ~out_transform
    h, w = data.shape
    print(
        f"DEM mosaic: shape={data.shape}, bounds={tuple(round(v, 5) for v in req_bounds)}, "
        f"elev=[{data.min():.2f}, {data.max():.2f}] m",
        flush=True,
    )

    def sample(x, z):
        lon, lat = unproject(x, z)
        u, v = inv * (lon, lat)
        if not (np.all(np.isfinite(u)) and np.all(np.isfinite(v))):
            raise ValueError("Non-finite DEM query coordinates")
        if not (np.all((u >= -0.5) & (u <= w + 0.5)) and np.all((v >= -0.5) & (v <= h + 0.5))):
            raise ValueError(
                f"DEM query outside mosaic: lon=[{np.min(lon):.5f}, {np.max(lon):.5f}], "
                f"lat=[{np.min(lat):.5f}, {np.max(lat):.5f}]"
            )
        result = map_coordinates(data, [v - 0.5, u - 0.5], order=1, mode="nearest")
        if not np.all(np.isfinite(result) & (result > 30) & (result < 350)):
            raise ValueError(f"Unexpected elevation range: [{np.nanmin(result):.2f}, {np.nanmax(result):.2f}] m")
        return result

    return sample


def main():
    counts = Counter()
    OUT.mkdir(exist_ok=True)
    (OUT / "CDLA.txt").write_bytes(Path(__file__).with_name("CDLA.txt").read_bytes())
    mask, path = extent()
    s.prepare(mask)

    rows = [row for row in features(PBF, counts) if mask.intersects(row[0])]
    osm_houses_in_mask = sum(1 for _, kind, _ in rows if kind == "house")
    ms_added = fill_buildings(mask, rows, counts)
    print(
        f"Features in mask: {len(rows)} "
        f"(OSM buildings={osm_houses_in_mask}, Microsoft added={ms_added})",
        flush=True,
    )

    tree = s.STRtree([row[0] for row in rows])
    sample = load_dem(mask.bounds)

    tiles = []
    x0, z0, x1, z1 = mask.bounds
    for i in range(math.floor(x0 / SIZE), math.ceil(x1 / SIZE)):
        for j in range(math.floor(z0 / SIZE), math.ceil(z1 / SIZE)):
            x, z = i * SIZE, j * SIZE
            square = s.box(x, z, x + SIZE, z + SIZE)
            if not mask.intersects(square):
                continue
            part = mask.intersection(square)
            if part.area < 0.01:
                continue
            build_tile(x, z, part, [rows[k] for k in sorted(tree.query(square))], sample, OUT, counts)
            tiles.append(f"{i}_{j}")
            if len(tiles) % 25 == 0:
                print(len(tiles), dict(counts), flush=True)

    print(f"Built {len(tiles)} tiles. Counts: {dict(counts)}", flush=True)
    (OUT / "index.json").write_text(
        json.dumps({"tiles": tiles, "route": np.round(path, 2).tolist()}, separators=(",", ":"))
    )


if __name__ == "__main__":
    main()
