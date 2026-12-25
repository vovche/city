// The schoolyard's spruces, planted where bell has them and drawn by the classic renderer, which
// has no forest (otherwise school-planting.ts).
import type { Scene } from '@babylonjs/core/scene';
import type { Quality } from '../render/quality-levels';
import { createCityTreeSystem } from '../render/volumetric-trees';
import { schoolGroundY, schoolTreePlaces } from './school-layout';
import { schoolToWorld, schoolYToWorld } from './school-world';

/** Scale of a single young spruce beside the full grown ones of the rows. */
const YOUNG = 0.8;

export interface SchoolTrees {
  setCamera(x: number, z: number): void;
  dispose(): void;
}

export function createSchoolTrees(scene: Scene, quality: Quality): SchoolTrees {
  const system = createCityTreeSystem(scene, {
    format: 'bell-trees',
    version: 1,
    species: ['spruce'],
    trees: schoolTreePlaces().map((place, i) => {
      const world = schoolToWorld(place.x, place.z);
      return [
        world.x,
        schoolYToWorld(schoolGroundY(place.x, place.z)),
        world.z,
        place.spruce ?? YOUNG,
        0,
        i * 2.4,
      ] as const;
    }),
  });
  system.setQuality(quality);

  return {
    setCamera(x, z) {
      system.setCameraPos(x, z);
      system.update();
    },
    dispose() {
      system.dispose();
    },
  };
}
