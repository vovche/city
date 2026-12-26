"""Build optional survey tiles. Run from the directory containing local.osm.pbf and 49/50.tif."""

import itertools
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
import osmium
import rasterio
import shapely as s
from scipy.ndimage import map_coordinates
from shapely.ops import transform

LAT, LON = 50.3115386, 34.8868923
DX, DZ = 111320 * math.cos(math.radians(LAT)), 110574
SIZE, STEP = 1000, 25
OUT = Path("poltava")
WIDTH = {
    "trunk": 9,
    "primary": 8,
    "secondary": 7,
    "tertiary": 6,
    "residential": 5,
    "service": 3.5,
    "footway": 1.6,
    "cycleway": 2,
    "track": 3,
    "path": 1,
    "steps": 1.5,
}
counts = Counter()


def project(x, y):
    return (x - LON) * DX, (LAT - y) * DZ


def number(value, default):
    try:
        n = float(value.rstrip(" m").replace(",", "."))
        if 0 < n < 300:
            return n
    except ValueError:
        pass
    return default


def classify(tags, area):
    if area:
        if tags.get("building", "no") != "no":
            levels = number(tags.get("building:levels", ""), None)
            height = number(tags.get("height", ""), None)
            counts["height" if height else "levels" if levels else "estimated"] += 1
            return "house", height or (levels or 1) * 3 + 1
        if (
            tags.get("natural") == "water"
            or tags.get("waterway") == "riverbank"
            or tags.get("landuse") in ("reservoir", "basin")
        ):
            return "water", number(tags.get("depth", ""), 2)
        if (
            tags.get("natural") in ("wood", "scrub")
            or tags.get("landuse") in ("forest", "orchard")
            or tags.get("leisure") == "park"
        ):
            return "wood", 0
    else:
        road = tags.get("highway")
        if (
            road
            and road not in ("proposed", "construction", "abandoned", "platform")
            and tags.get("area") != "yes"
        ):
            kind = (
                "path" if road in ("path", "footway", "cycleway", "steps", "track", "bridleway") else "road"
            )
            if tags.get("bridge", "no") != "no":
                kind = "bridge"
            return kind, number(tags.get("width", ""), WIDTH.get(road, 4))
        if tags.get("waterway") in ("river", "stream", "canal", "ditch"):
            return "channel", number(tags.get("width", ""), 25 if tags["waterway"] == "river" else 2)


def features():
    factory = osmium.geom.WKBFactory()
    for obj in osmium.FileProcessor("local.osm.pbf").with_areas():
        area = obj.is_area()
        if not area and not obj.is_way():
            continue
        item = classify(obj.tags, area)
        if not item:
            continue
        try:
            geom = s.from_wkb(factory.create_multipolygon(obj) if area else factory.create_linestring(obj))
        except RuntimeError:
            counts["invalid"] += 1
            continue
        geom = transform(project, geom)
        kind, value = item
        if not area:
            geom = geom.buffer(value / 2, quad_segs=3)
            value = 0.7 if kind == "channel" else 0
        yield geom if geom.is_valid else geom.buffer(0), kind, value


def dem():
    rasters = []
    for lat in (49, 50):
        with rasterio.open(f"{lat}.tif") as src:
            rasters.append((src.read(1), ~src.transform))

    def sample(x, z):
        lon, lat = x / DX + LON, LAT - z / DZ
        result = np.zeros_like(lon, dtype=float)
        for i, (data, inv) in enumerate(rasters):
            mask = np.floor(lat) == 49 + i
            u, v = inv * (lon[mask], lat[mask])
            assert ((u >= 0) & (u < data.shape[1])).all()
            result[mask] = map_coordinates(data, [v - 0.5, u - 0.5], order=1, mode="nearest")
        assert np.all((result > 30) & (result < 350))
        return result

    return sample


def triangles(geoms):
    parts = s.get_parts(s.constrained_delaunay_triangles(geoms))
    return s.get_coordinates(parts).reshape(-1, 4, 2)[:, :3, :]


def tile(x, z, mask, rows, sample):
    # All surface layers intersect the same terrain triangles to prevent buried paths.
    axis = np.arange(0, SIZE + STEP, STEP)
    xx, zz = np.meshgrid(axis + x, axis + z)
    heights = sample(xx, zz)
    a = np.stack([xx[:-1, :-1], zz[:-1, :-1]], -1).reshape(-1, 1, 2)
    grid = s.polygons(
        np.concatenate([a + [[0, 0], [STEP, 0], [0, STEP]], a + [[STEP, STEP], [0, STEP], [STEP, 0]]])
    )
    grid = s.intersection(grid[s.intersects(grid, mask)], mask)
    tree = s.STRtree(grid)

    def elevation(p):
        u, v = ((p - [x, z]) / STEP).T
        i, j = np.clip(u.astype(int), 0, len(axis) - 2), np.clip(v.astype(int), 0, len(axis) - 2)
        u, v = u - i, v - j
        h00, h11 = heights[j, i], heights[j + 1, i + 1]
        return (
            np.maximum(1 - u - v, 0) * h00
            + np.maximum(u + v - 1, 0) * h11
            + np.minimum(u, 1 - v) * heights[j, i + 1]
            + np.minimum(v, 1 - u) * heights[j + 1, i]
        )

    layers = {"ground": [triangles(grid).reshape(-1, 2)]}
    buildings = []
    depths = []
    for geom, kind, value in rows:
        g = geom.intersection(mask)
        if g.area < 0.01:
            continue
        counts[kind] += 1
        if kind == "house":
            roof = triangles(g).reshape(-1, 2)
            if not len(roof):
                continue
            top = sample(*s.get_coordinates(geom).T).max() + value
            buildings.append(np.column_stack((roof, np.full(len(roof), top))))
            for ring in s.get_rings(s.get_parts(g)):
                pts = s.get_coordinates(ring)
                base = np.column_stack((pts, elevation(pts) - 0.5))
                high = np.column_stack((pts, np.full(len(pts), top)))
                buildings.append(
                    np.stack([base[:-1], base[1:], high[:-1], high[:-1], base[1:], high[1:]], 1).reshape(
                        -1, 3
                    )
                )
        else:
            ids = tree.query(g, predicate="intersects")
            p = triangles(s.intersection(grid[ids], g)).reshape(-1, 2)
            layers.setdefault(kind, []).append(p)
            if kind in ("water", "channel"):
                # A modelled bed, tapering to zero at banks. Use the original shore across seams.
                bed = p.reshape(-1, 3, 2)
                mid = bed.mean(axis=1)
                fan = np.stack([bed, np.roll(bed, 1, axis=1), np.repeat(mid[:, None], 3, axis=1)], 2).reshape(
                    -1, 2
                )
                depth = np.minimum(value, s.distance(s.points(fan), geom.boundary) * 0.45)
                depths.append(np.column_stack((fan, elevation(fan) + 0.08 - depth)))
    result = {}
    for name, offset in {
        "ground": 0,
        "wood": 0.04,
        "channel": 0.07,
        "water": 0.08,
        "path": 0.12,
        "road": 0.16,
        "bridge": 0.45,
    }.items():
        if name in layers:
            p = np.concatenate(layers[name])
            result[name] = np.column_stack((p, elevation(p) + offset))
    for name, arrays in [("house", buildings), ("bed", depths)]:
        if arrays:
            result[name] = np.concatenate(arrays)
    # Each layer stores vertex count followed by XYZ triples, local centimetres / 2 horizontally.
    with (OUT / f"{x // SIZE}_{z // SIZE}.bin").open("wb") as f:
        for name in ("ground", "wood", "channel", "water", "path", "road", "bridge", "house", "bed"):
            p = result.get(name, np.empty((0, 3)))
            q = np.rint((p[:, [0, 2, 1]] - [x, 0, z]) * [50, 100, 50])
            assert np.all((q >= 0) & (q <= 65535))
            f.write(len(q).to_bytes(4, "little"))
            f.write(q.astype("<u2").tobytes())


def extent():
    import heapq
    from collections import defaultdict

    graph = defaultdict(list)
    cities = []
    factory = osmium.geom.WKBFactory()
    for obj in osmium.FileProcessor("local.osm.pbf").with_areas():
        if obj.is_area() and obj.tags.get("name") == "Полтава":
            geom = transform(project, s.from_wkb(factory.create_multipolygon(obj)))
            print("Poltava candidate", obj.orig_id(), geom.area, obj.tags, flush=True)
            if geom.area > 50e6 and geom.area < 200e6:
                cities.append(geom)
        if not obj.is_way() or obj.tags.get("highway") not in (
            "trunk",
            "primary",
            "secondary",
            "tertiary",
            "trunk_link",
            "primary_link",
            "secondary_link",
            "residential",
            "unclassified",
        ):
            continue
        ref = obj.tags.get("ref", "").replace("-", "").replace(" ", "")
        cost = 1 if "Н12" in ref or "H12" in ref else 5
        pts = [project(n.lon, n.lat) for n in obj.nodes]
        for a, b in itertools.pairwise(pts):
            length = math.dist(a, b) * cost
            graph[a].append((b, length))
            graph[b].append((a, length))
    city = max(cities, key=lambda g: g.area)
    start, end = [min(graph, key=lambda p: math.dist(p, q)) for q in [(0, 0), project(34.551, 49.589)]]
    queue = [(0, start)]
    dist, parent = {start: 0}, {}
    while queue:
        score, a = heapq.heappop(queue)
        if a == end:
            break
        if score > dist[a]:
            continue
        for b, cost in graph[a]:
            if score + cost < dist.get(b, math.inf):
                dist[b] = score + cost
                parent[b] = a
                heapq.heappush(queue, (score + cost, b))
    path = [end]
    while path[-1] != start:
        path.append(parent[path[-1]])
    route = s.LineString(path[::-1])
    print("route km", route.length / 1000, "city km²", city.area / 1e6, flush=True)
    print(
        [
            (round(p.x / DX + LON, 4), round(LAT - p.y / DZ, 4))
            for p in (route.interpolate(m) for m in range(0, int(route.length), 5000))
        ],
        flush=True,
    )
    Path("route.json").write_text(json.dumps(path[::-1]))
    return city.union(route.buffer(50, quad_segs=16)), path[::-1]


def fill_buildings(mask, rows):
    """Keep OSM first. Reject detections on mapped buildings, water and roads."""
    import gzip

    obstacles = s.STRtree([g for g, kind, _ in rows if kind not in ("wood", "path")])
    files = sorted(Path("ms").glob("*.csv.gz"))
    if len(files) != 6:
        raise RuntimeError("Expected six Ukraine parts from fetch.sh")
    for file in files:
        with gzip.open(file) as stream:
            for line in stream:
                feature = json.loads(line)
                ring = feature["geometry"]["coordinates"][0]
                if not s.intersects_xy(mask, *project(*ring[0])):
                    continue
                geom = s.Polygon([project(*p) for p in ring])
                if not geom.is_valid or geom.area < 10 or len(obstacles.query(geom, predicate="intersects")):
                    continue
                height = feature["properties"].get("height", -1)
                counts["Microsoft height" if height > 0 else "Microsoft estimated"] += 1
                rows.append((geom, "house", height if 0 < height < 300 else 4))


def main():
    OUT.mkdir(exist_ok=True)
    (OUT / "CDLA.txt").write_bytes(Path(__file__).with_name("CDLA.txt").read_bytes())
    mask, path = extent()
    s.prepare(mask)
    rows = [row for row in features() if mask.intersects(row[0])]
    fill_buildings(mask, rows)
    print("features", len(rows), flush=True)
    tree = s.STRtree([row[0] for row in rows])
    sample = dem()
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
            tile(x, z, part, [rows[k] for k in sorted(tree.query(square))], sample)
            tiles.append(f"{i}_{j}")
            if len(tiles) % 25 == 0:
                print(len(tiles), counts, flush=True)
    print(len(tiles), counts)
    (OUT / "index.json").write_text(
        json.dumps({"tiles": tiles, "route": np.round(path, 2).tolist()}, separators=(",", ":"))
    )


if __name__ == "__main__":
    main()
