// A building as a place to walk into: the interior is built at the first entry (its code is
// loaded only then), and while the player is inside, the walker, the camera and the picture are
// the building's own.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { PlayerInput, PlayerState } from '../../game/state';
import type { Quality } from '../../render/quality-levels';
import type { SitePose, WalkSite } from '../walk-site';
import { createSiteOverlay } from './overlay';
import { lookInside, type CameraClip, type InsideView } from './view';

const RETRY_MS = 15_000;

export interface Interior {
  meshes: AbstractMesh[];
  dispose(): void;
}

export interface IndoorWalker {
  get(): PlayerState;
  step(input: PlayerInput, dt: number): PlayerState;
}

export interface IndoorSiteOptions {
  scene: Scene;
  groundAt(x: number, z: number): number;
  isActive(): boolean;
  quality(): Quality;
  /** Stops the town being drawn while the interior is what the player sees. */
  setTownPaused(paused: boolean): void;
  /** Takes over the third-person camera, or gives it back with null. */
  setCameraClip(clip: CameraClip | null): void;
}

export interface IndoorSpec<Door, Walker extends IndoorWalker> {
  id: string;
  centre: { x: number; z: number };
  entering: string;
  background: readonly [number, number, number];
  within: { prefetchM: number; unloadM: number };
  clip: CameraClip;
  load(): Promise<(scene: Scene, floorY: number, small: boolean) => Promise<Interior>>;
  /** Only the download of the code, ahead of the first entry. */
  prefetch(): void;
  doorFromStreet(x: number, z: number, yaw: number): Door | null;
  /** A walker standing inside the door; `groundY` is the street height at the centre. */
  enter(door: Door, groundY: number): Walker;
  /** The door the walker has stepped out through. */
  doorOut(state: PlayerState): Door | null;
  streetOf(door: Door): SitePose;
  firstDoor: Door;
  /** The HUD line, at the eye outside or at the walker inside. */
  hint(x: number, z: number, inside: PlayerState | null): string | null;
  /** What the site adds to the street while near. */
  outdoor?: { withinM: number; create(scene: Scene, groundY: number): { dispose(): void } };
}

export interface IndoorSite<Walker> extends WalkSite {
  readonly loaded: boolean;
  /** The walker while the player is inside; for the debug API. */
  readonly walker: Walker | null;
  /** Builds the interior ahead of the first entry. */
  load(): void;
  /** Puts the player inside without the walk to a door; null until the interior is loaded. */
  admit(): Walker | null;
}

export function createIndoorSite<Door, Walker extends IndoorWalker>(
  options: IndoorSiteOptions,
  spec: IndoorSpec<Door, Walker>,
): IndoorSite<Walker> {
  const { scene } = options;
  const overlay = createSiteOverlay(spec.id);
  let walker: Walker | null = null;
  let interior: Interior | null = null;
  let outdoor: { dispose(): void } | null = null;
  let view: InsideView | null = null;
  let loading = false;
  let failedAt = -RETRY_MS;
  let disposed = false;
  let exitDoor = spec.firstDoor;

  const ground = (): number => options.groundAt(spec.centre.x, spec.centre.z);

  const load = (): void => {
    if (loading || interior || disposed || performance.now() - failedAt < RETRY_MS) return;
    loading = true;
    void spec
      .load()
      .then(build => build(scene, ground(), options.quality() === 'low'))
      .then(built => {
        if (disposed) return built.dispose();
        for (const mesh of built.meshes) mesh.setEnabled(false);
        interior = built;
      })
      .catch(error => {
        failedAt = performance.now();
        overlay.veil(null);
        console.warn(`${spec.id}: ${String(error)}`);
      })
      .finally(() => {
        loading = false;
      });
  };

  const goOut = (): SitePose => {
    view?.restore();
    view = null;
    walker = null;
    options.setCameraClip(null);
    options.setTownPaused(false);
    overlay.veil(null);
    return spec.streetOf(exitDoor);
  };

  const admit = (door: Door): Walker | null => {
    if (!interior) return null;
    exitDoor = door;
    walker = spec.enter(door, ground());
    view = lookInside(scene, interior.meshes, spec.background);
    options.setCameraClip(spec.clip);
    options.setTownPaused(true);
    overlay.veil(spec.entering);
    // A frame of the interior first, then the veil lifts.
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.veil(null)));
    return walker;
  };

  return {
    calm: true,
    load,
    admit: () => walker ?? admit(spec.firstDoor),
    get loaded() {
      return interior !== null;
    },
    get walker() {
      return walker;
    },
    get: () => walker?.get() ?? null,
    tryEnter(state, input) {
      const door = spec.doorFromStreet(state.x, state.z, state.yaw);
      if (!door) {
        overlay.veil(null);
        return false;
      }
      // The player has to walk into the door, not merely stand at it.
      const pushing = (input?.forward ?? 0) > 0.3;
      if (!interior) {
        if (pushing && performance.now() - failedAt >= RETRY_MS) {
          overlay.veil(spec.entering);
          load();
        }
        return false;
      }
      if (!pushing && !overlay.veiled()) return false;
      return admit(door) !== null;
    },
    step(input, dt) {
      if (!walker) throw new Error(`${spec.id} is not loaded`);
      return walker.step(input, dt);
    },
    exit(state: PlayerState) {
      const door = spec.doorOut(state);
      if (!door) return null;
      exitDoor = door;
      return goOut();
    },
    leave: goOut,
    streetPose: () => spec.streetOf(exitDoor),
    update(eyeX, eyeZ) {
      const distance = Math.hypot(eyeX - spec.centre.x, eyeZ - spec.centre.z);
      const inside = options.isActive();
      if (spec.outdoor && distance < spec.outdoor.withinM && !outdoor)
        outdoor = spec.outdoor.create(scene, ground());
      if (distance < spec.within.prefetchM) spec.prefetch();
      if (distance > spec.within.unloadM && !inside) {
        outdoor?.dispose();
        outdoor = null;
        interior?.dispose();
        interior = null;
      }
      overlay.hint(spec.hint(eyeX, eyeZ, inside && walker ? walker.get() : null));
    },
    dispose() {
      disposed = true;
      if (view) goOut();
      outdoor?.dispose();
      interior?.dispose();
      overlay.dispose();
    },
  };
}
