// Differences from the baked package for objects predating the planning tools.
// Reuse geometry across hover/zoom changes, even while many objects are present.
import { Blueprint } from './blueprint';
import { disc, type Quad } from './geometry';
import type { OverlayDeps } from './overlay-renderer';
import { fenceSwatch, roofSwatch, treeSwatch, wallSwatch } from './palette';
import { HIGHLIGHT, INK, PAPER, WARNING, type Ink } from './plan-ink';
import type { EditSession } from './session';
import { scatterPoints } from './scatter';
import { TreeCones } from './tree-cones';

const STOREY_M = 3;
const BORDER_M = 0.32;
const FENCE_WIDTH_M = 0.68;
const DEFAULT_PROXY = '#46c8c2';

function building(
  ink: Ink,
  quad: Quad,
  height: number,
  roof: string,
  wall: string,
  border: string,
): void {
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!,
      b = quad[(i + 1) % 4]!;
    const k = ink.vertex(a, wall, 0.94, 0, 0.72);
    ink.vertex(b, wall, 0.94, 0, 0.72);
    ink.vertex(b, wall, 0.94, height, 0.9 + (i % 2) * 0.1);
    ink.vertex(a, wall, 0.94, height, 0.9 + (i % 2) * 0.1);
    ink.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  ink.fan(quad, roof, 0.93, height);
  ink.path(quad, BORDER_M, border, 1, true, height);
}

export class ObjectOverlay {
  private readonly houses: Blueprint;
  private readonly fences: Blueprint;
  private readonly woodland: Blueprint;
  private readonly trees: TreeCones;
  private value?: EditSession;
  private hidden = -1;
  private houseKey = '';
  private fenceKey = '';
  private treeKey = '';

  constructor(private readonly d: OverlayDeps) {
    const layer = (name: string, order: number) =>
      new Blueprint(d.scene, d.store.heightAt, 'edit/' + name, order);
    this.houses = layer('proxy-houses', -6);
    this.fences = layer('fence', -5);
    this.woodland = layer('plan-trees', -7);
    this.trees = new TreeCones(d.scene, d.store.heightAt);
  }

  redraw(): void {
    const { store, view, tools } = this.d;
    const { changed, removed } = store.diff;
    if (this.value !== store.session.value || this.hidden !== view.hiddenCount) {
      this.value = store.session.value;
      this.hidden = view.hiddenCount;
      this.houseKey = JSON.stringify([
        this.hidden,
        changed.buildings,
        changed.added,
        removed.buildings,
        removed.added,
        [...store.plan.diagnostics.conflicts.keys()],
      ]);
      this.fenceKey = JSON.stringify([this.hidden, changed.fences, removed.fences]);
      this.treeKey = JSON.stringify([
        this.hidden,
        changed.trees,
        removed.trees,
        changed.treeAreas,
        removed.treeAreas,
      ]);
      const trees = changed.trees
        .filter(t => !view.isHidden({ kind: 'placed', id: t.id }))
        .map(({ x, z, kind }) => ({ x, z, kind }));
      // Cap preview work on large imports. All areas still keep their boundary
      // and the session includes their complete density, even above this limit.
      let remaining = 4096;
      for (const area of changed.treeAreas ?? []) {
        if (area.op !== 'scatter' || remaining <= 0) continue;
        const points = scatterPoints(area, Math.min(remaining, 1000));
        for (const [x, z] of points) trees.push({ x, z, kind: area.kind });
        remaining -= points.length;
      }
      this.trees.set(this.treeKey, trees);
    }
    this.houses.draw(tools.buildingDraft ? undefined : this.houseKey, ink => this.paintHouses(ink));
    this.fences.draw(tools.fenceDraft ? undefined : this.fenceKey, ink => {
      for (const f of changed.fences) {
        if (view.isHidden({ kind: 'placed', id: f.id })) continue;
        ink.path(f.pts, FENCE_WIDTH_M + 0.3, PAPER, 1, false, f.height);
        ink.path(f.pts, FENCE_WIDTH_M, fenceSwatch(f.type)?.hex ?? INK, 1, false, f.height);
      }
      for (const f of removed.fences) ink.path(f.pts, 1, WARNING, 1, false, f.height);
      const draft = tools.fenceDraft;
      if (draft) {
        const pts = tools.fenceCursor ? [...draft.pts, tools.fenceCursor] : draft.pts;
        ink.path(pts, FENCE_WIDTH_M, HIGHLIGHT, 1);
      }
    });
    if (tools.visible.trees)
      this.woodland.draw(this.treeKey, ink => {
        for (const t of removed.trees)
          ink.demolition(disc(t.x, t.z, treeSwatch(t.kind)?.radius ?? 2));
        for (const a of changed.treeAreas ?? []) {
          if (a.op === 'clear') {
            ink.path(a.poly, 0.56, WARNING, 0.95, true);
            ink.shade(a.poly, WARNING, 0.36, 0, 8);
          } else {
            ink.path(a.poly, 0.48, '#148458', 0.9, true);
            ink.fill(a.poly, '#4bb374', 0.14);
          }
        }
        for (const a of removed.treeAreas ?? []) ink.demolition(a.poly);
      });
    else this.woodland.show(false);
  }

  private paintHouses(ink: Ink): void {
    const { store, view, tools } = this.d;
    const { changed, removed } = store.diff;
    const { conflicts } = store.plan.diagnostics;
    const ids = new Set([...changed.buildings, ...removed.buildings].map(b => b.id));
    for (const id of conflicts.keys()) ids.add(id);
    for (const id of ids) {
      const i = store.indexOf(id);
      if (i < 0 || view.isHidden({ kind: 'building', index: i })) continue;
      const e = store.editOf(i);
      const height = store.lifts[i]!;
      if (e.remove) ink.demolition(store.baked[i]!, height);
      else {
        const hit = conflicts.has(id);
        building(
          ink,
          store.current()[i]!,
          height,
          hit ? WARNING : (roofSwatch(e.roof)?.hex ?? DEFAULT_PROXY),
          wallSwatch(e.wall)?.hex ?? '#c3eeee',
          hit ? INK : PAPER,
        );
      }
    }
    const draft = tools.buildingDraft;
    const changedIds = new Set(
      [...changed.added, ...changed.buildings, ...removed.buildings].map(b => b.id),
    );
    const added = store.added.filter(a => changedIds.has(a.id) || conflicts.has(a.id));
    if (draft) added.push(draft);
    for (const a of added) {
      if (view.isHidden({ kind: 'placed', id: a.id })) continue;
      const roof =
        a === draft
          ? HIGHLIGHT
          : conflicts.has(a.id)
            ? WARNING
            : (roofSwatch(a.roof)?.hex ?? DEFAULT_PROXY);
      building(
        ink,
        store.addedQuad(a),
        a.levels * STOREY_M,
        roof,
        wallSwatch(a.wall)?.hex ?? PAPER,
        PAPER,
      );
    }
    for (const a of removed.added) ink.demolition(store.addedQuad(a), a.levels * STOREY_M);
  }

  dispose(): void {
    this.houses.dispose();
    this.fences.dispose();
    this.woodland.dispose();
    this.trees.dispose();
  }
}
