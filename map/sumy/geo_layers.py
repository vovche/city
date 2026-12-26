"""Shared projection, OSM classification, DEM mosaic, and tile meshing helpers for Sumy."""

import gzip
import json
import math
from pathlib import Path

import numpy as np
import osmium
import shapely as s

# Shared Okhtyrka world frame (must match map/poltava/build.py and build_region.py).
LAT0, LON0 = 50.3115386, 34.8868923
DX = 111320.0 * math.cos(math.radians(LAT0))
DZ = 110574.0
SIZE, STEP = 1000, 25
LAYERS = ("ground", "wood", "channel", "water", "path", "road", "bridge", "house", "bed")
LAYER_OFFSETS = {
    "ground": 0.0,
    "wood": 0.04,
    "channel": 0.07,
    "water": 0.08,
    "path": 0.12,
    "road": 0.16,
    "bridge": 0.45,
}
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
BUILDING_HEIGHT = {
    "apartments": 16.0,
    "church": 14.0, "cathedral": 14.0,
    "office": 10.0, "hospital": 10.0, "school": 10.0, "public": 10.0, "university": 10.0, "college": 10.0,
    "industrial": 8.0, "warehouse": 8.0, "commercial": 8.0,
    "retail": 6.0, "kindergarten": 6.0,
    "garage": 3.0, "garages": 3.0, "shed": 3.0, "hut": 3.0, "cabin": 3.0, "roof": 3.0,
}


def project(lon, lat):
    return (lon - LON0) * DX, (LAT0 - lat) * DZ


def project_geom(geom):
    return s.transform(geom, lambda xy: np.column_stack(project(xy[:, 0], xy[:, 1])))


def unproject(x, z):
    return x / DX + LON0, LAT0 - z / DZ


def number(value, default):
    try:
        n = float(value.strip().rstrip(" m").replace(",", "."))
        if 0 < n < 300:
            return n
    except ValueError:
        pass
    return default


def classify(tags, area, counts):
    if area:
        btype = tags.get("building", "no")
        if btype != "no":
            levels = number(tags.get("building:levels", ""), None)
            height = number(tags.get("height", ""), None)
            counts["osm_house"] += 1
            if height:
                counts["height"] += 1
                return "house", height
            if levels:
                counts["levels"] += 1
                return "house", levels * 3 + 1
            if btype in BUILDING_HEIGHT:
                counts["type_estimated"] += 1
                return "house", BUILDING_HEIGHT[btype]
            counts["estimated"] += 1
            return "house", 4.0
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


def features(pbf_path, counts):
    factory = osmium.geom.WKBFactory()
    for obj in osmium.FileProcessor(str(pbf_path)).with_areas():
        area = obj.is_area()
        if obj.tags.get("man_made") == "chimney" and (area or obj.is_node() or (obj.is_way() and not obj.is_closed())):
            counts["chimney"] += 1
        if not area and not obj.is_way():
            continue
        item = classify(obj.tags, area, counts)
        if not item:
            continue
        try:
            geom = s.from_wkb(factory.create_multipolygon(obj) if area else factory.create_linestring(obj))
        except RuntimeError:
            counts["invalid"] += 1
            continue
        geom = project_geom(geom)
        kind, value = item
        if not area:
            geom = geom.buffer(value / 2, quad_segs=3)
            value = 0.7 if kind == "channel" else 0
        yield geom if geom.is_valid else geom.buffer(0), kind, value


def polygonal_only(geom):
    if geom.is_empty or geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    polys = [p for p in s.get_parts(geom) if p.geom_type == "Polygon" and p.area > 0]
    if not polys:
        return s.Polygon()
    return polys[0] if len(polys) == 1 else s.MultiPolygon(polys)


def triangles(geoms):
    parts = s.get_parts(s.constrained_delaunay_triangles(geoms))
    if not len(parts):
        return np.empty((0, 3, 2))
    return s.get_coordinates(parts).reshape(-1, 4, 2)[:, :3, :]


def fill_buildings(mask, rows, counts, ms_dir=Path("ms")):
    """Keep OSM first. Reject Microsoft detections overlapping mapped buildings, water, or roads."""
    obstacles = s.STRtree([g for g, kind, _ in rows if kind not in ("wood", "path")])
    files = sorted(ms_dir.glob("*.csv.gz"))
    if not files:
        raise RuntimeError(f"No Microsoft building parts (*.csv.gz) found in {ms_dir}")
    manifest = ms_dir / "manifest.txt"
    if manifest.is_file():
        expected = [line.strip() for line in manifest.read_text(encoding="utf-8").splitlines() if line.strip()]
        missing = [name for name in expected if not (ms_dir / name).is_file()]
        if missing:
            raise RuntimeError(f"Missing Microsoft building part(s) from manifest: {missing}")

    added_total = 0
    for file in files:
        scanned = 0
        added = 0
        with gzip.open(file) as stream:
            for line in stream:
                scanned += 1
                feature = json.loads(line)
                geom_raw = feature.get("geometry") or {}
                if geom_raw.get("type") != "Polygon":
                    continue
                ring = geom_raw["coordinates"][0]
                if len(ring) < 4 or not s.intersects_xy(mask, *project(*ring[0])):
                    continue
                geom = s.Polygon([project(*p) for p in ring])
                if not geom.is_valid or geom.area < 10 or len(obstacles.query(geom, predicate="intersects")):
                    continue
                height = (feature.get("properties") or {}).get("height")
                valid_h = height is not None and 0 < height < 300
                counts["ms_house"] += 1
                counts["Microsoft height" if valid_h else "Microsoft estimated"] += 1
                rows.append((geom, "house", float(height) if valid_h else 4.0))
                added += 1
        added_total += added
        print(f"Microsoft {file.name}: scanned={scanned}, added={added}", flush=True)
    return added_total


def build_tile(x, z, mask, rows, sample, out_dir, counts):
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
        i = np.clip(u.astype(int), 0, len(axis) - 2)
        j = np.clip(v.astype(int), 0, len(axis) - 2)
        u, v = u - i, v - j
        h00, h11 = heights[j, i], heights[j + 1, i + 1]
        return (
            np.maximum(1 - u - v, 0) * h00
            + np.maximum(u + v - 1, 0) * h11
            + np.minimum(u, 1 - v) * heights[j, i + 1]
            + np.minimum(v, 1 - u) * heights[j + 1, i]
        )

    layers = {"ground": [triangles(grid).reshape(-1, 2)]}
    buildings, depths = [], []
    for geom, kind, value in rows:
        g = polygonal_only(geom.intersection(mask))
        if g.area < 0.01:
            continue
        counts[kind] += 1
        if kind == "house":
            roof = triangles(g).reshape(-1, 2)
            if not len(roof):
                continue
            top = float(sample(*s.get_coordinates(geom).T).max()) + value
            buildings.append(np.column_stack((roof, np.full(len(roof), top))))
            for ring in s.get_rings(s.get_parts(g)):
                pts = s.get_coordinates(ring)
                if len(pts) < 2:
                    continue
                base = np.column_stack((pts, elevation(pts) - 0.5))
                high = np.column_stack((pts, np.full(len(pts), top)))
                buildings.append(
                    np.stack([base[:-1], base[1:], high[:-1], high[:-1], base[1:], high[1:]], 1).reshape(
                        -1, 3
                    )
                )
        else:
            ids = tree.query(g, predicate="intersects")
            if not len(ids):
                continue
            inter = s.intersection(grid[ids], g)
            inter = inter[s.area(inter) > 0]
            if not len(inter):
                continue
            p = triangles(inter).reshape(-1, 2)
            if not len(p):
                continue
            layers.setdefault(kind, []).append(p)
            if kind in ("water", "channel"):
                bed = p.reshape(-1, 3, 2)
                mid = bed.mean(axis=1)
                fan = np.stack([bed, np.roll(bed, 1, axis=1), np.repeat(mid[:, None], 3, axis=1)], 2).reshape(
                    -1, 2
                )
                depth = np.minimum(value, s.distance(s.points(fan), geom.boundary) * 0.45)
                depths.append(np.column_stack((fan, elevation(fan) + 0.08 - depth)))

    result = {}
    for name, offset in LAYER_OFFSETS.items():
        if name in layers:
            p = np.concatenate(layers[name])
            if len(p):
                result[name] = np.column_stack((p, elevation(p) + offset))
    for name, arrays in [("house", buildings), ("bed", depths)]:
        if arrays:
            result[name] = np.concatenate(arrays)

    # Each layer stores vertex count followed by XYZ triples: 2 cm XY local, 1 cm Y absolute.
    tile_path = out_dir / f"{x // SIZE}_{z // SIZE}.bin"
    with tile_path.open("wb") as f:
        for name in LAYERS:
            p = result.get(name, np.empty((0, 3)))
            q = np.rint((p[:, [0, 2, 1]] - [x, 0, z]) * [50, 100, 50])
            assert np.all(np.isfinite(q) & (q >= 0) & (q <= 65535)), (
                f"Quantization overflow in {tile_path.name} layer {name}"
            )
            f.write(len(q).to_bytes(4, "little"))
            f.write(q.astype("<u2").tobytes())
