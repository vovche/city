# Materials of Kamianets-Podilskyi

[Українською](materials.uk.md)

Only `?city=kamianets` loads this set. Four scans replace shared ones. Keep the eight new names
out of other towns, where they fall back to `plaster_smooth`. Examples use the scan mean in sRGB.

| Surface | Use | m per repeat | In this set | Material |
| --- | --- | --- | --- | --- |
| `stone_rubble` | Rubble masonry for ramparts and towers | 3.2 | replacement | `stone_rubble__9e9789` |
| `limestone_rock` | Bedded limestone of the canyon | 8 | new | `limestone_rock__aaa395` |
| `limestone_slab` | Thin split slabs for walls and repairs | 3.6 | new | `limestone_slab__9b9689` |
| `plaster_worn` | Weathered plaster for painted façades | 4 | replacement | `plaster_worn__cbcbcb` |
| `plaster_old` | Flaking plaster over exposed masonry | 4 | new | `plaster_old__bfbdb9` |
| `stone_plinth` | Dressed blocks for plinths and portals | 3 | replacement | `stone_plinth__b5ad9e` |
| `cobble_setts` | Rows of stone setts for streets | 3 | new | `cobble_setts__7c7a76` |
| `cobble_field` | Fieldstones in grass and earth for yards | 3.6 | new | `cobble_field__898476` |
| `wood_shingle` | Wooden shingles for tower roofs | 4 | replacement | `wood_shingle__716c65` |
| `roof_tin` | Painted sheet metal with standing seams | 2.4 | new | `roof_tin__8b8b8a` |
| `roof_clay_tile` | Fired clay tiles for pitched roofs | 2.6 | new | `roof_clay_tile__81523c` |
| `door_oak` | Oak boards with iron straps for gates | 1.2 | new | `door_oak__4d3f31` |

## On the model

- Name the material `<surface>__<rrggbb>`. Lay out UVs in metres along the wall and down.
- Use `floor_<surface>__<rrggbb>` underfoot. The map sets the coordinates, so omit UVs.
  `floor_stone_rubble` becomes `cobble_field`. Use `far_` for the simplified model in the distance.
- Far tiles leave out every `metal_`. `old-castle/far_metal.py` renames the metal of a light model that is seen from afar
  (domes, crosses, roofs, wall panels) to `gold`, `plain` or `far_metal_profiled`. The look stays the same.
- For cliffs use `cliff_rock__aaa395` without UVs. It selects `limestone_rock`.
- Start `door_oak` UVs at the bottom of the leaf. The straps sit at 0.3 and 0.9 m in each 1.2 m repeat.
- Keep `plaster_old` to pale paint and stretches up to 8 m long.
- Most red roofs in the Old Town are painted sheet metal (`roof_tin`). Use `roof_clay_tile` for actual tiles.
- The rows of `cobble_setts` follow the image x axis. Lay that axis across the street.

## How repeats are hidden

On medium and high, patches of shifted masonry and split slabs break up `stone_rubble` and
`limestone_slab`. The cliff follows world coordinates at two scales. Low (phones) samples the
512 or 256 px picture once, without relief.

## Rebuild

Run `uv run app/tools/surfaces/pack.py --town kamianets <folder>` from the repository root.
Use the `src` folder made by the [source scripts](../../../../../app/tools/surfaces/kamianets/README.md).

## What is a guess

Scale and colour were judged by eye from Wikimedia Commons photographs. We have no exact
measurements. The photographs were for reference only. No pixels came from them.
