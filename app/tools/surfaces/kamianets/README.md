# Kamianets scans

[CC0 1.0 originals and authors](../../../public/assets/surfaces/kamianets/CREDITS.txt) · [Українською](README.uk.md)
Run here with Python 3.12, NumPy 2.5.5 and Pillow 13.0.0. Keep `dl` and `src` outside git.
Use Poly Haven 2K unless marked otherwise. Rename maps in this order
`Diffuse, nor_gl, Rough, AO, Displacement` (ambientCG `Color, NormalGL, Roughness, AmbientOcclusion, Displacement`).

- `dl/stone/ph/<id>/` — `castle_wall_slates`, `sandstone_blocks_08`, `rustic_stone_wall_02` (1K).
  First four maps only, `{diff,nor_gl,rough,ao}_{2k|1k}.jpg`. Unzip ambientCG `Rock004_1K-JPG.zip` in `dl/stone/ac/Rock004_1K/x/` unchanged.
- `dl/plaster/ph2k/<id>/` — `painted_plaster_wall`, `red_plaster_weathered`, `castle_wall_slates`. Use `d.jpg, n.png, r.png, a.png, h.png`.
- `dl/rock/<id>_2k/` — `marble_cliff_04`, `cobblestone_floor_03`, `grassy_cobblestone`, `grass_path_2`, `forrest_ground_01`,
  ambientCG `Rock023_2K-PNG.zip` and `Rock022_2K-PNG.zip`. Use `{albedo,normal,rough,ao,disp}.png`.
- `dl/roofdoor/<id>/` — `clay_roof_tiles_03`, `roof_slates_02`, `green_metal_rust`, `rusty_metal_sheet`, `brown_planks_03`.
  Use `Diffuse_2k.jpg` and `{nor_gl,Rough,AO,Displacement}_2k.png`.

```sh
python stone.py dl/stone src
python plaster.py dl/plaster src plaster_worn "Amal Kumar"
python plaster.py dl/plaster src plaster_old "Amal Kumar, Rob Tuytel" 64
python rock.py dl/rock src limestone_rock
python rock.py dl/rock src cobble_setts
python rock.py dl/rock src cobble_field
python roofdoor.py dl/roofdoor src roof_clay_tile wood_shingle roof_tin door_oak
uv run ../pack.py --town kamianets src
```
