"""Verify every Sumy survey tile, bounds, elevation continuity, and 5 m route coverage."""

import gzip
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely as s

LAYERS = ("ground", "wood", "channel", "water", "path", "road", "bridge", "house", "bed")
SIZE = 1000
MAX_STEP_M = 15.0
LAT0, LON0 = 50.3115386, 34.8868923
DX = 111320.0 * math.cos(math.radians(LAT0))
DZ = 110574.0
REQUIRED_PLACES = (
    ("Sumy", 34.7981, 50.9077),
    ("Trostianets", 34.965, 50.48),
    ("Boromlya", 34.967, 50.62),
)


def tile_for(lon, lat):
    x, z = (lon - LON0) * DX, (LAT0 - lat) * DZ
    return math.floor(x / SIZE), math.floor(z / SIZE)


def barycentric_heights(pts, tris_xy, tris_y):
    """Interpolate height on 2D triangles at points pts (same row alignment)."""
    a, b, c = tris_xy[:, 0], tris_xy[:, 1], tris_xy[:, 2]
    v0 = b - a
    v1 = c - a
    v2 = pts - a
    denom = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]
    safe = np.where(np.abs(denom) > 1e-12, denom, 1.0)
    u = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / safe
    v = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / safe
    w = 1.0 - u - v
    return w * tris_y[:, 0] + u * tris_y[:, 1] + v * tris_y[:, 2]


def main():
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("sumy")
    index = json.loads((root / "index.json").read_text())
    assert (root / "CDLA.txt").is_file(), f"Missing {root / 'CDLA.txt'}"
    tile_keys = index["tiles"]
    assert tile_keys, "index.json contains no tiles"
    assert len(tile_keys) == len(set(tile_keys)), "Duplicate tile keys in index.json"
    tile_set = set(tile_keys)

    coords = [tuple(map(int, key.split("_"))) for key in tile_keys]
    is_vals = [c[0] for c in coords]
    js_vals = [c[1] for c in coords]
    print(
        f"Tiles: {len(tile_keys)}, bbox i=[{min(is_vals)}, {max(is_vals)}], "
        f"j=[{min(js_vals)}, {max(js_vals)}]"
    )
    assert min(js_vals) < 0, f"Expected negative j tiles (Sumy is north of Okhtyrka), got min j={min(js_vals)}"
    for name, lon, lat in REQUIRED_PLACES:
        ti, tj = tile_for(lon, lat)
        key = f"{ti}_{tj}"
        assert key in tile_set, f"Missing required {name} tile {key} ({lon}, {lat})"
        print(f"Place check OK: {name} -> {key}")

    line = s.LineString(index["route"])
    dists = np.arange(0, line.length, 5)
    samples = s.get_coordinates(s.line_interpolate_point(line, dists))
    samples = np.vstack([samples, index["route"][-1]])
    dists = np.append(dists, line.length)
    origins = np.floor(samples / SIZE).astype(int)
    seen = np.zeros(len(samples), bool)
    route_y = np.full(len(samples), np.nan)

    sizes = {}
    totals = np.zeros(len(LAYERS), int)
    sumy_water = [0, 0]
    trost_water = [0, 0]
    boromlya_water = [0, 0]
    ground_min, ground_max = float("inf"), float("-inf")
    all_min, all_max = float("inf"), float("-inf")

    for key, (i, j) in zip(tile_keys, coords):
        data = (root / f"{key}.bin").read_bytes()
        sizes[(i, j)] = (len(data), len(gzip.compress(data, compresslevel=6)))
        offset = 0
        for layer_idx in range(len(LAYERS)):
            count = int.from_bytes(data[offset : offset + 4], "little")
            assert count % 3 == 0, f"Non-triangle vertex count in {key} layer {LAYERS[layer_idx]}"
            tris = count // 3
            totals[layer_idx] += tris
            if layer_idx in (2, 3):
                idx_wc = 0 if layer_idx == 3 else 1
                if j <= -58:
                    sumy_water[idx_wc] += tris
                elif -23 <= j <= -13:
                    trost_water[idx_wc] += tris
                elif -39 <= j <= -32:
                    boromlya_water[idx_wc] += tris
            offset += 4
            xyz = np.frombuffer(data, "<u2", count=count * 3, offset=offset).reshape(-1, 3)
            offset += count * 6
            if count == 0:
                assert layer_idx != 0, f"Empty ground layer in {key}"
                continue
            assert np.all(xyz[:, [0, 2]] <= 50000), f"XY out of tile range in {key} layer {LAYERS[layer_idx]}"
            ymin_m = float(xyz[:, 1].min()) / 100.0
            ymax_m = float(xyz[:, 1].max()) / 100.0
            all_min = min(all_min, ymin_m)
            all_max = max(all_max, ymax_m)
            if layer_idx == 0:
                ground_min = min(ground_min, ymin_m)
                ground_max = max(ground_max, ymax_m)
                ids = np.flatnonzero((origins == [i, j]).all(axis=1))
                if len(ids):
                    tris_xy = xyz[:, [0, 2]].reshape(-1, 3, 2) / 50.0
                    tris_y = xyz[:, 1].reshape(-1, 3) / 100.0
                    polygons = s.polygons(tris_xy)
                    local_pts = samples[ids] - np.array([i, j]) * SIZE
                    pts = s.points(local_pts)
                    hit_pt_idx, hit_tri_idx = s.STRtree(polygons).query(pts, predicate="intersects")
                    if len(hit_pt_idx):
                        h = barycentric_heights(
                            local_pts[hit_pt_idx], tris_xy[hit_tri_idx], tris_y[hit_tri_idx]
                        )
                        for local_k, height in zip(hit_pt_idx, h):
                            idx = ids[local_k]
                            if not seen[idx]:
                                seen[idx] = True
                                route_y[idx] = height
        assert offset == len(data), f"Trailing/truncated bytes in {key}.bin: {offset} != {len(data)}"

    missing_count = int((~seen).sum())
    print(f"Route coverage: {int(seen.sum())}/{len(samples)} (missing={missing_count}, {line.length / 1000:.2f} km)")
    if missing_count:
        print("First missing:", samples[~seen][:20])
    assert seen.all(), "Route has uncovered 5 m samples"

    print(
        f"Elevation ground: [{ground_min:.2f}, {ground_max:.2f}] m | "
        f"all layers: [{all_min:.2f}, {all_max:.2f}] m"
    )
    assert 50.0 < ground_min < ground_max < 300.0, (
        f"Ground elevation out of expected Sumy/Okhtyrka range (50..300 m): [{ground_min:.2f}, {ground_max:.2f}]"
    )
    assert 40.0 < all_min < all_max < 400.0, (
        f"Layer elevation out of expected range (40..400 m): [{all_min:.2f}, {all_max:.2f}]"
    )

    assert np.all(np.isfinite(route_y)), "NaN elevation found along route"
    dy = np.abs(np.diff(route_y))
    max_k = int(np.argmax(dy))
    print(
        f"Route elevation: [{route_y.min():.2f}, {route_y.max():.2f}] m | "
        f"max 5 m step={dy[max_k]:.2f} m at km {dists[max_k] / 1000:.3f} "
        f"({route_y[max_k]:.2f} -> {route_y[max_k + 1]:.2f} m)"
    )
    jumps = np.flatnonzero(dy > MAX_STEP_M)
    if len(jumps):
        for k in jumps[:20]:
            print(
                f"JUMP > {MAX_STEP_M} m at {dists[k]:.1f} m tile {origins[k][0]}_{origins[k][1]} "
                f"xy=({samples[k, 0]:.1f}, {samples[k, 1]:.1f}): "
                f"{route_y[k]:.2f} -> {route_y[k + 1]:.2f} m (Δ={dy[k]:.2f} m)"
            )
        raise AssertionError(f"Found {len(jumps)} route elevation jump(s) > {MAX_STEP_M} m")

    print("Triangles by layer:", dict(zip(LAYERS, totals.tolist())))
    print(
        f"Water/channel tris: Sumy(j<=-58)={sumy_water[0]}/{sumy_water[1]} | "
        f"Trostianets(-23<=j<=-13)={trost_water[0]}/{trost_water[1]} | "
        f"Boromlya(-39<=j<=-32)={boromlya_water[0]}/{boromlya_water[1]}"
    )
    raw_bytes, gz_bytes = np.sum(list(sizes.values()), axis=0)
    print(f"Package size: {len(sizes)} files, raw={raw_bytes / 1e6:.2f} MB ({raw_bytes} B), gzip={gz_bytes / 1e6:.2f} MB ({gz_bytes} B)")

    def window(i, j):
        return np.sum([sizes.get((i + u, j + v), (0, 0)) for u in range(-1, 2) for v in range(-1, 2)], axis=0)

    centre_win = window(*origins[-1])
    max_win = np.max([window(*k) for k in sizes], axis=0)
    print(
        f"3x3 window: centre raw/gzip={centre_win[0] / 1e6:.2f}/{centre_win[1] / 1e6:.2f} MB | "
        f"max raw/gzip={max_win[0] / 1e6:.2f}/{max_win[1] / 1e6:.2f} MB"
    )


if __name__ == "__main__":
    main()
