// The rotating drive map uses the city raster in Okhtyrka and the survey atlas on the corridor.
import {
  corridorPlaces,
  corridorSettlement,
  inOkhtyrkaMap,
  paintCorridorRoads,
} from '../app/corridor-navigation';
import type { DriveSurface } from './drive';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { createMinimapImage } from './minimap-image';
import { MAP_IMAGE_URL } from '../ui/map-image';
import { drawWaypoint, minimapOffset, type Waypoint } from '../ui/waypoint';
import { paintPursuit, type Pursuit } from '../ui/pursuit-map';
import { drawFoodPin, GARAGE_ICON } from '../ui/food-pin';
import { GARAGES } from './garages';
import MACHINES from './vending-spots.json';

export interface DriveHud {
  update(x: number, z: number, yaw: number): void;
  setActive(active: boolean): void;
  dispose(): void;
}

export interface DriveHudOptions {
  /** Clicking the round minimap opens the interactive city & region map. */
  onOpenMap?: () => void;
  waypoint?(): Waypoint | null;
  pursuit?(): Pursuit | null;
}

/** Visible ground width of the round minimap, metres. */
const SPAN_M = 900;
const PURSUIT_SPAN_M = 251;
/** Canvas backing store is 2× the CSS size (200 px) for crisp text/lines on retina screens. */
const CANVAS = 400;
const HALF = CANVAS / 2;
const DRAW_INTERVAL_MS = 80;
const FOOD_PIN_PX = 14;
const WAYPOINT_RADIUS_PX = 17;
const WAYPOINT_LIMIT_PX = HALF - WAYPOINT_RADIUS_PX - 6;

export function createDriveHud(surface: DriveSurface, options?: DriveHudOptions): DriveHud {
  const root = document.createElement('div');
  root.id = 'bell-drive-map';
  root.className = 'bell-drive-map';
  root.style.display = 'none';
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS;
  canvas.height = CANVAS;
  if (options?.onOpenMap) {
    canvas.className = 'bell-drive-map__clickable';
    canvas.title = 'Відкрити карту (M)';
    canvas.setAttribute('role', 'button');
    canvas.setAttribute('aria-label', 'Відкрити карту міста');
    canvas.tabIndex = 0;
    canvas.addEventListener('click', () => options.onOpenMap?.());
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) options.onOpenMap?.();
    });
  }
  root.append(canvas);
  mountHud(root, 'right');

  // Prefer a CPU-backed canvas for this 400 px crop. Uploading the whole map can stall WebGL.
  const context = canvas.getContext('2d', { willReadFrequently: true });
  // The map file keeps its name across builds; the query makes a stale local cache impossible.
  const minimap = createMinimapImage(MAP_IMAGE_URL, () => {
    dirty = true;
  });

  const { terrain } = surface;
  const map = surface.map;
  const worldSize = map?.size ?? terrain.n * terrain.cell;
  const mapX0 = map?.x0 ?? terrain.x0;
  const mapZ0 = map?.z0 ?? terrain.z0;
  let wasPursued = false;

  let x = 0;
  let z = 0;
  let yaw = 0;
  let dirty = true;
  let active = false;
  let lastDraw = 0;
  let targetX: number | undefined;
  let targetZ: number | undefined;

  const draw = (target: Waypoint | null, pursuit: Pursuit | null): void => {
    const span = pursuit ? PURSUIT_SPAN_M : SPAN_M;
    const zoom = CANVAS / span;
    if (!context) return;
    context.clearRect(0, 0, CANVAS, CANVAS);
    context.save();
    context.beginPath();
    context.arc(HALF, HALF, HALF - 2, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = '#1d271a';
    context.fillRect(0, 0, CANVAS, CANVAS);

    const image = minimap.picture();
    if (image && inOkhtyrkaMap(x, z)) {
      const srcW = image.width;
      const srcH = image.height;
      const px = ((x - mapX0) / worldSize) * srcW;
      const pz = ((z - mapZ0) / worldSize) * srcH;
      const imageScale = zoom / (srcW / worldSize);
      context.translate(HALF, HALF);
      // yaw 0 faces −z; rotating by yaw puts the car's heading up on the map.
      context.rotate(yaw);
      context.imageSmoothingEnabled = true;
      context.drawImage(
        image,
        -px * imageScale,
        -pz * imageScale,
        srcW * imageScale,
        srcH * imageScale,
      );
      context.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Food machines, upright however the map is turned.
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    if (!inOkhtyrkaMap(x, z)) {
      const project = (px: number, pz: number) => {
        const dx = (px - x) * zoom,
          dz = (pz - z) * zoom;
        return { sx: HALF + dx * cos - dz * sin, sy: HALF + dx * sin + dz * cos };
      };
      const reach = span * 0.72;
      paintCorridorRoads(
        context,
        project,
        { minX: x - reach, maxX: x + reach, minZ: z - reach, maxZ: z + reach },
        true,
      );
      context.font = '600 18px system-ui';
      context.fillStyle = '#f4f1df';
      const current = corridorSettlement(x, z);
      let currentVisible = false;
      for (const place of corridorPlaces) {
        if (Math.hypot(x - place.x, z - place.z) > reach) continue;
        const { sx, sy } = project(place.x, place.z);
        const labelWidth = context.measureText(place.name).width;
        if (
          Math.hypot(sx + 8 - HALF, sy - 8 - HALF) > HALF - 18 ||
          Math.hypot(sx + 8 + labelWidth - HALF, sy - 8 - HALF) > HALF - 18
        )
          continue;
        if (current === place.name) currentVisible = true;
        context.beginPath();
        context.arc(sx, sy, 3, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#28322a';
        context.lineWidth = 4;
        context.strokeText(place.name, sx + 8, sy - 8);
        context.fillText(place.name, sx + 8, sy - 8);
      }
      if (current && !currentVisible) {
        const left = HALF - context.measureText(current).width / 2;
        context.strokeStyle = '#28322a';
        context.lineWidth = 4;
        context.strokeText(current, left, 75);
        context.fillText(current, left, 75);
      }
    }
    if (pursuit) paintPursuit(context, { x, z, yaw }, zoom, HALF, pursuit);
    else {
      const pin = (spot: { x: number; z: number }, icon?: string): void => {
        const dx = (spot.x - x) * zoom;
        const dz = (spot.z - z) * zoom;
        if (Math.abs(dx) > HALF || Math.abs(dz) > HALF) return;
        const px = HALF + dx * cos - dz * sin;
        drawFoodPin(context, px, HALF + dx * sin + dz * cos, FOOD_PIN_PX, icon);
      };
      for (const machine of MACHINES) pin(machine);
      for (const garage of GARAGES) pin(garage, GARAGE_ICON);
    }

    if (target) {
      const offset = minimapOffset(target, { x, z, yaw }, zoom, WAYPOINT_LIMIT_PX);
      drawWaypoint(context, HALF + offset.x, HALF + offset.y, WAYPOINT_RADIUS_PX);
    }

    // A dark ring keeps the arrow visible even over a pale road or a food pin.
    context.beginPath();
    context.arc(HALF, HALF, 20, 0, Math.PI * 2);
    context.fillStyle = '#0a1a2c';
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = '#fff';
    context.stroke();
    context.beginPath();
    context.moveTo(HALF, HALF - 13);
    context.lineTo(HALF + 9, HALF + 10);
    context.lineTo(HALF, HALF + 5);
    context.lineTo(HALF - 9, HALF + 10);
    context.closePath();
    context.fillStyle = '#69edff';
    context.fill();

    context.restore();

    context.beginPath();
    context.arc(HALF, HALF, HALF - 2, 0, Math.PI * 2);
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    context.stroke();
  };

  return {
    update(nextX, nextZ, nextYaw) {
      if (!minimap.visible(active)) return;
      const now = performance.now();
      if (!dirty && now - lastDraw < DRAW_INTERVAL_MS) return;
      const pursuit = options?.pursuit?.() ?? null;
      const target = options?.waypoint?.() ?? null;
      if (
        !dirty &&
        !pursuit &&
        !wasPursued &&
        x === nextX &&
        z === nextZ &&
        yaw === nextYaw &&
        target?.x === targetX &&
        target?.z === targetZ
      )
        return;
      x = nextX;
      z = nextZ;
      yaw = nextYaw;
      targetX = target?.x;
      targetZ = target?.z;
      dirty = false;
      lastDraw = now;
      wasPursued = !!pursuit;
      draw(target, pursuit);
    },
    setActive(next) {
      active = next;
      root.style.display = next ? 'flex' : 'none';
      if (next) dirty = true;
      // The download starts here, not with the first frame of driving.
      minimap.visible(next);
    },
    dispose() {
      minimap.dispose();
      unmountHud(root);
    },
  };
}
