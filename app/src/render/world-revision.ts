import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type {
  CityRevision,
  ImportedChunk,
  LoadedChunk,
  TileVariant,
  WorldChunk,
  WorldSource,
} from './world';

/** One re-imported tile, hidden until its revision is committed. */
export interface StagedTile {
  id: string;
  /** variant that was resident when the tile was staged; commit requires it still is */
  resident: TileVariant;
  /** variant the staged import actually is (far without a far file falls back to near) */
  variant: TileVariant;
  imported: ImportedChunk;
  chunk: LoadedChunk;
}

/** What `loadWorld` lends the revision stager; everything that mutates the world is `apply`. */
export interface RevisionHost {
  /** current variant of every resident tile */
  readonly variants: ReadonlyMap<string, TileVariant>;
  /** bumped by every committed revision */
  epoch(): number;
  importTile(chunk: WorldChunk, far: boolean): Promise<ImportedChunk>;
  /** splits an import into the static and outdoor meshes, as `integrate` will index them */
  classify(imported: ImportedChunk): { staticMeshes: AbstractMesh[]; outdoor: AbstractMesh[] };
  /** freezes static meshes, spread over frames */
  freeze(meshes: readonly AbstractMesh[]): Promise<void>;
  /** disposes a staged import that will never be committed; shared atlases stay */
  release(imported: ImportedChunk): void;
  /** synchronous swap: old tiles out, staged in, sources of every later load replaced */
  apply(next: WorldSource, staged: readonly StagedTile[]): void;
}

type Node = AbstractMesh | TransformNode;

/** Hides every node of an import that is enabled on its own; returns them for the reveal. */
function hide(imported: ImportedChunk): Node[] {
  const hidden = new Set<Node>();
  for (const node of [...imported.roots, ...imported.meshes]) {
    if (hidden.has(node) || !node.isEnabled(false)) continue;
    node.setEnabled(false);
    hidden.add(node);
  }
  return [...hidden];
}

function abortError(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('Aborted', 'AbortError');
}

/**
 * Re-imports, one at a time and hidden, the resident tiles of `replace` from `next` at their
 * current detail level. Nothing the world shows or indexes changes until `commit`; any failure,
 * abort or `discard` disposes only what was staged.
 */
export async function stageCityRevision(
  host: RevisionHost,
  next: WorldSource,
  replace: ReadonlySet<string>,
  signal: AbortSignal,
): Promise<CityRevision> {
  const epoch = host.epoch();
  const info = new Map((next.chunks ?? []).map(chunk => [chunk.id, chunk]));
  const staged: StagedTile[] = [];
  const hidden: Node[] = [];
  const releaseAll = (): void => {
    for (const tile of staged.splice(0)) host.release(tile.imported);
    hidden.length = 0;
  };
  const check = (): void => {
    if (signal.aborted) throw abortError(signal);
    if (host.epoch() !== epoch) throw new Error('Ревізія міста застаріла: інша вже застосована');
  };
  try {
    for (const id of replace) {
      check();
      const resident = host.variants.get(id);
      if (!resident) continue;
      const chunk = info.get(id);
      if (!chunk) throw new Error(`Тайла «${id}» немає в новій ревізії міста`);
      const far = resident === 'far' && chunk.farUrl !== undefined;
      const imported = await host.importTile(chunk, far);
      // Hidden in the same task the import resolved: no frame ever draws the staged meshes.
      let sorted: ReturnType<RevisionHost['classify']>;
      try {
        hidden.push(...hide(imported));
        sorted = host.classify(imported);
      } catch (error) {
        host.release(imported);
        throw error;
      }
      staged.push({
        id,
        resident,
        variant: far ? 'far' : 'near',
        imported,
        chunk: { id, meshes: sorted.staticMeshes, outdoor: sorted.outdoor },
      });
      check();
      await host.freeze(sorted.staticMeshes);
    }
    check();
  } catch (error) {
    releaseAll();
    throw error;
  }

  let state: 'staged' | 'committed' | 'discarded' = 'staged';
  const discard = (): void => {
    if (state !== 'staged') return;
    state = 'discarded';
    releaseAll();
  };
  return {
    changed: staged.map(tile => tile.chunk),
    commit(): void {
      if (state !== 'staged')
        throw new Error(`Ревізію міста вже ${state === 'committed' ? 'застосовано' : 'скасовано'}`);
      const stale =
        signal.aborted ||
        host.epoch() !== epoch ||
        staged.some(tile => host.variants.get(tile.id) !== tile.resident);
      if (stale) {
        discard();
        throw new Error('Ревізія міста застаріла: тайли змінилися після підготовки');
      }
      state = 'committed';
      host.apply(next, staged);
      for (const node of hidden) if (!node.isDisposed()) node.setEnabled(true);
      hidden.length = 0;
    },
    discard,
  };
}
