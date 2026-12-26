import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { mountHud } from './ui/hud-regions';
import './ui/hud-regions.css';

const tileM = 1000;
const palette = [
  '#a4b779',
  '#487949',
  '#518999',
  '#497f96',
  '#d5bd94',
  '#717477',
  '#918c82',
  '#d6c5ab',
  '#846f55',
];
type Point = [number, number];
type Index = { tiles: string[]; route: Point[] };
type Tile = { mesh: Mesh; ground: Uint16Array; bed: Uint16Array };
const keyAt = (x: number, z: number) => Math.floor(x / tileM) + '_' + Math.floor(z / tileM);

// The clipped ground triangles also define the navigable area, including holes.
export function groundAt(data: Uint16Array, x: number, z: number) {
  const u = (x - Math.floor(x / tileM) * tileM) * 50,
    v = (z - Math.floor(z / tileM) * tileM) * 50;
  for (let i = 0; i < data.length; i += 9) {
    const ax = data[i]!,
      az = data[i + 2]!,
      bx = data[i + 3]! - ax,
      bz = data[i + 5]! - az,
      cx = data[i + 6]! - ax,
      cz = data[i + 8]! - az;
    const d = bx * cz - bz * cx;
    if (!d) continue;
    const b = ((u - ax) * cz - (v - az) * cx) / d,
      c = (bx * (v - az) - bz * (u - ax)) / d;
    if (b >= 0 && c >= 0 && b + c <= 1)
      return ((1 - b - c) * data[i + 1]! + b * data[i + 4]! + c * data[i + 7]!) / 100;
  }
}

function decode(buffer: ArrayBuffer, key: string, scene: Scene, material: StandardMaterial): Tile {
  const view = new DataView(buffer),
    positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  let offset = 0,
    ground = new Uint16Array(0),
    bed = new Uint16Array(0);
  for (const [layer, hex] of palette.entries()) {
    const count = view.getUint32(offset, true);
    offset += 4;
    const data = new Uint16Array(buffer, offset, count * 3);
    offset += count * 6;
    if (layer === 0) ground = data;
    if (layer === 8) {
      bed = data;
      continue;
    } // bed is for depth queries, below the opaque water
    const color = Color3.FromHexString(hex);
    for (let i = 0; i < data.length; i += 9) {
      const a = Vector3.FromArray(data, i),
        b = Vector3.FromArray(data, i + 3),
        c = Vector3.FromArray(data, i + 6);
      const normal = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
      const light = 0.58 + 0.42 * Math.abs(normal.y + 0.5 * normal.x + 0.25 * normal.z);
      for (const p of [a, b, c]) {
        positions.push(p.x / 50, p.y / 100, p.z / 50);
        colors.push(color.r * light, color.g * light, color.b * light, 1);
        indices.push(indices.length);
      }
    }
  }
  const mesh = new Mesh(key, scene),
    vertices = new VertexData();
  vertices.positions = positions;
  vertices.colors = colors;
  vertices.indices = indices;
  vertices.applyToMesh(mesh);
  mesh.material = material;

  return { mesh, ground, bed };
}

export interface SurveyConfig {
  base: string;
  param: string;
  routeLabel: string;
  startLabel: string;
  endLabel: string;
}

export const POLTAVA_SURVEY: SurveyConfig = {
  base: '/poltava',
  param: 'poltava',
  routeLabel: 'Н-12',
  startLabel: 'Охтирка',
  endLabel: 'Полтава',
};

export const SUMY_SURVEY: SurveyConfig = {
  base: '/sumy',
  param: 'sumy',
  routeLabel: 'Н-12',
  startLabel: 'Охтирка',
  endLabel: 'Суми',
};

export async function survey(canvas: HTMLCanvasElement, config: SurveyConfig = POLTAVA_SURVEY) {
  const hud = document.createElement('div');
  hud.style.cssText =
    'background:#162c35dc;color:white;padding:8px 12px;border-radius:8px;font:14px system-ui;pointer-events:auto;max-width:42em';
  mountHud(hud, 'top-left');
  hud.textContent = 'Завантаження маршруту…';
  const response = await fetch(`${config.base}/index.json`);
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
    hud.textContent = `Бракує пакета ${config.base}/index.json`;
    return;
  }
  const { tiles, route }: Index = await response.json();
  const available = new Set(tiles),
    loaded = new Map<string, Tile>(),
    pending = new Map<string, AbortController>();
  const engine = new Engine(canvas, true),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.73, 0.84, 0.9, 1);
  const camera = new FreeCamera('survey', Vector3.Zero(), scene);
  camera.minZ = 0.5;
  camera.maxZ = 1050;
  const material = new StandardMaterial('terrain', scene);
  material.backFaceCulling = false;
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  const status = document.createElement('div');
  hud.innerHTML = `${config.routeLabel} · W/S уздовж траси · A/D поворот · стрілки вільний рух · Q/E висота<br><a style="color:white" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors (ODbL)</a> · <details><summary>Джерела</summary>Microsoft GlobalMLBuildingFootprints · <a style="color:white" href="${config.base}/CDLA.txt">CDLA Permissive 2.0</a><br>produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</details>`;
  hud.prepend(status);
  let last = '';
  function stream(x: number, z: number) {
    const key = keyAt(x, z);
    if (last === key) return;
    last = key;
    const wanted = new Set<string>();
    for (const i of [0, -1, 1])
      for (const j of [0, -1, 1]) {
        const name = keyAt(x + i * tileM, z + j * tileM);
        if (!available.has(name)) continue;
        wanted.add(name);
        if (loaded.has(name) || pending.has(name)) continue;
        const abort = new AbortController();
        pending.set(name, abort);
        void fetch(`${config.base}/${name}.bin`, { signal: abort.signal })
          .then(r => {
            if (!r.ok) throw Error(name);
            return r.arrayBuffer();
          })
          .then(data => {
            if (!abort.signal.aborted) loaded.set(name, decode(data, name, scene, material));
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
  const distances = [0];
  for (let i = 1; i < route.length; i++)
    distances.push(
      distances[i - 1]! +
        Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]),
    );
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
  const km = Number(new URLSearchParams(location.search).get(config.param));
  let m = Number.isFinite(km) && km > 0 ? clamp(km * 1000) : length;
  let [x, z] = point(m),
    yaw = 0,
    height = 110;
  const bearing = (d: number) => {
    const a = point(clamp(d - 5)),
      b = point(clamp(d + 5));
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };
  yaw = bearing(m);
  const terrain = (u: number, v: number) => {
    const tile = loaded.get(keyAt(u, v));
    return tile && groundAt(tile.ground, u, v);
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
    // Keep the GPU view-projection matrix near zero. At world Z ≈ 80 km the
    // perspective divide can otherwise hide road triangles only 16 cm above ground.
    for (const [name, tile] of loaded) {
      const [i, j] = name.split('_').map(Number);
      tile.mesh.position.set(i! * tileM - x, -y, j! * tileM - z);
    }
    camera.minZ = Math.max(0.5, height / 8);
    camera.position.set(0, height, 0);
    camera.setTarget(new Vector3(Math.sin(yaw) * height, 0, Math.cos(yaw) * height));
    const bed = groundAt(loaded.get(keyAt(x, z))!.bed, x, z);
    status.textContent =
      `${config.startLabel} → ${config.endLabel} · ` +
      (m / 1000).toFixed(1) +
      ' км · ' +
      y.toFixed(1) +
      ' м над морем' +
      (bed === undefined
        ? ''
        : ' · модель глибини ' + Math.max(0, y + 0.08 - bed).toFixed(1) + ' м');
    scene.render();
  });
}
