# Optional N-12 survey

Run from a dedicated local data directory outside the checkout. Requires osmium-tool, uv, curl
and Python 3.12. Set CITY to this checkout and HEAVY_LOCK to the shared lock path.

```sh
uv venv --python 3.12
uv pip install -r "$CITY/map/poltava/requirements.txt"
"$CITY/map/poltava/fetch.sh"
flock "$HEAVY_LOCK" .venv/bin/python "$CITY/map/poltava/build.py"
.venv/bin/python "$CITY/map/poltava/verify.py"
cp -r poltava "$CITY/app/public/"
```

Open `/fly?poltava` for Poltava or `/fly?poltava=40` for km 40. W/S follows the route, A/D turns,
arrows explore the clipped terrain, Q/E changes altitude. This is a survey flight with its own
static package. The drive package and release scripts are unchanged.

The network route favours Н-12 ways, ignoring turn restrictions and direction for the survey.
The mask is a 50 m buffer in the game projection plus the Poltava city boundary. The 25 m mesh
interpolates a DSM, including roofs and canopy. It is unsuitable for engineering measurements.
Road widths fall back to a class table. Bridges have a small visual offset. Water follows the
surface. Bed depths taper near shores and default to 2 m for polygons and 0.7 m for channels.
The model has no local soundings. Dark green denotes mapped vegetation, including parks.
OSM height wins over levels × 3 m plus 1 m, then a 4 m fallback. Microsoft detections fill gaps.

Each file i_j.bin uses 1 km origins at i × 1000, j × 1000 in build_region.py coordinates.
Nine triangle lists in order are ground, vegetation, channel, water, path, road, bridge, building,
bed. Each has a little-endian uint32 vertex count and uint16 XYZ triples. Horizontal units are
2 cm relative to the origin and Y is absolute in cm. The viewer retains a 3 × 3 window.
The index contains tile names and a route in metres. verify.py checks tile bounds and samples
coverage every 5 m. Use a clean output directory when changing inputs.

## Data credits

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, Geofabrik
  Ukraine 2026-12-25. Keep the derived OSM database available under ODbL with attribution.
- [Microsoft GlobalMLBuildingFootprints](https://github.com/microsoft/GlobalMLBuildingFootprints),
  [CDLA Permissive 2.0](CDLA.txt). The builder copies the agreement into the package.
- [Copernicus GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM),
  produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
  2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
