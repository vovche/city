// From app/ after map:pull: bun tools/bench-helicopter-obstacles.ts
// Run in a fresh process for each cold-start sample. JSON loading is outside the measurement.
import { createLadders } from '../src/drive/climb';
import type { CollisionSurface } from '../src/drive/city-collision';
import {
  HELICOPTER_FLIGHT,
  stepHelicopterFlight,
  type HelicopterFlightState,
} from '../src/drive/helicopter-flight';
import { createHelicopterWorld } from '../src/drive/helicopter-obstacles';
import { HELIPAD } from '../src/drive/helicopter-site';
import LADDERS from '../src/drive/ladders.json';
import { terrainHeight } from '../src/drive/terrain-grid';
import { BUTTON, TICK_DT } from '../src/game/state';

const surface: CollisionSurface = await Bun.file('public/okhtyrka/drive.json').json();
const terrain = surface.regionTerrain ?? surface.terrain;
const groundAt = (x: number, z: number) => terrainHeight(terrain, x, z);
const ALTITUDE_M = 300;
const start = performance.now();
const world = createHelicopterWorld({ surface, groundAt });
const ladders = createLadders(LADDERS, world);
const pad = world.floorAt(HELIPAD.x, HELIPAD.z, HELIPAD.yaw, ALTITUDE_M);
const setupMs = performance.now() - start;

// Cross the map at full speed to include first visits to new cells.
const state: HelicopterFlightState = {
  x: terrain.x0,
  z: 0,
  yaw: -Math.PI / 2,
  y: ALTITUDE_M,
  speed: HELICOPTER_FLIGHT.maxBoostMps,
  vy: 0,
  grounded: false,
  on: 'ground',
};
const input = { forward: 1, strafe: 0, buttons: BUTTON.SPRINT };
const ticks = Math.ceil((terrain.n * terrain.cell) / state.speed / TICK_DT);
const times = new Float64Array(ticks);
let roofs = 0;
const flight = performance.now();
for (let i = 0; i < ticks; i++) {
  const begin = performance.now();
  if (stepHelicopterFlight(state, input, TICK_DT, world)) throw Error('Unexpected crash');
  times[i] = performance.now() - begin;
  if (state.on === 'roof') roofs++;
}
const flightMs = performance.now() - flight;
times.sort();
console.log(
  JSON.stringify({
    setupMs,
    ticks,
    flightMs,
    p99TickMs: times[Math.floor(ticks * 0.99)],
    worstTickMs: times.at(-1),
    roofs,
    checksum: ladders.all.reduce((sum, ladder) => sum + ladder.top, pad.height),
  }),
);
