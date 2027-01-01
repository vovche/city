# Школи Кам’янця-Подільського

English: [notes.md](notes.md).

Кожна школа є окремою моделлю (`<id>/`), зібраною з контуру OpenStreetMap і короткого опису.
`python -B build.py` у цій теці збирає всі, `python -B build.py school-9` одну. Перелік у `schools.py`, описані за
фото школи в `seen.py`, стіни, деталі й дахи роблять `school_kit.py`, `school_details.py` і `school_roofs.py`. Після
зміни контурів: `python -B build.py --plan ../../inputs/osm.json`, потім `python -B build.py --ground <drive.json>`.
Стіни рахуються з нуля після злиття прямих кутів, `s` дверей є часткою стіни, решта в метрах від лівого краю,
якщо дивитися знадвору.

## Справжні й типові

| Модель | Школа | Поверхи | Вигляд |
| --- | --- | ---: | --- |
| school-1 | № 1, Польський ринок, 6-а | 4 і 3 | за фото; портал північного крила за малюнком із сайту школи |
| school-5 | № 5, Лесі Українки, 59 | 4 | за фото з вулиці; місце дверей здогадне |
| school-8 | № 8, Шевченка, 24 (Маріїнська гімназія, 1884) | 2 | за фото фасаду, північного боку й двору |
| school-9 | № 9, Драгоманова, 12-т | 4 | за фото ребристого північного боку; інші боки й двері здогадні |
| lyceum | Ліцей, Лесі Українки, 29 | 3 | за фото фасаду; дах і тил здогадні |
| special-school, special-school-22 | Спеціальна школа, Скоропадського, 20-22 | 3 | за фото з вулиці й південного торця; дворові крила здогадні |
| sport-school | ДЮСШ № 1, Шевченка, 61 | 2 | за фото північного торця й рогу; головний вхід здогадний |
| school-11 | № 11, Злагоди, 27-Б | 2 | за фото із сайту школи; двері в північному торці здогадні |
| gymnasium-2, school-3, school-13 | № 2, 3, 13 | 3, здогад | **типові**: відкритих фото не знайдено |
| school-14 | № 14 | 4, OSM | **типова**: відкритих фото не знайдено |

Школа № 15 (Грушевського, 17) стоїть на краю карти, дев’ять десятих її за межею, тому моделі не має.
Типова школа має силікатну цеглу, білі рами, плаский дах і двері посередині найдовшої стіни.

## Джерела

Контури © учасники OpenStreetMap, ODbL 1.0. На фото дивилися заради кольорів, поверхів, кількості вікон і
пропорцій. Жодне не скопійоване у файли.

- **lyceum**: [Кам'янець-Подільський ліцей, 2009](https://commons.wikimedia.org/wiki/File:Kamianets-Podilskiy_lyceum.jpg) (CC BY-SA 3.0), [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9_26.jpg) (CC BY-SA 4.0), [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9_25.jpg) (CC BY-SA 4.0)
- **school-1**: [Сергій Венцеславський, 2020](https://commons.wikimedia.org/wiki/File:%D0%96%D0%B8%D1%82%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9_%D0%B1%D1%83%D0%B4%D0%B8%D0%BD%D0%BE%D0%BA_%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,6_-2.jpg) (CC BY-SA 4.0), [Posterrr, 2016](https://commons.wikimedia.org/wiki/File:P1280310_%D0%BC-%D0%BD_%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,_6_%D1%96_8.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%9C-%D0%BD_%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,_6_IMG_9151.jpg) (CC BY-SA 4.0), [Posterrr, 2013](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%BE%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9_%D0%A0%D0%B8%D0%BD%D0%BE%D0%BA,_6_DSC_7667.JPG) (CC BY-SA 3.0)
- **school-5**: [ЯдвигаВереск, 2015](https://commons.wikimedia.org/wiki/File:%D0%91%D1%96%D0%BE%D1%82%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_68-104-5020.jpg) (CC BY-SA 4.0), [Сарапулов, 2015](https://commons.wikimedia.org/wiki/File:%D0%91%D1%96%D0%BE%D1%82%D0%B0_%D1%81%D1%85%D1%96%D0%B4%D0%BD%D0%B0_07.JPG) (CC BY-SA 4.0)
- **school-8**: [SNCH, 2018](https://commons.wikimedia.org/wiki/File:%D0%9C%D0%B0%D1%80%D1%96%D1%97%D0%BD%D1%81%D1%8C%D0%BA%D0%B0_%D0%B3%D1%96%D0%BC%D0%BD%D0%B0%D0%B7%D1%96%D1%8F.jpg) (CC BY-SA 4.0), [Сарапулов, 2014](https://commons.wikimedia.org/wiki/File:%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0_24.jpg) (CC BY-SA 4.0), [Сарапулов, 2015](https://commons.wikimedia.org/wiki/File:%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_24.JPG) (CC BY-SA 4.0), [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%B2%D1%83%D0%BB._%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_24.jpg) (CC BY-SA 4.0)
- **school-9**: [Сарапулов, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D1%81%D0%BA%D0%B5%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D1%81%D0%BA%D0%B5%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9_IMG_8120.jpg) (CC BY-SA 4.0)
- **special-school**: [Gray rabbit, 2014](https://commons.wikimedia.org/wiki/File:Suvorova_street,_22.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%92%D1%83%D0%BB._%D0%A1%D1%83%D0%B2%D0%BE%D1%80%D0%BE%D0%B2%D0%B0,_22_IMG_8889.jpg) (CC BY-SA 4.0), [Сарапулов, 2017](https://commons.wikimedia.org/wiki/File:%D0%92%D1%83%D0%BB._%D0%A1%D1%83%D0%B2%D0%BE%D1%80%D0%BE%D0%B2%D0%B0,_22_IMG_8888.jpg) (CC BY-SA 4.0)
- **sport-school**: [ЯдвигаВереск, 2015](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9,_%D0%BC._%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%B2%D1%83%D0%BB._%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_61.jpg) (CC BY-SA 4.0), [ЯдвигаВереск, 2015](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9,_%D0%9A%D0%B0%D0%BC%27%D1%8F%D0%BD%D0%B5%D1%86%D1%8C-%D0%9F%D0%BE%D0%B4%D1%96%D0%BB%D1%8C%D1%81%D1%8C%D0%BA%D0%B8%D0%B9,_%D0%B2%D1%83%D0%BB._%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_61.jpg) (CC BY-SA 4.0), [ЯдвигаВереск, 2016](https://commons.wikimedia.org/wiki/File:68-104-5004_%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9.jpg) (CC BY-SA 4.0), [Alina Vozna, 2016](https://commons.wikimedia.org/wiki/File:%D0%94%D1%83%D0%B1_%D0%B7%D0%B2%D0%B8%D1%87%D0%B0%D0%B9%D0%BD%D0%B8%D0%B9,_%D0%A8%D0%B5%D0%B2%D1%87%D0%B5%D0%BD%D0%BA%D0%B0,_61._%D0%A4%D0%BE%D1%82%D0%BE_2.jpg) (CC BY-SA 4.0)

- Школа № 9 стоїть навколо закритого двору. На карті це два контури, тому `outerRingOnly` в її `asset.json` каже
  генератору спиняти людей і авто об сам будинок, а не об двір. У двір зайти не можна.
