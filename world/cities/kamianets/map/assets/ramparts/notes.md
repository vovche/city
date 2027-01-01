# The ramparts of Kamianets-Podilskyi

Українською: [notes.uk.md](notes.uk.md).

Scarps of the New Castle, the two bastions of the Old Town and what is left of its walls. `python build.py
[id ...]` makes the models with the kit of [../old-castle](../old-castle/notes.md); `rampart_kit.py` adds earth
held by stone (`scarp`), worn free walls (`ruin`) and bedded rock. `python build.py --ground drive.json`
renews `ground.json`, the heights the walls stand on, after a change of the terrain. `rampart-turf` is the
grass behind the crests: it stays in the tile and people walk on it.

## Where the shapes come from

1. **Plan**: OpenStreetMap (ODbL 1.0), ways named in the builders and in `osm` of each `asset.json`.
2. **Proportions**: photographs on Wikimedia Commons, looked at and not copied. Heights were measured on
   them against people, cars and doors. The ones a shape was taken from are listed below, those of the New
   Castle also in the notes of the castle.

No drawing, texture or model of anybody else is in the files.

## What is a guess

- Heights are good to about a metre: Armenian bastion 41 m, Turkish 38-41 m, New Castle 53-60 m.
- The ditches of the New Castle, 7-8 m under the crests: the model of the ground does not show them, so they
  are drawn by `pads` in `map/site.json`. So are the domes of earth behind the parapets.
- Doors and windows of the southern wall of the court: their number and places.
- The walls behind the monasteries, by the barracks and over the canyon: only their lines are known, no
  photograph shows them closely. They are plain worn walls of 2.7-3.4 m.
- Works over the Ruska gate: the ports and the height are on photographs, their number is not counted.
- The rear of the Turkish bastion and of the lower battery by the town gate; the inside of the casemates.
- At the Castle bridge the lower rocks lie under and beside the ledge (`OUTCROPS` in `town_walls.py`).
  The upper rocks lie under the grass by the stairs (`CRAGS`). Heights are estimated from photographs
  from the south. The depth of the rocks and the view from the north are unknown. The height of the
  earth mounds is estimated by eye.
- The iron of the Castle bridge (`castle-bridge-iron`, `bridge_iron.py`): the railing, the folded barrier, the
  setts, the single lanterns in pairs and the low parapets are on photographs of 2006-2020. The spacing of the
  lanterns, the exact places where iron gives way to stone and the height of the tall wall at the castle end
  (3.1 m over the road) are estimated. Its ports and the flower baskets on the posts are left out.
- Bollards and a chain before the gate of the Old Castle: on photographs, their exact places are not.

## Photographs looked at

| Commons file | Author | Licence |
| --- | --- | --- |
| [Armenian bastion in Kamianets-Podilskyi 01.jpg](https://commons.wikimedia.org/wiki/File:Armenian_bastion_in_Kamianets-Podilskyi_01.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Armenian bastion in Kamyanets Podilsky 1.JPG](https://commons.wikimedia.org/wiki/File:Armenian_bastion_in_Kamyanets_Podilsky_1.JPG) | Aschroet | CC0 |
| [Вірменські бастіони. Камянець-Подільський (119).jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D1%96%D1%80%D0%BC%D0%B5%D0%BD%D1%81%D1%8C%D0%BA%D1%96_%D0%B1%D0%B0%D1%81%D1%82%D1%96%D0%BE%D0%BD%D0%B8._%D0%9A%D0%B0%D0%BC%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%28119%29.jpg) | Neovitaha777 | CC BY-SA 4.0 |
| [Кам'янець-Подільський Вірменський бастіон 1.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%92%D1%96%D1%80%D0%BC%D0%B5%D0%BD%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%B1%D0%B0%D1%81%D1%82%D1%96%D0%BE%D0%BD_1.jpg) | SnizhokAM | CC BY-SA 4.0 |
| [Inbound5904069142393737045 (cropped).jpg](https://commons.wikimedia.org/wiki/File:Inbound5904069142393737045_%28cropped%29.jpg) | Olkko | CC BY-SA 4.0 |
| [Кам'янець-Подільська міська громада - Турецький бастіон - 2026-10-07 2](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D0%BC%D1%96%D1%81%D1%8C%D0%BA%D0%B0_%D0%B3%D1%80%D0%BE%D0%BC%D0%B0%D0%B4%D0%B0_-_%D0%A2%D1%83%D1%80%D0%B5%D1%86%D1%8C%D0%BA%D0%B8%D0%B9_%D0%B1%D0%B0%D1%81%D1%82%D1%96%D0%BE%D0%BD_-_2026-10-07_22-45-25_003.jpeg) | Foraminifera1991 | CC BY-SA 4.0 |
| [Турецькі бастіони.Фото..JPG](https://commons.wikimedia.org/wiki/File:%D0%A2%D1%83%D1%80%D0%B5%D1%86%D1%8C%D0%BA%D1%96_%D0%B1%D0%B0%D1%81%D1%82%D1%96%D0%BE%D0%BD%D0%B8.%D0%A4%D0%BE%D1%82%D0%BE..JPG) | Neovitaha777 | CC BY-SA 4.0 |
| [Турецький бастiон2.JPG](https://commons.wikimedia.org/wiki/File:%D0%A2%D1%83%D1%80%D0%B5%D1%86%D1%8C%D0%BA%D0%B8%D0%B9_%D0%B1%D0%B0%D1%81%D1%82i%D0%BE%D0%BD2.JPG) | Ilya | CC BY-SA 3.0 |
| [Julia Zirka fortez Kamenez forteza mist2.jpg](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_mist2.jpg) | Nikolei Klein | CC BY-SA 4.0 |
| [Fortifications of Kamianets-Podilskyi 02.jpg](https://commons.wikimedia.org/wiki/File:Fortifications_of_Kamianets-Podilskyi_02.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Руська брама і Гловерівський мур.JPG](https://commons.wikimedia.org/wiki/File:%D0%A0%D1%83%D1%81%D1%8C%D0%BA%D0%B0_%D0%B1%D1%80%D0%B0%D0%BC%D0%B0_%D1%96_%D0%93%D0%BB%D0%BE%D0%B2%D0%B5%D1%80%D1%96%D0%B2%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%BC%D1%83%D1%80.JPG) | Kugel | CC BY-SA 4.0 |
| [Залишки Східного бастіону.jpg](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B0%D0%BB%D0%B8%D1%88%D0%BA%D0%B8_%D0%A1%D1%85%D1%96%D0%B4%D0%BD%D0%BE%D0%B3%D0%BE_%D0%B1%D0%B0%D1%81%D1%82%D1%96%D0%BE%D0%BD%D1%83.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Вали фортеці.jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D0%B0%D0%BB%D0%B8_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%96.jpg) | Nata Mostova | CC BY-SA 4.0 |
| [Кам'янець P1780080 Півбастіон св. Михаїла.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C_P1780080_%D0%9F%D1%96%D0%B2%D0%B1%D0%B0%D1%81%D1%82%D1%96%D0%BE%D0%BD_%D1%81%D0%B2._%D0%9C%D0%B8%D1%85%D0%B0%D1%97%D0%BB%D0%B0.jpg) | Posterrr | CC BY-SA 4.0 |
| [Zamkovyj mist.jpg](https://commons.wikimedia.org/wiki/File:Zamkovyj_mist.jpg) | Олег Будзей | CC BY-SA 3.0 |
| [Гідроелектростанція Кам'янець-Подільський.JPG](https://commons.wikimedia.org/wiki/File:%D0%93%D1%96%D0%B4%D1%80%D0%BE%D0%B5%D0%BB%D0%B5%D0%BA%D1%82%D1%80%D0%BE%D1%81%D1%82%D0%B0%D0%BD%D1%86%D1%96%D1%8F_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9.JPG) | Сарапулов | CC BY-SA 4.0 |
| [Великий каньйон Поділля.jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D0%B5%D0%BB%D0%B8%D0%BA%D0%B8%D0%B9_%D0%BA%D0%B0%D0%BD%D1%8C%D0%B9%D0%BE%D0%BD_%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D0%BB%D1%8F.jpg) | Татаринов Олег | CC BY-SA 4.0 |
| [68-104-0039 Kamianets-Podilskyi Bridge RB 18.jpg](https://commons.wikimedia.org/wiki/File:68-104-0039_Kamianets-Podilskyi_Bridge_RB_18.jpg) | Rbrechko | CC BY-SA 4.0 |
| [68-104-0039 Кріпосний міст камянець.jpg](https://commons.wikimedia.org/wiki/File:68-104-0039_%D0%9A%D1%80%D1%96%D0%BF%D0%BE%D1%81%D0%BD%D0%B8%D0%B9_%D0%BC%D1%96%D1%81%D1%82_%D0%BA%D0%B0%D0%BC%D1%8F%D0%BD%D0%B5%D1%86%D1%8C.jpg) | Kugel | CC BY-SA 4.0 |
| [Castle bridge in Kamianets-Podilskyi 05.jpg](https://commons.wikimedia.org/wiki/File:Castle_bridge_in_Kamianets-Podilskyi_05.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Castle bridge in Kamianets-Podilskyi 06.jpg](https://commons.wikimedia.org/wiki/File:Castle_bridge_in_Kamianets-Podilskyi_06.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Дорогою до фортеці.jpg](https://commons.wikimedia.org/wiki/File:%D0%94%D0%BE%D1%80%D0%BE%D0%B3%D0%BE%D1%8E_%D0%B4%D0%BE_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%96.jpg) | Zysko serhii | CC BY-SA 4.0 |
| [Замковий міст, Кам'янець-Подільський.JPG](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B0%D0%BC%D0%BA%D0%BE%D0%B2%D0%B8%D0%B9_%D0%BC%D1%96%D1%81%D1%82%2C_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9.JPG) | Alina Vozna | CC BY-SA 4.0 |
