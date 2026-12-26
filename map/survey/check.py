#!/usr/bin/env python3
"""Pure-stdlib validator and package verifier for deterministic survey map targets."""

from __future__ import annotations

import array, gzip, json, math, re, struct, sys
from collections import defaultdict
from pathlib import Path

CANONICAL_LAYERS = ("ground", "wood", "channel", "water", "path", "road", "bridge", "house", "bed")
SURFACE_LAYERS = CANONICAL_LAYERS[:7]
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_-]*$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
QK9_RE = re.compile(r"^[0-3]{9}$")
TILE_KEY_RE = re.compile(r"^(0|-?[1-9][0-9]*)_(0|-?[1-9][0-9]*)$")
TOP_KEYS = {
    "schema_version", "name", "description", "origin", "bbox", "corridor_buffer_m", "route",
    "settlements", "osm", "dem", "buildings", "road_widths_m", "water", "elevation",
    "package", "budgets", "licenses",
}


def _num(v: object) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _int(v: object) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _ok(cond: bool, msg: str, errs: list[str]) -> None:
    if not cond:
        errs.append(msg)


def _pt_ok(pt: object, bbox: list[float] | None) -> bool:
    if not isinstance(pt, dict) or not (_num(pt.get("lon")) and _num(pt.get("lat"))):
        return False
    return bbox is None or (bbox[0] <= pt["lon"] <= bbox[2] and bbox[1] <= pt["lat"] <= bbox[3])


def project(lon: float, lat: float, origin: dict) -> tuple[float, float]:
    lat0, lon0 = float(origin["lat"]), float(origin["lon"])
    eq = float(origin.get("eq_radius_m_per_deg", 111320.0))
    return (lon - lon0) * eq * math.cos(math.radians(lat0)), (lat0 - lat) * float(origin["dz_m_per_deg"])


def tile_for(lon: float, lat: float, origin: dict, size_m: int) -> tuple[int, int]:
    x, z = project(lon, lat, origin)
    return math.floor(x / size_m), math.floor(z / size_m)


def expected_dem_tiles(bbox: list[float]) -> list[str]:
    lo_x, lo_y, hi_x, hi_y = bbox
    return sorted(
        f"Copernicus_DSM_COG_10_{'N' if la >= 0 else 'S'}{abs(la):02d}_00_{'E' if lo >= 0 else 'W'}{abs(lo):03d}_00_DEM"
        for la in range(math.floor(lo_y), math.ceil(hi_y))
        for lo in range(math.floor(lo_x), math.ceil(hi_x))
    )


def expected_quadkeys(bbox: list[float], zoom: int = 9) -> list[str]:
    lo_x, lo_y, hi_x, hi_y = bbox
    n = 1 << zoom
    xy = lambda la, lo: (
        max(0, min(n - 1, int((lo + 180.0) / 360.0 * n))),
        max(0, min(n - 1, int((1.0 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2.0 * n))),
    )
    qk = lambda x, y: "".join(str(((x >> (i - 1)) & 1) | (((y >> (i - 1)) & 1) << 1)) for i in range(zoom, 0, -1))
    x0, y1 = xy(lo_y, lo_x)
    x1, y0 = xy(hi_y, hi_x)
    return sorted({qk(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)})


def validate_target(t: dict) -> list[str]:
    errs: list[str] = []
    if not isinstance(t, dict):
        return ["target must be a JSON object"]
    req = TOP_KEYS - {"description", "budgets"}
    _ok(req <= t.keys(), f"missing top-level keys: {sorted(req - t.keys())}", errs)
    _ok(t.keys() <= TOP_KEYS, f"unknown top-level keys: {sorted(t.keys() - TOP_KEYS)}", errs)
    if errs:
        return errs

    _ok(_int(t["schema_version"]) and t["schema_version"] == 1, "schema_version must be 1", errs)
    _ok(isinstance(t["name"], str) and bool(NAME_RE.match(t["name"])), "invalid target name", errs)
    o = t["origin"]
    _ok(_num(o.get("lat")) and -85 <= o["lat"] <= 85, "origin.lat out of range", errs)
    _ok(_num(o.get("lon")) and -180 <= o["lon"] <= 180, "origin.lon out of range", errs)
    _ok(_num(o.get("dz_m_per_deg")) and o["dz_m_per_deg"] > 0, "origin.dz_m_per_deg must be > 0", errs)
    _ok(_num(o.get("eq_radius_m_per_deg", 111320.0)) and o.get("eq_radius_m_per_deg", 111320.0) > 0, "bad eq_radius", errs)

    raw_b = t["bbox"]
    b_ok = isinstance(raw_b, list) and len(raw_b) == 4 and all(_num(v) for v in raw_b)
    _ok(b_ok, "bbox must be 4 finite numbers [min_lon, min_lat, max_lon, max_lat]", errs)
    bbox = raw_b if b_ok else None
    if bbox:
        _ok(-180 <= bbox[0] < bbox[2] <= 180 and -85 <= bbox[1] < bbox[3] <= 85, "bbox ordering invalid", errs)
    _ok(_num(t["corridor_buffer_m"]) and t["corridor_buffer_m"] > 0, "corridor_buffer_m must be > 0", errs)

    r = t["route"]
    for end in ("start", "end"):
        _ok(_pt_ok(r.get(end), bbox), f"route.{end} missing or outside bbox", errs)
    _ok(isinstance(r.get("preferred_refs"), list) and bool(r["preferred_refs"]), "route.preferred_refs empty", errs)
    pw, ow = r.get("preferred_weight"), r.get("other_weight")
    _ok(_num(pw) and _num(ow) and 0 < pw <= ow, "route weights must satisfy 0 < preferred <= other", errs)
    hw = r.get("highway_classes")
    _ok(isinstance(hw, list) and bool(hw) and len(hw) == len(set(hw)), "route.highway_classes invalid", errs)

    st_list = t["settlements"]
    _ok(isinstance(st_list, list) and bool(st_list), "settlements must be non-empty", errs)
    for st in st_list if isinstance(st_list, list) else []:
        lbl = st.get("name", "?")
        _ok(isinstance(st.get("osm_name"), str) and bool(st["osm_name"]), f"{lbl}: missing osm_name", errs)
        _ok(st.get("prefer_place") in ("city", "town", "village", "suburb"), f"{lbl}: bad prefer_place", errs)
        lo, hi = st.get("min_area_km2"), st.get("max_area_km2")
        _ok(_num(lo) and _num(hi) and 0 < lo < hi, f"{lbl}: invalid area bounds", errs)
        _ok(_pt_ok(st.get("center"), bbox), f"{lbl}: center missing or outside bbox", errs)
        jr = st.get("water_check_j_range")
        if jr is not None:
            _ok(isinstance(jr, list) and len(jr) == 2 and all(_int(v) for v in jr) and jr[0] <= jr[1], f"{lbl}: bad j range", errs)

    osm, dem, b = t["osm"], t["dem"], t["buildings"]
    _ok(str(osm.get("pbf_url", "")).startswith("https://"), "osm.pbf_url must be https", errs)
    _ok(bool(DATE_RE.match(str(osm.get("snapshot_date", "")))), "osm.snapshot_date invalid", errs)
    _ok(osm.get("extract_strategy") == "smart", "osm.extract_strategy must be 'smart'", errs)
    _ok(dem.get("provider") == "copernicus-glo30", "dem.provider must be 'copernicus-glo30'", errs)
    _ok(str(dem.get("url_template", "")).startswith("https://") and "{tile}" in str(dem.get("url_template", "")), "dem.url_template invalid", errs)
    _ok(dem.get("resampling") in ("bilinear", "nearest"), "dem.resampling invalid", errs)
    _ok(_num(dem.get("pad_deg")) and 0 <= dem["pad_deg"] <= 0.1, "dem.pad_deg must be in [0, 0.1]", errs)
    if bbox:
        exp_d, got_d = expected_dem_tiles(bbox), dem.get("tiles")
        _ok(isinstance(got_d, list) and sorted(got_d) == exp_d and len(got_d) == len(set(got_d)), f"dem.tiles mismatch: expected {exp_d}", errs)
        exp_q, got_q = expected_quadkeys(bbox, 9), b.get("ms_quadkeys_z9")
        _ok(isinstance(got_q, list) and all(isinstance(q, str) and QK9_RE.match(q) for q in got_q) and sorted(got_q) == exp_q and len(got_q) == len(set(got_q)), f"ms_quadkeys_z9 mismatch: expected {exp_q}", errs)

    for k in ("level_height_m", "fallback_height_m", "max_height_m", "ms_min_area_m2"):
        _ok(_num(b.get(k)) and b[k] > 0, f"buildings.{k} must be > 0", errs)
    _ok(_num(b.get("level_base_m")) and b["level_base_m"] >= 0, "buildings.level_base_m must be >= 0", errs)
    _ok(isinstance(b.get("type_heights_m"), dict) and all(_num(v) and 0 < v <= b["max_height_m"] for v in b["type_heights_m"].values()), "buildings.type_heights_m invalid", errs)
    _ok(str(b.get("ms_dataset_links_url", "")).startswith("https://"), "ms_dataset_links_url must be https", errs)
    _ok(isinstance(t["road_widths_m"], dict) and bool(t["road_widths_m"]) and all(_num(v) and 0 < v <= 100 for v in t["road_widths_m"].values()), "road_widths_m invalid", errs)
    for k in ("polygon_depth_m", "channel_depth_m", "river_default_width_m", "minor_waterway_width_m", "bank_slope"):
        _ok(_num(t["water"].get(k)) and t["water"][k] > 0, f"water.{k} must be > 0", errs)

    el = t["elevation"]
    gmin, gmax, amin, amax = el.get("ground_min_m"), el.get("ground_max_m"), el.get("all_min_m"), el.get("all_max_m")
    _ok(all(_num(v) for v in (gmin, gmax, amin, amax)) and 0 <= amin <= gmin < gmax <= amax <= 655.35, "elevation bounds invalid", errs)
    _ok(_num(el.get("max_route_step_m")) and el["max_route_step_m"] > 0, "max_route_step_m must be > 0", errs)

    p = t["package"]
    ts, gs, xys, ys = p.get("tile_size_m"), p.get("grid_step_m"), p.get("xy_scale_per_m"), p.get("y_scale_per_m")
    _ok(_int(ts) and ts > 0 and _int(gs) and gs > 0 and ts % gs == 0, "tile_size_m must be divisible by grid_step_m", errs)
    _ok(tuple(p.get("layers", ())) == CANONICAL_LAYERS, f"package.layers must equal {CANONICAL_LAYERS}", errs)
    offs = p.get("layer_offsets_m", {})
    _ok(isinstance(offs, dict) and set(offs.keys()) == set(SURFACE_LAYERS) and all(_num(v) for v in offs.values()), "layer_offsets_m invalid", errs)
    _ok(_int(xys) and xys > 0 and _int(ts) and ts * xys <= 65535 and _int(ys) and ys > 0, "quantization scale overflow or invalid", errs)
    _ok(_num(p.get("route_sample_step_m")) and p["route_sample_step_m"] > 0, "route_sample_step_m must be > 0", errs)
    _ok(_int(p.get("window_tiles")) and p["window_tiles"] >= 1 and p["window_tiles"] % 2 == 1, "window_tiles must be positive odd int", errs)
    _ok(isinstance(p.get("license_files"), list) and bool(p["license_files"]), "license_files empty", errs)
    for k, v in (t.get("budgets") or {}).items():
        _ok(_int(v) and v > 0, f"budgets.{k} must be positive int", errs)
    for k in ("osm", "buildings", "dem"):
        _ok(isinstance(t["licenses"].get(k), str) and bool(t["licenses"][k].strip()), f"licenses.{k} missing", errs)
    return errs


def _sample_polyline(pts: list[list[float]], step: float) -> tuple[list[tuple[float, float]], list[float], float]:
    cum = [0.0]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        cum.append(cum[-1] + math.hypot(x1 - x0, z1 - z0))
    total, seg, d = cum[-1], 0, 0.0
    samples, dists = [], []
    while d < total:
        while seg + 1 < len(cum) and cum[seg + 1] < d:
            seg += 1
        span = cum[seg + 1] - cum[seg]
        u = 0.0 if span == 0 else (d - cum[seg]) / span
        x0, z0, x1, z1 = *pts[seg], *pts[seg + 1]
        samples.append((x0 + u * (x1 - x0), z0 + u * (z1 - z0)))
        dists.append(d)
        d += step
    samples.append((pts[-1][0], pts[-1][1]))
    dists.append(total)
    return samples, dists, total


def _sample_ground(vals: array.array, pts: list[tuple[int, float, float]], cell_q: int, y_scale: int) -> list[tuple[int, float]]:
    grid: dict[tuple[int, int], list[int]] = defaultdict(list)
    for ti in range(len(vals) // 9):
        o = ti * 9
        xs, zs = (vals[o], vals[o + 3], vals[o + 6]), (vals[o + 2], vals[o + 5], vals[o + 8])
        for cx in range(min(xs) // cell_q, max(xs) // cell_q + 1):
            for cz in range(min(zs) // cell_q, max(zs) // cell_q + 1):
                grid[(cx, cz)].append(ti)
    hits: list[tuple[int, float]] = []
    for idx, px, pz in pts:
        for ti in grid.get((int(px) // cell_q, int(pz) // cell_q), ()):
            o = ti * 9
            ax, az = vals[o], vals[o + 2]
            v0x, v0z = vals[o + 3] - ax, vals[o + 5] - az
            v1x, v1z = vals[o + 6] - ax, vals[o + 8] - az
            denom = v0x * v1z - v1x * v0z
            if abs(denom) <= 1e-12:
                continue
            v2x, v2z = px - ax, pz - az
            u = (v2x * v1z - v1x * v2z) / denom
            v = (v0x * v2z - v2x * v0z) / denom
            w = 1.0 - u - v
            if u >= -1e-9 and v >= -1e-9 and w >= -1e-9:
                hits.append((idx, (w * vals[o + 1] + u * vals[o + 4] + v * vals[o + 7]) / y_scale))
                break
    return hits


def verify_package(target: dict, pkg_dir: Path) -> int:
    t_errs = validate_target(target)
    if t_errs:
        print("TARGET INVALID:\n  - " + "\n  - ".join(t_errs), file=sys.stderr)
        return 1
    pkg, el = target["package"], target["elevation"]
    ts, gs, xy_s, y_s = pkg["tile_size_m"], pkg["grid_step_m"], pkg["xy_scale_per_m"], pkg["y_scale_per_m"]
    max_xy, cell_q, swap = ts * xy_s, gs * xy_s, sys.byteorder != "little"

    for name in pkg["license_files"]:
        lp = pkg_dir / name
        if not lp.is_file() or lp.stat().st_size == 0:
            raise ValueError(f"Missing or empty license file: {lp}")
    index = json.loads((pkg_dir / "index.json").read_text(encoding="utf-8"))
    keys, route = index.get("tiles"), index.get("route")
    if not isinstance(keys, list) or not keys or len(keys) != len(set(keys)):
        raise ValueError("index.json 'tiles' must be a non-empty unique list")
    if not isinstance(route, list) or len(route) < 2 or not all(isinstance(p, list) and len(p) == 2 and _num(p[0]) and _num(p[1]) for p in route):
        raise ValueError("index.json 'route' must be >= 2 finite [x, z] pairs")
    for k in keys:
        if not isinstance(k, str) or not TILE_KEY_RE.match(k):
            raise ValueError(f"Non-canonical tile key: {k!r}")
    coords = [tuple(map(int, k.split("_"))) for k in keys]
    if {p.name for p in pkg_dir.glob("*.bin")} != {f"{k}.bin" for k in keys}:
        raise ValueError("On-disk *.bin files do not match index.json['tiles']")

    tile_set = set(keys)
    print(f"Target: {target['name']} | Tiles: {len(keys)} | bbox i=[{min(c[0] for c in coords)}, {max(c[0] for c in coords)}], j=[{min(c[1] for c in coords)}, {max(c[1] for c in coords)}]")
    for st in target["settlements"]:
        key = "%d_%d" % tile_for(st["center"]["lon"], st["center"]["lat"], target["origin"], ts)
        if key not in tile_set:
            raise ValueError(f"Missing required settlement tile for {st['name']}: {key}")
        print(f"Place check OK: {st['name']} -> {key}")

    samples, dists, total_len = _sample_polyline(route, float(pkg["route_sample_step_m"]))
    by_tile: dict[tuple[int, int], list[tuple[int, float, float]]] = defaultdict(list)
    origins = [(math.floor(x / ts), math.floor(z / ts)) for x, z in samples]
    for idx, ((sx, sz), (ti, tj)) in enumerate(zip(samples, origins)):
        by_tile[(ti, tj)].append((idx, (sx - ti * ts) * xy_s, (sz - tj * ts) * xy_s))

    seen, route_y = [False] * len(samples), [math.nan] * len(samples)
    sizes, totals = {}, [0] * len(CANONICAL_LAYERS)
    wbands = {st["name"]: [0, 0] for st in target["settlements"] if "water_check_j_range" in st}
    g_min, g_max, a_min, a_max = math.inf, -math.inf, math.inf, -math.inf
    for key, (ti, tj) in zip(keys, coords):
        data = (pkg_dir / f"{key}.bin").read_bytes()
        sizes[(ti, tj)] = (len(data), len(gzip.compress(data, compresslevel=6)))
        off = 0
        for li, lname in enumerate(CANONICAL_LAYERS):
            if off + 4 > len(data):
                raise ValueError(f"Truncated header in {key}.bin layer {lname}")
            cnt = struct.unpack_from("<I", data, off)[0]
            off += 4
            if cnt % 3 != 0 or off + cnt * 6 > len(data):
                raise ValueError(f"Corrupt layer {lname} in {key}.bin (cnt={cnt})")
            totals[li] += cnt // 3
            if li in (2, 3):
                for st in target["settlements"]:
                    jr = st.get("water_check_j_range")
                    if jr and jr[0] <= tj <= jr[1]:
                        wbands[st["name"]][0 if li == 3 else 1] += cnt // 3
            if cnt == 0:
                if li == 0:
                    raise ValueError(f"Empty ground layer in {key}.bin")
                continue
            vals = array.array("H")
            vals.frombytes(data[off : off + cnt * 6])
            if swap:
                vals.byteswap()
            off += cnt * 6
            if max(vals[0::3]) > max_xy or max(vals[2::3]) > max_xy:
                raise ValueError(f"XY out of tile range in {key}.bin layer {lname}")
            ymin, ymax = min(vals[1::3]) / y_s, max(vals[1::3]) / y_s
            a_min, a_max = min(a_min, ymin), max(a_max, ymax)
            if li == 0:
                g_min, g_max = min(g_min, ymin), max(g_max, ymax)
                for idx, y in _sample_ground(vals, by_tile.get((ti, tj), ()), cell_q, y_s):
                    if not seen[idx]:
                        seen[idx], route_y[idx] = True, y
        if off != len(data):
            raise ValueError(f"Trailing bytes in {key}.bin: {off} != {len(data)}")

    missing = seen.count(False)
    print(f"Route coverage: {len(samples) - missing}/{len(samples)} (missing={missing}, {total_len / 1000:.2f} km)")
    if missing:
        raise ValueError(f"Route has {missing} uncovered sample(s)")
    if not (el["ground_min_m"] < g_min < g_max < el["ground_max_m"] and el["all_min_m"] < a_min < a_max < el["all_max_m"]):
        raise ValueError(f"Elevation out of bounds: ground=[{g_min:.2f},{g_max:.2f}], all=[{a_min:.2f},{a_max:.2f}]")
    print(f"Elevation ground: [{g_min:.2f}, {g_max:.2f}] m | all layers: [{a_min:.2f}, {a_max:.2f}] m")
    if not all(math.isfinite(y) for y in route_y):
        raise ValueError("Non-finite elevation found along route")
    dy = [abs(b - a) for a, b in zip(route_y, route_y[1:])]
    mk = max(range(len(dy)), key=dy.__getitem__)
    print(f"Route elevation: [{min(route_y):.2f}, {max(route_y):.2f}] m | max {pkg['route_sample_step_m']:g} m step={dy[mk]:.2f} m at km {dists[mk] / 1000:.3f}")
    if dy[mk] > el["max_route_step_m"]:
        raise ValueError(f"Route step {dy[mk]:.2f} m > {el['max_route_step_m']} m at km {dists[mk] / 1000:.3f}")

    print("Triangles by layer:", dict(zip(CANONICAL_LAYERS, totals)))
    for st in target["settlements"]:
        if st["name"] in wbands:
            wt, ct = wbands[st["name"]]
            print(f"Water/channel tris ({st['name']}): {wt}/{ct}")
            if wt + ct < st.get("min_water_tris", 0):
                raise ValueError(f"{st['name']} water+channel tris {wt + ct} < {st['min_water_tris']}")

    raw_b, gz_b = sum(v[0] for v in sizes.values()), sum(v[1] for v in sizes.values())
    half = pkg["window_tiles"] // 2
    win = lambda i, j: tuple(sum(sizes.get((i + u, j + v), (0, 0))[m] for u in range(-half, half + 1) for v in range(-half, half + 1)) for m in (0, 1))
    cw, wins = win(*origins[-1]), [win(*k) for k in sizes]
    mwr, mwg = max(x[0] for x in wins), max(x[1] for x in wins)
    print(f"Package size: {len(sizes)} files, raw={raw_b / 1e6:.2f} MB ({raw_b} B), gzip={gz_b / 1e6:.2f} MB ({gz_b} B)")
    print(f"{pkg['window_tiles']}x{pkg['window_tiles']} window: centre={cw[0] / 1e6:.2f}/{cw[1] / 1e6:.2f} MB | max={mwr / 1e6:.2f}/{mwg / 1e6:.2f} MB")
    budgets = target.get("budgets") or {}
    for lbl, val, lim in (("raw", raw_b, budgets.get("max_raw_bytes")), ("gzip", gz_b, budgets.get("max_gzip_bytes")), ("window_raw", mwr, budgets.get("max_window_raw_bytes")), ("window_gzip", mwg, budgets.get("max_window_gzip_bytes"))):
        if lim is not None and val > lim:
            raise ValueError(f"Budget exceeded for {lbl}: {val} > {lim}")
    print("PASS")
    return 0


def main(argv: list[str]) -> int:
    if len(argv) == 3 and argv[1] == "validate-target":
        t = json.loads(Path(argv[2]).read_text(encoding="utf-8"))
        errs = validate_target(t)
        if errs:
            print("FAIL:\n  - " + "\n  - ".join(errs), file=sys.stderr)
            return 1
        print(f"OK: {t['name']} (DEM={expected_dem_tiles(t['bbox'])}, z9_quadkeys={expected_quadkeys(t['bbox'], 9)}, settlements={len(t['settlements'])})")
        return 0
    if len(argv) == 4 and argv[1] == "verify-package":
        return verify_package(json.loads(Path(argv[2]).read_text(encoding="utf-8")), Path(argv[3]))
    print("Usage:\n  check.py validate-target <target.json>\n  check.py verify-package <target.json> <pkg_dir>", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
