// One light for what Babylon still draws on pages: cars, people, trains, barriers, dust. Installed
// before their materials exist, so nothing compiles twice; classic mode and the editor never see it.
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { CityRenderer } from '../city/city-renderer';
import { UNIT, type SharedMap } from '../city/texture-units';
import { createGroundShades, type GroundShades } from './babylon-light-shades';
import { createFrameBlock } from './frame-block';
import { setPageLight } from './page-light-state';
import { LIGHT_SAMPLERS_GLSL } from './light-glsl';
import { lightClassOf } from './babylon-light-kinds';
import { PAGE_LIGHT_PLUGIN, PageLightPlugin, type ProgramBinder } from './babylon-light-plugin';

/** The shared maps the light functions read. */
const MAPS = (Object.keys(UNIT) as SharedMap[]).filter(name => LIGHT_SAMPLERS_GLSL.includes(name));
/**
 * Babylon numbers its textures from 0 and needs three or four; the shared maps sit at the other end
 * of the sixteen units every WebGL2 device has, so neither ever moves the other.
 */
const LAST_UNIT = 15;
export const babylonUnit = (name: SharedMap): number => LAST_UNIT - MAPS.indexOf(name);

export interface BabylonLight extends ProgramBinder {
  /** What the moving things do to the ground; null until `join`. */
  readonly shades: GroundShades | null;
  /** From here on the maps and the block of this renderer light everything. */
  join(renderer: CityRenderer): void;
}

export function installBabylonLight(scene: Scene, lean: boolean): BabylonLight {
  const { _gl: gl } = scene.getEngine() as unknown as { _gl: WebGL2RenderingContext };
  // Babylon may draw behind the loading screen before the town has its own block: an empty one
  // stands at the same place until then.
  const nothing = createFrameBlock(gl);
  nothing.bind();
  const wired = new WeakSet<WebGLProgram>();
  let shades: GroundShades | null = null;

  const light: BabylonLight = {
    lean,
    get shades() {
      return shades;
    },
    connect(program) {
      if (wired.has(program)) return;
      wired.add(program);
      nothing.connect(program);
      // Babylon has just put the program in use; GL skips a sampler the program does not have.
      for (const name of MAPS)
        gl.uniform1i(gl.getUniformLocation(program, name), babylonUnit(name));
    },
    join(renderer) {
      renderer.add((shades = createGroundShades(renderer.context)));
      renderer.onDrawn(() => {
        for (const name of MAPS) renderer.bindMap(name, babylonUnit(name));
      });
    },
  };

  setPageLight(scene, light);
  const lit = (material: Material): boolean =>
    material.getScene() === scene &&
    lightClassOf(material.name).kind !== 'none' &&
    (material instanceof StandardMaterial || material instanceof PBRMaterial);
  RegisterMaterialPlugin(PAGE_LIGHT_PLUGIN, material =>
    lit(material) ? new PageLightPlugin(material, light) : null,
  );
  // The player's own body is made with the camera, before the town.
  for (const material of scene.materials)
    if (lit(material) && !material.pluginManager?.getPlugin(PAGE_LIGHT_PLUGIN))
      new PageLightPlugin(material, light);
  scene.onDisposeObservable.addOnce(() => {
    setPageLight(scene, null);
    nothing.dispose();
  });
  return light;
}
