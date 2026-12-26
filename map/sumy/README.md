# Optional Sumy (Н-12) survey

Run from a dedicated local data directory outside the checkout. Requires `osmium-tool`, `uv`, `curl`,
and Python 3.12. Set `CITY` to this checkout and `HEAVY_LOCK` to the shared lock path.

```sh
uv venv --python 3.12
uv pip install -r "$CITY/map/sumy/requirements.txt"
"$CITY/map/sumy/fetch.sh"
flock "$HEAVY_LOCK" .venv/bin/python "$CITY/map/sumy/build.py"
.venv/bin/python "$CITY/map/sumy/verify.py"
cp -r sumy "$CITY/app/public/"
```

Optional environment overrides for `fetch.sh`:

- `PBF_PATH`: path to an existing Ukraine Geofabrik PBF (otherwise reuses `ua.osm.pbf`,
  `$HOME/poltava-data/ua.osm.pbf` if present, or downloads `ukraine-261225.osm.pbf`).
- `BBOX`: `min_lon,min_lat,max_lon,max_lat` extract bounds (default `34.58,50.25,35.14,50.99`).
  Copernicus GLO-30 1°×1° tiles (`N50_00_E034_00` and `N50_00_E035_00` for default bounds) and
  Microsoft GlobalMLBuildingFootprints z9 quadkeys are derived from `BBOX` automatically.

The extract uses `osmium extract --strategy=smart` so large water multipolygons (including the
Psel river, relation `6963595`) retain all member ways. The network route favours Н-12 (`H12` /
`Н12`) ways from Okhtyrka `(0, 0)` through Trostianets and Boromlya to Sumy centre (`50.9077,
34.7981`), ignoring turn restrictions and direction for the survey. The mask unions the Sumy,
Trostianets, and Boromlya boundaries with a 150 m buffer around the route in the shared Okhtyrka
projection. The 25 m mesh interpolates a merged Copernicus GLO-30 DSM mosaic (including roofs and
canopy), so it is unsuitable for engineering measurements.

Road widths fall back to a class table. Bridges have a small visual offset. Water follows the
surface. Bed depths taper near shores and default to 2 m for polygons and 0.7 m for channels.
There are no local soundings. Dark green denotes mapped vegetation, including parks.
OSM `height` wins over `building:levels` × 3 m plus 1 m, then a `building`-type height table
(e.g. `apartments` 16 m, `church`/`cathedral` 14 m, schools/hospitals/offices 10 m, industrial 8 m,
retail/kindergarten 6 m, garages/sheds/roofs 3 m), and finally a 4 m fallback. Microsoft detections
fill unmapped gaps (checked against `ms/manifest.txt`).

Each `i_j.bin` uses 1 km origins at `(i × 1000, j × 1000)` in `build_region.py` / `map/poltava`
coordinates (`LAT0=50.3115386`, `LON0=34.8868923`). Because Sumy lies north of Okhtyrka, `j` indices
are negative. Nine triangle lists in fixed order are `ground`, `wood`, `channel`, `water`, `path`,
`road`, `bridge`, `house`, `bed`. Each starts with a little-endian `uint32` vertex count followed
by `uint16` XYZ triples (2 cm XY relative to the tile origin, 1 cm absolute Y). `index.json` stores
`{"tiles": [...], "route": [[x, z], ...]}`. `verify.py [dir]` checks bytes, bounds, Sumy /
Trostianets / Boromlya tile presence, river-water triangle counts, 5 m route coverage, elevation
range (`50..300 m` ground), and step continuity (`<= 15 m` between consecutive 5 m samples). Use a
clean output directory when changing inputs.

## Data credits

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, Geofabrik
  Ukraine 2026-12-25. Keep the derived OSM database available under ODbL with attribution.
- [Microsoft GlobalMLBuildingFootprints](https://github.com/microsoft/GlobalMLBuildingFootprints),
  [CDLA Permissive 2.0](CDLA.txt). The builder copies the agreement into the package.
- [Copernicus GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM),
  produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
  2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
