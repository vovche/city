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

## Light, shadows and picture

- `render/classic-look.ts` `CITY_GRADE` and `render/lighting.ts` set sun, sky light and exposure. The city is lit
  in display colours and StandardMaterial clamps the sum of the lights at 1: brighten with exposure, not with
  lights, or every sunlit surface turns the same flat colour.
- `render/sun/` is one shadow map around the player (medium 110 m, high 150 m; more in flight). The city stands
  still, so the map is drawn again only after some metres of travel, when tiles or trees come and go, or the sun
  moves. A new map is drawn over a few frames on a spare texture. `render/heightfield-plugin.ts` reads it on every city surface; beyond its reach, and on low, the coarse
  height map casts the shadows. Moving things are not on the map: they carry their own contact shadows.
- `render/sky-shader.ts` paints gradient, sun and clouds; low reads one noise sample per pixel, the other presets
  four. Its horizon glow on the sun's side is added to the fogged distance too, in display colours.
- `render/lamps/` finds street lamps by their `lamp_head` boxes and at dusk and night (not on low) lights the
  ground under the nearest eight in the surface shader and draws a glow at every head in one call.
- `render/zp-postprocess.ts` runs on high only. The scene is drawn once into a multisampled target that resolves
  colour and depth; `render/post/` makes contact shade, river reflections, glow and grade out of the two. Never
  add Babylon's DepthRenderer: it draws the whole city a second time.

## People and vehicles

- `drive/vehicle-dynamics.ts` is the car: pure physics with speed along and across the body. The handbrake
  in a turn breaks the rear grip (`slide` 0…1) and the car drifts; gas and steering into the turn hold the
  drift without it, anything else brings the grip back. `drive/chase-camera.ts` looks where the car travels
  and comes closer instead of going into a house,
  `drive/drift-effects.ts` draws marks and smoke and makes the squeal.
- `destruction/` is what the driven car breaks and pushes (`destruction.ts` is its only door). The drive asks
  `drive/vehicle-contacts.ts` in every step; without it (editor, tools) cars are walls as before. Cars trade
  momentum as oriented boxes. Street furniture has no collider in `drive.json`: `prop-index.ts` takes the
  merged tile meshes near the car apart, about 1 ms per frame, and `prop-families.ts` says how each kind breaks. A
  broken thing loses its triangles in the tile's index buffer (`piece-switch.ts`), flies as `debris.ts` and
  stands again after 40 s out of view. Nothing here changes the saved game. `__bell.destruction` shows the
  state. Pushed cars are told to the traffic by `traffic/standing-cars.ts`, so drivers stop for them.
- Cars are drawn by `traffic/car-renderer.ts`: traffic and parked cars keep lists (`car-batch.ts`), once a
  frame the visible ones go into one instanced mesh per model and level of detail (three levels in the GLB,
  shared silhouettes beyond them). `car-ground-marks.ts` draws the shadow and the headlamp pool under all of
  them in one call. `car-paint-shader.ts` tells lacquer, glass, chrome and lamps apart by the part class in
  the vertex colour alpha (`car-parts.ts`); wheels, dents and lamps are per-car attributes.
- Cars the player drives are meshes of their own with the same shader (`drive/car-bodies.ts`);
  `drive/car-motion.ts` turns their poses into rolling wheels, brake lamps and a leaning body, picture only.
- Traffic is a simulation without Babylon (`traffic/traffic-path.ts`) drawn by `traffic/traffic.ts`.
  `traffic-graph.ts` cuts the `drive.json` ways into streets and junctions; `traffic-pen.ts` draws the way
  of every car 36 m ahead into its ribbon (lane, turning curve, height, speed limit), so a frame only
  interpolates. `traffic-driver.ts` chooses the speed, `traffic-junction.ts` the right of way: main street,
  then no left turn, then who came first; a circle of waiting cars is untied after 2–4 s.
- `traffic-pool.ts` keeps 16 / 36 / 60 cars (`TRAFFIC_LIMIT`) within 360 m of the camera: a car left behind
  comes back out of sight or beyond 215 m. One-way and narrow main streets are listed in `street-facts.ts`,
  because `drive.json` has no OSM tags; add ids there when the map changes.
- `CityTraffic.crash(index, hit)` turns a car into a wreck (`traffic-wreck.ts`): it slides, bounces off houses,
  stands in the way with its indicators flashing and is cleared 12 s after it goes out of sight. Drivers go
  round a wreck or a standing player where the street is wide enough, else honk and turn back.
- Pedestrians are two draws, whatever their number: figures and soft shadows. `render/avatars/crowd-*.ts`
  is the renderer: the index list names a person and a vertex, the vertex shader reads the vertex from a
  geometry texture and the bones from a row of the bone texture, and `crowd-pose.ts` fills the row on the
  CPU (clip, then arms, head and back by what the person does). `render/pedestrian-lod.ts` holds the budgets
  by quality; `low` never loads the detailed bodies (`crowd-near.bin`), the others unpack them over a few
  frames. The geometry is baked from the player bodies by `bun tools/people/crowd/bake.ts`
  (`--preview <file.ppm>` draws a contact sheet); run it after changing anything in `tools/people/crowd/`.
- `traffic/traffic-walker.ts` stops cars about 1.5 m before a player on foot.
- `drive/impact-geometry.ts` checks contact by the relative motion inside a frame, so a teleporting
  vehicle never hits anybody. `app/city-impacts.ts` decides the consequence: a car knocks the player down
  for 1.8 s, a train triggers the respawn screen (5 s) at the start point.
- `render/pedestrian-sim.ts` moves passers-by, `pedestrian-behaviour.ts` decides what else they do (walk
  together, talk, look, wave, hop aside from a fast car) and `pedestrian-traits.ts` what they carry; both
  derive everything from the person's id. `__bell.city()` shows the state for tests.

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
