# Скани для Кам’янця

[Оригінали CC0 1.0 та автори](../../../public/assets/surfaces/kamianets/CREDITS.txt) · [English](README.md)
Запускайте звідси з Python 3.12, NumPy 2.5.5 і Pillow 13.0.0. Не додавайте `dl` і `src` до git.
Беріть Poly Haven 2K, якщо не вказано інше. Порядок карт для перейменування
`Diffuse, nor_gl, Rough, AO, Displacement` (ambientCG `Color, NormalGL, Roughness, AmbientOcclusion, Displacement`).

- `dl/stone/ph/<id>/` — `castle_wall_slates`, `sandstone_blocks_08`, `rustic_stone_wall_02` (1K).
  Лише перші чотири карти, `{diff,nor_gl,rough,ao}_{2k|1k}.jpg`. Архів ambientCG `Rock004_1K-JPG.zip` розпакуйте в `dl/stone/ac/Rock004_1K/x/` без перейменування.
- `dl/plaster/ph2k/<id>/` — `painted_plaster_wall`, `red_plaster_weathered`, `castle_wall_slates`. Назви файлів `d.jpg, n.png, r.png, a.png, h.png`.
- `dl/rock/<id>_2k/` — `marble_cliff_04`, `cobblestone_floor_03`, `grassy_cobblestone`, `grass_path_2`, `forrest_ground_01`,
  ambientCG `Rock023_2K-PNG.zip` і `Rock022_2K-PNG.zip`. Назви файлів `{albedo,normal,rough,ao,disp}.png`.
- `dl/roofdoor/<id>/` — `clay_roof_tiles_03`, `roof_slates_02`, `green_metal_rust`, `rusty_metal_sheet`, `brown_planks_03`.
  Назви файлів `Diffuse_2k.jpg` і `{nor_gl,Rough,AO,Displacement}_2k.png`.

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
