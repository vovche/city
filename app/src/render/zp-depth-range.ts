// Range limit for the ZP depth pre-pass. The depth renderer re-draws every active mesh, which
// doubled the city's draw calls on `high`, but SSAO fades out by ZP_SSAO_FADE_END_M of view depth
// and the water SSR ray marches at most ZP_SSR_MAX_RAY_M, so only meshes near the camera (and the
// water surfaces SSR starts from) need depth. Pixels left out read as "sky" (depth 1), which both
// effects already treat as no occlusion / no hit.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { DepthRenderer } from '@babylonjs/core/Rendering/depthRenderer';

/** View depth where the ZP SSAO fall-off reaches zero, m (zp-postprocess `shade`). */
export const ZP_SSAO_FADE_END_M = 88;
/** Longest water SSR ray, m (zp-postprocess `waterMirror` maxDist). */
export const ZP_SSR_MAX_RAY_M = 60;
/** Meshes whose bounding sphere comes closer than this are drawn into the depth pre-pass, m. */
export const ZP_DEPTH_RANGE_M = ZP_SSAO_FADE_END_M + ZP_SSR_MAX_RAY_M;

interface RangeMesh {
  getBoundingInfo(): {
    boundingSphere: { centerWorld: { x: number; y: number; z: number }; radiusWorld: number };
  };
  material?: { name?: string } | null;
}

function isWaterSurface(mesh: RangeMesh): boolean {
  const name = mesh.material?.name ?? '';
  return name === 'water' || name === 'region_water';
}

/** Fills `out` with the meshes of `list[0..length)` whose bounds are within `rangeM` of `eye`. */
export function selectDepthMeshes<T extends RangeMesh>(
  list: readonly T[],
  length: number,
  eye: { x: number; y: number; z: number },
  rangeM: number,
  out: T[],
): T[] {
  out.length = 0;
  for (let i = 0; i < length; i++) {
    const mesh = list[i];
    if (!mesh) continue;
    const sphere = mesh.getBoundingInfo().boundingSphere;
    const c = sphere.centerWorld;
    const reach = rangeM + sphere.radiusWorld;
    const dx = c.x - eye.x;
    const dy = c.y - eye.y;
    const dz = c.z - eye.z;
    // The sphere is at hand, the name is two objects away: it is read for the far meshes only.
    if (dx * dx + dy * dy + dz * dz <= reach * reach || isWaterSurface(mesh)) out.push(mesh);
  }
  return out;
}

/** Restricts a depth renderer to the camera's near range (reuses one array per renderer). */
export function limitDepthRenderer(renderer: DepthRenderer, camera: Camera): void {
  const depthMap = renderer.getDepthMap();
  const selected: AbstractMesh[] = [];
  depthMap.getCustomRenderList = (_pass, defaultList, length) => {
    const eye = camera.globalPosition;
    return selectDepthMeshes(
      defaultList as readonly AbstractMesh[],
      length,
      eye,
      ZP_DEPTH_RANGE_M,
      selected,
    );
  };
}
