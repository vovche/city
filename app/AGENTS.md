# app: game and map editor

Babylon.js 9 (WebGL 2), strict TypeScript, Vite. No server: everything is static files.

## Boot

`src/main.ts`: `/` opens the start screen (`src/start`), `/drive`, `/fly`, `/build` load the game
(`src/app/app.ts`, which lists the boot order). Query parameters are parsed only in `src/app/params.ts`:
`quality=low|medium|high`, `time=day|dusk|night|auto` (the pages switch it live, classic and the editor restart), `weather=clear|rain|fog|random`, `date=MM-DD` (day of the [calendar](docs/calendar.md)), `drive=0` (start on foot), `freecam=x,y,z,yaw,pitch`,
`camera=first|third|orbit`, `touch=0|1`, `minimal=0|1`, `frozen=1`, `radius=…`, `debug=colliders`,
`city=classic` (the renderer before the pages of the town, [architecture](docs/architecture.md)).

Towns: the list `TOWNS` in `src/app/town.ts` is the only one. A new town is one record there with its picture
and lettering in `public/towns`; «Міста» of the start screen and «Україна» of the map (M) show it once its
package lies in `public/<id>` at build time (`src/app/town-choice.ts`). A room of friends belongs to one town (`roomMap` in
`src/net/room-link.ts`): the server refuses another map. With Okhtyrka alone the menu and the map stay as they were.

| Folder             | Responsibility                                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`         | wires the parts: loading, streaming, frame loop, travel, respawn, debug API                                                                                                                                            |
| `src/render/`      | engine, lights, materials, tile import, LOD, people; knows nothing about modes                                                                                                                                         |
| `src/drive/`       | driving and walking, collisions, city data (`drive.json`), places, car HUD                                                                                                                                             |
| `src/game/`        | fixed-step loop and the player state                                                                                                                                                                                   |
| `src/site/`        | walkable places: the Vysoke school, the [cathedral](docs/cathedral.md), the [lyceum](docs/school3.md), the [police station](docs/police.md), the [cinema](docs/cinema.md)                                              |
| `src/fight/`       | the fights of the [arena](docs/arena.md): moves, bout, opponents, two bodies that touch (pure)                                                                                                                         |
| `src/police/`      | police and the wanted level: rules, officers, police cars ([police](docs/police.md))                                                                                                                                   |
| `src/scenarios/`   | the list of [scenarios](docs/scenarios.md) the player switches in the menu                                                                                                                                             |
| `src/replay/`      | recorded moments: format, retention, stand-ins ([replays](docs/replays.md))                                                                                                                                            |
| `src/traffic/`     | cars, buses, trains                                                                                                                                                                                                    |
| `src/bus/`         | the [buses one rides](docs/buses.md): timetable, routes, seats (pure)                                                                                                                                                  |
| `src/destruction/` | what the driven car breaks and pushes: street furniture, parked cars, debris, crash effects                                                                                                                            |
| `src/camera/`      | free, first and third person, orbit cameras                                                                                                                                                                            |
| `src/input/`       | keyboard, mouse, touch                                                                                                                                                                                                 |
| `src/build/`       | map editor; the only folder that knows the session format                                                                                                                                                              |
| `src/ui/`          | DOM panels in Ukrainian, HUD regions, dashboard (settings + modes), loading                                                                                                                                            |
| `src/calendar/`    | the calendar of days as data, quest progress and placement ([calendar](docs/calendar.md)); days of the [fair](docs/fair.md)                                                                                            |
| `src/sky/`         | the real night sky over Okhtyrka: stars, constellations, Sun, Moon ([sources](src/sky/SOURCES.md))                                                                                                                     |
| `src/audio/`       | synthesised sounds and the city radio                                                                                                                                                                                  |
| `src/nature/`      | summer sounds of water and woods: frogs, crickets, nightingales (`mix.ts` holds the rules); pigeons and hens (`birds/`)                                                                                                |
| `src/season/`      | summer or winter (one choice for town, weather, sounds and night sky), ice underfoot, the holiday fir, and [stadium hockey](docs/hockey.md). `?season=summer\|winter`; automated browsers without `?date=` stay summer |
| `src/weather/`     | rain and fog: the director, drops, pothole puddles; grip and getting stuck are in `src/drive/`                                                                                                                         |

More: [architecture](docs/architecture.md), [editor](docs/city-builder.md), [materials and models](docs/okhtyrka-art.md),
[mesh rebuild checklist](docs/render-geometry.md),
[money, food and the English test](docs/economy.md), [debug tools](docs/dev-tools.md), [benchmark](docs/city-bench.md).

## Rules

- Import Babylon by file (`@babylonjs/core/scene`), never from the package root. Side-effect imports live
  in `src/render/babylon-side-effects.ts`.
- Units are metres, right-handed, `y` up, `yaw = 0` looks to `-z`.
- Colliders come from `drive.json`, never from meshes. One exception: the plot fences are the standing
  breakable panels of the destruction (`src/drive/fences.ts`).
- A HUD element is mounted into a region (`mountHud`, `src/ui/hud-regions.ts`), never positioned by itself;
  a closable panel registers with `pushEscapeLayer`. See "HUD and Escape" in the architecture.
- Magic numbers are named constants with units.
- `tools/city-*-hooks.ts` patch source text by markers; `tests/unit/city-frame-hooks.test.ts` tells when a
  refactoring moved one.
- Prettier, 100 columns, single quotes. No new dependency without the owner.

## Checks

`bun run check` in the root covers format, types and unit tests. One test: `bun test ./tests/unit/x.test.ts`.
Browser tests build first; `BELL_SKIP_BUILD=1` reuses `dist/`, `BELL_GPU=1` uses the real GPU.
`window.__bell` is the scripting API of the page (`src/debug/bell-debug.ts`).
