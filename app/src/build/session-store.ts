// Base package data and the full session of the city editor: footprints and their edits, placed
// objects, file bytes, save-review lines and stats. The store owns no rendering or UI state.
import { terrainHeight, type HeightAt } from './edit-layers';
import {
  applyEdit,
  quadCentre,
  quadSize,
  rectQuad,
  type FootprintEdit,
  type Pt,
  type Quad,
} from './geometry';
import { mapFrame, type MapFrame } from './minimap';
import { describeSession, isEmptySession } from './review';
import {
  EMPTY_SESSION,
  normalise,
  type EditSession,
  Session,
  serialize,
  type AddedBuilding,
  type Fence,
  type TreeEdit,
} from './session';
import { computeStats, type BuildStats } from './stats';
import type { EditorOptions, Selection } from './editor-types';

import { originalQuad } from './applied';
import { packageRoads, type Street } from './road-source';
import { editableBuildingId } from './session-validation';
import { PlanState } from './plan-state';

export type SessionStoreOptions = Pick<
  EditorOptions,
  'drive' | 'ids' | 'world' | 'worldHash' | 'applied'
>;

/** `buildingAddresses` of the package (parallel to `buildingIds`); an old or mismatched package gives none. */
function readAddresses(world: { buildingAddresses?: unknown }, rows: number): (string | null)[] {
  const list = world.buildingAddresses;
  if (!Array.isArray(list) || list.length !== rows) return new Array(rows).fill(null);
  return list.map(a => (typeof a === 'string' && a ? a : null));
}

export class SessionStore {
  readonly ids: (string | null)[];
  /** Collision rows without a file id (e.g. garages) still obstruct new roads.
   * Already baked additions are checked exactly once through added[]. */
  readonly footprintIds: (string | null)[];
  readonly worldHash: string | null;
  /** A local preview is temporary. Keep the base of the open file until it is closed. */
  readonly fileWorldHash: string | null;
  readonly base: Quad[];
  readonly centres: Pt[];
  /** Street and number of each building row where the package has one (`buildingAddresses`). */
  readonly addresses: (string | null)[];
  /** Wall height of each building row (top - base), for paint that must sit on the roof. */
  readonly lifts: number[];
  readonly baked: Quad[];
  private readonly buildingIndex = new Map<string, number>();
  private readonly placedOutlines = new Map<string, Quad>();
  readonly packageRoads: Street[];
  readonly applied: EditSession;
  readonly plan = new PlanState(this);
  get roads() {
    return this.plan.roads;
  }
  get graph() {
    return this.plan.graph;
  }
  get diff() {
    return this.plan.diff;
  }
  get roadsKm() {
    return this.plan.km;
  }
  /** Buildings of the package that carry an id. */
  readonly baseBuildings: number;
  readonly heightAt: HeightAt;
  readonly mapFrame: MapFrame;
  /** Bounds of the whole Okhtyrka region map, when the package has one. */
  readonly regionFrame: MapFrame | null;
  readonly session: Session;
  savedText: string | null = null;
  private currentValue?: EditSession;
  private currentCache: Quad[] | null = null;

  constructor(options: SessionStoreOptions, resume?: SessionStore) {
    this.applied = normalise(options.applied ?? EMPTY_SESSION);
    this.session = resume?.session ?? new Session(this.applied);
    const original = options.world.preview?.baseWorldHash;
    this.fileWorldHash = resume
      ? resume.fileWorldHash
      : typeof original === 'string' && /^[0-9a-f]{16}$/.test(original)
        ? original
        : options.worldHash;
    // An edit/n that is already in the tiles is still owned by added[]. It must not
    // be picked, counted or exported again as a second buildings[] record.
    const placed = new Set(this.applied.added.map(a => a.id));
    this.ids = options.ids.map(id => (id && placed.has(id) ? null : id));
    this.footprintIds = options.ids.map((id, i) =>
      id === null ? 'Контур №' + (i + 1) : this.ids[i]!,
    );
    this.worldHash = options.worldHash;
    const base = options.drive.buildings.map(row => [
      [row[0]!, row[1]!],
      [row[2]!, row[3]!],
      [row[4]!, row[5]!],
      [row[6]!, row[7]!],
    ]) as unknown as Quad[];
    this.baked = base;
    options.ids.forEach((id, i) => {
      if (id && placed.has(id)) this.placedOutlines.set(id, base[i]!);
      const key = this.footprintIds[i];
      if (key && !this.buildingIndex.has(key)) this.buildingIndex.set(key, i);
    });
    const transforms = new Map(this.applied.buildings.map(b => [b.id, b]));
    this.base = base.map((q, i) => originalQuad(q, transforms.get(this.ids[i] ?? '')));
    this.lifts = options.drive.buildings.map(row => Math.max(0, row[9]! - row[8]!) + 0.3);
    this.centres = this.base.map(quadCentre);
    this.addresses = readAddresses(options.world, base.length);
    this.mapFrame = mapFrame(options.drive.terrain);
    const map = options.drive.map;
    this.regionFrame =
      map &&
      Number.isFinite(map.x0) &&
      Number.isFinite(map.z0) &&
      Number.isFinite(map.size) &&
      map.size > 0
        ? { x0: map.x0, z0: map.z0, size: map.size }
        : null;
    this.heightAt = terrainHeight(options.drive.terrain);
    this.packageRoads = packageRoads(options.drive, this.worldHash);
    this.baseBuildings =
      this.ids.filter(id => id !== null).length +
      this.applied.buildings.filter(b => b.remove && !this.ids.includes(b.id)).length;
    if (resume) this.savedText = resume.savedText;
    else if (options.applied) this.savedText = this.fileText();
  }

  bakedOutline(target: Selection): Quad | undefined {
    return target.kind === 'building'
      ? this.baked[target.index]
      : this.placedOutlines.get(target.id);
  }

  indexOf(id: string): number {
    return this.buildingIndex.get(id) ?? -1;
  }

  idAt(index: number): string {
    return this.ids[index] ?? '';
  }

  // Older packages include ms/* collision footprints. They count in the city and
  // in road conflicts, but the B1 generator has no edit target for that source.
  canEdit(index: number): boolean {
    return editableBuildingId(this.idAt(index));
  }

  addressOf(index: number): string | null {
    return this.addresses[index] ?? null;
  }

  get added(): AddedBuilding[] {
    return this.session.value.added;
  }

  get fences(): Fence[] {
    return this.session.value.fences;
  }

  get trees(): TreeEdit[] {
    return this.session.value.trees;
  }

  addedById(id: string): AddedBuilding | undefined {
    return this.added.find(a => a.id === id);
  }

  fenceById(id: string): Fence | undefined {
    return this.fences.find(f => f.id === id);
  }

  treeById(id: string): TreeEdit | undefined {
    return this.trees.find(t => t.id === id);
  }

  /** Footprint of an added building; its `buildings[]` change (move, size) applies like to a base one. */
  addedQuad(a: AddedBuilding): Quad {
    const quad = rectQuad(a.x, a.z, a.yaw, a.length, a.width);
    const e = this.session.editOf(a.id);
    return e
      ? applyEdit(quad, {
          dx: e.dx ?? 0,
          dz: e.dz ?? 0,
          yaw: e.yaw ?? 0,
          length: e.length,
          width: e.width,
        })
      : quad;
  }

  private fileCache?: { value: EditSession; bytes: string };

  /** Repeated HUD updates on the same immutable snapshot do not reserialize the file. */
  fileText(): string {
    const value = this.session.value;
    if (this.fileCache?.value !== value)
      this.fileCache = { value, bytes: serialize(value, this.fileWorldHash ?? '') };
    return this.fileCache.bytes;
  }

  /** True when the session differs from what was last saved (or imported). */
  get unsaved(): boolean {
    return this.savedText === null
      ? !isEmptySession(this.session.value)
      : this.fileText() !== this.savedText;
  }

  /** What the save window lists: one line per change the file will carry. */
  get saveLines(): string[] {
    return describeSession(
      this.session.value,
      id => this.addressOf(this.indexOf(id)),
      id => {
        const index = this.indexOf(id);
        return index >= 0 ? quadSize(this.base[index]!) : null;
      },
    );
  }

  /** The ribbon's numbers for the session as it is now. */
  stats(): BuildStats {
    return computeStats(this.baseBuildings, this.session.value, this.roadsKm);
  }

  editOf(index: number): FootprintEdit {
    const edit = this.session.editOf(this.ids[index]!);
    const base: FootprintEdit = {
      dx: edit?.dx ?? 0,
      dz: edit?.dz ?? 0,
      yaw: edit?.yaw ?? 0,
      length: edit?.length,
      width: edit?.width,
      wall: edit?.wall,
      roof: edit?.roof,
    };
    return edit?.remove === true ? { ...base, remove: true } : base;
  }

  /** The selected base building's edit, or the `buildings[]` change of a selected added one. */
  editOfSelection(selection: Selection | null): {
    id: string;
    dx: number;
    dz: number;
    yaw: number;
    removed: boolean;
    length?: number;
    width?: number;
  } | null {
    if (!selection) return null;
    if (selection.kind === 'building') {
      const e = this.editOf(selection.index);
      return {
        id: this.ids[selection.index]!,
        dx: e.dx,
        dz: e.dz,
        yaw: e.yaw,
        removed: e.remove === true,
      };
    }
    const e = this.session.editOf(selection.id);
    return {
      id: selection.id,
      dx: e?.dx ?? 0,
      dz: e?.dz ?? 0,
      yaw: e?.yaw ?? 0,
      removed: false,
    };
  }

  isRemoved(index: number): boolean {
    return this.editOf(index).remove === true;
  }

  /** Footprints as they are now: the base outlines with the session's edits applied. */
  current(): Quad[] {
    if (!this.currentCache || this.currentValue !== this.session.value) {
      this.currentValue = this.session.value;
      const changed = new Set(this.diff.changed.buildings.map(b => b.id));
      const restored = new Set(this.diff.removed.buildings.map(b => b.id));
      this.currentCache = this.base.map((quad, i) => {
        const id = this.ids[i]!;
        if (changed.has(id)) return applyEdit(quad, this.editOf(i));
        return restored.has(id) ? quad : this.baked[i]!;
      });
    }
    return this.currentCache;
  }

  /** The next call to `current()` reads the session again (the store itself never listens). */
  invalidateCurrent(): void {
    if (this.currentValue !== this.session.value) this.currentCache = null;
  }
}
