// Stage sidecars, session baseline and resident tiles before publishing any of them.
// The stream stays live while files are read. Only the final resident set needs a pause.
import { resolveCitySource } from '../app/world-source';
import type { CityStreamer } from '../app/city-streamer';
import type { ZpLook } from '../app/zp-look';
import { parseDriveSurface, type DriveSurface } from '../drive/drive';
import { withHeights } from '../drive/terrain-file';
import {
  chooseCrossingRoutes,
  createCrossingDynamics,
  parseCrossingManifest,
  type CrossingDynamics,
} from '../drive/crossing-dynamics';
import {
  loadCityHeightfield,
  stageHeightfield,
  type CityHeightfield,
} from '../render/city-heightfield';
import type { LoadedChunk, LoadedWorld, WorldSource } from '../render/world';
import { changedTiles, packageRoot, revision, sha, type BakeJob, type Revision } from './bake-api';
import { createEditorControls, readProblem } from './build-mode';
import { Editor } from './editor';
import { parseEdits } from './session';
import { SessionStore } from './session-store';
import { LENGTH_MISMATCH_TEXT, type EditorOptions, type Selection } from './editor-types';

export interface CityHost {
  world: LoadedWorld;
  source: WorldSource;
  streamer: CityStreamer;
  look: ZpLook | null;
  /** Read all geometry before the irreversible swap. The installer only publishes prepared state. */
  prepare(
    source: WorldSource,
    drive: DriveSurface,
    changed: readonly LoadedChunk[],
  ): (crossings: CrossingDynamics | null) => void;
}

type Base = Pick<
  EditorOptions,
  'drive' | 'world' | 'ids' | 'worldHash' | 'driveUrl' | 'applied' | 'cityPackage'
>;
interface Package {
  base: Base;
  source: WorldSource;
  meta?: Revision;
  job?: BakeJob;
}

async function verifiedText(url: string, hash: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw Error('Не вдалося прочитати ' + url.split('/').at(-1));
  const text = await response.text();
  if (sha(text) !== hash) throw Error('Змінився файл ' + url.split('/').at(-1));
  return text;
}

async function openPackage(job: BakeJob, signal: AbortSignal): Promise<Package> {
  const root = packageRoot(job.id);
  const meta = await revision(root, signal);
  if (!meta || meta.editsSha256 !== job.editsSha256) throw Error('Збірка не відповідає сесії.');
  const driveUrl = root + '/drive.json';
  const [{ source, cityPackage }, edits, driveText] = await Promise.all([
    resolveCitySource(root),
    verifiedText(root + '/edits.applied.json', meta.editsSha256, signal),
    verifiedText(driveUrl, meta.driveSha256, signal),
  ]);
  const world = source.json as Base['world'];
  if (source.hash !== meta.worldSha256.slice(0, 16)) throw Error('Пошкоджено опис карти.');
  const issue = readProblem(world);
  if (issue) throw Error(issue);
  const ids = world.buildingIds as Base['ids'];
  const drive = parseDriveSurface(await withHeights(driveUrl, JSON.parse(driveText)));
  if (
    ids.length !== drive.buildings.length ||
    !Array.isArray(drive.roadIds) ||
    drive.roads?.length !== drive.roadIds.length
  )
    throw Error(LENGTH_MISMATCH_TEXT);
  const applied = parseEdits(edits, true)?.session;
  if (!applied) throw Error('Некоректний файл застосованих змін.');
  return {
    job,
    source,
    meta,
    base: { drive, world, ids, applied, driveUrl, worldHash: source.hash, cityPackage },
  };
}

export function checkGrid(from: WorldSource, to: WorldSource): void {
  const map = new Map(to.chunks?.map(c => [c.id, c]));
  if (
    !from.chunks ||
    from.chunks.length !== map.size ||
    from.chunks.some(c => {
      const next = map.get(c.id);
      return (
        !next ||
        c.centre.some((n, i) => n !== next.centre[i]) ||
        !!c.farUrl !== !!next.farUrl ||
        JSON.stringify(c.bounds) !== JSON.stringify(next.bounds)
      );
    })
  )
    throw Error('Змінилася сітка тайлів. Поточну карту збережено.');
}

async function readTracks(root: string, signal: AbortSignal) {
  const response = await fetch(root + '/crossings.json', { signal, cache: 'no-store' });
  if (response.status === 404 && root === '/okhtyrka') return null;
  const manifest = response.ok && parseCrossingManifest(await response.json());
  if (!manifest) throw Error('Не вдалося прочитати залізничні переїзди.');
  return { manifest, routes: chooseCrossingRoutes(manifest) };
}

/** Optional effects and cleanup must not strand the controller on a retired editor. */
export function finishSwap(effect: () => void): void {
  try {
    effect();
  } catch (error) {
    console.warn('city preview', error);
  }
}

function replaceEditor(
  old: Editor,
  base: Base,
  store: SessionStore,
  map: CityHeightfield,
  commit: () => void,
): Editor {
  const { scene, visibility, canvas, rts } = old.context;
  const mode = old.viewMode;
  const remap = (target: Selection): Selection[] => {
    if (target.kind === 'placed') {
      const id = target.id;
      return store.addedById(id) || store.treeById(id) || store.fenceById(id) ? [target] : [];
    }
    const id = old.store.idAt(target.index);
    const index = id ? store.indexOf(id) : -1;
    return index >= 0 ? [{ kind: 'building', index }] : [];
  };
  // No await between attaching this HUD and retiring the previous one. All lookups use
  // stable ids, even for masks and secondary selections when the row ordering changes.
  const { hud, connect } = createEditorControls();
  let editor: Editor | undefined;
  try {
    editor = new Editor({ scene, visibility, canvas, rts, hud, ...base }, undefined, store, map);
    editor.snap = old.snap;
    editor.setCategory(old.category);
    editor.setTool(old.tool);
    Object.assign(editor.tools.options, old.tools.options);
    editor.view.sliceM = old.sliceM;
    for (const target of [...old.view.hiddenTargets()].flatMap(remap)) editor.view.hide(target);
    const targets = (old.selection ? [old.selection, ...old.group] : old.group).flatMap(remap);
    editor.selection = targets.shift() ?? null;
    editor.group = targets;
    editor.bindView(mode);
    connect(editor);
    commit();
  } catch (error) {
    if (editor) editor.dispose(true);
    else hud.dispose(true);
    (globalThis as { __edit?: unknown }).__edit = old;
    old.bindView(mode);
    throw error;
  }
  finishSwap(() => old.dispose(true));
  return editor;
}

export class CityRevisions {
  private current: Package;
  private previous?: Package;
  constructor(
    private readonly host: CityHost,
    editor: Editor,
  ) {
    const { drive, world, ids, worldHash, driveUrl, applied, cityPackage } = editor.context;
    this.current = {
      source: host.source,
      base: { drive, world, ids, worldHash, driveUrl, applied, cityPackage },
    };
  }
  get canReturn() {
    return !!this.previous;
  }
  get active() {
    return this.current.job;
  }
  async switch(
    editor: Editor,
    job: BakeJob | undefined,
    signal: AbortSignal,
    progress: (phase: string) => void,
  ) {
    const from = this.current;
    const snapshot = editor.session.value;
    const { scene } = editor.context;
    const { streamer, world, look } = this.host;
    const validate = () => {
      signal.throwIfAborted();
      if (
        scene.isDisposed ||
        this.current !== from ||
        editor.session.value !== snapshot ||
        editor.session.inChange ||
        editor.drafting ||
        editor.saveWindowOpen
      )
        throw Error('Сесія змінилася. Збірку не застосовано.');
    };
    validate();
    progress('sidecars');
    const next = job ? await openPackage(job, signal) : this.previous;
    if (!next) throw Error('Немає попередньої карти.');
    checkGrid(from.source, next.source);
    const root = next.source.cityRoot ?? '/okhtyrka';
    from.meta ??= await revision(from.source.cityRoot ?? '/okhtyrka', signal);
    const replace = changedTiles(next.source.chunks!, from.meta?.tiles, next.meta?.tiles);
    const store = new SessionStore(next.base, editor.store);
    // Fail before the swap if the new road graph or ids cannot be indexed.
    void store.plan.diagnostics;
    validate();
    const [map, tracks] = await Promise.all([
      loadCityHeightfield(root + '/heightfield.json'),
      readTracks(root, signal),
    ]);
    if (!map) throw Error('Не вдалося прочитати карту висот.');
    validate();
    const heights = stageHeightfield(scene, map);
    let trees: { commit(): void; discard(): void } | undefined;
    try {
      trees = await look?.stageTrees?.(world, next.source);
      validate();
      progress('switch');
      return await streamer.withPaused(async () => {
        validate();
        if (!world.stageCityRevision) throw Error('Завантажувач не підтримує заміну карти.');
        const staged = await world.stageCityRevision(next.source, replace, signal);
        try {
          validate();
          const publish = this.host.prepare(next.source, next.base.drive, staged.changed);
          const current = replaceEditor(editor, next.base, store, map, () => {
            validate();
            const crossings = tracks
              ? createCrossingDynamics(scene, tracks.manifest, tracks.routes)
              : null;
            try {
              staged.commit();
            } catch (error) {
              crossings?.dispose();
              throw error;
            }
            // Only assignment of prepared resources and independent visual effects remain.
            this.previous = from;
            this.current = next;
            finishSwap(() => heights.commit());
            finishSwap(() => trees?.commit());
            finishSwap(() => publish(crossings));
          });
          return { editor: current, replaced: staged.changed.length, snapshot };
        } finally {
          staged.discard();
        }
      });
    } finally {
      heights.discard();
      trees?.discard();
    }
  }
}
