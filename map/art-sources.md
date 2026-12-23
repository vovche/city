# Sources of the generated art

The game's NB3 art library (`app/public/assets/okh-nb3`) and the photo wall tiles
(`map/inputs/photo-tiles`) are made from generated images. Playing, `bun run dev` and
`bun run map:build` do not need the sources; changing the art does.

```bash
bun run sources:pull                 # everything, 1.9 GB, into .sources/ (ignored by git)
bun run sources:pull gemini          # or one archive
```

`sources.lock.json` pins the archives by sha256; they are assets of a `sources-…` GitHub Release.

| Archive | What | Needed to |
| --- | --- | --- |
| `gemini` (79 MB) | Gemini sheets: blocks of flats, private houses, facades, tree crowns, surfaces | cut the wall tiles |
| `nb3-library` (1.2 GB) | exactly the files `nb3_pack.py` reads: approved images, KTX2 textures, two models | repack the library |
| `nb3-originals` (0.6 GB) | images as the generator returned them, prompts (`city.jsonl`), tools | change a material; needs `nb3-library` |
| `nb3-models` (7 MB) | Blender scenes of the typical house and the station, their two paint images with prompts, the font of the sign | change these two models; needs the other two `nb3-…` archives |

Nine more Gemini sheets and the slate are in git: `map/refs/materials`.

All commands below run in the repository root, with

```bash
PY="uv run --no-project --python 3.12 --with-requirements map/requirements.txt"
```

## Wall tiles of the blocks of flats

```bash
$PY python map/generator/build_block_photo_tiles.py --out .cache/photo-tiles
```

The three tiles and the manifest are the files in `map/inputs/photo-tiles`; copy them there after a change
of the sheet or of a crop box, then `bun run map:build`. `crop-*` and `preview-*` are only for looking.

## Repack the NB3 library

```bash
$PY python map/generator/nb3_pack.py --source .sources/nb3 --out app/public/assets/okh-nb3
bun run map:status                   # "art ok": the same bytes as the published library
```

## Change a material

1. Put the new image in place of `.sources/nb3/production/output/<output>`; `uses.json` maps keys to outputs,
   `city.jsonl` has the prompts. Surfaces are square opaque 1K or 2K PNG that tile; atlases are 2048 × 2048
   PNG with alpha and four separate cells. Save a new prompt in `city.jsonl`.
2. If a surface shows repeats, let `detile/repair.py` cut it anew and look at `sheet.jpg` beside the result:

   ```bash
   ART="$PY --with-requirements map/requirements-art.txt"
   $ART python .sources/nb3/production/detile/repair.py mat-river-shingle
   ```

3. Encode it (needs [KTX-Software 4.4.2](https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2)).
   `--variant detile/…/candidate.png` takes the result of step 2, relative to `production/`:

   ```bash
   $ART python map/generator/nb3_encode.py mat-river-shingle --ktx <path to ktx> --note "what you saw"
   ```

4. Repack, look at it in the game, then on the owner's word `bun run map:publish` and
   `bun run sources:publish`; commit both lock files.

`replay/check.py` in `production/` proves that the approved surfaces come from the originals: it repeats the
cutting and compares every pixel. `replay/transforms.py` holds the functions as they were on that day.

## Change the typical house or the station

Scripts build both models: `map/generator/nb3_models`. They need [Blender 5.3.0](https://download.blender.org/release/)
(`BLENDER=<path>` if it is not in `PATH`) and the same KTX-Software.

```bash
bun install --cwd map
MODELS="$PY --with-requirements map/requirements-art.txt --with-requirements map/requirements-models.txt"
$MODELS python map/generator/nb3_models/build.py --ktx <path to ktx>     # 3–5 minutes
```

| Stage | Reads | Writes to `.cache/nb3-models` |
| --- | --- | --- |
| `geometry` | `house.py`, `station.py`, the font | `<model>-lod0..2.glb`, `<model>.blend` (LOD0) |
| `bake` | these GLB files | `baked/`: a second UV set; day, dusk and night light |
| `paint` | `01-brick.png`, `02-stucco.png` | `paint/`: eight tiles |
| `assemble` | `baked/`, `paint/`, `PAINT` in `assemble.py` | `.sources/nb3/delivery`, replaced as a whole |

Name stages to run only them: `build.py bake assemble --models station`.

- **Change the script** (sizes, windows, roof): run everything. All three LODs change together.
- **Change the scene by hand:** open `.sources/nb3/models/station.blend`, export glTF binary over
  `.cache/nb3-models/station-lod0.glb`, then run `bake paint assemble`. Run `geometry` first, because the other
  LODs come from the script, and not afterwards, because it overwrites your export. UVs stay in metres.
  Material names choose the paint, and names with `glass` or `door` glow at night.

Then repack the library as above and look at it in the game. Before `bun run sources:publish`, copy the new `.blend`
files from `.cache/nb3-models` to `.sources/nb3/models`: the script removes your local folders from them, but Blender
writes them back when you save by hand.

With nothing changed, the stages repeat the published GLB files, light maps and textures byte for byte
(checked on Linux x86-64 with the pinned versions).

## Limits

- A generator does not return the same image for the same prompt: the images are the source, not the prompts.
- Reference sheets of real buildings, scene pictures and rejected variants are left out: the game does not use them.
