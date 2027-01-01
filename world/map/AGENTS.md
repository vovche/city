# map: what Okhtyrka is made of

| Folder         | What                                                                                   |
| -------------- | -------------------------------------------------------------------------------------- |
| `edits/`       | sessions saved in the editor, one file each ([format](edits.md))                       |
| `sources/`     | hand-made additions and rules, one file per item; `kits.json` describes panel blocks   |
| `assets/`      | landmark models with their build scripts ([assets.md](assets.md))                      |
| `measured/`    | results of measuring tools; regenerate, never edit by hand                             |
| `refs/`        | pictures the texture steps read, and photos of typical houses                          |
| `art-sources.md` | originals of the generated art: download, change, repack                             |
| `generator/`   | code in World Builder. `build_data.py` runs `stages/01…33` in one namespace                             |
| `tests/`       | generator tests                                                                        |
| `budgets.json` | size limits of tiles                                                                   |

## Add or fix something

- **From the editor**: `bun run map:edit ~/Downloads/okhtyrka.edits my-street`. Only the new changes go to
  `edits/my-street.json`; ids that clash with other sessions are renumbered; a change of an object that
  somebody else changed meanwhile is refused.
- **From a source**: new file `sources/<kind>/<name>.json`, any latin name, no number and no id needed. Copy
  the shape of a neighbour; `reason`, `source` or `note` say where the fact comes from. Coordinates are
  metres of the world: `x` east, `z` south, as in the editor.

| `sources/`        | Item                                                                        |
| ----------------- | --------------------------------------------------------------------------- |
| `roads`           | road missing in OSM: `kind`, `points`                                       |
| `buildings`       | building missing in OSM: OSM `tags` and `geometry`                          |
| `areas`           | parking or square polygon with OSM `tags`                                   |
| `parking`         | row of parked cars                                                          |
| `canopies`        | canopy over a polygon                                                       |
| `streets`         | choices for OSM ways `wayIds`: `surface`, `fences`, `class` (`street`, `lane`), `walk` (`none`, `dirt`, `paved`), `gateBenches` (share 0–1), `pavement` (ground beside the lane instead of slabs) |
| `no-infill`       | polygon where no private houses are invented, with `reason`; `everyHouse`: found ones go too; `surface`: `asphalt` or `road_gravel`; `furniture: false`: no shelter, lamp, pole |
| `sports-grounds`  | pitch: size, turn, surface                                                  |
| `road-exceptions` | building that may touch a carriageway: `x`, `z`, `radius`, `reason`         |
| `water-depths` | bed of rivers and lakes: `mean`, `max`, measured `points`; every value says `measured` or `estimate` |
| `embankments` | raised road: OSM `wayIds`, `height` above the fields and water, `halfWidth`, `taper` ends |

One item per file means that parallel branches do not conflict. Nobody commits build results, so map changes
merge like code; one person rebuilds and publishes for all of them.

`bun run check` validates files in a second. After a change in `generator/` run `bun run map:check`.

## Rebuild and publish

Run the following commands from City with World and World Builder available.

```bash
bun run map:build     # a heavy job: one at a time per machine; replaces app/public/okhtyrka when all checks pass
bun run dev           # look at the changed places
bun run map:publish   # owner's word only
(cd app && bun tools/things/plan-street.ts)   # benches, bins and kiosks of the streets
# far land with roads and roofs: app/tools/horizon/compose-land.py, then LAND_WORLD in land-files.ts
git add map.lock.json app/src app/public/assets && git commit
```

`map/build.sh` is the list of steps: `--from tiles` resumes, `--only data` runs one, `--to verify` leaves the
app alone. Logs are in the build directory. The same inputs give the same bytes: `PYTHONHASHSEED=0`, library
versions are pinned in `requirements.txt` (`uv` installs them), random seeds come from ids.

### Build inputs (in git)

The checked-in inputs are in World. World Builder reads them from `map/inputs/` and
`map/region-inputs/` without downloading map data. The build needs
Bun, `uv` (Python 3.12 from `requirements.txt`), and Blender 5.3 (`BLENDER` if not on PATH); the
build directory defaults to `<repo>/.map-work` (ignored by git) and logs live under `logs/`.

| `map/inputs/` | What it is | Where it comes from |
| --- | --- | --- |
| `osm.json` | central ±4.6 km OSM extract | `generator/fetch_osm.py`; a new download changes the map |
| `dem30/` | 30 m bare-earth heights of the city and the region | FABDEM V1-2 (CC BY-NC-SA 4.0), `generator/fetch_dem.py` |
| `okhtyrka-chm-v2.npz` | central tree heights and canopy cover (CC BY 4.0) | `generator/fetch_meta_canopy.py` |
| `photo-tiles/` | wall texture source tiles | `generator/build_block_photo_tiles.py` from the owner's Gemini sheets ([City art sources](https://github.com/vovche/city/blob/main/map/art-sources.md)) |
| `microsoft-footprints-license.txt` | licence shipped with the map | Microsoft GlobalMLBuildingFootprints |

| `map/region-inputs/` | What it is | Where it comes from |
| --- | --- | --- |
| `osm-region.json` | ±15.6 km OSM extract (ODbL) | `generator/fetch_region_osm.py` |
| `microsoft-region.jsonl.gz` | outer Microsoft building footprints (CDLA-Permissive-2.0) | `generator/extract_microsoft.py` |
| `region-photos.json`, `photos/`, `PHOTO-LICENSES.txt` | geotagged Wikimedia Commons photos and attribution | `generator/fetch_region_photos.py` |
| `region-sentinel.json`, `region-sentinel.jpg`, `region-sentinel-tiles/` | one cloud-free summer Sentinel-2 L2A true-colour scene (Copernicus, attribution required) | `generator/fetch_region_sentinel.py` |

`region` step runs `build_region.py` from `map/region-inputs/` into the work directory on every
build (about 45 s), then merges the result with the city package. `fetch_region_sentinel.py` picks
a scene through the Earth Search STAC index and writes `region-sentinel-tiles/` (512 px per outer
tile) and the provenance JSON. There is no third-party satellite or aerial imagery in the inner
city or in the minimap: the minimap is drawn from OSM, Microsoft footprints and photo places; only
outer region terrain tiles carry Sentinel-2 textures. Override inputs with `MAP_INPUTS` and
`MAP_REGION_INPUTS` only when regenerating them outside the repository.

## Generator rules

- Stages share one namespace and run in name order; the order decides ids and random seeds. Put code into
  the stage it belongs to. Pure functions with tests go to a module beside `build_data.py`.
- To prove that a refactoring changes nothing, run the `data` step before and after and compare
  `data.json`, `trees.json`, `assets.json`.
- `trees.json` calls most trees of woods, field belts and rivers spruces. `sites` in the file tells the game which
  rows stand where (`note_tree_rows`); a stage that adds such rows must note them.
- Hand-made facts belong to `sources/`, never to code.
