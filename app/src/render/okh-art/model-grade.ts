// The city image processing for the NB3 ShaderMaterials, as StandardMaterial applies it after fog.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Shaders/ShadersInclude/helperFunctions';
import '@babylonjs/core/Shaders/ShadersInclude/imageProcessingFunctions';

const grades = new WeakMap<Scene, Vector3>();

/** x: 0 ungraded, 1 grade here, 2 linear output for a grading post process. y, z: exposure, contrast. */
function read(scene: Scene, out: Vector3) {
  const ipc = scene.imageProcessingConfiguration;
  const mode = !ipc.isEnabled ? 0 : ipc.applyByPostProcess ? 2 : ipc.toneMappingEnabled ? 1 : 0;
  out.set(mode, ipc.exposure, ipc.contrast);
}

/** One live vector per scene, shared by its materials; bind it as the `grade` uniform. */
export function sceneGrade(scene: Scene) {
  let grade = grades.get(scene);
  if (!grade) {
    const created = (grade = new Vector3());
    grades.set(scene, created);
    scene.onBeforeRenderObservable.add(() => read(scene, created));
  }
  read(scene, grade);
  return grade;
}

// Babylon's own ACES and contrast code, compiled in once and switched by uniform (no recompiles).
export const GRADE_DECLARATIONS = /* glsl */ `
uniform vec3 grade;
#define EXPOSURE
#define CONTRAST
#define TONEMAPPING 2
#define exposureLinear grade.y
#define contrast grade.z
#include<helperFunctions>
#include<imageProcessingFunctions>
`;
export const GRADE_FRAGMENT = /* glsl */ `
  if(grade.x>1.5) c=toLinearSpace(c);
  else if(grade.x>.5) c=applyImageProcessing(vec4(toLinearSpace(c),1.)).rgb;
`;
