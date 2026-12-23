import type { Scene } from '@babylonjs/core/scene';
import { Blueprint } from './blueprint';
import { rowCorners, type Quad } from './geometry';
import { HIGHLIGHT, INK, WARNING } from './plan-ink';
import type { SessionStore } from './session-store';

const FORMAT = 'bell-okhtyrka.contours';
const SHA256_HEX = /^[a-f0-9]{64}$/i;
const PREVIEW_OUTLINE_M = 0.65;
// The generator rounds drive coordinates to centimetres. Local proxies use full precision.
const PROXY_TOLERANCE_M = 0.01;
const NEW_INK = '#148458';

function readContours(doc: unknown, editsSha256: string): Map<string, Quad> {
  if (!doc || typeof doc !== 'object') throw Error('Некоректний файл контурів');
  const data = doc as Record<string, unknown>;
  if (data.format !== FORMAT || data.version !== 1 || !Array.isArray(data.buildings))
    throw Error('Некоректний формат контурів');
  if (
    typeof data.editsSha256 !== 'string' ||
    !SHA256_HEX.test(data.editsSha256) ||
    data.editsSha256 !== editsSha256
  )
    throw Error('Контури не відповідають файлу правок');

  const contours = new Map<string, Quad>();
  for (const row of data.buildings) {
    if (!Array.isArray(row) || row.length !== 9 || typeof row[0] !== 'string' || !row[0].trim())
      throw Error('Некоректний запис контуру');
    const [id, ...coords] = row;
    if (!coords.every(Number.isFinite)) throw Error('Некоректні координати контуру: ' + id);
    if (contours.has(id)) throw Error('Повторний ідентифікатор контуру: ' + id);
    contours.set(id, rowCorners(coords));
  }
  return contours;
}

function sameOutline(a: Quad, b: Quad, tolerance = 0): boolean {
  // Generator corner order can change when the reference edge or winding changes.
  return b.some((_, start) =>
    [1, -1].some(direction =>
      a.every(([x, z], i) => {
        const [bx, bz] = b[(start + i * direction + 4) % 4]!;
        return Math.abs(x - bx) <= tolerance && Math.abs(z - bz) <= tolerance;
      }),
    ),
  );
}

function bakedContours(store: SessionStore): Map<string, Quad> {
  const contours = new Map<string, Quad>();
  store.ids.forEach((id, index) => {
    if (id) contours.set(id, store.baked[index]!);
  });
  for (const { id } of store.applied.added) {
    const quad = store.bakedOutline({ kind: 'placed', id });
    if (quad) contours.set(id, quad);
  }
  return contours;
}

function explicitOutlines(store: SessionStore): {
  houses: Map<string, Quad>;
  demolished: Map<string, Quad>;
} {
  const houses = new Map<string, Quad>();
  const demolished = new Map<string, Quad>();
  const { changed, removed } = store.diff;
  const edited = new Set([...changed.buildings, ...removed.buildings].map(b => b.id));
  for (const id of edited) {
    const index = store.indexOf(id);
    if (index < 0) continue;
    if (store.isRemoved(index)) demolished.set(id, store.baked[index]!);
    else houses.set(id, store.current()[index]!);
  }
  for (const row of changed.added) edited.add(row.id);
  for (const row of store.added) {
    if (edited.has(row.id)) houses.set(row.id, store.addedQuad(row));
  }
  for (const row of removed.added) demolished.set(row.id, store.addedQuad(row));
  return { houses, demolished };
}

export class BakeOutlines {
  private readonly layer: Blueprint;
  private readonly baked: Map<string, Quad>;
  private visible = true;

  constructor(
    scene: Scene,
    private readonly store: SessionStore,
  ) {
    this.layer = new Blueprint(scene, store.heightAt, 'edit/bake-outlines', -4);
    this.baked = bakedContours(store);
  }

  draw(doc: unknown, editsSha256: string): { added: number; changed: number; removed: number } {
    const next = readContours(doc, editsSha256);
    const { houses, demolished } = explicitOutlines(this.store);
    const counts = { added: 0, changed: 0, removed: 0 };
    this.layer.draw(undefined, ink => {
      for (const [id, before] of this.baked) {
        if (next.has(id)) continue;
        counts.removed++;
        const proxy = demolished.get(id);
        if (!proxy || !sameOutline(proxy, before, PROXY_TOLERANCE_M)) ink.demolition(before);
      }
      for (const [id, after] of next) {
        const before = this.baked.get(id);
        if (before && sameOutline(before, after)) continue;
        if (before) counts.changed++;
        else counts.added++;
        const proxy = houses.get(id);
        if (proxy && sameOutline(proxy, after, PROXY_TOLERANCE_M)) continue;
        if (before) ink.path(before, PREVIEW_OUTLINE_M, WARNING, 0.55, true);
        const colour = before ? HIGHLIGHT : NEW_INK;
        ink.fan(after, colour, 0.22);
        ink.path(after, PREVIEW_OUTLINE_M, INK, 1, true);
        ink.path(after, PREVIEW_OUTLINE_M / 2, colour, 1, true);
      }
    });
    this.layer.show(this.visible);
    return counts;
  }

  show(on: boolean): void {
    this.visible = on;
    this.layer.show(on);
  }

  dispose(): void {
    this.layer.dispose();
  }
}
