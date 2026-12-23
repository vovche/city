import { runBudgeted, type TileBudget } from './tile-budget';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';

interface Representative {
  material: Material;
  mesh: AbstractMesh;
}

/** A compile that has not finished in this long is abandoned so one broken material cannot stall the queue. */
export const COMPILE_TIMEOUT_MS = 2000;

/**
 * `forceCompilationAsync` capped at `timeoutMs`: a material whose texture never loads never becomes
 * ready, and without the cap it would hold the streamer's `busy` flag forever. Never rejects.
 */
function compileWithTimeout(
  material: Material,
  mesh: AbstractMesh,
  timeoutMs: number,
): Promise<void> {
  return new Promise<void>(resolve => {
    const timer = setTimeout(resolve, Math.max(0, timeoutMs));
    material.forceCompilationAsync(mesh, { useInstances: mesh.hasThinInstances }).then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      () => {
        clearTimeout(timer);
        resolve();
      },
    );
  });
}

/**
 * Compile every material permutation used by `meshes` before the player can move.
 *
 * WebGL cannot ship precompiled programs: every defines combination (lights, shadows, fog,
 * ambient/diffuse maps, alpha test, vertex colours, UV sets) has to be compiled by the user's
 * driver. Doing it under the loading overlay turns the first-seconds 8 FPS hitch into a slightly
 * longer load with a stable frame rate afterwards. Different meshes using one material can produce
 * different defines (vertex colours, UV2), so each unique attribute signature gets a representative.
 */
export async function warmupMaterials(
  scene: Scene,
  meshes: readonly AbstractMesh[] = scene.meshes,
  timeoutMs = COMPILE_TIMEOUT_MS,
): Promise<number> {
  const representatives = representativesOf(meshes);
  await Promise.all(
    representatives.map(({ material, mesh }) => compileWithTimeout(material, mesh, timeoutMs)),
  );
  // Shadow casters use their own depth material; one full render with the current quality compiles
  // it after the surface permutations are ready.
  return representatives.length;
}

/** At most this many driver compiles between two frames; one compile can already overrun. */
const MAX_PER_SLICE = 2;

/** A rendered frame boundary; tests and frozen captures may not have `requestAnimationFrame`. */
const nextFrame = (): Promise<void> =>
  new Promise<void>(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });

/**
 * Compile the same representatives as `warmupMaterials`, but in slices of one or two so the render
 * loop keeps drawing while a streamed tile warms up. The slice ends when its budget is spent or
 * after two representatives; a single driver compile can still overrun the budget, which no
 * scheduling on the main thread can prevent.
 *
 * `yieldFrame` must resolve on the next rendered frame, so the renderer gets the GPU work in
 * between compiles. A shared TileBudget supplies its own frame source and scans hidden drawable
 * meshes too. Returns compile attempts; recheck readiness before publishing after timeout or failure.
 */
export async function warmupMaterialsIncremental(
  scene: Scene,
  meshes: readonly AbstractMesh[] = scene.meshes,
  budgetMs: number | TileBudget = 4,
  yieldFrame: () => Promise<void> = nextFrame,
  timeoutMs = COMPILE_TIMEOUT_MS,
): Promise<number> {
  if (typeof budgetMs !== 'number') return warmHidden(scene, meshes, budgetMs, timeoutMs);
  const representatives = representativesOf(meshes);
  const budget = Math.max(0, budgetMs);
  let sliceStarted = performance.now();
  let inSlice = 0;
  let warmed = 0;
  for (const { material, mesh } of representatives) {
    if (mesh.isDisposed() || mesh.material !== material || alreadyDrawn(mesh, material)) continue;
    // Wait only when there is still something to compile. The previous slice's
    // frame can have rendered the next visible meshes before we get to them.
    if (inSlice && (inSlice >= MAX_PER_SLICE || performance.now() - sliceStarted >= budget)) {
      await yieldFrame();
      inSlice = 0;
      sliceStarted = performance.now();
      if (mesh.isDisposed() || mesh.material !== material || alreadyDrawn(mesh, material)) continue;
    }
    await compileWithTimeout(material, mesh, timeoutMs);
    warmed++;
    inSlice++;
  }
  return warmed;
}

/** Hidden city meshes can be disabled. Only actual compile launches count toward the pair limit. */
async function warmHidden(
  scene: Scene,
  meshes: readonly AbstractMesh[],
  budget: TileBudget,
  timeoutMs: number,
): Promise<number> {
  const pending = new Map<string, Representative>();
  await runBudgeted(
    meshes,
    mesh => {
      if (!mesh.isDisposed() && mesh.material && !mesh.isReady(true)) {
        addRepresentative(pending, mesh, mesh.material);
      }
    },
    budget,
  );

  let warmed = 0;
  let inSlice = 0;
  let frame = scene.getFrameId();
  for (const rep of pending.values()) {
    const wait = budget.checkpoint();
    if (wait) await wait;
    if (wait || frame !== scene.getFrameId()) inSlice = 0;
    const ready = budget.charge(
      rep,
      ({ mesh, material }) => mesh.isDisposed() || mesh.material !== material || mesh.isReady(true),
    );
    if (ready) continue;

    const beforeCompile = budget.checkpoint(inSlice >= MAX_PER_SLICE);
    if (beforeCompile) {
      await beforeCompile;
      inSlice = 0;
      if (rep.mesh.isDisposed() || rep.mesh.material !== rep.material) continue;
    }
    frame = scene.getFrameId();
    const compilation = budget.charge(rep, ({ mesh, material }) =>
      compileWithTimeout(material, mesh, timeoutMs),
    );
    inSlice++;
    warmed++;
    await compilation;
  }
  return warmed;
}

/** Restrict the shortcut to the ordinary single-material draw with clean, compiled defines. */
function alreadyDrawn(mesh: AbstractMesh, material: Material): boolean {
  const sub = mesh.subMeshes?.length === 1 ? mesh.subMeshes[0] : null;
  return (
    sub?.materialDefines?.isDirty === false &&
    sub.getMaterial(false) === material &&
    sub.effect?.isReady() === true
  );
}

/** One representative per material plus attribute signature, preserving mesh order. */
function representativesOf(meshes: readonly AbstractMesh[]): Representative[] {
  const representatives = new Map<string, Representative>();
  for (const mesh of meshes) {
    const material = mesh.material;
    if (!material || mesh.isDisposed() || !mesh.isEnabled()) continue;
    addRepresentative(representatives, mesh, material);
  }
  return [...representatives.values()];
}

function addRepresentative(
  representatives: Map<string, Representative>,
  mesh: AbstractMesh,
  material: Material,
): void {
  const signature = [
    material.uniqueId,
    mesh.isVerticesDataPresent('normal') ? 'n' : '',
    mesh.isVerticesDataPresent('tangent') ? 't' : '',
    mesh.isVerticesDataPresent('uv') ? 'u' : '',
    mesh.isVerticesDataPresent('color') ? 'c' : '',
    mesh.isVerticesDataPresent('uv2') ? 'u2' : '',
    mesh.isVerticesDataPresent('uv3') ? 'u3' : '',
    mesh.hasThinInstances ? 'i' : '',
    mesh.isVisible ? 'v' : 'h',
  ].join('|');
  if (!representatives.has(signature)) representatives.set(signature, { material, mesh });
}
