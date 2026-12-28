import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { addSurveyArt, fetchSurveyTile, readSurveyArt, type SurveyArtIndex } from './survey-art';
import { registerWebGL1Footprint } from './render/webgl1-fragment';
import { createSurveyPalette } from './survey-materials';
import { createLighting } from './render/lighting';
import { mountHud } from './ui/hud-regions';
import './ui/hud-regions.css';
import {
  decode,
  groundAt,
  keyAt,
  surfaceAt,
  tileM,
  type Index,
  type Point,
  type Tile,
} from './survey-tile';

// One continuous survey world: Poltava, Okhtyrka and Sumy share the Okhtyrka origin, so their
// 1 km tiles and routes join without any transform. The route runs Poltava → origin → Sumy.
const PACKS = { poltava: '/poltava', sumy: '/sumy' } as const;

interface Pack {
  base: string;
  tiles: Set<string>;
  art: SurveyArtIndex;
}

/** Reversed Poltava route, then Sumy's; both start at the origin, so the seam is one point. */
export function joinRoutes(poltava: Point[], sumy: Point[]): Point[] {
  return [...[...poltava].reverse(), ...sumy.slice(1)];
}

export function routeLength(route: Point[]): number[] {
  const distances = [0];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!,
      b = route[i]!;
    distances.push(distances[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return distances;
}

async function loadIndex(base: string): Promise<Index | null> {
  const response = await fetch(`${base}/index.json`);
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null;
  return (await response.json()) as Index;
}

/** The pack that provides a tile; Sumy wins where both packs have it (overlap near Okhtyrka). */
function sourceOf(packs: Pack[], name: string): Pack | undefined {
  return packs.find(p => p.tiles.has(name)) ?? packs.find(p => p.art.land?.[name]);
}

export async function corridor(canvas: HTMLCanvasElement) {
  const hud = document.createElement('div');
  hud.style.cssText =
    'background:#162c35dc;color:white;padding:8px 12px;border-radius:8px;font:14px system-ui;pointer-events:auto;max-width:42em';
  mountHud(hud, 'top-left');
  hud.textContent = 'Завантаження маршруту…';
  const [poltavaIndex, sumyIndex] = await Promise.all([
    loadIndex(PACKS.poltava),
    loadIndex(PACKS.sumy),
  ]);
  if (!poltavaIndex || !sumyIndex) {
    hud.textContent = 'Бракує пакетів Полтави або Сум';
    return;
  }
  const route = joinRoutes(poltavaIndex.route, sumyIndex.route);
  // Distance from Poltava to the origin: where the route switches from Poltava to Sumy.
  const originM = routeLength([...poltavaIndex.route].reverse()).at(-1)!;
  const [sumyArt, poltavaArt] = await Promise.all([
    readSurveyArt(PACKS.sumy).catch(() => ({})),
    readSurveyArt(PACKS.poltava).catch(() => ({})),
  ]);
  const packs: Pack[] = [
    { base: PACKS.sumy, tiles: new Set(sumyIndex.tiles), art: sumyArt },
    { base: PACKS.poltava, tiles: new Set(poltavaIndex.tiles), art: poltavaArt },
  ];

  const loaded = new Map<string, Tile>(),
    pending = new Map<string, AbortController>();
  const engine = new Engine(canvas, true),
    scene = new Scene(engine);
  registerWebGL1Footprint(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.73, 0.84, 0.9, 1);
  const camera = new FreeCamera('corridor', Vector3.Zero(), scene);
  camera.minZ = 0.5;
  camera.maxZ = 1050;
  const palette = createSurveyPalette(scene);
  createLighting(scene);
  scene.fogColor.copyFromFloats(0.73, 0.84, 0.9);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 500;
  scene.fogEnd = 2600;
  camera.maxZ = 2600;
  const status = document.createElement('div');
  hud.innerHTML = `Полтава ← Охтирка → Суми · W/S уздовж траси · A/D поворот · стрілки вільний рух · Q/E висота<br><a style="color:white" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors (ODbL)</a> · <details><summary>Джерела</summary>Microsoft GlobalMLBuildingFootprints · <a style="color:white" href="/poltava/CDLA.txt">CDLA Permissive 2.0</a><br>produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</details>`;
  hud.prepend(status);

  let last = '';
  function stream(x: number, z: number) {
    const key = keyAt(x, z);
    if (last === key) return;
    last = key;
    const wanted = new Set<string>();
    for (const i of [0, -1, 1, -2, 2])
      for (const j of [0, -1, 1, -2, 2]) {
        const name = keyAt(x + i * tileM, z + j * tileM);
        const pack = sourceOf(packs, name);
        if (!pack) continue;
        wanted.add(name);
        if (loaded.has(name) || pending.has(name)) continue;
        const abort = new AbortController();
        pending.set(name, abort);
        void fetchSurveyTile(pack.base, pack.tiles.has(name), pack.art, name, abort.signal)
          .then(([data, art]) => {
            if (abort.signal.aborted) return;
            const tile = decode(data, name, palette);
            addSurveyArt(tile.mesh, palette, art);
            loaded.set(name, tile);
          })
          .catch(() => {
            if (!abort.signal.aborted) status.textContent = 'Помилка тайла ' + name;
          })
          .finally(() => {
            if (pending.get(name) === abort) pending.delete(name);
          });
      }
    for (const [name, tile] of loaded)
      if (!wanted.has(name)) {
        tile.mesh.dispose();
        loaded.delete(name);
      }
    for (const [name, controller] of pending)
      if (!wanted.has(name)) {
        controller.abort();
        pending.delete(name);
      }
  }

  const keys = new Set<string>();
  window.onkeydown = e => keys.add(e.code);
  window.onkeyup = e => keys.delete(e.code);
  window.onblur = () => keys.clear();
  window.onresize = () => engine.resize();
  const axis = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus));

  const distances = routeLength(route);
  const length = distances.at(-1)!;
  const clamp = (m: number) => Math.min(length, Math.max(0, m));
  function point(m: number): Point {
    const found = distances.findIndex(d => d >= m);
    const i = found === -1 ? route.length - 1 : Math.max(1, found);
    const a = route[i - 1]!,
      b = route[i]!;
    const span = distances[i]! - distances[i - 1]!;
    const t = span === 0 ? 0 : (m - distances[i - 1]!) / span;
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  }
  const bearing = (d: number) => {
    const a = point(clamp(d - 5)),
      b = point(clamp(d + 5));
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };

  const params = new URLSearchParams(location.search);
  const km = Number(params.get('km'));
  // `?x=&z=` starts at a world point; the nearest route distance sets the W/S position.
  const at =
    params.has('x') && params.has('z') ? [Number(params.get('x')), Number(params.get('z'))] : null;
  const nearest = (u: number, v: number) => {
    let best = 0,
      bestD = Infinity;
    route.forEach((p, i) => {
      const d = Math.hypot(p[0] - u, p[1] - v);
      if (d < bestD) {
        bestD = d;
        best = distances[i]!;
      }
    });
    return best;
  };
  // `?km=` starts at that distance from the Poltava end of the route (default: Okhtyrka).
  let m = at
      ? nearest(at[0]!, at[1]!)
      : Number.isFinite(km) && km >= 0
        ? clamp(km * 1000)
        : originM,
    [x, z] = at ? [at[0]!, at[1]!] : point(m),
    yaw = bearing(m),
    height = Number(params.get('h')) || 110;
  const terrain = (u: number, v: number) => {
    const tile = loaded.get(keyAt(u, v));
    return tile && surfaceAt(tile, u, v);
  };

  engine.runRenderLoop(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
    const along = axis('KeyW', 'KeyS'),
      forward = axis('ArrowUp', 'ArrowDown'),
      side = axis('ArrowRight', 'ArrowLeft');
    yaw += axis('KeyA', 'KeyD') * dt * 1.6;
    height = Math.max(3, Math.min(550, height + axis('KeyE', 'KeyQ') * dt * 80));
    if (along) {
      const next = clamp(m + along * dt * 160);
      const [u, v] = point(next);
      if (terrain(u, v) !== undefined) {
        m = next;
        x = u;
        z = v;
        yaw = bearing(m);
      }
    } else if (forward || side) {
      const u = x + (forward * Math.sin(yaw) - side * Math.cos(yaw)) * dt * 70;
      const v = z + (forward * Math.cos(yaw) + side * Math.sin(yaw)) * dt * 70;
      if (terrain(u, v) !== undefined) {
        x = u;
        z = v;
      }
    }
    stream(x, z);
    const y = terrain(x, z);
    if (y === undefined) return;
    // Keep the GPU view-projection matrix near zero, as the survey viewer does.
    for (const [name, tile] of loaded) {
      const [i, j] = name.split('_').map(Number);
      tile.mesh.position.set(i! * tileM - x, -y, j! * tileM - z);
    }
    camera.minZ = Math.max(0.5, height / 8);
    camera.position.set(0, height, 0);
    camera.setTarget(new Vector3(Math.sin(yaw) * height, 0, Math.cos(yaw) * height));
    const bed = groundAt(loaded.get(keyAt(x, z))!.bed, x, z);
    const from = m < originM ? 'Полтава' : 'Охтирка';
    const towards = m < originM ? 'Охтирка' : 'Суми';
    status.textContent =
      `${from} → ${towards} · ` +
      ((m - originM) / 1000).toFixed(1) +
      ' км від Охтирки · ' +
      y.toFixed(1) +
      ' м над морем' +
      (bed === undefined
        ? ''
        : ' · модель глибини ' + Math.max(0, y + 0.08 - bed).toFixed(1) + ' м');
    scene.render();
  });
}
