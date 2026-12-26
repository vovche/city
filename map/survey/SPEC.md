# Deterministic Survey Map Specification (v1)

This document defines a portable, tool-agnostic specification for acquiring open geospatial data,
building clipped 1 km tiled 3D survey packages, and verifying them deterministically. It
formalizes the rules learned from `map/poltava/` and `map/sumy/` with zero dependency on `app/` or
`server/`.

The normative target schema is [target.schema.json](target.schema.json). The reference stdlib-only
validator and verifier is [check.py](check.py).

## 1. World Coordinate Frame & Projection

All geometry, routing, masks, tiles, and `index.json` route points live in a single local
equirectangular tangent frame anchored at `origin`:

- `origin = {lat: LAT0, lon: LON0, eq_radius_m_per_deg: 111320.0, dz_m_per_deg: 110574.0}`
  (Okhtyrka shared frame: `LAT0 = 50.3115386`, `LON0 = 34.8868923`).
- Scale factors (metres per WGS84 degree):
  - `DX = eq_radius_m_per_deg * cos(radians(LAT0))`
  - `DZ = dz_m_per_deg`
- Forward projection `(lon, lat) -> (x, z)` in metres:
  - `x = (lon - LON0) * DX` (**+x is east**)
  - `z = (LAT0 - lat) * DZ` (**+z is south**, so locations north of `origin` have negative `z`)
- Inverse projection `(x, z) -> (lon, lat)`:
  - `lon = x / DX + LON0`
  - `lat = LAT0 - z / DZ`
- Elevation `Y` is absolute metres above the DEM vertical datum (**+y is up**).
- Tile index `(i, j)` for tile side `SIZE` (default `1000` m):
  - `i = floor(x / SIZE)`, `j = floor(z / SIZE)`
  - Tile origin in world metres is `(i * SIZE, j * SIZE)` covering `[i*SIZE, (i+1)*SIZE) × [j*SIZE, (j+1)*SIZE)`.
  - `floor` (never truncation toward zero) is mandatory so negative coordinates map monotonically
    (e.g., Sumy lies north of Okhtyrka and produces negative `j` indices down to `-73`).

## 2. Target Manifest Schema

Each city or corridor is declared as a standalone JSON manifest conforming to
`target.schema.json` (`schema_version: 1`). Required top-level sections:

| Field | Purpose |
| --- | --- |
| `name` | Slug matching `^[a-z0-9][a-z0-9_-]*$`; also default output directory name. |
| `origin` | Anchor `{lat, lon, eq_radius_m_per_deg, dz_m_per_deg}` for the local frame. |
| `bbox` | `[min_lon, min_lat, max_lon, max_lat]` in WGS84 degrees with strict ordering. |
| `corridor_buffer_m` | Positive buffer radius in metres around the routed corridor line. |
| `route` | `start`, `end`, `preferred_refs` (normalized by stripping dashes/spaces), `preferred_weight <= other_weight`, and allowed OSM `highway_classes`. |
| `settlements` | Non-empty list of destination/intermediate places: `name`, `osm_name` (matched against `name` or `name:uk`), `prefer_place` (`city`/`town`/`village`/`suburb`), `(min_area_km2, max_area_km2)`, `center {lon, lat}`, and optional `water_check_j_range` / `min_water_tris`. |
| `osm` | Pinned Geofabrik HTTPS PBF URL, `snapshot_date`, mandatory `extract_strategy: "smart"`, and optional `expected_water_relations` (e.g. Psel relation `6963595`). |
| `dem` | `provider: "copernicus-glo30"`, HTTPS `url_template`, exact sorted 1°×1° `tiles` list covering `bbox`, `pad_deg` (`0..0.1`), and `resampling` (`bilinear` or `nearest`). |
| `buildings` | OSM height formula (`level_height_m`, `level_base_m`), `fallback_height_m`, `max_height_m`, `type_heights_m` lookup table, Microsoft `dataset-links.csv` HTTPS URL, `ms_country`, exact sorted `ms_quadkeys_z9`, and `ms_min_area_m2`. |
| `road_widths_m` | Fallback width (metres) per OSM `highway` class. |
| `water` | Default `polygon_depth_m`, `channel_depth_m`, `river_default_width_m`, `minor_waterway_width_m`, and `bank_slope` taper factor. |
| `elevation` | Sanity bounds `ground_min_m < ground_max_m`, enclosing `all_min_m < all_max_m`, and `max_route_step_m` between consecutive route samples. |
| `package` | `tile_size_m`, `grid_step_m` (must divide `tile_size_m`), canonical 9 `layers`, 7 surface `layer_offsets_m`, quantization scales (`xy_scale_per_m`, `y_scale_per_m`), `route_sample_step_m`, odd `window_tiles`, and required `license_files`. |
| `budgets` | Optional hard ceilings: `max_raw_bytes`, `max_gzip_bytes`, `max_window_raw_bytes`, `max_window_gzip_bytes`. |
| `licenses` | SPDX/source tags for `osm`, `buildings`, and `dem`. |

OSM settlement selection rule: filter area candidates whose `name` or `name:uk` matches `osm_name`
and whose projected area falls strictly inside `(min_area_km2, max_area_km2)`. Prefer candidates
tagged with `place == prefer_place` or `boundary == "administrative"`, falling back to all sized
candidates only if none match; then pick the largest area deterministically.

## 3. Deterministic Open-Data Acquisition Rules

1. **OSM extract completeness (mandatory smart strategy):** Always extract regional PBF subsets
   using:
   ```sh
   osmium extract -b "$BBOX" --strategy=smart "$SRC_PBF" -f pbf -o local.osm.pbf.partial
   ```
   Omitting `--strategy=smart` silently drops member ways of large river multipolygons crossing the
   bbox (for example, the Psel river relation `6963595` in Sumy), causing missing water bodies.
   (Legacy `map/poltava/fetch.sh` omitted this flag; all targets under this spec require `"smart"`.)
2. **Dynamic 1°×1° Copernicus DEM discovery:** Derive required tiles directly from `bbox`:
   for `lat in range(floor(min_lat), ceil(max_lat))` and `lon in range(floor(min_lon), ceil(max_lon))`,
   tile id is `Copernicus_DSM_COG_10_{N|S}{abs(lat):02d}_00_{E|W}{abs(lon):03d}_00_DEM`.
3. **Dynamic z9 quadkeys & manifest pinning:** Compute Web Mercator zoom-9 quadkeys covering
   `bbox`, write `ms/quadkeys.txt`, resolve matching rows for `ms_country` from the pinned
   `dataset-links.csv`, and write exact filenames to `ms/manifest.txt`. Builders must fail if any
   manifest-listed `.csv.gz` part is missing.
4. **Atomic downloads:** Download every remote file to `<target>.partial` with explicit user-agent
   and retry, then `mv` atomically to `<target>` only on exit status `0`. Skip download only when
   the final file exists and is non-empty.
5. **Offline/cache reuse:** Support passing a pre-existing source PBF (e.g., `PBF_PATH`) or reusing
   a cached regional snapshot before fetching from the network.
6. **Heavy-job locking:** Serialize CPU/IO-intensive steps (`osmium extract`, tile meshing,
   texture/asset builds) with a shared lock: `flock "${HEAVY_LOCK:-../heavy.lock}" <command>`.

## 4. Deterministic Geometry & Elevation Rules

1. **Grid-aligned outward DEM merge snap:** When mosaicking 1°×1° DEM tiles covering padded
   projected bounds `raw_bounds`, snap bounds *outward* to the reference dataset's pixel grid
   `(rx, ry)` and origin `(ox, oy)` before calling `rasterio.merge(..., resampling=bilinear,
   nodata=nan, dtype="float32")`:
   - `left   = ox + floor((raw_left   - ox) / rx) * rx`
   - `bottom = oy - ceil ((oy - raw_bottom) / ry) * ry`
   - `right  = ox + ceil ((raw_right  - ox) / rx) * rx`
   - `top    = oy - floor((oy - raw_top)    / ry) * ry`
   Unsnapped bounds can introduce trailing NaN border columns or rows; fail immediately if any NaN
   pixel remains in the merged mosaic.
2. **No artificial seam smoothing:** Sample directly from the merged Copernicus mosaic without
   invented blending, feathering, or seam offsets unless an actual vertical bias is measured and
   documented between tiles. (Copernicus GLO-30 is a DSM including roofs and canopy; do not claim
   engineering-grade bare-earth accuracy.)
3. **Constrained-Delaunay draping & Z-offsets:** Build a regular `grid_step_m` (25 m) terrain grid
   per tile, clip to the tile intersection of the union mask (settlement boundaries ∪ corridor
   buffer), and intersect every surface feature with those exact terrain triangles before applying
   constrained-Delaunay triangulation. Apply fixed vertical offsets above the interpolated terrain
   height to prevent z-fighting:
   `ground: 0.00 m`, `wood: 0.04 m`, `channel: 0.07 m`, `water: 0.08 m`, `path: 0.12 m`,
   `road: 0.16 m`, `bridge: 0.45 m`.
   Drop non-polygonal intersection slivers (keeping only `Polygon`/`MultiPolygon` with area ≥ 0.01 m²).
4. **Deterministic building merging & height precedence:**
   - Insert valid OSM buildings first. Resolve building height strictly as:
     1. OSM `height` (parsed numeric, `0 < h < max_height_m`),
     2. OSM `building:levels * level_height_m + level_base_m` (default `levels * 3 + 1`),
     3. `buildings.type_heights_m[building_type]`,
     4. `buildings.fallback_height_m` (default `4.0 m`).
   - Track provenance counters (`osm_house`, `height`, `levels`, `type_estimated`, `estimated`,
     `ms_house`, `Microsoft height`, `Microsoft estimated`, `invalid`, `chimney`).
   - Merge Microsoft footprints only when `Polygon` is valid, area ≥ `ms_min_area_m2` (10 m²), and
     does not intersect an obstacle STRtree built from mapped OSM buildings, water, channels, roads,
     or bridges (`wood` and `path` do not block footprints).
   - Extrude roofs flat to `max(sample(original_footprint_vertices)) + value` and walls down to
     `elevation(vertex) - 0.5 m` so buildings never float on slopes.
5. **Water & channel beds:** Taper depth linearly from the **original unclipped** feature boundary
   to avoid artificial walls across 1 km tile seams:
   `depth = min(default_depth, distance(pt, original_boundary) * bank_slope)` with
   `polygon_depth_m = 2.0`, `channel_depth_m = 0.7`, `bank_slope = 0.45`. Emit bed fan triangles
   at `elevation(pt) + water_offset - depth` (`water_offset = 0.08 m`).
6. **Routing:** Build an undirected road graph over `highway_classes`, weighting ways whose
   normalized `ref` matches `preferred_refs` by `preferred_weight` (1) and others by
   `other_weight` (5). Run Dijkstra between the nearest graph nodes to `start` and `end`. Ignore
   one-way and turn restrictions because the route is a survey centreline, not turn-by-turn nav.

## 5. Portable Binary Package Contract

A built package directory `<pkg_dir>/` contains:

- `index.json`: UTF-8 JSON object with at least:
  - `"tiles"`: unique canonical tile key strings `"{i}_{j}"` (no leading zeros, no `"-0"`).
  - `"route"`: ordered list of `[x, z]` world-metre coordinates (`>= 2` finite points).
- License files declared in `package.license_files` (at minimum `CDLA.txt` copied verbatim for
  Microsoft GlobalMLBuildingFootprints, CDLA Permissive 2.0).
- One binary file `{i}_{j}.bin` per entry in `index.json["tiles"]`, with no stray `.bin` files.

Each `{i}_{j}.bin` is **little-endian** and stores exactly **9 layers** in fixed order:

`ground`, `wood`, `channel`, `water`, `path`, `road`, `bridge`, `house`, `bed`.

Each layer record is:

1. `uint32` (`<I`): vertex count `N` (must be divisible by 3; `N > 0` required for `ground`).
2. `N` packed `(qx, qy, qz)` triples of `uint16` (`<HHH`, 6 bytes per vertex).

Quantization (with `SIZE = 1000`, `xy_scale_per_m = 50`, `y_scale_per_m = 100`):

- `qx = round((x - i * SIZE) * 50)` — **2 cm horizontal**, range `[0, 50000]` (fits `uint16`).
- `qy = round(y * 100)` — **1 cm absolute vertical**, range `[0, 65535]` (`0..655.35 m`).
- `qz = round((z - j * SIZE) * 50)` — **2 cm horizontal**, range `[0, 50000]`.

**Streaming budget:** Viewers retain an odd `window_tiles × window_tiles` (3×3) sliding tile
window centred on the camera tile. Record total raw/gzip bytes and centre/max 3×3 window bytes;
when `budgets` are set in the target manifest, exceeding any ceiling fails verification.

## 6. Deterministic Verification Invariants

Every target build must pass all gates below before publishing or copying into a viewer:

1. **Manifest & license:** Target passes `check.py validate-target`; every file listed in
   `package.license_files` exists and is non-empty; OSM (`ODbL-1.0`), Microsoft (`CDLA-Permissive-2.0`),
   and Copernicus (`COPERNICUS-GLO30`) attributions are retained.
2. **Tile naming, uniqueness, and layout:** Unique canonical `i_j` keys, exact 1:1 match with
   `*.bin` files on disk, valid 9-layer headers, `count % 3 == 0`, exact byte length
   `offset == len(data)` (zero truncated or trailing bytes), and non-empty `ground` in every tile.
3. **Zero NaN / non-finite / out-of-range coordinates:** Finite `index.json` route points; zero
   NaN pixels in merged DEM; every quantized `qx, qz` in `[0, tile_size_m * xy_scale_per_m]`.
4. **Water multipolygon member completeness:** Extract uses `--strategy=smart`; optional
   `expected_water_relations` are checked during extraction/build, and per-settlement
   `water_check_j_range` bands assert `water + channel >= min_water_tris` in `verify-package`.
5. **100% route coverage:** Sampling the route polyline at `route_sample_step_m` (5 m) intervals
   plus the final endpoint, every single sample must intersect a `ground` triangle inside its
   owning tile (`missing == 0`).
6. **Settlement place-tile presence:** For every target settlement, `tile_for(center)` must exist
   in `index.json["tiles"]`.
7. **Elevation sanity & step continuity:** `ground_min_m < min_ground < max_ground < ground_max_m`,
   `all_min_m < min_all < max_all < all_max_m`, all sampled route heights finite, and max
   consecutive 5 m route height delta `<= max_route_step_m` (15.0 m).
8. **Building-height provenance counts:** Builders print exact counts for `height`, `levels`,
   `type_estimated`, `estimated`, `ms_house` (`Microsoft height` / `Microsoft estimated`),
   `invalid`, and `chimney` so regressions are immediately visible.
9. **Package & 3×3 window budget:** Report layer triangle totals, raw/gzip package bytes, and
   centre/max 3×3 window raw/gzip bytes; fail if any configured `budgets` limit is exceeded.

## 7. Extraction Roadmap (Standalone CLI Package)

`map/survey/` is intentionally decoupled from `app/` and `server/` so it can be lifted into a
standalone repository later with minimal effort:

1. **Create package root** (`pyproject.toml` with `survey-map` CLI entry point, optional extras
   `[build]` for `numpy`, `osmium`, `rasterio`, `scipy`, `shapely`; zero runtime deps for `check`).
2. **Move assets:** copy `SPEC.md`, `target.schema.json`, `targets/`, `check.py`, and `CDLA.txt`
   verbatim.
3. **Parameterize fetch/build:** generalize `map/sumy/fetch.sh` and `map/sumy/{build,geo_layers}.py`
   to read all parameters directly from `<target.json>` instead of module-level constants.
4. **Add relation-completeness check:** inspect `local.osm.pbf` for each entry in
   `osm.expected_water_relations` as an automated pre-build gate.
5. **Pin reproducible lock/tests:** ship unit tests using synthetic mini-targets + fixtures, publish
   schema versioned releases, and consume built packages in `city` as static data artefacts.
