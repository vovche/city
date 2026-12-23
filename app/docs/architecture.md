# How the game works

## Map package

`public/okhtyrka/` is built by `map/` and read by `src/app/world-source.ts`:

- `world.version` is fetched with `no-cache` and names the map; every other file is asked for as
  `?v=<version>`, so browsers keep it for a year. `src/app/world-cache.ts` keeps models in Cache Storage
  and drops those of older versions.
- `world.json` places, building ids and addresses; `drive.json` roads, colliders, parked cars;
  `chunks.json` the tiles; `trees.json`, `heightfield.png`, `heroes.json` landmark models with LOD.
- `okhtyrka-X_Y.glb` and `-far.glb` are the 10 × 10 city tiles, `region-X_Y.glb` the outskirts.

`public/assets/okh-nb3/` is the shared art library ([okhtyrka-art.md](okhtyrka-art.md)).

## Streaming

`src/app/city-streamer.ts` picks tiles around the player by the radii in `stream-policy.ts` and imports
them inside a time budget per frame. A far tile is replaced by the near one only when that is ready.
Driving fast postpones detail; it comes back after braking.

## Drawing

Most of a frame is Babylon preparing draws, not the GPU. Two modules shorten that without changing a pixel;
`__bell.fastDraws.enabled` and `__bell.staticTiles.enabled` switch them off for comparison:

- `render/static-tiles.ts` tests the tiles' frozen meshes against the view as one flat array of boxes. Only
  the other meshes go through Babylon's own walk. Off while the editor is open.
- `render/fast-draws.ts` draws a run of meshes with one material: the first takes the normal path, the
  rest bind only their vertices and matrix. A material plugin with per-mesh uniforms must register itself
  (`registerPerMeshPlugin`), or every follower shows the values of the first mesh.
- `render/classic-surfaces.ts` shares equal materials between tiles, which is what makes the runs long.

## People and vehicles

- `drive/vehicle-dynamics.ts` is the car: pure physics with speed along and across the body. The handbrake
  in a turn breaks the rear grip (`slide` 0…1) and the car drifts; gas and steering into the turn hold the
  drift without it, anything else brings the grip back. `drive/chase-camera.ts` looks where the car travels,
  `drive/drift-effects.ts` draws marks and smoke and makes the squeal.
- `render/crowd-pool.ts` keeps the figures of pedestrians who left for the next ones with the same look.
- `traffic/traffic-walker.ts` stops cars about 1.5 m before a player on foot.
- `drive/impact-geometry.ts` checks contact by the relative motion inside a frame, so a teleporting
  vehicle never hits anybody. `app/city-impacts.ts` decides the consequence: a car knocks the player down
  for 1.8 s, a train triggers the respawn screen (5 s) at the start point.
- `render/pedestrian-sim.ts` moves passers-by. `__bell.city()` shows the state for tests.

## Cameras and touch

`V` cycles first person, third person and orbit. In orbit the view turns freely and movement on foot follows
the camera; in a car the steering axes never depend on it. Touch: the left zone moves, the right one looks;
the «Дрифт» button in a car is the handbrake (Space on a keyboard); touches closer than 24 px to the
screen edge are left to the system. Phones start with low quality.

## HUD and Escape

- `ui/hud-regions.ts` owns the screen: named regions (`top-left` … `bottom-right`) stack their elements by
  `order` and reflow, so nothing covers anything. `touch` moves an element to another region while the thumb
  buttons are shown; the editor docks the `left` region into its tool panel. `tests/browser/hud-layout.test.ts`
  compares the rectangles in every mode on three screens.
- `ui/escape.ts` has the only Escape listener: the top open layer closes, then the editor cancels its tool,
  then the dashboard opens. The browser swallows the Escape that frees the mouse, so `input/pointer-lock.ts`
  opens the dashboard when the lock is lost without the game asking.
- `ui/dashboard/` is one component for the start screen and the game. It talks to `SettingsPort`; the choices
  live in `ui/preferences.ts` (`bell.preferences`). An explicit query parameter wins over a saved choice.

## Sound

`audio/engine.ts` creates the `AudioContext` on the first gesture and limits the number of voices. Everything
is synthesised except the radio streams. Volume and mute live in `localStorage`.

`app/car-radio.ts` plays the radio only in a car. Each car remembers its station and whether it was on
(`audio/radio-store.ts`, `bell-car-radio-v1`); the car the player starts in has the key `start`.

## `window.__bell`

The page API for tests, tools and agents: `ready`, `errors`, `stats()`, `camera`, `quality`, `renderOnce()`,
`city()`, `build` (the editor). Types: `src/debug/bell-debug.ts`. Fields are only added, never renamed.
