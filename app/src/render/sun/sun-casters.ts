// Which meshes throw a sun shadow. Asked when the shadow map is drawn again, not registered in
// advance: tiles, landmark models and trees come and go through different doors.
import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { classifyMesh, type MeshLayerId } from '../layer-families';
import { boxInSunView, type SunView } from './sun-view';

const CASTING_LAYERS: ReadonlySet<MeshLayerId> = new Set(['buildings', 'fences', 'props', 'trees']);
/**
 * Flat or tiny parts that sit on a wall which casts already, and wires thinner than a texel:
 * drawing them would cost a call and change nothing.
 */
const NO_SHADOW_OF_ITS_OWN =
  /(^|\/)(window|curtain|interior|glass|landmark_glass|seam|patch|panel_patch|plate_|sign_face|shop_sign|street_face|door_|grille|gas_|wire|vent_|house_trim|house_path|block_plinth|traffic_(red|amber|green)|step_|flashing)/;

interface Verdict {
  material: Material | null;
  casts: boolean;
}
const verdicts = new WeakMap<AbstractMesh, Verdict>();

interface CasterMetadata {
  cityLayer?: string;
  volumetricTree?: boolean;
  treeCanopy?: boolean;
}

function decide(mesh: AbstractMesh): boolean {
  const { material } = mesh;
  if (!(mesh instanceof Mesh) || !material || material.needAlphaBlending()) return false;
  if (mesh.skeleton || mesh.infiniteDistance) return false;
  const metadata = mesh.metadata as CasterMetadata | null | undefined;
  if (metadata?.volumetricTree) return true;
  if (NO_SHADOW_OF_ITS_OWN.test(material.name)) return false;
  const ancestors: string[] = [];
  for (let node = mesh.parent; node; node = node.parent) ancestors.push(node.name);
  const verdict = classifyMesh({
    name: mesh.name,
    materials: [material.name],
    ancestors,
    stampedLayer: metadata?.cityLayer,
    treeCanopy: metadata?.treeCanopy === true,
  });
  return verdict !== null && verdict.known && CASTING_LAYERS.has(verdict.layer);
}

/** Whether this mesh, drawn as it is now, belongs into the shadow map. */
export function castsSunShadow(mesh: AbstractMesh): boolean {
  let verdict = verdicts.get(mesh);
  if (!verdict || verdict.material !== mesh.material) {
    verdict = { material: mesh.material, casts: decide(mesh) };
    verdicts.set(mesh, verdict);
  }
  return verdict.casts;
}

/** Fills `out` with the visible casters whose shadow can fall into `view`. */
export function selectSunCasters(scene: Scene, view: SunView, out: Mesh[]): Mesh[] {
  out.length = 0;
  const mask = scene.activeCamera?.layerMask ?? -1;
  for (const mesh of scene.meshes) {
    if (!mesh.isVisible || !castsSunShadow(mesh) || (mesh.layerMask & mask) === 0) continue;
    if (!mesh.isEnabled() || !mesh.subMeshes?.length) continue;
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    if (boxInSunView(view, minimumWorld, maximumWorld)) out.push(mesh as Mesh);
  }
  return out;
}

/** Leaf cards are cut out by their picture; everything else casts its full shape. */
export function cutoutTexture(mesh: Mesh): BaseTexture | null {
  const material = mesh.material as
    (Material & { albedoTexture?: BaseTexture; diffuseTexture?: BaseTexture }) | null;
  if (!material?.needAlphaTesting()) return null;
  const texture = material.albedoTexture ?? material.diffuseTexture ?? null;
  return texture?.isReady() ? texture : null;
}
