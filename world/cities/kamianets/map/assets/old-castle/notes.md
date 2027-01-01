# The Old and the New Castle of Kamianets-Podilskyi

Українською: [notes.uk.md](notes.uk.md).

Every tower, wall and house is a model of its own (`<id>/`), built by `python build.py [id ...]` out of
`castle_kit.py` (stone with openings that have depth), `castle_glb.py`, `castle_parts.py` (round towers, brick
crowns, cones), `castle_walls.py` (walls, stairs), `plan.py` (outlines and heights) and the builders `towers.py`,
`bastions.py`, `walls.py`, `gate.py`, `approach.py` (climb and ticket office), `yard.py`, `ruin.py`, `terrace.py`,
`new_castle.py`. Coordinates are map metres, heights are absolute.
`site.json` of a model holds its colliders and the decks somebody can walk on.

## Where the shapes come from

1. **Plan**: OpenStreetMap (ODbL 1.0), ways named in `plan.py` and in `osm` / `replaces` of each `asset.json`.
2. **Measurements**: the articles on the single towers in the Ukrainian Wikipedia (CC BY-SA 4.0): diameters
   and heights of No. 2, 4, 9, 10 and 12, the walls of No. 1 (11 m from the road, 5 m from the court), its
   well and the wheel 4.5 m across, the height of No. 12 from the south (28 m), the levels of No. 8.
3. **Proportions**: photographs on Wikimedia Commons, looked at for reference and not copied. Heights that
   nobody publishes were measured on them against the known diameters. The most used ones are listed below.

4. **East gate and what lies round it**: the cameras of six photographs (2010-2024) were solved together against
   the outlines of plan.py. Passage 2.9 ±0.2 m wide, 3.9 ±0.3 m high, an arch that rises only 0.7 m; built 3.0 by
   4.2 m, so that a bus fits. Leaves 2.1 m behind the outer face, a wicket in each beside the seam. State of
   2018-2024: white sign, new ticket office. The moving leaves are not here, `app/src/site/castle-gate` draws them
   and holds the same numbers.
5. **New East tower, the approach and the ruin**: photographs of 2010-2024 from the street, the bridge and the
   court. Slits, gun ports with stone surrounds, two plaques, the iron door to the court, the niches in the wall
   by the ticket office, the flag over the arch, uneven tops of the walls with grass, the hipped roof of the
   cellar with the well.

No drawing, texture or model of anybody else is in the files. Stone and shingle are drawn by formula
(`app/tools/surfaces/masonry.py`).

## What is a guess

- Heights are good to about a metre: courtyard 39 m at the gate to 42 m in the west, crests 50-51.5 m.
- The rear of No. 5 by the river, the foot of the outer walls under the bushes, the wall above Karvasary.
- The insides: No. 1 (well and wheel) and the ground floor of No. 12 follow photographs, the hall of No. 7 and
  the open ground floor of No. 8 are simplified; the other towers are closed, though a museum is in No. 2.
- The place of the stairs to the gallery and to the paved battery, of the well, the guns, the benches and the
  sheds; the number of windows of the barracks beyond those seen on photographs, and their end walls.
- The edges of the lawns in the court: grass in the middle and setts around it are on photographs, not surveyed.
- The passages inside the thickness of the walls are left out.
- The roof of No. 7 is shown whole, as after its repair; for years it stood broken.
- New Castle: casemates only; its scarps and ditches are in [../ramparts](../ramparts/notes.md).
- Gate: how the big leaves stand when open, their hinges, the back of the ticket office. The passage is 0.3 m
  higher than measured.
- The court by the gate rests on one photograph from above and is good to 1.5 m. The floor of the ruin lies level
  with the court, really it is lower; the steps to the well cellar end at a closed door.
- The north side of the New East tower and its inside behind the court door; the exact number of niches in the
  approach wall. The boards on the back of the leaves follow one older photograph.
- The broken top of the ruin under the round tower is only roughly alike; how each wall top crumbles is random.
- The lawn beside the climb falls to the street by a smooth formula.

## Photographs looked at

| Commons file | Author | Licence |
| --- | --- | --- |
| [Башта Чорна (Нова східна) № 1 IMG 8645.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%A7%D0%BE%D1%80%D0%BD%D0%B0_(%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0)_%E2%84%96_1_IMG_8645.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Замковий колодязь 09.jpg](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B0%D0%BC%D0%BA%D0%BE%D0%B2%D0%B8%D0%B9_%D0%BA%D0%BE%D0%BB%D0%BE%D0%B4%D1%8F%D0%B7%D1%8C_09.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Нова Східна вежа (Кам'янець-Подільська фортеця) Башта Нова східна № 1 ](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D0%A1%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0_(%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F)_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1_20240606_113118.jpg) | Bulat Illya | CC BY-SA 4.0 |
| [Kamyanets-Podilskyi Castle (Lyanckoronska Tower view).jpg](https://commons.wikimedia.org/wiki/File:Kamyanets-Podilskyi_Castle_(Lyanckoronska_Tower_view).jpg) | Kolyan ilia | CC BY-SA 4.0 |
| [Башта Лянцкоронька Старого замку.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9B%D1%8F%D0%BD%D1%86%D0%BA%D0%BE%D1%80%D0%BE%D0%BD%D1%8C%D0%BA%D0%B0_%D0%A1%D1%82%D0%B0%D1%80%D0%BE%D0%B3%D0%BE_%D0%B7%D0%B0%D0%BC%D0%BA%D1%83.jpg) | Kugel | CC BY-SA 4.0 |
| [Лянцкоронська вежа (Кам'янець-Подільська фортеця) Башта Лянцкоронська ](https://commons.wikimedia.org/wiki/File:%D0%9B%D1%8F%D0%BD%D1%86%D0%BA%D0%BE%D1%80%D0%BE%D0%BD%D1%81%D1%8C%D0%BA%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0_(%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F)_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9B%D1%8F%D0%BD%D1%86%D0%BA%D0%BE%D1%80%D0%BE%D0%BD%D1%81%D1%8C%D0%BA%D0%B0_%E2%84%96_2_20240606_104707.jpg) | Bulat Illya | CC BY-SA 4.0 |
| [Kamyanets-Podilskyi Castle 4.jpg](https://commons.wikimedia.org/wiki/File:Kamyanets-Podilskyi_Castle_4.jpg) | Качанов Сергій | CC BY-SA 4.0 |
| [Башта Ружанка № 4,на передньому плані з конусоподібним дахом.JPG](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%A0%D1%83%D0%B6%D0%B0%D0%BD%D0%BA%D0%B0_%E2%84%96_4,%D0%BD%D0%B0_%D0%BF%D0%B5%D1%80%D0%B5%D0%B4%D0%BD%D1%8C%D0%BE%D0%BC%D1%83_%D0%BF%D0%BB%D0%B0%D0%BD%D1%96_%D0%B7_%D0%BA%D0%BE%D0%BD%D1%83%D1%81%D0%BE%D0%BF%D0%BE%D0%B4%D1%96%D0%B1%D0%BD%D0%B8%D0%BC_%D0%B4%D0%B0%D1%85%D0%BE%D0%BC.JPG) | Neovitaha777 | CC BY-SA 4.0 |
| [Кам'янець-Подільська фортеця. Світлина №12.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F._%D0%A1%D0%B2%D1%96%D1%82%D0%BB%D0%B8%D0%BD%D0%B0_%E2%84%9612.jpg) | Руслан Шухров | CC BY-SA 4.0 |
| [Башта Нова (Західна) № 7,.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_(%D0%97%D0%B0%D1%85%D1%96%D0%B4%D0%BD%D0%B0)_%E2%84%96_7,.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Замок в державних кольорах.jpg](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B0%D0%BC%D0%BE%D0%BA_%D0%B2_%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D0%B2%D0%BD%D0%B8%D1%85_%D0%BA%D0%BE%D0%BB%D1%8C%D0%BE%D1%80%D0%B0%D1%85.jpg) | ROU8 | CC BY-SA 4.0 |
| [Нова Західна вежа.jpg](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D0%97%D0%B0%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0.jpg) | Foraminifera1991 | CC BY-SA 4.0 |
| [Башта Денна DSC 7422.JPG](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%94%D0%B5%D0%BD%D0%BD%D0%B0_DSC_7422.JPG) | Posterrr | CC BY-SA 3.0 |
| [Башта Денна №8 у Кам'янець-Подільському.JPG](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%94%D0%B5%D0%BD%D0%BD%D0%B0_%E2%84%968_%D1%83_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%BE%D0%BC%D1%83.JPG) | Alina Vozna | CC BY-SA 4.0 |
| [№8 Denna Tower of Kamianets-Podilskyi Castle 02.jpg](https://commons.wikimedia.org/wiki/File:%E2%84%968_Denna_Tower_of_Kamianets-Podilskyi_Castle_02.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Kamieniec Podolski Zabytki (259).JPG](https://commons.wikimedia.org/wiki/File:Kamieniec_Podolski_Zabytki_(259).JPG) | ЯдвигаВереск | CC BY-SA 4.0 |
| [Башта Ляцька (Ласька, Біла) № 9, 02.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9B%D1%8F%D1%86%D1%8C%D0%BA%D0%B0_(%D0%9B%D0%B0%D1%81%D1%8C%D0%BA%D0%B0,_%D0%91%D1%96%D0%BB%D0%B0)_%E2%84%96_9,_02.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Каменец-Подольский Башня №9.JPG](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%D0%B5%D0%BD%D0%B5%D1%86-%D0%9F%D0%BE%D0%B4%D0%BE%D0%BB%D1%8C%D1%81%D0%BA%D0%B8%D0%B9_%D0%91%D0%B0%D1%88%D0%BD%D1%8F_%E2%84%969.JPG) | Igor Chudo | CC BY-SA 4.0 |
| [View of the Tenchinska Tower, Kamianets-Podilskyi Castle.jpg](https://commons.wikimedia.org/wiki/File:View_of_the_Tenchinska_Tower,_Kamianets-Podilskyi_Castle.jpg) | Kateryna Tymonchuk | CC BY-SA 4.0 |
| [Башта Тенчинська №10. Вид через вікно каземату.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%A2%D0%B5%D0%BD%D1%87%D0%B8%D0%BD%D1%81%D1%8C%D0%BA%D0%B0_%E2%84%9610._%D0%92%D0%B8%D0%B4_%D1%87%D0%B5%D1%80%D0%B5%D0%B7_%D0%B2%D1%96%D0%BA%D0%BD%D0%BE_%D0%BA%D0%B0%D0%B7%D0%B5%D0%BC%D0%B0%D1%82%D1%83.jpg) | Adzhygyr | CC BY-SA 4.0 |
| [Тенчинская башня (в центре), справа видна Ляская башня. Каменец-Подоль](https://commons.wikimedia.org/wiki/File:%D0%A2%D0%B5%D0%BD%D1%87%D0%B8%D0%BD%D1%81%D0%BA%D0%B0%D1%8F_%D0%B1%D0%B0%D1%88%D0%BD%D1%8F_(%D0%B2_%D1%86%D0%B5%D0%BD%D1%82%D1%80%D0%B5),_%D1%81%D0%BF%D1%80%D0%B0%D0%B2%D0%B0_%D0%B2%D0%B8%D0%B4%D0%BD%D0%B0_%D0%9B%D1%8F%D1%81%D0%BA%D0%B0%D1%8F_%D0%B1%D0%B0%D1%88%D0%BD%D1%8F._%D0%9A%D0%B0%D0%BC%D0%B5%D0%BD%D0%B5%D1%86-%D0%9F%D0%BE%D0%B4%D0%BE%D0%BB%D1%8C%D1%81%D0%BA%D0%B8%D0%B9,_2021.jpg) | Olkko | CC BY-SA 4.0 |
| [KamPod Wiez Kowpak IMG 1960 68-104-0032.JPG](https://commons.wikimedia.org/wiki/File:KamPod_Wiez_Kowpak_IMG_1960_68-104-0032.JPG) | Сергій Криниця (Haidamac) | CC BY-SA 3.0 |
| [Башта Ковпак DSC 7526.JPG](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9A%D0%BE%D0%B2%D0%BF%D0%B0%D0%BA_DSC_7526.JPG) | Posterrr | CC BY-SA 3.0 |
| [Вежа Ковпак.JPG](https://commons.wikimedia.org/wiki/File:%D0%92%D0%B5%D0%B6%D0%B0_%D0%9A%D0%BE%D0%B2%D0%BF%D0%B0%D0%BA.JPG) | Cygun | CC BY-SA 3.0 |
| [68-104-0197 Вид Папської вежі та башти Ковпак.jpg](https://commons.wikimedia.org/wiki/File:68-104-0197_%D0%92%D0%B8%D0%B4_%D0%9F%D0%B0%D0%BF%D1%81%D1%8C%D0%BA%D0%BE%D1%97_%D0%B2%D0%B5%D0%B6%D1%96_%D1%82%D0%B0_%D0%B1%D0%B0%D1%88%D1%82%D0%B8_%D0%9A%D0%BE%D0%B2%D0%BF%D0%B0%D0%BA.jpg) | Константинъ | CC BY-SA 4.0 |
| [Twierdza w Kamiencu Podolskim. Baszta Papieska.jpg](https://commons.wikimedia.org/wiki/File:Twierdza_w_Kamiencu_Podolskim._Baszta_Papieska.jpg) | Tomasz Leśniowski | CC BY-SA 4.0 |
| [Галерея підземна, батарея над нею IMG 8558.jpg](https://commons.wikimedia.org/wiki/File:%D0%93%D0%B0%D0%BB%D0%B5%D1%80%D0%B5%D1%8F_%D0%BF%D1%96%D0%B4%D0%B7%D0%B5%D0%BC%D0%BD%D0%B0,_%D0%B1%D0%B0%D1%82%D0%B0%D1%80%D0%B5%D1%8F_%D0%BD%D0%B0%D0%B4_%D0%BD%D0%B5%D1%8E_IMG_8558.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Папська башта DSC 7539.JPG](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%B0%D0%BF%D1%81%D1%8C%D0%BA%D0%B0_%D0%B1%D0%B0%D1%88%D1%82%D0%B0_DSC_7539.JPG) | Posterrr | CC BY-SA 3.0 |
| [1.Кам'янець-Подільський замок.JPG](https://commons.wikimedia.org/wiki/File:1.%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%B7%D0%B0%D0%BC%D0%BE%D0%BA.JPG) | Folkerman | CC BY-SA 3.0 |
| [2009R5063 - Кам'янець-Подільський.jpg](https://commons.wikimedia.org/wiki/File:2009R5063_-_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9.jpg) | Мирослав Видрак | CC BY-SA 4.0 |
| [5. Камянець-Подільський Кам'янець-Подільська фортеця.JPG](https://commons.wikimedia.org/wiki/File:5._%D0%9A%D0%B0%D0%BC%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F.JPG) | Neovitaha777 | CC BY-SA 4.0 |
| [5.Кам'янець-Подільський замок.JPG](https://commons.wikimedia.org/wiki/File:5.%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%B7%D0%B0%D0%BC%D0%BE%D0%BA.JPG) | Folkerman | CC BY-SA 3.0 |
| [68-104-9007 Fortecay 3.jpg](https://commons.wikimedia.org/wiki/File:68-104-9007_Fortecay_3.jpg) | Wadco2 | CC BY-SA 4.0 |
| [68-104-9007 Fortecay.jpg](https://commons.wikimedia.org/wiki/File:68-104-9007_Fortecay.jpg) | Wadco2 | CC BY-SA 4.0 |
| [Castle-03.JPG](https://commons.wikimedia.org/wiki/File:Castle-03.JPG) | Igor KOSOVYCH | CC BY-SA 3.0 |
| [Inbound198085013407790962.jpg](https://commons.wikimedia.org/wiki/File:Inbound198085013407790962.jpg) | Elena1401 | CC BY-SA 4.0 |
| [Inbound2488001741751946198.jpg](https://commons.wikimedia.org/wiki/File:Inbound2488001741751946198.jpg) | Olkko | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 10.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_10.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 112.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_112.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 119.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_119.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 83.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_83.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Kamenec 30.JPG](https://commons.wikimedia.org/wiki/File:Kamenec_30.JPG) | Wadco2 | CC BY-SA 3.0 |
| [KamPod08.JPG](https://commons.wikimedia.org/wiki/File:KamPod08.JPG) | Birczanin | CC BY-SA 3.0 |
| [Kamianets-Podilskyi New Castle 12.jpg](https://commons.wikimedia.org/wiki/File:Kamianets-Podilskyi_New_Castle_12.jpg) | Dmytro Petishkin | CC BY 4.0 |
| [Вали фортеці.jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D0%B0%D0%BB%D0%B8_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%96.jpg) | Nata Mostova | CC BY-SA 4.0 |
| [Головний вал,.jpg](https://commons.wikimedia.org/wiki/File:%D0%93%D0%BE%D0%BB%D0%BE%D0%B2%D0%BD%D0%B8%D0%B9_%D0%B2%D0%B0%D0%BB,.jpg) | Сарапулов | CC BY-SA 4.0 |
| [Нова фортеця 6.jpg](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F_6.jpg) | Волтарс | CC BY-SA 4.0 |
| [68-104-0186 Башта Нова східна № 1, IMG 6574.jpg](https://commons.wikimedia.org/wiki/File:68-104-0186_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1,_IMG_6574.jpg) | Myroslava Marych | CC BY-SA 4.0 |
| [Вежа Чорна № 1.JPG](https://commons.wikimedia.org/wiki/File:%D0%92%D0%B5%D0%B6%D0%B0_%D0%A7%D0%BE%D1%80%D0%BD%D0%B0_%E2%84%96_1.JPG) | Neovitaha777 | CC BY-SA 4.0 |
| [Black tower1.JPG](https://commons.wikimedia.org/wiki/File:Black_tower1.JPG) | Bonbosch | CC BY-SA 3.0 |
| [Нова Східна вежа (Кам'янець-Подільська фортеця) Башта Нова східна № 1 20240606 113411.jpg](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D0%A1%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0_(%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F)_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1_20240606_113411.jpg) | Bulat Illya | CC BY-SA 4.0 |
| [Кам'янець P1780154 Башта Нова східна № 1.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C_P1780154_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1.jpg) | Posterrr | CC BY-SA 4.0 |
| [Башта Нова східна № 1.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1.jpg) | Бондар Володимир | CC BY-SA 4.0 |
| [Нова Східна вежа (Кам'янець-Подільська фортеця) Башта Нова східна № 1 20240606 094542.jpg](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D0%A1%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0_(%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F)_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1_20240606_094542.jpg) | Bulat Illya | CC BY-SA 4.0 |
| [Нова Східна вежа (Кам'янець-Подільська фортеця) Башта Нова східна № 1 20240606 094434.jpg](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D0%A1%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0_(%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F)_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1_20240606_094434.jpg) | Bulat Illya | CC BY-SA 4.0 |
| [Башта Нова східна № 1-1.jpg](https://commons.wikimedia.org/wiki/File:%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1-1.jpg) | Бондар Володимир | CC BY-SA 4.0 |
| [Кам'янець-Подільський, фортеця. Башта Нова східна.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F._%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0.jpg) | Shev.vl.vas | CC BY-SA 4.0 |
| [Нова Східна вежа (Кам'янець-Подільська фортеця) Башта Нова східна № 1 20240606 112938.jpg](https://commons.wikimedia.org/wiki/File:%D0%9D%D0%BE%D0%B2%D0%B0_%D0%A1%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0_(%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F)_%D0%91%D0%B0%D1%88%D1%82%D0%B0_%D0%9D%D0%BE%D0%B2%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_%E2%84%96_1_20240606_112938.jpg) | Bulat Illya | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 56.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_56.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 23.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_23.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 88.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_88.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [1.Папська вежа. 01.jpg](https://commons.wikimedia.org/wiki/File:1.%D0%9F%D0%B0%D0%BF%D1%81%D1%8C%D0%BA%D0%B0_%D0%B2%D0%B5%D0%B6%D0%B0._01.jpg) | Adzhygyr | CC BY-SA 4.0 |
| [Julia Zirka fortez Kamenez forteza 89.JPG](https://commons.wikimedia.org/wiki/File:Julia_Zirka_fortez_Kamenez_forteza_89.JPG) | Nikolei Klein | CC BY-SA 4.0 |
| [Kamianets-Podilskyi Castle exhibition.JPG](https://commons.wikimedia.org/wiki/File:Kamianets-Podilskyi_Castle_exhibition.JPG) | Dima Sergiyenko; Please attribute this image as the work of "DiscoverWithDima." | CC BY-SA 4.0 |
| [Кам'янець-Подільська фортеця Вежа Кармалюка.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F_%D0%92%D0%B5%D0%B6%D0%B0_%D0%9A%D0%B0%D1%80%D0%BC%D0%B0%D0%BB%D1%8E%D0%BA%D0%B0.jpg) | СЕРП75ДНІПРО | CC BY-SA 4.0 |
| [Кам'янець-Подільська фортеця, в. Замкова 20.jpg](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B0_%D1%84%D0%BE%D1%80%D1%82%D0%B5%D1%86%D1%8F,_%D0%B2._%D0%97%D0%B0%D0%BC%D0%BA%D0%BE%D0%B2%D0%B0_20.jpg) | ЛКвасова | CC BY-SA 4.0 |
| [Папская (Кармелюкова) башня Каменец-Подольской крепости, 2021.jpg](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%B0%D0%BF%D1%81%D0%BA%D0%B0%D1%8F_(%D0%9A%D0%B0%D1%80%D0%BC%D0%B5%D0%BB%D1%8E%D0%BA%D0%BE%D0%B2%D0%B0)_%D0%B1%D0%B0%D1%88%D0%BD%D1%8F_%D0%9A%D0%B0%D0%BC%D0%B5%D0%BD%D0%B5%D1%86-%D0%9F%D0%BE%D0%B4%D0%BE%D0%BB%D1%8C%D1%81%D0%BA%D0%BE%D0%B9_%D0%BA%D1%80%D0%B5%D0%BF%D0%BE%D1%81%D1%82%D0%B8,_2021.jpg) | Elena1401 | CC BY-SA 4.0 |
| [Папська (Кармалюкова) башта, в якій тричі був ув'язнений У.Кармалюк 01.JPG](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%B0%D0%BF%D1%81%D1%8C%D0%BA%D0%B0_(%D0%9A%D0%B0%D1%80%D0%BC%D0%B0%D0%BB%D1%8E%D0%BA%D0%BE%D0%B2%D0%B0)_%D0%B1%D0%B0%D1%88%D1%82%D0%B0,_%D0%B2_%D1%8F%D0%BA%D1%96%D0%B9_%D1%82%D1%80%D0%B8%D1%87%D1%96_%D0%B1%D1%83%D0%B2_%D1%83%D0%B2%27%D1%8F%D0%B7%D0%BD%D0%B5%D0%BD%D0%B8%D0%B9_%D0%A3.%D0%9A%D0%B0%D1%80%D0%BC%D0%B0%D0%BB%D1%8E%D0%BA_01.JPG) | Kiyanka | CC BY-SA 3.0 |
