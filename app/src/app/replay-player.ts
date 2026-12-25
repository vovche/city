// Shows one clip in the live town: the game stands still, stand-ins act the recording out and the
// cameras take turns. Leaving puts everything back as it was.
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createCrashEffects, type CrashEffects } from '../destruction/crash-effects';
import { frameShot, SHOT_S, SHOTS, type Point, type ShotName } from '../replay/camera';
import { actorKind, actorKinds, type Puppet, type Stage } from '../replay/kinds';
import { sampleTrack, subjectAt } from '../replay/sample';
import type { Clip, ClipEvent, Track } from '../replay/types';
import { effectLight } from './crashes';
import type { Session } from './session';

/** The moment of an event is shown slower: this far around it, s, at this speed. */
const SLOW_AROUND_S = 0.8;
const SLOW_SPEED = 0.45;
const EYE_FOLLOW_PER_S = 7;
/** A wall counts up to this height above the ground, m. */
const WALL_M = 9;

export interface ReplayPlayer {
  /** Advances and places everything; the caller draws the frame. */
  update(dt: number): void;
  /** 0…1 of the clip. */
  progress(): number;
  time(): number;
  paused: boolean;
  /** Null: the cameras take turns. */
  choose(shot: ShotName | null): void;
  shot(): ShotName;
  restart(): void;
  stop(): void;
}

export async function createReplayPlayer(s: Session, clip: Clip): Promise<ReplayPlayer> {
  const stages = new Map<string, Stage>();
  for (const name of new Set(clip.tracks.map(track => track.kind))) {
    const kind = actorKind(name);
    // A kind this build does not know is left out.
    if (!kind) continue;
    try {
      stages.set(name, await kind.createStage(s));
    } catch (error) {
      console.warn(`replay ${name}: ${String(error)}`);
    }
  }

  const before = s.scene.activeCamera;
  const source = s.playerCamera.camera;
  const camera = new UniversalCamera('replay', source.position.clone(), s.scene);
  camera.inputs.clear();
  camera.fov = source.fov;
  camera.minZ = source.minZ;
  camera.maxZ = source.maxZ;
  const restores = actorKinds().map(kind => kind.hideLive?.(s));
  s.scene.activeCamera = camera;
  const focus = { x: 0, z: 0 };
  s.respawnFocus = focus;

  const puppets = new Map<Track, Puppet | null>();
  const values: Record<string, number> = {};
  const effects: CrashEffects = createCrashEffects(s.scene, {
    audio: s.audio,
    quality: s.quality.get(),
    light: effectLight(s),
    jolt: () => undefined,
  });
  const fired = new Set<ClipEvent>();
  const length = (clip.count - 1) / clip.hz;
  let time = 0;
  let chosen: ShotName | null = null;
  let shot: ShotName = SHOTS[0]!;
  let shotAge = 0;
  let turn = 0;
  let fresh = true;
  const eye = new Vector3();
  let ahead: Point = { x: 0, y: 0, z: 0 };
  let subject = { x: 0, y: 0, z: 0, yaw: 0 };
  let scale = 1;

  const blocked = ({ x, y, z }: Point): boolean =>
    !!s.collision &&
    y - s.collision.heightAt(x, z) < WALL_M &&
    s.collision.collideCircle(x, z, 0.3, undefined, true).hit;

  const place = (at: number, dt: number): void => {
    for (const track of clip.tracks) {
      const stage = stages.get(track.kind);
      if (!stage) continue;
      const now = sampleTrack(track, at, values);
      let puppet = puppets.get(track);
      if (!now) {
        if (puppet === undefined) continue;
        puppet?.dispose();
        puppets.delete(track);
        continue;
      }
      if (puppet === undefined) {
        puppet = stage.puppet(track.info);
        puppets.set(track, puppet);
      }
      puppet?.apply(now, dt);
    }
    for (const stage of stages.values()) stage.frame?.(dt);
  };

  const cut = (next: ShotName): void => {
    shot = next;
    shotAge = 0;
    fresh = true;
    const later = subjectAt(clip, Math.min(clip.count - 1, (time + SHOT_S / 2) * clip.hz));
    ahead = later ? { x: later.values.x!, y: later.values.y!, z: later.values.z! } : subject;
  };

  const player: ReplayPlayer = {
    paused: false,
    update(dt) {
      const near = clip.events.some(e => Math.abs(e.t - time) < SLOW_AROUND_S);
      const step = player.paused || time >= length ? 0 : dt * (near ? SLOW_SPEED : 1);
      time = Math.min(length, time + step);
      const at = time * clip.hz;
      const me = subjectAt(clip, at);
      if (me) {
        const { x, y, z, yaw } = me.values;
        subject = { x: x!, y: y!, z: z!, yaw: yaw! };
        scale = me.track.kind === 'hero' ? 0.8 : me.track.kind === 'heli' ? 2 : 1.3;
      }
      focus.x = subject.x;
      focus.z = subject.z;
      place(at, step);
      for (const event of clip.events) {
        if (fired.has(event) || time < event.t) continue;
        fired.add(event);
        const { x, y, z } = subject;
        if (event.type === 'crash' || event.type === 'heli' || event.type === 'hit')
          effects.hit({
            material: 'metal',
            x,
            y: y + 0.8,
            z,
            vx: 0,
            vz: 0,
            closing: 14,
            ground: y,
          });
        else if (event.type === 'jump' || event.type === 'fall') effects.dust(x, y + 0.2, z, 1);
      }
      effects.update(step);
      shotAge += dt;
      if (chosen ? shot !== chosen : shotAge >= SHOT_S || (fresh && time === 0))
        cut(chosen ?? SHOTS[turn++ % SHOTS.length]!);
      const framing = frameShot({ shot, subject, scale, age: shotAge, ahead, blocked });
      const wanted = new Vector3(framing.eye.x, framing.eye.y, framing.eye.z);
      if (fresh) eye.copyFrom(wanted);
      else Vector3.LerpToRef(eye, wanted, 1 - Math.exp(-dt * EYE_FOLLOW_PER_S), eye);
      fresh = false;
      camera.position.copyFrom(eye);
      camera.setTarget(new Vector3(framing.aim.x, framing.aim.y, framing.aim.z));
    },
    progress: () => (length > 0 ? time / length : 1),
    time: () => time,
    choose(next) {
      chosen = next;
      if (next) cut(next);
    },
    shot: () => shot,
    restart() {
      time = 0;
      turn = 0;
      shotAge = SHOT_S;
      fired.clear();
      player.paused = false;
    },
    stop() {
      for (const puppet of puppets.values()) puppet?.dispose();
      puppets.clear();
      for (const stage of stages.values()) stage.dispose();
      effects.dispose();
      for (const restore of restores) restore?.();
      s.respawnFocus = null;
      s.scene.activeCamera = before;
      camera.dispose();
    },
  };
  player.restart();
  return player;
}
