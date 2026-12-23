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

## People and vehicles

- `traffic/traffic-walker.ts` stops cars about 1.5 m before a player on foot.
- `drive/impact-geometry.ts` checks contact by the relative motion inside a frame, so a teleporting
  vehicle never hits anybody. `app/city-impacts.ts` decides the consequence: a car knocks the player down
  for 1.8 s, a train triggers the respawn screen (5 s) at the start point.
- `render/pedestrian-sim.ts` moves passers-by. `__bell.city()` shows the state for tests.

## Cameras and touch

`V` cycles first person, third person and orbit. In orbit the view turns freely and movement on foot follows
the camera; in a car the steering axes never depend on it. Touch: the left zone moves, the right one looks;
touches closer than 24 px to the screen edge are left to the system. Phones start with low quality.

## Sound

`audio/engine.ts` creates the `AudioContext` on the first gesture and limits the number of voices. Everything
is synthesised except the radio streams. Volume and mute live in `localStorage`.

## `window.__bell`

The page API for tests, tools and agents: `ready`, `errors`, `stats()`, `camera`, `quality`, `renderOnce()`,
`city()`, `build` (the editor). Types: `src/debug/bell-debug.ts`. Fields are only added, never renamed.
