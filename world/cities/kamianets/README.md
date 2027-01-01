# Kamianets-Podilskyi

The Old Town in the loop of the Smotrych canyon, the New Plan (Новий план) and the districts round them, a square
of 5.98 km. Ukrainian: [README.uk.md](README.uk.md). Open it from «Міста» in the main menu or with
`/drive?city=kamianets`.

## Build

```sh
MAP_WORK=/path/to/work tools/world-builder/map/kamianets/build.sh
```

The package lands in `$MAP_WORK/city`; the game reads it as `app/public/kamianets`. The inputs are in
`map/inputs`; `kamianets/prepare.py` and `kamianets/fetch_land.py` make them from the downloads.

`bun run map:publish kamianets` uploads the package and pins it in `map.lock.json` (only on the owner's
word). Until then `map:status` says `not published yet` and a release goes out without the town.

## What is measured

- Streets, houses, water, cliff lines, bridges: OpenStreetMap, snapshot in `map/site.json`.
- Lines of paths, stairs and footbridges come from OpenStreetMap, along with widths, surfaces
  and handrails where mapped.
- Heights: FABDEM V1-2, 30 m. Tree places and heights: Meta and WRI canopy height, 2 m.
- Land outside the square: ESA WorldCover 2021, 10 m.
- Length, height and spans of the Novoplanivskyi bridge: Structurae.

- Places of 2015 and 2021 that a player asked for follow their screenshots of Google Street View and
  Google Maps, looked at as a reference; of some, sizes were read too: the shops Kalyna and BudMaister
  (Skoropadskoho 40), Prykhodka 20, the bend of Svidnytskoho near number 7, the supermarket at Bandery 43,
  the shopping centre at Lesi Ukrainky 30, Zlahody 20 with its lane, the shop Lastivka. The pictures are
  not in the repository and no texture is made from them. See the [notes](map/assets/sights/notes.md).

Licences: [THIRD_PARTY.md](../../../THIRD_PARTY.md).

## What is a guess

- The eight food machines are an invention of the game, not places of the real town.
- Cliffs: the line is mapped, the drop is from the model; that 70% of it is an upright wall, the
  beds of the rock and its colour are not measured.
- River: 16 m wide, 1.2 m deep, 1.5 m under the valley floor of the model.
- Path heights come from the 30 m terrain model. Paths are cut into the slope. The maximum grade
  is 0.5 for paths and 0.6 for stairs. Each step rises 16 cm.
- Where no width is mapped, it depends on the type of path. Paths drawn in the water move to the bank.
- Footbridge designs follow photographs and OpenStreetMap tags. They include truss, suspension,
  plank bridges and one on a sluice. Dimensions are estimated by eye.
- At the foot of the Castle bridge is a pond. A brook runs through the arch. A ledge runs above
  the arch at a height of 12.3 m. On the map the stairs run straight into the bridge. The two upper
  flights from the ledge around the bastion therefore have their own ids `900000001` and `900000002`.
  Their routes and heights come from photographs and were not measured. The turns of the north stair
  (way 672669671) are moved by up to 1.5 m and got level landings, so that a walker does not slide off.
- Streets: profiles are smoothed to grades a car can take; the ground moves by up to 16 m on the
  canyon walls, where the model is coarsest.
- Width of the streets: as much as the mapped houses leave, at least 3.2 m. Where the mapped axis
  runs along a wall, it moves off the house, by up to 4.5 m; the houses stay (`streets.py`).
- Turf along the edge of the cliffs: raised over the steps of the 5 m terrain (`rock_walls.py`).
- Bridges: the piers and girders of all but the Novoplanivskyi. The Castle bridge is a solid wall with one
  arch, buttresses and a pipe, as on photographs; the size of the arch is measured on them (`stone_bridge.py`).
- Streets by the river: on its bank, 1.6 m and more over the water (`relief.py`); the model of the ground
  sees the wall of the canyon there.
- Bushes: crowns of 1.6-4 m of the canopy map; strips above and below the cliffs and round the castle are
  planted by `thickets` and `cliffThickets` of `map/site.json`, for photographs show them (`thickets.py`).
- Storeys of houses mapped without them: 2 or 3 by size and district (`prepare.py`).
- Towers and gates of the city walls: plain stone, 11 m where no height is mapped.
- The Old and the New Castle are models of their own; what is a guess there: their
  [notes](map/assets/old-castle/notes.md). The ground of the court is levelled by `pads` in
  `map/site.json`, for the 30 m model takes its walls for a hill; `trees` there is a list of single
  known trees (the tall spruce of the court, its height is from photographs).
- Ramparts, bastions and town walls: models of their own as well, see their
  [notes](map/assets/ramparts/notes.md). The ditches of the New Castle are drawn by `pads`.
- Schools are models of their own: seven after photographs, four typical for want of an open photograph, see the
  [notes](map/assets/schools/notes.md).
- The two street kiosks are typical ones, see their [notes](map/assets/kiosks/notes.md).
- Houses of the Old Town and the New Plan (`oldTown` in `map/site.json`): their outlines are mapped, the look
  follows rules taken from photographs of the town (`old_houses.py`, `old_walls.py`, `old_roofs.py` of the
  generator): plaster colours, one to three storeys, window rhythm, cornices, stone foot, hipped roofs. The
  squares there are laid level and paved, streets mapped as `sett` are cobbled, lanterns stand every 34 m.
  What a front wears (pairs of windows, heads, a hood, downpipes, an attic) is in `old_dress.py`.
- The full models of the houses are packed after the build by `tools/world-builder/map/kamianets/pack_heroes.mjs`, the way the tiles
  are (meshopt); git holds them unpacked.
- `pack_plants.mjs` beside it writes every plant into `vegetation.bin`, four bytes each: places to an eighth of a metre, heights to
  20 cm. The game reads this file instead of `trees.json`.
- The last step, `pack_heights.mjs`, moves the heights of the ground out of `drive.json` into `heights.bin`, to the same
  centimetre. For `build.py --ground` take the whole `drive.json`, which stays in `$MAP_WORK/build`.
- `modelledLanterns` in `map/site.json`: rings where the lanterns belong to a model, so the generator sets none.
- The lindens of Troitska and the trees by the Trinity church (`map/edits/troitska-trees.json`): their places are read
  from photographs, good to about two metres.
- Houses, church, town hall and well along the way from the Castle Bridge to the Polish Market are models of
  their own; what is a guess there: their [notes](map/assets/old-town/notes.md). What comes after them:
  [landmarks.md](landmarks.md).
- The gate of the Old Castle opens for a ticket ([rules](../../../app/docs/castle-gate.md)); its leaves are drawn
  by the game (`app/src/site/castle-gate`). No photograph shows them open or a car in the passage.
- `bare` in `map/site.json`: rings without the plants of the canopy map and guessed road signs, for photographs
  show bare lawns there.
- Species of the trees. Fields and colours of the land outside the square.

## Canyon paths in `map/site.json`

`waters` gives the pond outline (`ring`), brook lines (`points`) and water levels (`levels`).
`walks` changes tags and points by path id or adds new paths. Points may include a height.
In `bridges`, `style` gives the bridge type, `widthM` the deck width, `endsM` the heights at both ends
and `sagM` the sag at midspan. Dimensions are in metres. `low` marks a low bridge at bank level.
`paint` (`rust` or `green`) is the colour of the iron, `piers` the number of piers, `rails: false` a deck of planks without a handrail. The railing of a path
(`_rail`) is `pipe`, `bars`, `parapet` (a low wall) or `balustrade` (white); `-left`, `-right` or `-valley`
keeps it on one side.

## Wikimedia Commons photographs used for reference

| File | Author | Licence |
| --- | --- | --- |
| [Zamkovyj mist.jpg](https://commons.wikimedia.org/wiki/File:Zamkovyj_mist.jpg) | Олег Будзей | CC BY-SA 3.0 |
| [Пiвденнi сходи фортечного мосту, Кам'янець-Подільський 01.JPG](https://commons.wikimedia.org/wiki/File:%D0%9Fi%D0%B2%D0%B4%D0%B5%D0%BD%D0%BDi_%D1%81%D1%85%D0%BE%D0%B4%D0%B8_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%87%D0%BD%D0%BE%D0%B3%D0%BE_%D0%BC%D0%BE%D1%81%D1%82%D1%83,_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_01.JPG) | Ilya | CC BY-SA 3.0 |
| [Південні сходи Замкового мосту.jpg](https://commons.wikimedia.org/wiki/File:%D0%9F%D1%96%D0%B2%D0%B4%D0%B5%D0%BD%D0%BD%D1%96_%D1%81%D1%85%D0%BE%D0%B4%D0%B8_%D0%97%D0%B0%D0%BC%D0%BA%D0%BE%D0%B2%D0%BE%D0%B3%D0%BE_%D0%BC%D0%BE%D1%81%D1%82%D1%83.jpg) | Kugel | CC BY-SA 4.0 |
| [KamPod55.jpg](https://commons.wikimedia.org/wiki/File:KamPod55.jpg) | Visem | CC BY-SA 3.0 |
| [Smotrych Canyon 03.jpg](https://commons.wikimedia.org/wiki/File:Smotrych_Canyon_03.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Smotrych Canyon 06.jpg](https://commons.wikimedia.org/wiki/File:Smotrych_Canyon_06.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Smotrych Canyon 10.jpg](https://commons.wikimedia.org/wiki/File:Smotrych_Canyon_10.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [68-104-0033 Сходи Фаренгольца (1).jpg](https://commons.wikimedia.org/wiki/File:68-104-0033_%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%A4%D0%B0%D1%80%D0%B5%D0%BD%D0%B3%D0%BE%D0%BB%D1%8C%D1%86%D0%B0_%281%29.jpg) | Kugel | CC BY-SA 4.0 |
| [Kamieniec Podolski Zabytki (699).JPG](https://commons.wikimedia.org/wiki/File:Kamieniec_Podolski_Zabytki_%28699%29.JPG) | ЯдвигаВереск | CC BY-SA 4.0 |
| [Rusko-Filvaretski Stairs, Kamianets-Podilskyi 01.jpg](https://commons.wikimedia.org/wiki/File:Rusko-Filvaretski_Stairs,_Kamianets-Podilskyi_01.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Rusko-Filvaretski Stairs, Kamianets-Podilskyi 02.jpg](https://commons.wikimedia.org/wiki/File:Rusko-Filvaretski_Stairs,_Kamianets-Podilskyi_02.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Підвісний міст через р. Смотрич.jpg](https://commons.wikimedia.org/wiki/File:%D0%9F%D1%96%D0%B4%D0%B2%D1%96%D1%81%D0%BD%D0%B8%D0%B9_%D0%BC%D1%96%D1%81%D1%82_%D1%87%D0%B5%D1%80%D0%B5%D0%B7_%D1%80._%D0%A1%D0%BC%D0%BE%D1%82%D1%80%D0%B8%D1%87.jpg) | Nata Mostova | CC BY-SA 4.0 |
| [Inbound2911826025188563971.jpg](https://commons.wikimedia.org/wiki/File:Inbound2911826025188563971.jpg) | Olkko | CC BY-SA 4.0 |
| [Кам'янець-Подільський, Сходи паркові.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC'%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%BF%D0%B0%D1%80%D0%BA%D0%BE%D0%B2%D1%96.jpg) | Качуровська | CC BY-SA 4.0 |
| [Паркові сходи. Вулиця князів Коріатовичів..JPG](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%B0%D1%80%D0%BA%D0%BE%D0%B2%D1%96_%D1%81%D1%85%D0%BE%D0%B4%D0%B8._%D0%92%D1%83%D0%BB%D0%B8%D1%86%D1%8F_%D0%BA%D0%BD%D1%8F%D0%B7%D1%96%D0%B2_%D0%9A%D0%BE%D1%80%D1%96%D0%B0%D1%82%D0%BE%D0%B2%D0%B8%D1%87%D1%96%D0%B2..JPG) | Alina Vozna | CC BY-SA 4.0 |
| [Сходи від банку 01.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%B2%D1%96%D0%B4_%D0%B1%D0%B0%D0%BD%D0%BA%D1%83_01.jpg) | S.Ostapenko | CC BY-SA 4.0 |
| [Сходи лісопарку (Тонкочеєва) IMG 9564.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%BB%D1%96%D1%81%D0%BE%D0%BF%D0%B0%D1%80%D0%BA%D1%83_%28%D0%A2%D0%BE%D0%BD%D0%BA%D0%BE%D1%87%D0%B5%D1%94%D0%B2%D0%B0%29_IMG_9564.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Сходи біля казарм фортеці.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%B1%D1%96%D0%BB%D1%8F_%D0%BA%D0%B0%D0%B7%D0%B0%D1%80%D0%BC_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%96.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Сходи паркові 02.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%BF%D0%B0%D1%80%D0%BA%D0%BE%D0%B2%D1%96_02.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Сходи в каньйон.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D1%85%D0%BE%D0%B4%D0%B8_%D0%B2_%D0%BA%D0%B0%D0%BD%D1%8C%D0%B9%D0%BE%D0%BD.jpg) | Nata Mostova | CC BY-SA 4.0 |
| [Каньон у Зіньківцях 03.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BD%D1%8C%D0%BE%D0%BD_%D1%83_%D0%97%D1%96%D0%BD%D1%8C%D0%BA%D1%96%D0%B2%D1%86%D1%8F%D1%85_03.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Зіньковецькі сходи 01.jpg](https://commons.wikimedia.org/wiki/File:%D0%97%D1%96%D0%BD%D1%8C%D0%BA%D0%BE%D0%B2%D0%B5%D1%86%D1%8C%D0%BA%D1%96_%D1%81%D1%85%D0%BE%D0%B4%D0%B8_01.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Шлюзи.jpg](https://commons.wikimedia.org/wiki/File:%D0%A8%D0%BB%D1%8E%D0%B7%D0%B8.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Польсько-фільварецькі сходи IMG 8894.jpg](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%BE-%D1%84%D1%96%D0%BB%D1%8C%D0%B2%D0%B0%D1%80%D0%B5%D1%86%D1%8C%D0%BA%D1%96_%D1%81%D1%85%D0%BE%D0%B4%D0%B8_IMG_8894.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Вул. Князів Коріатовичів, місток.jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D1%83%D0%BB._%D0%9A%D0%BD%D1%8F%D0%B7%D1%96%D0%B2_%D0%9A%D0%BE%D1%80%D1%96%D0%B0%D1%82%D0%BE%D0%B2%D0%B8%D1%87%D1%96%D0%B2,_%D0%BC%D1%96%D1%81%D1%82%D0%BE%D0%BA.jpg) | Еколог Світлана | CC BY-SA 4.0 |
| [Smotrych Canyon in winter 1.jpg](https://commons.wikimedia.org/wiki/File:Smotrych_Canyon_in_winter_1.jpg) | Visem | CC BY-SA 3.0 |
| [Вид на смотрицький каньйон.jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D0%B8%D0%B4_%D0%BD%D0%B0_%D1%81%D0%BC%D0%BE%D1%82%D1%80%D0%B8%D1%86%D1%8C%D0%BA%D0%B8%D0%B9_%D0%BA%D0%B0%D0%BD%D1%8C%D0%B9%D0%BE%D0%BD.jpg) | Nata Mostova | CC BY-SA 4.0 |
| [Farenholz stairs 01.jpg](https://commons.wikimedia.org/wiki/File:Farenholz_stairs_01.jpg) | Dmytro Petishkin | CC BY 4.0 |

## The New Plan

OpenStreetMap has no boundary of the district. Here it is taken from the canyon rim (вул. Лесі
Українки) to вул. Степана Бандери, and from вул. Драгоманова to вул. Гунська: `NEW_PLAN` in
`prepare.py`.

## What comes next needs

- Gates: Польська брама (-271, -221), Руська брама (-343, 496). Now they are plain OpenStreetMap buildings.
- Shops the map puts further than 6 m from any house have no [board](map/signs/README.md), nor have cafes,
  pharmacies and post offices like that. Only two of them are kiosks by their tags and got a plain
  [kiosk](map/assets/kiosks/notes.md).
