// Starts the layer of things (sheds, swings, benches, stops) for the town as pages and tells it
// what stands where: the list of the map package, or the yards of the ground map and the streets.
import { garagePad, toolGarage } from '../drive/garages';
import { onHelipad } from '../drive/helicopter-site';
import { onTorhovaSquare } from '../site/yaroslavskoho/square';
import { publicUrl } from '../render/public-url';
import { joinTowns } from '../destruction/join-towns';
import type { PropTown } from '../destruction/prop-stage';
import type { GroundMap } from '../render/city/ground-map/ground-map';
import { EQUIPMENT_FILES } from '../render/city/things/equipment';
import type { LibraryReply, LibraryRequest } from '../render/city/things/library-worker';
import type { ThingLibrary } from '../render/city/things/library-types';
import { createThingLayer, type ThingLayer } from '../render/city/things/thing-layer';
import { createThingTops } from '../render/city/things/thing-tops';
import { createThingPlaces, wallOf } from '../render/city/things/thing-places';
import type { PlacedThing } from '../render/city/things/thing-store';
import { createThingTown, THING_RULES } from '../render/city/things/thing-town';
import { wishesOfPlot, wishOfSpot, type Wish } from '../render/city/things/yard-things';
import { createPumpThings } from './pump-things';
import { isStall, startFair } from './fair';
import type { PageCity } from './page-city';
import type { Session } from './session';
import { AT_HOME } from './town';
import type { WorldJson } from './world-json';

const LIBRARY = {
  glbUrl: publicUrl('/assets/things/things.glb'),
  jsonUrl: publicUrl('/assets/things/things.json'),
  equipmentUrls: EQUIPMENT_FILES.map(file => publicUrl(`/assets/things/${file}`)),
} as const;
/** Things of the streets, planned for the present map package by `tools/things/plan-street.ts`. */
const STREET_URL = '/assets/things/street.json';
/** Yards get their things when they come this close, m. */
const YARDS_M = 330;
const STRUCTURES = new Set([
  'arbour',
  'bin_shelter',
  'brick-cafe',
  'bus_stop_a',
  'bus_stop_b',
  'garage_box',
  'kiosk_a',
  'kiosk_b',
  'summer-tent',
  'transformer_box',
  'water_tower',
  'fridge',
]);
/** Things are drawn up to here, m. */
const FARTHEST_M = { full: 900, lean: 260 } as const;
/** Places judged per step, and the time between two steps, ms. */
const PER_STEP = 40;
const STEP_MS = 60;
/** The ground map is asked for new yards after this way, m, or this many steps: plans arrive late. */
const ASK_AFTER_M = 25;
const ASK_EVERY = 50;
/** The sun map is drawn again only after this many new things or when nothing is left to do. */
const SUN_EVERY = 200;

/** `things`: rows x, y, z, yaw, seed by the name of the model. `yards`: with those of the yards. */
interface ThingsJson {
  version: 1;
  yards?: boolean;
  things: Record<string, [number, number, number, number, number][]>;
}

function loadLibrary(): Promise<ThingLibrary> {
  const worker = new Worker(new URL('../render/city/things/library-worker.ts', import.meta.url), {
    type: 'module',
  });
  return new Promise<ThingLibrary>((done, fail) => {
    worker.onmessage = ({ data }: MessageEvent<LibraryReply>) =>
      'error' in data ? fail(new Error(data.error)) : done(data);
    worker.onerror = event => fail(new Error(event.message));
    worker.postMessage({ ...LIBRARY } satisfies LibraryRequest);
  }).finally(() => worker.terminate());
}

/** Returns at once; the things appear when their library is there. */
export function startThings(s: Session, city: PageCity, groundMap: GroundMap): void {
  let layer: ThingLayer | null = null;
  const town = createThingTown(
    () =>
      layer && {
        store: layer.store,
        models: layer.library.models,
        refreshSun: city.renderer.refreshSun,
      },
  );
  if (s.breakables) s.breakables = joinTowns(s.breakables, town as PropTown, THING_RULES);
  loadThings(s, city, groundMap, made => (layer = made)).catch((error: unknown) =>
    console.warn('things', error),
  );
}

async function loadThings(
  s: Session,
  city: PageCity,
  groundMap: GroundMap,
  onLayer: (layer: ThingLayer) => void,
): Promise<void> {
  const { renderer } = city;
  const file = (s.world!.json as WorldJson & { things?: string }).things;
  const listUrl = file ? `${s.cityRoot}/${file}` : AT_HOME ? publicUrl(STREET_URL) : null;
  const [library, list] = await Promise.all([
    loadLibrary(),
    listUrl
      ? fetch(listUrl).then(answer => {
          if (!answer.ok) throw new Error(`${listUrl}: ${answer.status}`);
          return answer.json() as Promise<ThingsJson>;
        })
      : ({ version: 1, things: {} } as ThingsJson),
  ]);
  const { lean } = renderer.context;
  const layer = createThingLayer(renderer.context, library, {
    farthest: FARTHEST_M[lean ? 'lean' : 'full'],
  });
  const places = createThingPlaces(library.models, {
    kindAt: city.kindAt,
    isBlocked: (x, z, radius) => s.collision?.collideCircle(x, z, radius).hit ?? false,
    heightAt: groundAt,
  });
  function groundAt(x: number, z: number): number {
    return s.surfaceIndex.heightAt(x, z) ?? s.collision?.heightAt(x, z) ?? 0;
  }

  /** Things whose walls the collision does not know yet. */
  const solids: PlacedThing[] = [];
  function addSolids(): void {
    if (!s.collision) return;
    for (const thing of solids.splice(0)) {
      const { solid } = library.models[thing.model]!;
      if (solid) s.collision.addSolid(wallOf(solid, thing));
    }
  }

  const pumps = createPumpThings(s, layer.store, library.models);
  // A plan may predate a terrain rebuild. Reserve its footprints immediately, but
  // wait for the rendered ground before placing buildings and tools in the store.
  const pending: { thing: PlacedThing; name: string }[] = [];
  function place(thing: PlacedThing) {
    layer.store.add(thing);
    solids.push(thing);
  }
  function settle(x: number, z: number) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const { thing, name } = pending[i]!;
      if (Math.hypot(x - thing.x, z - thing.z) > FARTHEST_M.full) continue;
      const garage = toolGarage(name, thing.x, thing.z);
      const y = garage
        ? garagePad(garage, s.surfaceIndex.heightAt)?.top
        : s.surfaceIndex.heightAt(thing.x, thing.z);
      if (y == null) continue;
      thing.y = y;
      place(thing);
      pending.splice(i, 1);
    }
  }
  const stalls: PlacedThing[] = [];
  for (const [name, rows] of Object.entries(list.things)) {
    const model = places.modelOf(name);
    if (model === undefined) {
      console.warn(`things: no model ${name}`);
      continue;
    }
    for (const [x, y, z, yaw, seed] of rows) {
      if (onHelipad(x, z) || onTorhovaSquare(x, z)) continue;
      const thing = { model, x, y, z, yaw, seed };
      if (name === 'kiosk_a' || name === 'kiosk_b')
        s.kiosks.push({ kind: name, x: x - Math.sin(yaw) * 1.25, z: z - Math.cos(yaw) * 1.25 });
      places.take(model, thing);
      if (isStall(name)) stalls.push(thing);
      else if (STRUCTURES.has(name) || toolGarage(name, x, z)) pending.push({ thing, name });
      else if (pumps.isPump(model)) solids.push(pumps.add(thing));
      else place(thing);
    }
  }
  startFair(s, stalls, {
    store: layer.store,
    models: library.models,
    refreshSun: renderer.refreshSun,
  });
  s.thingTops = createThingTops(library, layer.store);
  renderer.add(layer);
  renderer.context.memory.add('layers', 'дрібні речі', () => layer.stats.bytes);
  onLayer(layer);

  // Yards: every place of the plan once; one whose tile is not shown yet waits.
  const known = new WeakSet<object>();
  const waiting: Wish[] = [];
  let fresh = 0;
  const asked = { x: Infinity, z: 0, steps: 0 };
  const isNew = (place: object): boolean => !known.has(place) && !!known.add(place);
  function ask(x: number, z: number): void {
    for (const spot of groundMap.spotsNear(x, z, YARDS_M).filter(isNew)) {
      const wish = wishOfSpot(spot);
      if (wish) waiting.push(wish);
    }
    for (const plot of groundMap.plotsNear(x, z, YARDS_M).filter(isNew))
      waiting.push(...wishesOfPlot(plot));
  }
  function look(): void {
    const eye = s.scene.activeCamera?.globalPosition;
    if (!eye || !s.collision) return;
    if (pending.length) settle(eye.x, eye.z);
    addSolids();
    pumps.frost();
    if (list.yards) return;
    if (++asked.steps > ASK_EVERY || Math.hypot(eye.x - asked.x, eye.z - asked.z) > ASK_AFTER_M) {
      Object.assign(asked, { x: eye.x, z: eye.z, steps: 0 });
      ask(eye.x, eye.z);
    }
    const later: Wish[] = [];
    const now = waiting.splice(0, PER_STEP);
    for (const wish of now) {
      const verdict = places.judge(wish);
      if (verdict === 'later') later.push(wish);
      if (
        typeof verdict === 'string' ||
        onHelipad(verdict.x, verdict.z) ||
        onTorhovaSquare(verdict.x, verdict.z)
      )
        continue;
      places.take(verdict.model, verdict);
      if (pumps.isPump(verdict.model)) solids.push(pumps.add(verdict));
      else {
        layer.store.add(verdict);
        solids.push(verdict);
      }
      fresh++;
    }
    waiting.push(...later);
    if (fresh > SUN_EVERY || (fresh && later.length === now.length)) {
      renderer.refreshSun();
      fresh = 0;
    }
  }
  const timer = setInterval(look, STEP_MS);
  s.scene.onDisposeObservable.addOnce(() => clearInterval(timer));
}
