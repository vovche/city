import type { Replays } from '../app/replays';
import type { BungeePlay } from '../app/bungee-play';
import type { CastleGate } from '../app/castle-gate';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import type { Arena } from '../app/arena';
import type { TimeChoice } from '../app/day-clock';
import type { CameraPose } from '../camera/pose';
import type { AudioDebug } from '../audio/engine';
import type { Quality } from '../render/quality-levels';
import type { PlayerInput, PlayerState } from '../game/state';
import type { DriveMotion } from '../drive/drive';
import type { CrossingDebug } from '../drive/crossing-dynamics';
import type { DestructionState } from '../destruction/destruction';
import type { HeroState } from '../render/hero-lod';
import type { ShaderErrorEntry } from '../render/shader-guard';
import type { ZpLook } from '../app/zp-look';
import type { LawState } from '../app/law';
import type { Offence } from '../police/offences';
import type { BuildApi } from '../build/editor-types';
import type { LayerId, MeshLayerId } from '../render/layer-families';

export interface BellStats {
  fps: number;
  /** Draw calls from the most recently rendered scene frame. */
  drawCalls: number;
  meshes: number;
  /** Sum of indices for enabled, visible meshes; this does not apply camera-frustum culling. */
  triangles: number;
  textures: number;
  /** City tiles in memory while radius streaming is active. */
  tiles?: { loaded: number; near: number; far: number; deferred: number };
}

/** Stable agent/test API (docs/architecture.md); only ever extended by adding fields. */
export interface BellDebug {
  ready: Promise<void>;
  /** Resolves when the whole visual world is in: `ready` is the first chunk, this is the last one (or its failure). */
  worldComplete: Promise<void>;
  version: {
    game: string;
    map: string | null;
    cars: string | null;
    people: string | null;
    worldHash: string | null;
  };
  stats(): BellStats;
  world: {
    /**
     * Static GLB layers as loaded, i.e. after outdoor
     * batching; `mixed` is a merged batch whose sources spanned several layers.
     */
    layers(): Record<string, { meshes: number; triangles: number; hidden: boolean }>;
    /** Measurement only: disables every mesh of these layers; `[]` restores all. */
    hideLayers(layers: string[]): void;
    /**
     * Deterministic occlusion probe: casts a world-space ray against the static world meshes
     * and returns the first hit, or null when the ray passes through without hitting anything.
     * Hidden meshes (outdoor culling) are ignored, so this reports what is actually
     * drawn, never what a pixel sample would show.
     */
    pickRay(
      origin: [number, number, number],
      direction: [number, number, number],
      maxDistance: number,
    ): { mesh: string; x: number; y: number; z: number; distance: number } | null;
  };
  camera: {
    get(): CameraPose;
    set(pose: CameraPose): void;
    inspect(): {
      position: [number, number, number];
      direction: [number, number, number];
      fovRadians: number;
      fovMode: number;
      near: number;
      aspect: number;
    };
  };
  quality: { get(): Quality; set(q: Quality): void };
  /** The time of day; `share` 1: the change to `time` is over. */
  time: { set(choice: TimeChoice): void; state(): { time: string; share: number } };
  /** The recorded moments. */
  replays(): Replays | null;
  /** Police and the wanted level. */
  law(): LawState | null;
  /** Counts an offence of the player, as if somebody saw it. */
  offend(kind: Offence): void;
  /** Detains the player at once. */
  arrest(): boolean;
  /** The stage of the ambulance call, or null. */
  rescue(): string | null;
  /** Bouts on the ring of the roundabout. */
  arena(): Pick<Arena, 'start' | 'state' | 'toggle' | 'advance'> | null;
  /** Where the order on hand leads, or null. */
  order(): { x: number; z: number; label: string } | null;
  renderOnce(): Promise<void>;
  /**
   * Renders `frames` frames back to back and returns each frame's CPU+GPU time in ms. Every
   * frame is forced to finish (1-pixel readback), so the numbers compare scene variants; they
   * are not what a player sees as FPS.
   */
  measureFrames(frames: number): Promise<number[]>;
  errors: string[];
  /** Shader compile errors caught by the guard; materials fall back instead of vanishing. */
  shaderErrors(): readonly ShaderErrorEntry[];
  /** Fast draw path (render/fast-draws.ts): switch it off to compare pictures and timings. */
  staticTiles: { enabled: boolean };
  fastDraws: { enabled: boolean; normal: number; followers: number };
  /** State of the ZP look (`?zp=0` turns it off). */
  zp(): ReturnType<ZpLook['state']>;
  /** The live scene, for material tuning in headless runs. */
  zpScene: Scene;
  /** Visibility layers ; `get` works before the world is in. */
  layers?: {
    get(): Record<LayerId, boolean>;
    set(id: LayerId, on: boolean): void;
    /** Materials no rule knows, drawn as `buildings`. */
    unclassified(): string[];
    stats(): Record<MeshLayerId, { meshes: number; triangles: number }> | null;
    /** Effects compiled so far: a layer toggle must not change it. */
    compiledEffects(): number;
  };
  player: {
    get(): PlayerState;
    /** Without `yaw` (or with a non-finite one) the current heading is kept. */
    teleport(x: number, y: number, z: number, yaw?: number): void;
    /** The move the own body plays; null = just walks or stands. */
    acting(): string | null;
    /** A scene moves the player, such as getting into a car. */
    staged(): boolean;
  };
  input: { push(input: Partial<PlayerInput>, ticks: number): Promise<void> };
  /** City builder (`/build`) state for tests and agents; absent in the other modes and until loaded. */
  build?: BuildApi;
  /** sound state and the last 50 sounds played, without any need for an audio device */
  audio: AudioDebug;
  /** Okhtyrka level crossings and the city train; absent elsewhere and until loaded. */
  crossings?: CrossingDebug;
  castleGate?: CastleGate['debug'];
  bungee?: BungeePlay['debug'];
  /** Lazy hero switch state (panel-9 full vs tile LOD); empty when the package has no heroes. */
  heroes?(): HeroState[];
  /** Okhtyrka free-drive car; present once the car exists. */
  drive?: {
    pose(): { x: number; y: number; z: number; yaw: number; speed: number };
    place(x: number, z: number, yaw: number, from?: number): void;
    /** One simulation step without the render loop (deterministic probes). */
    update(dt: number, throttle: number, steer: number, boost: boolean, handbrake?: boolean): void;
    /** Tyres: travel speed, angle between nose and travel, drift share, front wheels. */
    motion(): DriveMotion;
  };
  /** What a wheel would stand on; null where no tile is loaded. */
  surfaceAt(x: number, z: number): string | null;
  /** The rowing boats drawn now, and the water over the river bed there, m. */
  boats(): readonly {
    x: number;
    z: number;
    yaw: number;
    spotX: number;
    spotZ: number;
    river: string;
  }[];
  waterDepthAt(x: number, z: number): number;
  /** Parked sightseeing helicopter, for tests and agents. */
  helicopter?: {
    pose(): {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      altitude: number;
      grounded: boolean;
    };
    active(): boolean;
    landed(): boolean;
    place(x: number, z: number, yaw: number, altitude?: number): void;
  };
  /** Vysoke school detailed site, once the city session is prepared. */
  school?: {
    loaded(): boolean;
    active(): boolean;
    spawn(): { x: number; z: number; yaw: number } | null;
    walker(): { x: number; y: number; z: number; yaw: number } | null;
  };
  /** The walkable police station. */
  station?: {
    loaded(): boolean;
    active(): boolean;
    place(u: number, v: number, yaw: number): void;
  };
  /** The walkable cinema. */
  cinema?: {
    loaded(): boolean;
    active(): boolean;
    place(u: number, v: number, yaw: number): void;
  };
  /** The walkable planetarium. */
  planetarium?: {
    loaded(): boolean;
    active(): boolean;
    place(u: number, v: number, yaw: number): void;
  };
  /** The walkable lyceum interior. */
  lyceum?: {
    loaded(): boolean;
    active(): boolean;
    place(u: number, v: number, y: number, yaw: number, pitch: number): void;
  };
  /** The walkable cathedral interior. */
  cathedral?: {
    loaded(): boolean;
    active(): boolean;
    place(u: number, v: number, yaw: number, pitch: number): void;
  };
  /** What the driven car has broken; present once the car exists. */
  destruction?: DestructionState;
  /** Okhtyrka on-foot/vehicle session state . */
  city?: () => {
    mode: 'driving' | 'onfoot' | 'other';
    /** Active knockdown (`car`) or train knockout of the local player. */
    impact: 'car' | 'train' | 'beaten' | 'drowned' | null;
    candidate: {
      source: string;
      dist: number;
      x: number;
      z: number;
      kind: string;
      index?: number;
      id?: number;
    } | null;
    /** `roof` of a convertible: 0…1 open, absent while closed. */
    driven: { kind: string; paint: number; source: string; model?: string; roof?: number } | null;
    parked: { id: number; kind: string; paint: number; x: number; z: number; yaw: number }[];
    hiddenParked: number;
    hiddenParkedTriangles: number;
    waterTriangles: number;
    trafficCars: number | null;
    /** Live traffic cars near the walker/car focus (pose + look), for scripted runs. */
    traffic: {
      index: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      kind: string;
      paint: number;
      model?: string;
      active: boolean;
      speed?: number;
    }[];
    /** Licensed parked-car layer: total placements and those inside the cull radius. */
    parkedCars?: { total: number; visible: number } | null;
    walker: { x: number; y: number; z: number; yaw: number; grounded: boolean } | null;
    /** Water surface height at (x, z), or null when dry. */
    waterSurfaceAt(x: number, z: number): number | null;
    /** DEM height at (x, z). */
    heightAt(x: number, z: number): number;
    /** Sidewalk pedestrians around the viewer; null outside the city or before setup. */
    pedestrians: {
      count: number;
      visible: number;
      near: number;
      density: number;
      target: number;
      forced: number | null;
      slots: {
        id: number;
        variantId: number;
        look: 'a' | 'b';
        lod: string;
        x: number;
        y: number;
        z: number;
        /** Knocked down by a vehicle right now. */
        down: boolean;
        yaw: number;
      }[];
      /** Test/perf seam: force N pedestrians in front of the camera, null restores density. */
      force(count: number | null): void;
    } | null;
  };
}

declare global {
  interface Window {
    __bell?: BellDebug;
  }
}

/** Heading for a debug teleport: the requested yaw when finite, else the current one, else 0. */
export function teleportYaw(requested: number | undefined, current: number | undefined): number {
  if (typeof requested === 'number' && Number.isFinite(requested)) return requested;
  return typeof current === 'number' && Number.isFinite(current) ? current : 0;
}

export function collectStats(engine: Engine, scene: Scene, tiles?: BellStats['tiles']): BellStats {
  let triangles = 0;
  for (const mesh of scene.meshes) {
    if (mesh.isEnabled() && mesh.isVisible) triangles += mesh.getTotalIndices() / 3;
  }
  const drawCalls = (engine as unknown as { _drawCalls?: { current: number } })._drawCalls;
  return {
    fps: engine.getFps(),
    drawCalls: drawCalls?.current ?? 0,
    meshes: scene.meshes.length,
    triangles: Math.round(triangles),
    textures: scene.textures.length,
    ...(tiles ? { tiles } : {}),
  };
}

/** Collects window errors and Babylon warnings into one list for `__bell.errors`. */
export function captureErrors(sink: string[]): void {
  window.addEventListener('error', e => sink.push(`error: ${e.message}`));
  window.addEventListener('unhandledrejection', e => sink.push(`unhandled: ${String(e.reason)}`));
}
