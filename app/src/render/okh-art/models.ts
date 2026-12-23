import { SITE_PREFIX } from './names';
import { Vector3, type Matrix } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { layerBit } from '../layers';
import type { LoadedWorld } from '../world';
import { createBatch, loadBuilding } from './model-batch';
import type { Mood } from './model-material';
import { parseSite, selectLod } from './model-sites';
import { isMasked, readEditorView } from './model-view';
import { createSiteProxies } from './site-proxies';
import type { CityArt } from './textures';

const UPDATE_MS = 125;
type Site = NonNullable<ReturnType<typeof parseSite>> & {
  parts: AbstractMesh[];
  lod: number | null;
  active?: Batch;
};
type Batch = ReturnType<typeof createBatch>;

export function createCityModels(
  scene: Scene,
  art: CityArt,
  getWorld: () => LoadedWorld | null,
  time: Mood,
  load = loadBuilding,
) {
  const batches = new Map<string, Batch>();
  let sites = new Map<string, Site>();
  // Replaced originals stay enabled with zero visibility: not drawn, but still the pick and
  // collision proxy for the editor, the camera and shots. Replacements stay unpickable.
  const concealed = new Set<AbstractMesh>();
  // Draw-call stand-ins for the originals that no hero replaces; they share `concealed`.
  const proxies = createSiteProxies(scene);
  let world: LoadedWorld | null = null;
  let revision = -1,
    outdoor = -1,
    mask = -1;
  let quality = art.quality;
  let view = readEditorView(scene);
  let next = 0;
  function wake() {
    next = 0;
  }
  function scan() {
    const previous = sites;
    sites = new Map();
    for (const part of world?.staticMeshes ?? []) {
      if (part.isDisposed() || !part.name.startsWith(SITE_PREFIX)) continue;
      const pose = parseSite(part.name);
      if (!pose) continue;
      let site = sites.get(pose.key);
      if (!site) {
        site = previous.get(pose.key) ?? { ...pose, parts: [], lod: null };
        site.parts = [];
        sites.set(pose.key, site);
      }
      site.parts.push(part);
    }
    const tiles = new Map<AbstractMesh, string>();
    for (const [id, meshes] of world?.chunkMeshes ?? [])
      for (const mesh of meshes) tiles.set(mesh, id);
    proxies.collect(
      [...sites.values()].flatMap(site => site.parts),
      tiles,
    );
  }
  function restore(keep?: Set<AbstractMesh>) {
    for (const part of concealed) {
      if (keep?.has(part)) continue;
      if (!part.isDisposed()) part.visibility = 1;
      concealed.delete(part);
    }
  }
  function clear() {
    proxies.clear();
    restore();
    for (const batch of batches.values()) batch.dispose();
    batches.clear();
    sites.clear();
  }
  function update() {
    const now = performance.now();
    const current = getWorld();
    const camera = scene.activeCamera;
    const layers = camera?.layerMask ?? 0;
    const changed =
      current !== world ||
      revision !== current?.meshRevision ||
      outdoor !== current?.outdoorRevision;
    const seen = readEditorView(scene);
    const sameView = seen.quads === view.quads && seen.plain === view.plain;
    if (!changed && sameView && quality === art.quality && layers === mask && now < next) return;
    view = seen;
    next = now + UPDATE_MS;
    mask = layers;
    if (quality !== art.quality) {
      quality = art.quality;
      for (const [id, batch] of batches) if (batch.failed()) batches.delete(id);
    }
    if (current !== world) clear();
    world = current;
    if (!world || !camera || !(layers & layerBit('buildings'))) {
      clear();
      revision = -1;
      return;
    }
    if (changed) {
      scan();
      revision = world.meshRevision;
      outdoor = world.outdoorRevision;
    }
    const wanted = new Map<Batch, Matrix[]>();
    const ready = new Map<Batch, boolean>();
    const hide = new Set<AbstractMesh>();
    for (const site of sites.values()) {
      const distance = Vector3.Distance(camera.globalPosition, site.position);
      const index = (site.lod = selectLod(site.kind, quality, distance, site.lod));
      if (
        index === null ||
        view.plain ||
        isMasked(view, site.position) ||
        site.parts.some(p => p.isDisposed() || !p.isEnabled())
      ) {
        site.active = undefined;
        continue;
      }
      const lod = art.catalog.objects[site.kind].lods[index];
      if (!lod) continue;
      const id = site.kind + '/' + index;
      let batch = batches.get(id);
      if (!batch) batches.set(id, (batch = createBatch(scene, art, id, lod, time, load, wake)));
      if (!wanted.has(batch)) wanted.set(batch, []);
      if (!ready.has(batch)) ready.set(batch, batch.available());
      // Keep the previous ready LOD during streaming, but return to the original on error.
      if (ready.get(batch)) site.active = batch;
      else if (batch.failed()) site.active = undefined;
      if (!site.active) continue;
      let matrices = wanted.get(site.active);
      if (!matrices) wanted.set(site.active, (matrices = []));
      matrices.push(site.matrix);
      // The replacement has no antennas or dishes, so the original accessory stays drawn.
      for (const part of site.parts) {
        if (site.kind !== 'house' || part.material?.name !== 'metal_antenna') hide.add(part);
      }
    }
    for (const [id, batch] of batches) {
      const matrices = wanted.get(batch);
      if (matrices) batch.place(matrices);
      else {
        batch.dispose();
        batches.delete(id);
      }
    }
    // A hidden-footprint mask also sends the originals back to their own draws.
    const standins = proxies.apply(hide, concealed, view.plain || view.count > 0);
    for (const part of standins.drawn) hide.add(part);
    if (standins.pending) next = 0;
    restore(hide);
    for (const part of hide) {
      part.visibility = 0;
      concealed.add(part);
    }
  }
  const observer = scene.onBeforeRenderObservable.add(update);
  const onDispose = scene.onDisposeObservable.addOnce(dispose);
  function dispose() {
    scene.onBeforeRenderObservable.remove(observer);
    scene.onDisposeObservable.remove(onDispose);
    clear();
  }
  return { dispose };
}
