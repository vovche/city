// `window.__bell`: the only supported way for tests, tools and agents to inspect and drive the game.
import { BUILD_LABEL, MODEL_VERSIONS } from '../ui/build-info';
import { type BellDebug, collectStats, teleportYaw } from '../debug/bell-debug';
import { createWorldDebug, inspectActiveCamera } from '../debug/world-debug';
import { TICK_DT, type PlayerState } from '../game/state';
import { fastDraws } from '../render/fast-draws';
import type { ShaderGuard } from '../render/shader-guard';
import { staticTiles } from '../render/static-tiles';
import { carRenderer } from '../traffic/car-renderer';
import { stepDrivenCar } from './driving';
import type { Frame } from './frame';
import type { Session } from './session';
import { leaveSite } from './sites';

const NOWHERE: PlayerState = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  vy: 0,
  grounded: false,
  buttons: 0,
  lastSeq: 0,
};

function cityState(s: Session): ReturnType<NonNullable<BellDebug['city']>> {
  const walker = s.site ? s.current : s.walker?.get();
  const { enterCandidate: candidate, drivenCar: driven, pedestrians } = s;
  const roof = driven && carRenderer(s.scene).bodyOf?.(driven.mesh)?.roof;
  const heli = s.heliCandidate;
  return {
    mode: s.heliActive ? 'driving' : s.driveActive ? 'driving' : s.onFoot() ? 'onfoot' : 'other',
    impact: s.impacts.kind(),
    candidate: heli
      ? { source: 'heli', dist: heli.dist, x: heli.x, z: heli.z, kind: 'heli' }
      : candidate && {
          source: candidate.source,
          dist: candidate.dist,
          x: candidate.x,
          z: candidate.z,
          kind: candidate.kind,
          ...(candidate.source === 'runtime' ? { id: candidate.id } : { index: candidate.index }),
        },
    driven: driven && {
      kind: driven.kind,
      paint: driven.paint,
      source: driven.source,
      ...(driven.model ? { model: driven.model } : {}),
      ...(roof ? { roof } : {}),
    },
    parked: (s.fleet?.list() ?? []).map(({ id, kind, paint, x, z, yaw }) => ({
      id,
      kind,
      paint,
      x,
      z,
      yaw,
    })),
    hiddenParked: s.parkedMask?.count() ?? 0,
    hiddenParkedTriangles: s.parkedMask?.collapsedTriangles() ?? 0,
    waterTriangles: s.water?.triangleCount() ?? 0,
    trafficCars: s.traffic?.count() ?? null,
    traffic: (s.traffic?.snapshot() ?? []).map(
      ({ index, x, y, z, yaw, kind, paint, model, active, speed }) => ({
        index,
        x,
        y,
        z,
        yaw,
        kind,
        paint,
        ...(model ? { model } : {}),
        active,
        speed,
      }),
    ),
    parkedCars: s.parkedCars && {
      total: s.parkedCars.count(),
      visible: s.parkedCars.visibleCount(),
    },
    walker: walker
      ? { x: walker.x, y: walker.y, z: walker.z, yaw: walker.yaw, grounded: walker.grounded }
      : null,
    waterSurfaceAt: (x, z) => s.water?.surfaceAt(x, z) ?? null,
    heightAt: (x, z) => s.collision?.heightAt(x, z) ?? 0,
    pedestrians: pedestrians && {
      ...pedestrians.snapshot(),
      force: count => pedestrians.force(count),
    },
  };
}

export interface DebugApiOptions {
  frame: Frame;
  ready: Promise<void>;
  worldComplete: Promise<void>;
  shaderGuard: ShaderGuard;
}

export function installDebugApi(s: Session, options: DebugApiOptions): BellDebug {
  const { scene, engine } = s;
  const { frame, shaderGuard } = options;
  const debug: BellDebug = {
    ready: options.ready,
    worldComplete: options.worldComplete,
    version: {
      game: BUILD_LABEL,
      ...MODEL_VERSIONS,
      get map() {
        return s.worldSource?.packageVersion ?? null;
      },
      get worldHash() {
        return s.worldSource?.hash ?? null;
      },
    },
    stats: () => collectStats(engine, scene, s.streamer?.stats()),
    heroes: () => s.heroes?.states() ?? s.heroStates?.() ?? [],
    world: createWorldDebug(scene, () => s.world),
    camera: {
      get: () => (s.walk ? s.playerCamera.get() : s.free.get()),
      inspect: () => inspectActiveCamera(engine, scene),
      set: pose => {
        if (s.law?.detained()) return;
        s.walk = false;
        // Nobody looks out of the own body now.
        s.playerCamera.setBodyVisible(true);
        scene.activeCamera = s.free.camera;
        s.free.set(pose);
      },
    },
    quality: {
      get: () => s.quality.get(),
      set: quality => {
        s.quality.set(quality);
        s.settings.update();
      },
    },
    renderOnce: () => frame.renderOnce(),
    time: {
      set: choice => void (s.timeChoice = choice),
      state: () => s.dayCycle?.state() ?? { time: s.params.time, share: 1 },
    },
    measureFrames: frames => frame.measureFrames(frames),
    errors: s.errors,
    layers: {
      ...s.layerControls,
      unclassified: () => s.layers?.unclassified() ?? [],
      stats: () => s.layers?.stats() ?? null,
      compiledEffects: () =>
        Object.keys((engine as unknown as { _compiledEffects?: object })._compiledEffects ?? {})
          .length,
    },
    city: () => cityState(s),
    replays: () => s.replays,
    law: () => s.law?.state() ?? null,
    offend: kind => s.law?.offence(kind),
    arrest: () => s.law?.arrest() ?? false,
    rescue: () => s.rescue?.stage() ?? null,
    arena: () => s.arena,
    order: () => s.orders?.target() ?? null,
    get castleGate() {
      return s.castleGate?.debug;
    },
    get bungee() {
      return s.bungee?.debug;
    },
    player: {
      acting: () => s.playerCamera.body.acting(),
      staged: () => s.stage !== null,
      get: () => (s.site ? s.current : s.walker?.get()) ?? { ...NOWHERE },
      teleport: (x, y, z, yawArg) => {
        if (!s.walker || s.law?.detained()) return;
        leaveSite(s);
        const yaw = teleportYaw(yawArg, s.current?.yaw);
        s.walk = true;
        scene.activeCamera = s.playerCamera.camera;
        s.walker.teleport(x, y, z, yaw);
        s.snapToWalker();
        s.input.setLook(yaw, s.pitch);
      },
    },
    input: {
      push: async (partial, ticks) => {
        if (!s.walker) throw new Error('Гра ще не готова');
        s.walk = true;
        scene.activeCamera = s.playerCamera.camera;
        for (let i = 0; i < ticks && s.onFoot(); i++) {
          s.previous = s.current ?? s.walker.get();
          s.current = s.walker.step(
            {
              forward: 0,
              strafe: 0,
              yaw: s.previous.yaw,
              buttons: 0,
              ...(s.impacts.kind() ? {} : partial),
              seq: ++s.sequence,
            },
            TICK_DT,
          );
        }
        await frame.renderOnce();
      },
    },
    surfaceAt: (x: number, z: number) => s.surfaceIndex.kindAt?.(x, z) ?? null,
    boats: () => s.boating?.list() ?? [],
    waterDepthAt: (x: number, z: number) => s.boating?.depthAt(x, z) ?? 0,
    get drive() {
      const car = s.drive;
      if (!car) return undefined;
      return {
        pose: () => car.pose(),
        place: (x: number, z: number, yaw: number, from?: number) => car.place(x, z, yaw, from),
        motion: () => ({ ...car.motion() }),
        update: (
          dt: number,
          throttle: number,
          steer: number,
          boost: boolean,
          handbrake?: boolean,
        ) => stepDrivenCar(s, car, dt, throttle, steer, boost, handbrake),
      };
    },
    get helicopter() {
      const helicopter = s.helicopter;
      if (!helicopter) return undefined;
      return {
        pose: () => helicopter.pose(),
        active: () => s.heliActive,
        landed: () => helicopter.landed(),
        place: (x: number, z: number, yaw: number, altitude?: number) =>
          helicopter.place(x, z, yaw, altitude),
      };
    },
    get school() {
      const school = s.school;
      if (!school) return undefined;
      return {
        loaded: () => school.loaded,
        active: () => s.site === school,
        spawn: () =>
          school.world
            ? {
                x: school.world.spawn.x,
                z: school.world.spawn.z,
                yaw: school.world.spawn.yaw,
              }
            : null,
        walker: () => (s.site === school ? s.current : null),
      };
    },
    get cathedral() {
      const cathedral = s.cathedral;
      if (!cathedral) return undefined;
      return {
        loaded: () => cathedral.loaded,
        active: () => s.site === cathedral,
        place: (u: number, v: number, yaw: number, pitch: number) => {
          if (s.site !== cathedral) return;
          cathedral.place(u, v, yaw);
          s.previous = s.current = cathedral.get();
          s.input.setLook(yaw, pitch);
        },
      };
    },
    get station() {
      const station = s.station;
      if (!station) return undefined;
      return {
        loaded: () => station.loaded,
        active: () => s.site === station,
        place(u: number, v: number, yaw: number): void {
          if (s.site !== station) return;
          station.walker?.place(u, v, yaw);
          s.previous = s.current = station.get();
        },
      };
    },
    get cinema() {
      const cinema = s.cinema;
      if (!cinema) return undefined;
      return {
        loaded: () => cinema.loaded,
        active: () => s.site === cinema,
        place(u: number, v: number, yaw: number): void {
          if (s.site !== cinema) return;
          cinema.walker?.place(u, v, yaw);
          s.previous = s.current = cinema.get();
        },
      };
    },
    get planetarium() {
      const planetarium = s.planetarium;
      if (!planetarium) return undefined;
      return {
        loaded: () => planetarium.loaded,
        active: () => s.site === planetarium,
        place(u: number, v: number, yaw: number): void {
          if (s.site !== planetarium) return;
          planetarium.walker?.place(u, v, yaw);
          s.previous = s.current = planetarium.get();
        },
      };
    },
    get lyceum() {
      const lyceum = s.lyceum;
      if (!lyceum) return undefined;
      return {
        loaded: () => lyceum.loaded,
        active: () => s.site === lyceum,
        place: (u: number, v: number, y: number, yaw: number, pitch: number) => {
          if (s.site !== lyceum) return;
          lyceum.place(u, v, y, yaw);
          s.previous = s.current = lyceum.get();
          s.input.setLook(yaw, pitch);
        },
      };
    },
    get destruction() {
      return s.destruction?.state();
    },
    get crossings() {
      return s.crossings?.debug;
    },
    get build() {
      return s.editor?.api;
    },
    audio: s.audio.debug(),
    shaderErrors: () => shaderGuard.getErrors(),
    fastDraws,
    staticTiles,
    zp: () => s.zp.state(),
    zpScene: scene,
  };
  window.__bell = debug;
  // The Inspector and Spector bridges exist only in Vite dev mode.
  if (import.meta.env.DEV) {
    if (import.meta.env.VITE_CITY_AGENT) {
      void import('../agent/panel').then(({ installAgent }) => {
        if (window.__bell === debug && !scene.isDisposed) s.onDispose(installAgent(s, debug));
      });
    }
    void import('../debug/dev-bootstrap').then(({ installDevTools }) => {
      s.onDispose(installDevTools(debug, scene, s.canvas).dispose);
    });
  }
  return debug;
}
