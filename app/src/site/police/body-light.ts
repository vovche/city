// The town is lit by the hour even while it is not drawn, and the bodies with it: under the lamps
// of the house they get a light of their own.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';

/** Every body of the house and the player's: see site/indoor/view.ts. */
const BODY_MESHES = 'ped-crowd-player';
/** Light of the lamps on a body, share of its colour, linear. */
const LAMPS = { day: 0.1, night: 0.55 };

export function createBodyLight(scene: Scene, night: () => boolean) {
  const lit = new Map<StandardMaterial, Color3>();
  const restore = (): void => {
    for (const [material, was] of lit) material.emissiveColor = was;
    lit.clear();
  };
  return {
    apply(): void {
      const level = night() ? LAMPS.night : LAMPS.day;
      for (const mesh of scene.meshes) {
        const material = mesh.material as StandardMaterial | null;
        if (!material || !mesh.name.startsWith(BODY_MESHES)) continue;
        if (!lit.has(material)) lit.set(material, material.emissiveColor);
        material.emissiveColor = new Color3(level, level, level);
      }
    },
    restore,
  };
}
