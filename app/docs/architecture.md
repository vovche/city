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

The plan for growing this package to several cities, villages and enterable hero interiors is in
[world-scale.md](world-scale.md); the v0.1.6 performance baseline is in
[benchmarks/README.md](benchmarks/README.md).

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

## The town as pages

The renderer of the town in the game modes. `?city=classic` shows the one before it, which the editor still uses;
`PAGES_BY_DEFAULT` in `app/params.ts` decides. Its code and pictures are loaded only where it is wanted
(`app/load-pages.ts`). `render/city/city-renderer.ts` draws with WebGL 2 directly inside the frame of Babylon, which
keeps people, trains, dust and the camera. A browser that cannot do it, or that draws without a graphics
card, gets the classic town, and the diagnostics say why (`app/page-support.ts`).

- **Pages.** A worker turns a tile file into one vertex and one index buffer (`page-build.ts`, the layout is in
  `page-format.ts`) and repairs known faults of the map on the way. `page-cull.ts` picks the runs of a page the
  camera sees, `city-pass.ts` draws them with one multi-draw per page and program.
- **Looks.** The material name of the map becomes a row of one table (`look-rules-*.ts`): scanned surface, colour,
  wear. The scans are texture arrays that the GPU compresses while the game runs (`city/blocks/`). Windows, doors
  and the rooms behind them are arithmetic (`city/shaders/wall-*.ts`), so a wall needs no picture of its own.
- **Light.** One model for everything (`render/light/light-glsl.ts`): photographed sky, sun, air, tone curve, with
  the numbers of a frame in one uniform block (`frame-block.ts`). `near-sun-map.ts` holds the shadows around the
  player and is drawn again only after some metres of travel or when the town has changed; `light-map.ts` is baked
  once for the whole town. `babylon-light*.ts` puts what Babylon draws into the same light.
- **Reflections.** `street-reflection.ts` draws nearby walls and trees a face at a time around the featured car,
  or in rain around the pedestrian. Paint, glass and wet paving share the last two complete views. The sky
  comes from the current frame. The renderer schedules this work between sun, ground and car shadow updates.
  Low quality skips the street capture. High quality can add contact shading and night bloom when the frame
  and memory budgets allow. Lamp halos and wet streaks join the scene before `zp-postprocess.ts` resolves it.
- **Layers.** `app/page-layers.ts` lists them: trees (`render/forest`), grass and bushes (`render/cover`), yards
  (`city/ground-map`), water, street things, debris, landmarks (`city/heroes`), the land up to the horizon, lamps
  and headlights (`city/night`), smoke of the chimneys in winter (`city/smoke`), cars (`render/cars`). They load
  behind the game and join when they are ready; one that throws is taken out and the town goes on.
- **Birds.** `app/birds.ts` keeps a flock on Успенська площа and hens in two of five private yards, near the player
  only and at most 24 / 16 / 8 of them (high / medium / low). `nature/birds/` is their behaviour, pure: `danger.ts`
  counts the seconds a car still needs, so a bird is always gone before it. Hens stay in the run behind the house
  and off everything the collision knows. `render/city/birds/` draws all of them with one call; the shader moves
  the wings and legs. The voices are synthetic; the cock crows in the first minutes of a day. `?zpOff=birds`: none.
- **Pace.** `render/pace/` measures the frames and takes resolution, features and in the end frame rate away until
  the machine keeps up, and gives them back later. `memory-ledger.ts` knows who holds how much GPU memory.
- **State of WebGL.** Between two frames it belongs to Babylon: work outside the pass goes through `raw()`, which
  makes Babylon forget what it remembers, and the pass sets everything it relies on itself (`setState`).
- When the browser takes the GPU away, `app/restart.ts` starts the page again at the same place.
- For comparisons: `?zpOff=forest,cover,lamps,smoke` leaves layers out, `?gov=0` stops the governor, and
  `?debug=colour|normal|shade|sun|…` shows one ingredient of the picture (`SHOW_MODES` in `city-pass.ts`).

## People and vehicles

- `drive/vehicle-dynamics.ts` is the car: pure physics with speed along and across the body. With the
  realistic physics `drive/tyre-dynamics.ts` turns it: two axles with slip angles, a grip that peaks and
  falls, weight that moves with the pedals, and one budget for pulling, braking and cornering. The nose runs
  wide (`plough` 0…1) or the tail comes round (`slide` 0…1) by themselves; ground and weather only change
  the grip. The wheels follow a tail that steps out, so released keys catch most slides. In rain and on
  snow the whole gas held in a turn for about a second spins up the wheels of a rear-driven car (`spin`
  0…1) and the tail slides until the gas or the wheel is let go. In the simplified
  physics the handbrake in a turn starts the drift, gas and steering into the turn hold it, anything else
  ends it. `drive/chase-camera.ts` looks where the car travels
  and comes closer instead of going into a house,
  `drive/drift-effects.ts` draws marks and smoke and makes the squeal.
- `destruction/` is what the driven car breaks and pushes (`destruction.ts` is its only door). The drive asks
  `drive/vehicle-contacts.ts` in every step; without it (editor, tools) cars are walls as before. Cars trade
  momentum as oriented boxes. Street furniture has no collider in `drive.json`: `prop-index.ts` takes the
  merged tile meshes near the car apart, about 1 ms per frame, and `prop-families.ts` says how each kind breaks. A
  broken thing loses its triangles in the tile's index buffer (`piece-switch.ts`), flies as `debris.ts` and
  stands again after 40 s out of view. Nothing here changes the saved game. `__bell.destruction` shows the
  state. Pushed cars are told to the traffic by `traffic/standing-cars.ts`, so drivers stop for them.
- On the pages of the town the same destruction runs on another stage (`prop-stage.ts` is the seam). The page worker
  finds the things (`render/city/page-prop-find.ts`, kiosks by `page-kiosks.ts`) and ships them as plain arrays
  with a small copy of their corners (`page-props.ts`). A hit names the thing to the page store, which leaves a
  hole in the index runs for as long as it is told, also while the tile is away; wires are things of their own
  and hang again with the last of their poles. The pieces lie in one buffer that `render/city/debris/` draws with
  the shader of the walls (`LOOSE` in `shaders/page-vertex.ts`): a frame of flight uploads poses only, and a piece
  enters the sun map once it lies still. Everything is created and rehearsed before the first crash.
- Things (`render/city/things/`: sheds, greenhouses, benches, swings, stops) are one library
  (`public/assets/things`, made by `tools/things/build_things.py` in Blender; the painted models of
  `equipment.ts` lie beside it, the café tent and its fence are drawn by `tools/things/cafe/build.ts`,
  the wooden figures of the park by `tools/things/sculptures/build.ts`) in one vertex buffer and one draw
  call for all of them, with a close and a far model each. `app/page-things.ts` stands them up: streets from a
  list (`things` of `world.json`, else `street.json`, planned by `tools/things/plan-street.ts`), yards from the
  plots of the ground map when they come near. The seed chooses paint and age. Solid ones get a wall in the
  collision; the others fly or tip as themselves (`thing-town.ts`, joined to the tiles by `join-towns.ts`).
- Cars are drawn by `traffic/car-renderer.ts`: traffic and parked cars keep lists (`car-batch.ts`), once a
  frame the visible ones go into one instanced mesh per model and level of detail (three levels in the GLB,
  shared silhouettes beyond them). `car-ground-marks.ts` draws the shadow and the headlamp pool under all of
  them in one call. `car-paint-shader.ts` tells lacquer, glass, chrome and lamps apart by the part class in
  the vertex colour alpha (`car-parts.ts`); wheels, dents and lamps are per-car attributes.
- With the pages of the town `render/cars/` draws all of them instead, the player's car
  included: `page-cars.ts` takes the place of the car renderer and of the car library. `car-worker.ts` reads
  the models, `car-stock.ts` keeps all levels of all models in one vertex and one index buffer, and
  `car-layer.ts` copies the visible cars of a frame into rows of one float texture (`car-rows.ts`), so a street
  of cars is two or three `multiDraw` calls. `car-levels.ts` picks levels by size on the screen, cross-fades
  them and makes all of them coarser when the triangle budget is reached. Standing cars cast into the near sun
  map when they come to rest. `car-shadow.ts` projects the driven model into a small texture that follows it
  until its orientation or the light changes. `shaders/car-marks-shader.ts` draws that silhouette, projects
  simple body and cabin shapes for traffic and adds contact shadows under the tires and chassis. What a new
  car file may hold (levels, own wheels, an inside) is at the top of `car-file.ts`. `&cars=meshes` brings the
  Babylon cars back for comparisons.
- The convertible folds its roof in the vertex shader. Its file marks the vertices of each piece
  (`tools/cars/modern/fold.ts`), `traffic/car-roof.ts` holds how the pieces travel, and the car row carries
  one number, 0 closed … 1 open. `app/roof.ts` has the key, the speed limit and the time.
- The worker fits each cabin and its wipers to the suspended body. `traffic/car-cabin.ts` defines the
  seat and steering coordinates that the camera, driver and mesh share. `car-vertices.ts` reuses identical
  packed vertices. `car-picture.ts` finds the sampled part of each texture and leaves room around it for
  filtering. Plates and instruments use separate atlas cells. `car-delivery.ts` closes bitmaps and stops the
  worker on completion, failure or cancellation.
- Cars the player drives are meshes of their own with the same shader (`drive/car-bodies.ts`);
  `drive/car-motion.ts` turns their poses into rolling wheels, brake lamps and a leaning body, picture only.
- Traffic is a simulation without Babylon (`traffic/traffic-path.ts`) drawn by `traffic/traffic.ts`.
  `traffic-graph.ts` cuts the `drive.json` ways into streets and junctions; `traffic-pen.ts` draws the way
  of every car 36 m ahead into its ribbon (lane, turning curve, height, speed limit), so a frame only
  interpolates. `traffic-driver.ts` chooses the speed. `traffic-junction.ts` checks the stop line at the
  front bumper, the signal phase and conflicting paths, including oncoming buses on left turns.
- `bus/dispatch.ts` carries a delay for each scheduled bus. A queue shifts the bus, boarding and the stop
  display together. `app/bus-traffic.ts` shares the moving bodies with other traffic. `bus/drive-route.ts`
  follows the route through the driving physics. On takeover the player drives the bus in its place.
  `render/bus-distance.ts` simplifies the exterior beyond the near range.
- From `app/`, run `bun tools/check-traffic.ts --transit --quality high --site 1 --hz 24 --seconds 540`
  with the map installed. Omit `--site` to cover all sites, use `--sweep` to move the viewpoint or omit
  `--transit` to check cars alone. The audit flags red crossings and overlaps and counts amber separately.
  It isolates traffic decisions. Check collisions with the player, pedestrians and rail barriers in game.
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
  frames. `render/pedestrian-acts.ts` decides who talks, listens, thinks or dances while standing.
- The player is drawn by the same renderer with one row and a finer cut of the body:
  `render/avatars/player-figure.ts`, moved by `player-motion.ts` and dressed by `player-outfit.ts` from the
  look of the editor (`player-look.ts`, choices in `player-wardrobe.ts`). `public/people/player/<body>.bin` is
  fetched when the body is first seen. `wheel-figure.ts` reuses that model and outfit when driving.
  `render/driver-pose.ts` keeps both hands on the turning rim. The editor
  offers the Humans wardrobe for each age, including coats, bags, dyes, trim, prints and patterns.
  Civilian looks are validated on load, in replays and when received from friends. Older room
  servers still receive the base look, while a room advertising wardrobe art also gets the dyes and artwork.
  Eyewear stores the frame color in `dyes.glasses`, the lens tint in `trims.glasses` and lens
  opacity in `glassOpacity` (0–100).
- Everybody shares `clips.bin`; `moves.bin` (blows, falls, car scenes, dances) follows once a body is there.
  `player-jump.ts` plays the jump by the walker's vertical speed: a crouch, the flight, bent knees, or a leap from
  a run. `player-motion.ts` plays single moves (`act`) and holds a moment of a clip for a scene (`hold`).
- `Session.stage` is a scene that moves the player while the keys wait. `app/car-entry.ts` starts when the
  car brakes, the player runs round it (`drive/car-entry.ts` has the way, the place of the clips and the door
  times), pulls the driver out and sits down; G again skips it. The driver is a guest of the crowd
  (`render/pedestrian-guests.ts`) and walks off to the pavement afterwards. During the scene the car is a parked
  one of the fleet, so an interrupted scene leaves nothing broken. `traffic/car-doors.ts` says where the door of
  each model is. The car shader cuts it out of the closed shell. A model without an entry is boarded at once.
  Low, high, truck, front and roof-hinged variants come from Humans. The front door rotates the whole approach
  to the nose. `app/car-exit.ts` reverses the boarding motion if the driver’s landing is clear. Forced exits
  and blocked landings keep the safe placement chosen by `drive/onfoot.ts`.
- `app/brawl.ts` turns a click or tap on somebody into a run-up and a blow; `render/pedestrian-deeds.ts` is what
  they do about it (stagger, fall, hit back, scold, run). Only grown men and women are ever hit, only the older bodies of the player hit and pull (`playsRough`); for everybody else it is a loud «Бу!».
- `app/emotes.ts` and `ui/emotes-panel.ts` are the panel of moves (E, or «Рухи» on touch). A new one is a line in
  `EMOTES` and, when it is not baked yet, in `tools/people/humans/export.py`.
- Bodies, clothes and motions are baked from a checkout of Humans by
  `HUMANS=<checkout> bun tools/people/crowd/bake.ts` from `app/`. When updating Humans, first run
  `HUMANS=<checkout> bun tools/people/crowd/wardrobe-catalog.ts` to refresh the item lists, Ukrainian
  labels and canvas artwork. Use `bake.ts --wardrobe-only` to keep the motion files and `--keep <dir>`
  to retain intermediate meshes. `cast.ts` selects the crowd's smaller wardrobes and bakes all the
  editor choices. `preview-cast.ts <dir> <file.ppm>` draws the baked bodies without a browser.
  City uses its own packed meshes and animation clips. The Humans `high` and `ultra` live
  motion and the morph animation in its standalone `_mid` and `_low` GLBs require an integration
  in the City exporter and renderer.
- `traffic/traffic-walker.ts` stops cars about 1.5 m before a player on foot.
- `drive/impact-geometry.ts` checks contact by the relative motion inside a frame, so a teleporting
  vehicle never hits anybody. `app/city-impacts.ts` decides the consequence: a car knocks the player down
  for 1.8 s, a train triggers the respawn screen (5 s) at the start point.
- `render/pedestrian-sim.ts` moves passers-by, `pedestrian-behaviour.ts` decides what else they do (walk
  together, talk, look, wave, hop aside from a fast car) and `pedestrian-traits.ts` what they carry; both
  derive everything from the person's id. `__bell.city()` shows the state for tests.

## Cameras and touch

On foot, `V` cycles first person, third person and orbit. Walking follows the orbit camera. When driving,
`V` cycles close chase, orbit, wide chase and cockpit. The camera button on touch screens follows the same
order. `drive/cockpit.ts` moves the eye with the driver's seat and eases the view forward after a look around.
Looking around leaves steering unchanged.

In first person the player looks out of the same body that others see: `render/avatars/player-figure.ts`
draws it without the head and keeps its collar behind the eyes. Moves, scenes and swimming hide it, its
shadow stays. `app/footprints.ts` reads the soles of the drawn body and leaves prints on snow, soil and wet
grass; `drive/footprints.ts` holds the rules.

On touch screens the left zone moves and the right one looks. The «Дрифт» button in a car is the handbrake
(Space on a keyboard). On buses with standing room, Space lets a passenger stand up or sit down.
`input/player-input.ts` keeps short presses between simulation steps. Touches closer than 24 px to the screen
edge are left to the system. Phones start with low quality.

## HUD and Escape

- `ui/hud-regions.ts` owns the screen: named regions (`top-left` … `bottom-right`) stack their elements by
  `order` and reflow, so nothing covers anything. `touch` moves an element to another region while the thumb
  buttons are shown; the editor docks the `left` region into its tool panel. `tests/browser/hud-layout.test.ts`
  compares the rectangles in every mode on three screens.
- `ui/player-status.ts` groups the street, health and inventory. Each system owns its own row and
  removes it on disposal. `ui/compass-focus.ts` chooses a nearby stop or task and keeps food directions
  when hungry. During a pursuit only the nearest patrol gets a direction marker. The map pin is independent.
- The left thumb starts a floating stick anywhere in its zone. The non-interactive guide goes away on the
  first movement beyond the stick dead zone. A tap without movement keeps the guide.
- `ui/escape.ts` has the only Escape listener: the top open layer closes, then the editor cancels its tool,
  then the dashboard opens. The browser swallows the Escape that frees the mouse, so `input/pointer-lock.ts`
  opens the dashboard when the lock is lost without the game asking.
- `ui/dashboard/` is one component for the start screen and the game. It talks to `SettingsPort`; the choices
  live in `ui/preferences.ts` (`bell.preferences`). An explicit query parameter wins over a saved choice.
  The tab «Сценарії» is drawn from the one list in `scenarios/scenarios.ts` ([scenarios](scenarios.md)).

## Sound

`audio/engine.ts` creates the `AudioContext` on the first gesture and limits the number of voices. Volume and mute live in `localStorage`. The driver and the closest passing engine share one cache of
decoded recordings per audio engine. Moving patrols compete for the same passing voice as traffic.
See [engine credits](../public/assets/engines/CREDITS.txt) for recorded variants and substitutions.
Until the first audible request and during a failed download, the motor uses its synthetic profile.
Electric vehicles skip these clips.

`app/car-radio.ts` plays the radio only in a car. Each car remembers its station and whether it was on
(`audio/radio-store.ts`, `bell-car-radio-v1`); the car the player starts in has the key `start`.

Trains and level crossings (`app/train-sound.ts`) are synthesised in `audio/train-voices.ts`, no recording is
used. `audio/train-mix.ts` holds the distances: wheels carry 500 m, the horn 1 km, the bell 160 m. The
barriers close when a train is 250 m away, so it is heard first. The bell rings while the crossing is closed,
at half level once the arms are down. The horn sounds 180 m before a crossing, once for crossings that
follow within 250 m. The wheels knock more slowly and softly as a train brakes; its diesel goes on while it
stands. The horn's place and note and the bell's tone are invented, not taken from Okhtyrka.

Every train stops at the railway station (`drive/station-stop.ts`). Its speed there depends only on the place
along the route, so a room sees it at one spot. It stands for 24 s, and longer until the track is free 450 m
ahead: so it never waits in front of the crossing on Slobidska. Routes use the two tracks one can leave
without crossing another, the platform and the last track by Stantsiinyi Lane. `app/station.ts` moves the
people: 3 to 6 get out, up to 3 get in, all of them inside a carriage or out of sight when they come and go.
They are local to each player, like taxi clients. The length and the frequency of the stops are invented.

Every day from 09:00 to 09:01 in `Europe/Kyiv`, `app/remembrance.ts` uses the real clock for the
minute of silence, even in «Авто». The frame stops NPCs and vehicles while the player can still walk
and look around. The metronome plays once per second through the player's volume and mute controls.
The world, radio and cinema share a temporary mute. Entering partway through joins the countdown
in progress. The browser test in `tests/browser/moves.test.ts` advances the Kyiv clock with the
accelerator held.

## `window.__bell`

The page API for tests, tools and agents: `ready`, `errors`, `stats()`, `camera`, `quality`, `renderOnce()`,
`city()`, `build` (the editor). Types: `src/debug/bell-debug.ts`. Fields are only added, never renamed.

## Sites beyond the city: Vysoke school

The first detailed site outside Okhtyrka is the school in Vysoke (`school-vysoke`, world
`[10285.5, 39.42, 2920.4]`). It is a lazy local package, not part of the city tiles:

- `public/assets/school-vysoke/world.json` is the semantic world exported by `vovche/bell`
  (`bell-world` v1: rooms, doors, floor quads, wall/solid/edge boxes, nav). `school.glb` is bell's
  export regrouped by `node tools/school/convert.mjs ../bell`: flat colours in vertex colours, meshes
  grouped by storey and cell, door leaves under their hinges, meshopt without quantization (floors
  lie millimetres apart).
- `src/site/school-world.ts` transforms it onto the map with the same anchor, yaw and scale as
  `map/generator/school_site.py` and answers floor/collision queries in bell local metres.
- `src/site/school-walker.ts` walks the site with bell's body (radius and height in school metres):
  floor quads give ramp and stair heights, walls and furniture block, ceiling planes do not, `edge`
  barriers keep the walker on the yard until the outer boundary.
  `tests/unit/school-walk.test.ts` flood-fills the real export to every room.
- The look is the site's own, not the town's: `school-materials.ts` and `school-shader.ts` are
  bell-classic's gamma-space Lambert (no tone mapping) with indoor fill and corner shade,
  `school-shadow.ts` draws one static sun-depth map, `school-doors.ts` swings the doors and
  `school-trees.ts` plants the city's own spruces at bell's places (`school-layout.ts`).
  Positions go through `worldViewProjection`: 10 km from the origin `world * viewProjection` in the
  shader makes floors fight. Babylon keeps the first mesh's matrix for a shared material, so each
  door has its own materials.
- `src/site/school-site.ts` loads the package only within 280 m of the school (unloads beyond
  480 m), reveals it once its shaders are compiled, and while it is loaded hides the town's ground
  and both models of the school landmark. Entering the site bounds swaps the city walker for the
  site walker; leaving restores it at the same position.
- The existing map place «Школа (с. Високе)» already travels there; it can also be reached by car or
  by the helicopter. The `?city=classic` and editor paths are untouched; the site is only created
  outside `/build`.

Further villages and interiors follow the same site schema described in
[world-scale.md](world-scale.md): one package per site, loaded on approach, with its own floors,
boxes, doors and optional quest hooks. A site's package is not part of the city tile hash, so a
village can grow without rebuilding Okhtyrka.
