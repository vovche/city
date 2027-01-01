# Third-party material

Everything listed here keeps its own licence. The noncommercial licences of this repository (NOTICE)
do not apply to it and add no restrictions to it.

## Map data

| What                                                                                   | Source and licence                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Streets, buildings, water, land use (`world.json`, tiles, `drive.json`, drawn minimap) | © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The derived map database stays under ODbL.                                                                                                                                                                                                                                                                                    |
| Building footprints                                                                    | Microsoft Global ML Building Footprints, [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/)                                                                                                                                                                                                                                                                                                                        |
| Tree heights                                                                           | Meta and WRI Global Canopy Height Map v2, CC BY 4.0 (`map/generator/CANOPY-CREDITS.txt`)                                                                                                                                                                                                                                                                                                                                |
| Terrain heights                                                                        | [FABDEM V1-2](https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn) © Fathom and University of Bristol, derived from Copernicus GLO-30 (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA). CC BY-NC-SA 4.0: the heights in the built map and in `world/map/inputs/dem30` are shared under that licence                                     |
| Outer region ground texture (512 px crop per region tile)                              | **Copernicus Sentinel-2 L2A true-colour imagery** (ESA), COGs via Element 84 Earth Search on AWS Open Data. Contains modified Copernicus Sentinel data 2025, processed by ESA. Free and open under the [Copernicus Sentinel Data Terms](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice), attribution required. Scene and provenance are recorded in `okhtyrka/region-sources.json`. |
| Pictures of the far land (`app/public/assets/horizon`)                                 | Outside the inner city square: the same Sentinel-2 scene, regraded. Contains modified Copernicus Sentinel data 2025, processed by ESA. Inside it: land use and buildings, © OpenStreetMap contributors, ODbL 1.0. Made by `app/tools/horizon/`                                                                                                                                                                          |
| Photos used in the outer region                                                        | Wikimedia Commons, each under CC BY or CC BY-SA; the full list ships as `okhtyrka/PHOTO-LICENSES.txt`. Textures made from a CC BY-SA photo are CC BY-SA.                                                                                                                                                                                                                                                                |

The minimap (`minimap.jpg`) is drawn from OpenStreetMap, Microsoft and photo-place data; the inner
city ground is generated from map data and open canopy heights, not from photography.

## Art and models in the app

| What                                                                                                                                                                    | Source and licence                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workshop, delivery, power and shop props (`app/public/assets/things/simready`)                                                                                          | Adapted from [NVIDIA SimReady Assets](https://huggingface.co/datasets/nvidia/simready-assets), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Sources and changes](app/public/assets/things/simready/CREDITS.txt)                                                                              |
| Cars and buses (`app/public/assets/cars`)                                                                                                                               | Licensed models CC BY 4.0, original models CC BY-NC 4.0. See [authors and sources](app/public/assets/cars/CARS-CREDITS.txt)                                                                                                                                                                                 |
| Engine loops (`app/public/assets/engines`)                                                                                                                              | CC BY 3.0, CC BY 4.0, CC BY-SA 3.0 and CC0. See [individual credits, adaptations and licences](app/public/assets/engines/CREDITS.txt)                                                                                                                                                                       |
| Marsh frogs (`app/public/assets/effects/frogs.mp3`)                                                                                                                     | [Pelophylax ridibundus at Mali lag, Botevgrad, Bulgaria](https://commons.wikimedia.org/wiki/File:Pelophylax_ridibundus_at_Mali_lag,_Botevgrad,_Bulgaria.ogg) by Dimitǎr Boevski, excerpt filtered and looped. Original and adaptation under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| People, their clothes and motions (`app/public/people`)                                                                                                                 | Adapted from [Humans](https://github.com/vovche/humans) by the author of this game, used with all rights; for others CC BY-NC 4.0. MakeHuman base (CC0) and CMU motion capture: `CREDITS.md` there                                                                                                          |
| Grass, herbs and bushes (`app/public/assets/plants`)                                                                                                                    | Drawn from scans of ambientCG and Poly Haven, CC0 1.0; authors in `CREDITS.txt` there                                                                                                                                                                                                                       |
| Ground, bark and plaster textures (`app/public/assets/zp-pbr`)                                                                                                          | Poly Haven, CC0 1.0; Streets GL, MIT (`STREETS-GL-LICENSE.txt`)                                                                                                                                                                                                                                             |
| Pictures of the sky (`app/public/assets/sky`)                                                                                                                           | Poly Haven, CC0 1.0: `kloofendal_48d_partly_cloudy_puresky`, `kloppenheim_06_puresky`, `kloppenheim_02_puresky` by Greg Zaal and Jarod Guest; packed by `app/tools/sky/pack-sky.py`                                                                                                                         |
| NB3 art library (`app/public/assets/okh-nb3`) and its sources (release archives `nb3-library`, `nb3-originals`, `nb3-models`, [map/art-sources.md](map/art-sources.md)) | Generated by the project owner with Google Nano Banana 3. The station model and colours follow the Commons photo [Okhtyrka railway station 01](https://commons.wikimedia.org/wiki/File:Okhtyrka_railway_station_01.jpg) by Dmytro Petishkin, CC BY 4.0, adapted                                             |
| DejaVu Sans Bold, letters of the station sign (release archive `nb3-models`)                                                                                            | [DejaVu fonts](https://dejavu-fonts.github.io/), © Bitstream, Bitstream Vera licence; the text is beside the font in the archive                                                                                                                                                                            |
| Asphalt photo (`map/refs/ground/asphalt.jpg`, source of the asphalt detail tile)                                                                                        | Generated by the project owner with Google Nano Banana 3                                                                                                                                                                                                                                                    |
| Gemini sheets (release archive `gemini`)                                                                                                                                | Generated by the project owner with Google Gemini; the files keep Google's C2PA mark of AI generation                                                                                                                                                                                                       |
| Start screen art                                                                                                                                                        | Generated by the project owner with Google Nano Banana 3, with the Commons photos of Pokrovsky Cathedral and the railway station below as references                                                                                                                                                        |

## Reference photos

`map/assets/**/refs/` are Wikimedia Commons photos used to model landmarks. Author, licence (CC BY or
CC BY-SA 4.0) and page of each file are in the `source.json` next to it. They are not part of the game.
The carved window surrounds of old houses (`carvedWindow` in `wall-facade.ts`) are drawn in code after
photos of Okhtyrka by Dmytro Petishkin, CC BY 4.0: [Shyroka 30](https://commons.wikimedia.org/wiki/File:%D0%9E%D1%85%D1%82%D0%B8%D1%80%D0%BA%D0%B0,_%D0%A8%D0%B8%D1%80%D0%BE%D0%BA%D0%B0,_30,_%D0%B2%D1%96%D0%BA%D0%BD%D0%BE.jpg), [Shyroka street](https://commons.wikimedia.org/wiki/File:%D0%9E%D1%85%D1%82%D0%B8%D1%80%D0%BA%D0%B0,_%D0%A8%D0%B8%D1%80%D0%BE%D0%BA%D0%B0_01.jpg), [Hoholia street](https://commons.wikimedia.org/wiki/File:%D0%9E%D1%85%D1%82%D0%B8%D1%80%D0%BA%D0%B0,_%D0%BD%D0%B0_%D0%93%D0%BE%D0%B3%D0%BE%D0%BB%D1%8F.jpg). The photos are not part of the game.
The flower, diagonal boarding and matching wicket of the sheet gates (`wall-gates.ts`) are drawn
in code after [Okhtyrka, Shyroka 30](https://commons.wikimedia.org/wiki/File:Охтирка,_Широка,_30.jpg)
by Dmytro Petishkin (2009), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The photo is
not shipped.

Pictures under `map/refs/` are the owner's generated images, used as texture references for the procedural ground and house textures.

## Libraries shipped to the browser

`@babylonjs/core`, `@babylonjs/loaders` (Apache-2.0), `meshoptimizer` (MIT). Build tools are listed in
the `package.json` files and keep their licences.

## Radio

The car radio plays the public live streams of Ukrainian stations listed in
`app/src/audio/radio-stations.ts`. Nothing is recorded or rehosted; all rights belong to the stations.

## Open problems

Wall textures made from the owner's Gemini sheets (`map/refs/materials`, photo tiles) and other generated
art are usable by the owner under Google's terms; copyright protection of generated images is limited.

## Stadium football

`app/public/football/`: match 1925299, events, extrapolated tracking and limb directions adapted from
[SkillCorner Open Data](https://github.com/SkillCorner/opendata/tree/master/data/matches/1925299) and
[SkillCorner Body Pose](https://huggingface.co/datasets/SkillCorner/opendata-bodypose) (MIT).
Gaps are interpolated, and the final ball flight of the scoring shot is reconstructed.
Original Ukrainian commentary synthesised locally with [Piper Ukrainian TTS](https://huggingface.co/rhasspy/piper-voices/tree/main/uk/uk_UA/ukrainian_tts/medium) (CC0 training data); no broadcast audio.

The MIT License

Copyright (c) 2020 SkillCorner. https://skillcorner.com

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Stadium hockey

`app/public/hockey/`: the game 2024-11-15 Team D @ Team C of the
[Big Data Cup 2025](https://github.com/bigdatacup/Big-Data-Cup-2025) by Stathletes: events, shifts and tracking
taken from a broadcast, published without names of teams and people. Adapted by `app/tools/hockey/`: gaps are
filled, leaps are smoothed, the officials, the height of the puck and the movements of the bodies are made up.

**Open question:** the data has no standard licence. Its page says that research made with it is "free to be
shared publicly, provided that said research is not used for profit". The game is free and noncommercial, but
this is not an explicit permission to pass adapted data on. Before any commercial use, or if in doubt, ask
Stathletes; without the folder the stadium stays without a match by winter and the rest of the game works.
