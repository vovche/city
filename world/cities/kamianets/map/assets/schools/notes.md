# The schools of Kamianets-Podilskyi

Українською: [notes.uk.md](notes.uk.md).

Every school is a model of its own (`<id>/`), built out of its OpenStreetMap outline and a short description.
`python -B build.py` here builds all of them, `python -B build.py school-9` one. `schools.py` lists them, `seen.py`
holds those described from photographs, `school_kit.py`, `school_details.py` and `school_roofs.py` make the walls,
the details and the roofs. After a change of outlines: `python -B build.py --plan ../../inputs/osm.json`, then
`python -B build.py --ground <drive.json>`. The walls are numbered from zero after straight corners are merged,
`s` of a door is a share of the wall, everything else is in metres from its left end seen from outside.

## Real and typical

| Model | School | Storeys | Look |
| --- | --- | ---: | --- |
| school-1 | No. 1, Polskyi Rynok 6a | 4 and 3 | photographs; the portal of the north wing from a drawing on the site of the school |
| school-5 | No. 5, Lesi Ukrainky 59 | 4 | photographs of the street side; the door is a guess |
| school-8 | No. 8, Shevchenka 24 (Mariinska gymnasium, 1884) | 2 | photographs of the front, the north side and the yard |
| school-9 | No. 9, Drahomanova 12t | 4 | photographs of the ribbed north side; the other sides and the door are a guess |
| lyceum | Lyceum, Lesi Ukrainky 29 | 3 | photographs of the front; the roof and the rear are a guess |
| special-school, special-school-22 | Special school, Skoropadskoho 20-22 | 3 | photographs of the street side and the south end; the wings in the yard are a guess |
| sport-school | Sports school No. 1, Shevchenka 61 | 2 | photographs of the north end and the corner; the main door is a guess |
| school-11 | No. 11, Zlahody 27-B | 2 | photographs on the site of the school; the door in the north end is a guess |
| gymnasium-2, school-3, school-13 | No. 2, 3, 13 | 3, a guess | **typical**: no open photograph was found |
| school-14 | No. 14 | 4, OSM | **typical**: no open photograph was found |

School No. 15 (Hrushevskoho 17) stands on the edge of the map, nine tenths of it outside, so it has no model.
A typical school has silicate brick, white frames, a flat roof and a door in the middle of its longest wall.

## Sources

Outlines © OpenStreetMap contributors, ODbL 1.0. The photographs were looked at for reference: colours, storeys,
the number of windows, proportions. None is copied into the files.

- **lyceum**: [Кам'янець-Подільський ліцей, 2009](https://commons.wikimedia.org/wiki/File:Kamianets-Podilskiy_lyceum.jpg) (CC BY-SA 3.0), [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9_26.jpg) (CC BY-SA 4.0), [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9_25.jpg) (CC BY-SA 4.0)
- **school-1**: [Сергій Венцеславський, 2020](https://commons.wikimedia.org/wiki/File:%D0%96%D0%B8%D1%82%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9_%D0%B1%D1%83%D0%B4%D0%B8%D0%BD%D0%BE%D0%BA_%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,6_-2.jpg) (CC BY-SA 4.0), [Posterrr, 2016](https://commons.wikimedia.org/wiki/File:P1280310_%D0%BC-%D0%BD_%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,_6_%D1%96_8.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%9C-%D0%BD_%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,_6_IMG_9151.jpg) (CC BY-SA 4.0), [Posterrr, 2013](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,_6_DSC_7667.JPG) (CC BY-SA 3.0)
- **school-5**: [ЯдвигаВереск, 2015](https://commons.wikimedia.org/wiki/File:%D0%91%D1%96%D0%BE%D1%82%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_68-104-5020.jpg) (CC BY-SA 4.0), [Сарапулов, 2015](https://commons.wikimedia.org/wiki/File:%D0%91%D1%96%D0%BE%D1%82%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_07.JPG) (CC BY-SA 4.0)
- **school-8**: [SNCH, 2018](https://commons.wikimedia.org/wiki/File:%D0%9C%D0%B0%D1%80%D1%96%D1%97%D0%BD%D1%81%D1%8C%D0%BA%D0%B0_%D0%B3%D1%96%D0%BC%D0%BD%D0%B0%D0%B7%D1%96%D1%8F.jpg) (CC BY-SA 4.0), [Сарапулов, 2014](https://commons.wikimedia.org/wiki/File:%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0_24.jpg) (CC BY-SA 4.0), [Сарапулов, 2015](https://commons.wikimedia.org/wiki/File:%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_24.JPG) (CC BY-SA 4.0), [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%B2%D1%83%D0%BB._%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_24.jpg) (CC BY-SA 4.0)
- **school-9**: [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D1%81%D0%BA%D0%B5%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D1%81%D0%BA%D0%B5%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9_IMG_8120.jpg) (CC BY-SA 4.0)
- **special-school**: [Gray rabbit, 2014](https://commons.wikimedia.org/wiki/File:Suvorova_street,_22.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%92%D1%83%D0%BB._%D0%A1%D1%83%D0%B2%D0%BE%D1%80%D0%BE%D0%B2%D0%B0,_22_IMG_8889.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%92%D1%83%D0%BB._%D0%A1%D1%83%D0%B2%D0%BE%D1%80%D0%BE%D0%B2%D0%B0,_22_IMG_8888.jpg) (CC BY-SA 4.0)
- **sport-school**: [ЯдвигаВереск, 2015](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9,_%D0%BC._%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%B2%D1%83%D0%BB._%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_61.jpg) (CC BY-SA 4.0), [ЯдвигаВереск, 2015](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9,_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%B2%D1%83%D0%BB._%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_61.jpg) (CC BY-SA 4.0), [ЯдвигаВереск, 2016](https://commons.wikimedia.org/wiki/File:68-104-5004_%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9.jpg) (CC BY-SA 4.0), [Alina Vozna, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9,_%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_61._%D0%A4%D0%BE%D1%82%D0%BE_2.jpg) (CC BY-SA 4.0)

- School No. 9 stands round a closed yard. The map gives it two rings, so `outerRingOnly` in its `asset.json` tells the
  generator to stop people and cars at the house, not at the yard. The yard itself cannot be entered.
