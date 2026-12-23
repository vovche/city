// Screenshot locator: prints the active camera pose in `?freecam=` format and the object under a
// probe point (screen centre by default) at the bottom of the diagnostics panel, with a «+»
// marker on screen. Picks at most 4 Hz and reuses one Ray; zero work while the switch is off.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Ray } from '@babylonjs/core/Culling/ray';
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Node } from '@babylonjs/core/node';
import type { Scene } from '@babylonjs/core/scene';
import { yawPitchFromForward, type CameraPose } from '../camera/pose';

export const LOCATE_INTERVAL_MS = 250;
const PICK_RANGE_M = 5000;
const CAM_POSITION_DECIMALS = 1;
const CAM_ANGLE_DECIMALS = 2;
const TARGET_DISTANCE_DECIMALS = 1;
const MAX_TARGET_ID_CHARS = 80;
const META_ID_KEYS = [
  'buildingId',
  'building',
  'tileId',
  'tile',
  'roomId',
  'room',
  'zoneId',
  'zone',
  'id',
] as const;

export interface LocateOptions {
  scene: Scene;
  canvas: HTMLCanvasElement;
  /** Diagnostics panel root; the two text lines are appended at its bottom. */
  panel: HTMLElement;
  /** Excludes the player's own avatar/car by its root node. */
  isExcludedRoot?: (root: Node) => boolean;
}

export interface LocateOverlay {
  setEnabled(enabled: boolean): void;
  refresh(): void;
  dispose(): void;
}

export interface PickTarget {
  mesh: string;
  material: string;
  distance: number;
  id?: string;
}

function fixed(value: number, decimals: number): string {
  const text = value.toFixed(decimals);
  return /^-0(?:\.0+)?$/.test(text) ? text.slice(1) : text;
}

/** `?freecam=` value: metres with 1 decimal, radians with 2 decimals. */
export function formatCamNumbers(pose: CameraPose): string {
  return [
    fixed(pose.x, CAM_POSITION_DECIMALS),
    fixed(pose.y, CAM_POSITION_DECIMALS),
    fixed(pose.z, CAM_POSITION_DECIMALS),
    fixed(pose.yaw, CAM_ANGLE_DECIMALS),
    fixed(pose.pitch, CAM_ANGLE_DECIMALS),
  ].join(',');
}

/** Line 1: `cam x,y,z,yaw,pitch` in the exact `?freecam=` number format. */
export function formatCamPose(pose: CameraPose): string {
  return `cam ${formatCamNumbers(pose)}`;
}

/** Active camera pose in the pose contract (metres/radians, yaw=0 looks toward −z). */
export function poseFromCamera(camera: Camera, scene: Scene, directionResult: Vector3): CameraPose {
  const localForward = Vector3.Forward(scene.useRightHandedSystem);
  camera.getDirectionToRef(localForward, directionResult);
  const { yaw, pitch } = yawPitchFromForward([
    directionResult.x,
    directionResult.y,
    directionResult.z,
  ]);
  const position = camera.globalPosition;
  return { x: position.x, y: position.y, z: position.z, yaw, pitch };
}

/** Metadata/name derived id useful in a complaint (building/tile/room/zone/layer). */
export function meshIdOf(mesh: AbstractMesh): string | null {
  const meta = mesh.metadata as Record<string, unknown> | null | undefined;
  if (meta && typeof meta === 'object') {
    for (const key of META_ID_KEYS) {
      const value = meta[key];
      if (typeof value === 'string' && value) return value.slice(0, MAX_TARGET_ID_CHARS);
      if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    }
  }
  const name = mesh.name ?? '';
  const room = /^static\/room\/([^/]+)\//.exec(name);
  if (room) return `room ${room[1]}`;
  const zone = /^static\/zone\/([^/]+)\//.exec(name);
  if (zone) return `zone ${zone[1]}`;
  const batch = /^outdoor\/batch\/(?:tree_canopy\/)?([^/]+)\//.exec(name);
  if (batch) return `tile ${batch[1]}`;
  const layer = meta && typeof meta.layer === 'string' ? meta.layer : null;
  return layer ? `layer ${layer}` : null;
}

/** Line 2: `ціль: <mesh> · <material> · <distance> м` plus an id when the mesh carries one. */
export function formatTargetLine(target: PickTarget | null): string {
  if (!target) return 'ціль: —';
  const id = target.id ? ` · ${target.id}` : '';
  return `ціль: ${target.mesh} · ${target.material} · ${fixed(target.distance, TARGET_DISTANCE_DECIMALS)} м${id}`;
}

function materialNameOf(mesh: AbstractMesh): string {
  const material = mesh.material as Material | Material[] | null | undefined;
  const first = Array.isArray(material) ? material[0] : material;
  return first?.name ?? '—';
}

function rootOf(mesh: AbstractMesh): Node {
  let node: Node = mesh;
  while (node.parent) node = node.parent;
  return node;
}

export function createLocate(options: LocateOptions): LocateOverlay {
  const { scene, canvas, panel } = options;
  const box = document.createElement('div');
  box.className = 'bell-locate';
  box.hidden = true;
  const camLine = document.createElement('div');
  camLine.className = 'bell-locate__line bell-locate__cam';
  const targetLine = document.createElement('div');
  targetLine.className = 'bell-locate__line bell-locate__target';
  box.append(camLine, targetLine);
  panel.append(box);

  const marker = document.createElement('div');
  marker.className = 'bell-locate__marker';
  marker.textContent = '+';
  marker.hidden = true;
  document.body.append(marker);

  const ray = new Ray(Vector3.Zero(), Vector3.Zero(), PICK_RANGE_M);
  const direction = new Vector3();
  let enabled = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastUpdateAt = Number.NEGATIVE_INFINITY;
  let probeX: number | null = null;
  let probeY: number | null = null;

  const accepts = (mesh: AbstractMesh): boolean => {
    if (!mesh.isEnabled() || !mesh.isVisible || !mesh.isPickable) return false;
    if (mesh.getTotalVertices() === 0) return false;
    return !options.isExcludedRoot?.(rootOf(mesh));
  };

  const placeMarker = (rect: DOMRect): void => {
    const localX = probeX ?? rect.width / 2;
    const localY = probeY ?? rect.height / 2;
    const left = `${rect.left + localX}px`;
    const top = `${rect.top + localY}px`;
    if (marker.style.left !== left) marker.style.left = left;
    if (marker.style.top !== top) marker.style.top = top;
  };

  const update = (force = false): void => {
    if (!enabled) return;
    const now = performance.now();
    if (!force && now - lastUpdateAt < LOCATE_INTERVAL_MS) return;
    lastUpdateAt = now;
    const camera = scene.activeCamera;
    if (!camera) {
      if (camLine.textContent !== 'cam —') camLine.textContent = 'cam —';
      return;
    }
    const cameraText = formatCamPose(poseFromCamera(camera, scene, direction));
    if (camLine.textContent !== cameraText) camLine.textContent = cameraText;
    const rect = canvas.getBoundingClientRect();
    placeMarker(rect);
    if (document.hidden || document.body.classList.contains('bell--hud-hidden')) return;
    const localX = probeX ?? rect.width / 2;
    const localY = probeY ?? rect.height / 2;
    scene.createPickingRayToRef(localX, localY, null, ray, camera);
    const hit = scene.pickWithRay(ray, accepts);
    let target: PickTarget | null = null;
    const mesh = hit?.hit ? hit.pickedMesh : null;
    if (hit && mesh) {
      const id = meshIdOf(mesh);
      target = {
        mesh: mesh.name || 'без назви',
        material: materialNameOf(mesh),
        distance: hit.distance,
        ...(id ? { id } : {}),
      };
    }
    const targetText = formatTargetLine(target);
    if (targetLine.textContent !== targetText) targetLine.textContent = targetText;
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!enabled || event.target !== canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    probeX = Math.min(rect.width, Math.max(0, event.clientX - rect.left));
    probeY = Math.min(rect.height, Math.max(0, event.clientY - rect.top));
    placeMarker(rect);
    update();
  };
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });

  const stopTimer = (): void => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };

  return {
    setEnabled(next: boolean): void {
      if (enabled === next) return;
      enabled = next;
      box.hidden = !next;
      marker.hidden = !next;
      if (!next) {
        stopTimer();
        return;
      }
      update(true);
      timer = setInterval(() => update(), LOCATE_INTERVAL_MS);
    },
    refresh(): void {
      update(true);
    },
    dispose(): void {
      enabled = false;
      stopTimer();
      canvas.removeEventListener('pointerdown', onPointerDown);
      box.remove();
      marker.remove();
    },
  };
}
