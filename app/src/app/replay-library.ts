// The saved clips of this browser: saving, the check after a new release, starring, removing.
import { compress, decodeClip, decompress, encodeClip } from '../replay/codec';
import { statusOf, sweep, type ClipStatus, type MapProbe } from '../replay/compat';
import { mayStar } from '../replay/retention';
import { sampleTrack } from '../replay/sample';
import { createReplayStore, DB_NAME, idbBackend, type ReplayStore } from '../replay/store';
import { AT_HOME, TOWN } from './town';
import type { Cut } from '../replay/timeline';
import { FORMAT, type Clip, type ClipMeta, type EventType, type PathPoint } from '../replay/types';
import { createStreetLocator } from '../drive/street-locator';
import type { Session } from './session';

const TITLES: Record<EventType, string> = {
  arrest: 'Затримання',
  wasted: 'WASTED',
  heli: 'Аварія гелікоптера',
  crash: 'Аварія',
  fall: 'Падіння з висоти',
  hit: 'Наїзд',
  jump: 'Великий стрибок',
  chase: 'Погоня',
  drift: 'Дрифт',
  manual: 'Мій момент',
};

export interface Entry {
  meta: ClipMeta;
  status: ClipStatus;
}

export interface Library {
  /** Newest first, after the clips of no use have gone. */
  list(): Promise<Entry[]>;
  /** The saved clip's title, or null when only starred clips are left and there is no room. */
  save(cut: Cut): Promise<ClipMeta | null>;
  load(id: string): Promise<Clip | null>;
  /** False: as many as may be are starred already. */
  star(id: string, on: boolean): Promise<boolean>;
  remove(id: string): Promise<void>;
  removeAll(): Promise<void>;
  persistent(): Promise<boolean>;
  /** Bytes and seconds of the last save. */
  lastSaved(): { bytes: number; raw: number; seconds: number } | null;
}

// A shelf per town: a clip held against the map of another one would fail the check and be thrown out.
const SHELF = AT_HOME ? DB_NAME : `${DB_NAME}.${TOWN.id}`;

function openStore(): Promise<ReplayStore> {
  return createReplayStore(
    () => idbBackend(indexedDB, SHELF),
    async () => (await navigator.storage?.estimate?.())?.quota,
  );
}

export function createLibrary(s: Session): Library {
  let opening: Promise<ReplayStore> | null = null;
  const store = (): Promise<ReplayStore> => (opening ??= openStore());
  let saved: ReturnType<Library['lastSaved']> = null;
  const map = (): string => s.worldSource?.hash ?? '';

  const probe = (): MapProbe | null => {
    const collision = s.collision;
    if (!collision) return null;
    return {
      groundAt: (x, z) => collision.heightAt(x, z),
      inBuilding: (x, z) => collision.collideCircle(x, z, 0.1, undefined, true).hit,
    };
  };

  /** A point a second of the way, where it was not high above the ground. */
  const pathOf = (clip: Clip): PathPoint[] => {
    const path: PathPoint[] = [];
    for (let at = 0; at < clip.count; at += clip.hz) {
      for (const track of clip.tracks) {
        const v = track.key.startsWith('me/') && sampleTrack(track, at);
        if (!v || !s.collision) continue;
        const ground = s.collision.heightAt(v.x!, v.z!);
        if (v.y! - ground < 2) path.push([Math.round(v.x!), Math.round(v.z!), +ground.toFixed(1)]);
      }
    }
    return path;
  };

  const titleOf = (cut: Cut): string => {
    const track = cut.clip.tracks.find(t => t.key.startsWith('me/'));
    const at = track?.frames.at(-1);
    if (at && s.surface) s.streetLocator ??= createStreetLocator(s.surface);
    const street = at && s.streetLocator?.nearest(at[0]!, at[2]!);
    return street ? `${TITLES[cut.type]} · ${street}` : TITLES[cut.type];
  };

  return {
    async list() {
      const clips = await store();
      let metas = await clips.list();
      const { drop, update } = sweep(metas, map(), probe());
      if (drop.length || update.length) {
        await clips.remove(drop);
        for (const meta of update) await clips.setMeta(meta);
        metas = await clips.list();
      }
      return metas
        .sort((a, b) => b.created - a.created)
        .map(meta => ({ meta, status: statusOf(meta, map()) }));
    },
    async save(cut) {
      const raw = encodeClip(cut.clip);
      const path = pathOf(cut.clip);
      const title = titleOf(cut);
      const { data, gzip } = await compress(raw);
      const seconds = Math.round(cut.clip.count / cut.clip.hz);
      const meta: ClipMeta = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        created: Date.now(),
        starred: false,
        size: data.length,
        seconds,
        format: FORMAT,
        map: map(),
        gzip,
        path,
      };
      if (!(await (await store()).add(meta, data))) return null;
      saved = { bytes: data.length, raw: raw.length, seconds: cut.clip.count / cut.clip.hz };
      return meta;
    },
    async load(id) {
      const clips = await store();
      const meta = (await clips.list()).find(known => known.id === id);
      if (!meta) return null;
      try {
        const data = await clips.read(id);
        if (!data) throw new Error('no data');
        return decodeClip(await decompress(data, meta.gzip));
      } catch (error) {
        console.warn(`replay ${id}: ${String(error)}`);
        // Damaged: it can never be watched again.
        if (meta.format <= FORMAT) await clips.remove([id]);
        return null;
      }
    },
    async star(id, on) {
      const clips = await store();
      const metas = await clips.list();
      const meta = metas.find(known => known.id === id);
      if (!meta || (on && !mayStar(metas))) return false;
      await clips.setMeta({ ...meta, starred: on });
      return true;
    },
    remove: async id => (await store()).remove([id]),
    async removeAll() {
      const clips = await store();
      await clips.remove((await clips.list()).map(meta => meta.id));
    },
    persistent: async () => (await store()).persistent,
    lastSaved: () => saved,
  };
}
