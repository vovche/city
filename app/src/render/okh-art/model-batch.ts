import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { layerBit } from '../layers';
import { artUrl, type ArtLod } from './catalog';
import { GAS_ENAMEL, gasPipe } from './house-gas';
import { HOUSE_STYLE, houseStyles, houseSurface } from './house-style';
import { createWeather, hasWeather } from './house-weather';
import { buildingMaterial, type Mood } from './model-material';
import type { CityArt } from './textures';

const LOAD_TIMEOUT_MS = 30000;
const SHADER_TIMEOUT_MS = 30000;
/** A longer gap between checks means rendering was suspended, not that shaders stalled. */
const SHADER_STEP_MAX_MS = 1000;
/** The gas pipe is drawn on house LOD0 and LOD1 only. */
const GAS_LODS = ['house/0', 'house/1'];

export async function loadBuilding(scene: Scene, url: string, signal: AbortSignal) {
  const res = await fetch(artUrl(url), { signal, mode: 'same-origin', redirect: 'error' });
  if (!res.ok) throw new Error('Building unavailable');
  const bytes = new Uint8Array(await res.arrayBuffer());
  signal.throwIfAborted();
  return LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: url });
}

export function createBatch(
  scene: Scene,
  art: CityArt,
  id: string,
  lod: ArtLod,
  time: Mood,
  load: typeof loadBuilding,
  wake: () => void,
) {
  const deadline = performance.now() + LOAD_TIMEOUT_MS;
  const controller = new AbortController();
  const { signal } = controller;
  const parts: { mesh: Mesh; mat: ShaderMaterial; styled: boolean }[] = [];
  const release: (() => void)[] = [];
  const pending = new Set<string>();
  let container: AssetContainer | undefined;
  let active: readonly Matrix[] = [];
  let ready = false;
  let shaderWaitMs = 0;
  let shaderCheckedAt: number | undefined;
  let weather: ReturnType<typeof createWeather> | undefined;
  function dispose() {
    if (signal.aborted) return;
    controller.abort();
    container?.dispose();
    for (const { mat } of parts) mat.dispose();
    for (const stop of release) stop();
  }
  const targets = new Map<string, ShaderMaterial[]>();
  function bind(key: string, mat: ShaderMaterial) {
    let list = targets.get(key);
    if (!list) targets.set(key, (list = []));
    list.push(mat);
  }
  const light = lod.lights[time];
  const house = id.startsWith('house/');
  function add(mesh: Mesh, mat: ShaderMaterial, name: string, styled: boolean) {
    parts.push({ mesh, mat, styled });
    mesh.material = mat;
    mesh.name = 'hero/nb3/' + id + '/' + name;
    mesh.layerMask = layerBit('buildings');
    mesh.isPickable = false;
    mesh.setEnabled(false);
    mesh.thinInstanceSetBuffer('matrix', Float32Array.from(Matrix.Identity().asArray()), 16, true);
    if (styled) mesh.thinInstanceSetBuffer(HOUSE_STYLE, new Float32Array(4), 4, true);
  }
  void load(scene, lod.url, signal)
    .then(result => {
      if (signal.aborted || scene.isDisposed) {
        result.dispose();
        return;
      }
      container = result;
      for (const mesh of result.meshes) {
        if (!mesh.getTotalVertices()) continue;
        const old = mesh.material as PBRMaterial | null;
        if (
          !(mesh instanceof Mesh) ||
          !old?.albedoColor ||
          !mesh.isVerticesDataPresent('uv2') ||
          !mesh.isVerticesDataPresent('uv')
        )
          throw new Error('Invalid building geometry');
        const paint = lod.materials[old.name];
        const surface = house ? houseSurface(old.name) : undefined;
        const aged = id === 'house/0' && old.name === 'concrete' && hasWeather(art.catalog);
        const mat = buildingMaterial(
          scene,
          old.name,
          old.albedoColor,
          !!paint,
          time,
          surface,
          aged,
        );
        if (aged) {
          const stains = createWeather(scene, art, mat);
          release.push(stains.dispose);
          weather = stains;
        }
        if (paint) bind(paint, mat);
        if (old.name !== 'glass' && old.name !== 'landmark_glass') bind(light, mat);
        add(mesh, mat, old.name, !!surface);
        if (GAS_LODS.includes(id) && old.name === 'silicate') {
          const pipe = gasPipe(scene, 'gas', mesh);
          if (!pipe) continue;
          release.push(() => pipe.dispose());
          const enamel = buildingMaterial(scene, 'gas', GAS_ENAMEL, false, time);
          bind(light, enamel);
          add(pipe, enamel, 'gas', false);
        }
      }
      if (!parts.length) throw new Error('Empty building');
      for (const [key, mats] of targets) {
        pending.add(key);
        release.push(
          art.watch(key, texture => {
            if (signal.aborted) return;
            for (const mat of mats) mat.setTexture(key === light ? 'lightmap' : 'paint', texture);
            pending.delete(key);
            wake();
          }),
        );
      }
      result.addAllToScene();
      wake();
    })
    .catch(dispose);

  // CityArt preserves old bindings on failure, so only the first publication is bounded.
  function available() {
    if (signal.aborted) return false;
    if (!container || pending.size) {
      if (performance.now() > deadline) dispose();
      return false;
    }
    weather?.update();
    if (ready) return true;
    ready = true;
    for (const { mat, mesh } of parts)
      if (!mat.isReadyForSubMesh(mesh, mesh.subMeshes[0]!, true)) ready = false;
    if (!ready) {
      const now = performance.now();
      shaderWaitMs += Math.min(now - (shaderCheckedAt ?? now), SHADER_STEP_MAX_MS);
      shaderCheckedAt = now;
      if (shaderWaitMs >= SHADER_TIMEOUT_MS) dispose();
    }
    return ready;
  }

  function place(matrices: readonly Matrix[]) {
    if (active.length === matrices.length && active.every((m, i) => m === matrices[i])) return;
    const data = new Float32Array(matrices.length * 16);
    matrices.forEach((matrix, i) => matrix.copyToArray(data, i * 16));
    const styles = house ? houseStyles(matrices) : null;
    for (const { mesh, styled } of parts) {
      if (data.length) {
        mesh.thinInstanceSetBuffer('matrix', data, 16, true);
        if (styled) mesh.thinInstanceSetBuffer(HOUSE_STYLE, styles!, 4, true);
      }
      mesh.setEnabled(!!data.length);
    }
    active = matrices;
  }
  return { available, place, dispose, failed: () => signal.aborted };
}
