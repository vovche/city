# Кам'янець-Подільський

Старе місто в петлі каньйону Смотрича, Новий план і райони довкола, квадрат 5,98 км.
English: [README.md](README.md). Відкрити: «Міста» в головному меню або `/drive?city=kamianets`.

## Збірка

```sh
MAP_WORK=/path/to/work tools/world-builder/map/kamianets/build.sh
```

Готовий пакет лежить у `$MAP_WORK/city`; гра читає його як `app/public/kamianets`. Вхідні дані в
`map/inputs`; їх роблять із завантажень `kamianets/prepare.py` і `kamianets/fetch_land.py`.

`bun run map:publish kamianets` вивантажує пакет і фіксує його в `map.lock.json` (лише за словом
власника). Доти `map:status` пише `not published yet`, а випуск виходить без цього міста.

## Що виміряно

- Вулиці, будинки, вода, лінії скель, мости: OpenStreetMap, дата знімка в `map/site.json`.
- Лінії стежок, сходів і містків узято з OpenStreetMap. Звідти ж ширина, покриття й поруччя,
  де їх указано.
- Висоти: FABDEM V1-2, 30 м. Місця й висоти дерев: висота крон Meta і WRI, 2 м.
- Земля поза квадратом: ESA WorldCover 2021, 10 м.
- Довжина, висота й прогони Новопланівського моста: Structurae.

- Місця 2015 і 2021 років, про які просили гравці, відтворено за скріншотами Google Street View і Google
  Maps, надісланими як взірець; для частини з них за скріншотом читали й розміри: магазини «Калина» й
  «БудМайстер» (Скоропадського, 40), Приходька, 20, вигин Свідницького біля № 7, супермаркет на Бандери, 43,
  торговий центр на Лесі Українки, 30, Злагоди, 20 з вуличкою, магазин «Ластівка». Самих зображень у
  репозиторії нема, текстур із них не робили. Див. [нотатки](map/assets/sights/notes.uk.md).

Ліцензії: [THIRD_PARTY.md](../../../THIRD_PARTY.md).

## Що є припущенням

- Вісім автоматів з їжею вигадані для гри, у справжньому місті їх немає.
- Скелі: лінія з карти, перепад із моделі; те, що 70% перепаду стоїть стіною, шари каменю і його
  колір не виміряні.
- Річка: 16 м завширшки, 1,2 м завглибшки, на 1,5 м нижче дна долини в моделі.
- Висоти стежок узято з моделі рельєфу з кроком 30 м. Під стежки підрізано схил. Граничний ухил
  для стежок становить 0,5, а для сходів 0,6. Висота сходинки 16 см.
- Де ширини на карті немає, її взято за типом стежки. Стежки, намальовані у воді, відсунуто на берег.
- Вигляд містків визначено за фото й тегами OpenStreetMap. Є містки з фермою, підвісні,
  дощаті й один на шлюзі. Розміри взято на око.
- Біля підніжжя Замкового мосту є ставок. Струмок тече крізь арку. Над аркою на висоті 12,3 м
  проходить карниз. На карті сходи впираються просто в міст. Тому двом маршам верхніх сходів
  від карниза навколо бастіону дано власні id `900000001` і `900000002`. Хід і висоти обох
  маршів узято з фото, їх не вимірювали. Повороти північних сходів (лінія 672669671) зсунуто до 1,5 м
  і зроблено на них рівні майданчики, щоб людина не зісковзувала.
- Вулиці: профіль згладжено до ухилів, які здолає авто; на стінах каньйону, де модель найгрубша,
  земля зсувається до 16 м.
- Ширина вулиць: скільки лишають будинки на карті, щонайменше 3,2 м. Де вісь на карті йде впритул
  до стіни, її відсунуто від будинку, до 4,5 м; будинки на місці (`streets.py`).
- Дерен на краю скель: піднято над сходинками рельєфу з кроком 5 м (`rock_walls.py`).
- Мости: опори й балки всіх, крім Новопланівського. Замковий міст: суцільна кам'яна стіна з однією аркою,
  контрфорсами й трубою, як на фото; розмір арки виміряно на них (`stone_bridge.py`).
- Вулиці над річкою: лежать на березі, від 1,6 м над водою (`relief.py`); модель рельєфу бачить там
  стіну каньйону.
- Кущі: крони 1,6-4 м з карти крон; смуги над скелями, під ними й навколо замку посаджено записами
  `thickets` і `cliffThickets` у `map/site.json`, бо їх видно на фото (`thickets.py`).
- Поверховість будинків, де її нема на карті: 2 або 3 за розміром і районом (`prepare.py`).
- Башти й брами міських мурів: гладкий камінь, 11 м там, де висоти на карті нема.
- Старий і Новий замки зроблено окремими моделями; що там припущення, сказано в їхніх
  [нотатках](map/assets/old-castle/notes.uk.md). Землю подвір'я вирівняно записами `pads` у
  `map/site.json`, бо модель рельєфу з кроком 30 м бачить мури як пагорб; `trees` там - перелік окремих
  відомих дерев (висока ялина подвір'я, її висота з фото).
- Вали, бастіони й міські мури теж є окремими моделями, див. їхні
  [нотатки](map/assets/ramparts/notes.uk.md). Рови Нового замку задано записами `pads`.
- Школи є окремими моделями: сім за фото, чотири типові, бо відкритих фото нема, див.
  [нотатки](map/assets/schools/notes.uk.md).
- Два вуличні кіоски типові, див. їхні [нотатки](map/assets/kiosks/notes.uk.md).
- Будинки Старого міста й Нового плану (`oldTown` у `map/site.json`): контури з карти, а вигляд за правилами,
  знятими з фото міста (`old_houses.py`, `old_walls.py`, `old_roofs.py` генератора): кольори тиньку, один-три
  поверхи, крок вікон, карнизи, кам'яний цоколь, вальмові дахи. Площі там вирівняно й замощено, вулиці з
  `sett` на карті вкрито бруківкою, ліхтарі стоять що 34 м.
  Прикраси фасаду (здвоєні вікна, полички, дашок, водостоки, аттик) описані в `old_dress.py`.
- Повні моделі будинків `tools/world-builder/map/kamianets/pack_heroes.mjs` стискає після збірки тим самим способом, що й плитки
  (meshopt); у git лежать нестиснуті.
- Поруч `pack_plants.mjs` записує всі рослини у `vegetation.bin`, по чотири байти на кожну: місце до восьмої частки метра,
  висота до 20 см. Гра читає цей файл замість `trees.json`.
- Останній крок, `pack_heights.mjs`, переносить висоти землі з `drive.json` у `heights.bin`, до того самого сантиметра.
  Для `build.py --ground` бери повний `drive.json`, він лишається в `$MAP_WORK/build`.
- `modelledLanterns` у `map/site.json`: контури місць, де ліхтарі належать моделі, тож генератор їх не ставить.
- Липи на Троїцькій і дерева біля Троїцької церкви (`map/edits/troitska-trees.json`): місця взято з фото,
  точність близько двох метрів.
- Будинки, костел, ратуша й криниця на шляху від Замкового мосту до Польського Ринку зроблено окремими моделями;
  що там припущення, сказано в їхніх [нотатках](map/assets/old-town/notes.uk.md). Що далі:
  [landmarks.uk.md](landmarks.uk.md).
- Брама Старого замку відчиняється за квитком ([правила](../../../app/docs/castle-gate.uk.md)); стулки малює
  гра (`app/src/site/castle-gate`). Фото з відчиненими стулками чи авто в проїзді не знайдено.
- `bare` у `map/site.json`: ділянки без рослин із карти крон і без вгаданих дорожніх знаків, бо на фото там
  голий газон.
- Породи дерев. Поля й кольори землі поза квадратом.

## Стежки каньйону в `map/site.json`

У `waters` задано контур ставка (`ring`), лінії струмків (`points`) й рівні води (`levels`).
У `walks` за id змінюють теги й точки стежок або додають нові стежки. Точки можуть мати висоту.
У `bridges` поле `style` задає тип містка, `widthM` ширину настилу, `endsM` висоти обох кінців,
`sagM` провисання посередині. Розміри в метрах. Поле `low` позначає низький місток на рівні берегів.
`paint` (`rust` або `green`) задає колір заліза, `piers` кількість опор, `rails: false` дощатий настил без перил. Огорожа стежки (`_rail`): `pipe`,
`bars`, `parapet` (низький мур), `balustrade` (біла балюстрада); `-left`, `-right` чи `-valley` лишає її з
одного боку.

## Фото з Вікісховища для звірки

| Файл | Автор | Ліцензія |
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

## Новий план

В OpenStreetMap межі району нема. Тут він узятий від краю каньйону (вул. Лесі Українки) до
вул. Степана Бандери і від вул. Драгоманова до вул. Гунської: `NEW_PLAN` у `prepare.py`.

## Що потрібно далі

- Брами: Польська брама (-271, -221), Руська брама (-343, 496). Зараз це звичайні будинки з OpenStreetMap.
- Крамниці, біля яких на карті нема будинку ближче 6 м, не мають [вивіски](map/signs/README.uk.md), так само
  кафе, аптеки й відділення пошти. Лише дві з них за тегами є кіосками, вони мають простий
  [кіоск](map/assets/kiosks/notes.uk.md).
