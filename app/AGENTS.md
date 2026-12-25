# app: game and map editor

Babylon.js 9 (WebGL 2), strict TypeScript, Vite. No server: everything is static files.

## Boot

`src/main.ts`: `/` opens the start screen (`src/start`), `/drive`, `/fly`, `/build` load the game
(`src/app/app.ts`, which lists the boot order). Query parameters are parsed only in `src/app/params.ts`:
`quality=low|medium|high`, `time=day|dusk|night`, `drive=0` (start on foot), `freecam=x,y,z,yaw,pitch`,
`camera=first|third|orbit`, `touch=0|1`, `minimal=0|1`, `frozen=1`, `radius=…`, `debug=colliders`,
`city=classic` (the renderer before the pages of the town, [architecture](docs/architecture.md)).

| Folder             | Responsibility                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `src/app/`         | wires the parts: loading, streaming, frame loop, travel, respawn, debug API                           |
| `src/render/`      | engine, lights, materials, tile import, LOD, people; knows nothing about modes                        |
| `src/drive/`       | driving and walking, collisions, city data (`drive.json`), places, car HUD                            |
| `src/game/`        | fixed-step loop and the player state                                                                  |
| `src/site/`        | walkable places: the Vysoke school, the [cathedral](docs/cathedral.md), the [lyceum](docs/school3.md) |
| `src/traffic/`     | cars, buses, trains                                                                                   |
| `src/destruction/` | what the driven car breaks and pushes: street furniture, parked cars, debris, crash effects           |
| `src/camera/`      | free, first and third person, orbit cameras                                                           |
| `src/input/`       | keyboard, mouse, touch                                                                                |
| `src/build/`       | map editor; the only folder that knows the session format                                             |
| `src/ui/`          | DOM panels in Ukrainian, HUD regions, dashboard (settings + modes), loading                           |
| `src/audio/`       | synthesised sounds and the city radio                                                                 |

More: [architecture](docs/architecture.md), [editor](docs/city-builder.md), [materials and models](docs/okhtyrka-art.md),
[mesh rebuild checklist](docs/render-geometry.md), [debug tools](docs/dev-tools.md), [benchmark](docs/city-bench.md).

## Rules

- Import Babylon by file (`@babylonjs/core/scene`), never from the package root. Side-effect imports live
  in `src/render/babylon-side-effects.ts`.
- Units are metres, right-handed, `y` up, `yaw = 0` looks to `-z`.
- Colliders come from `drive.json`, never from meshes.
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
