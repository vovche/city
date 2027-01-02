// The flash and the sparks where a blow lands: white and gold for a hit, blue for a guard, dust from
// the floor. One small mesh, rebuilt while something burns.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Scene } from '@babylonjs/core/scene';
import type { FightEvent } from '../../fight/events';

export type SparkKind = 'hit' | 'heavy' | 'guard' | 'dust';

/** What flies where a blow or a body lands. */
export function sparkOf(event: FightEvent): SparkKind {
  if (event.type === 'guard') return 'guard';
  if (event.type === 'land') return 'dust';
  return event.type === 'hit' && event.heavy ? 'heavy' : 'hit';
}

const MOST = 90;
const GRAVITY = 5;
const DRAG = 4.2;
const KINDS: Record<SparkKind, { count: number; speed: number; spread: number; lifeS: number; wideM: number; tailS: number; colors: readonly (readonly [number, number, number])[]; flashM: number }> = {
  hit: { count: 11, speed: 4.2, spread: 0.9, lifeS: 0.24, wideM: 0.024, tailS: 0.04, colors: [[1, 0.93, 0.7], [1, 0.7, 0.25]], flashM: 0.24 },
  heavy: { count: 24, speed: 6.4, spread: 1, lifeS: 0.36, wideM: 0.032, tailS: 0.05, colors: [[1, 0.95, 0.8], [1, 0.62, 0.16], [1, 0.36, 0.12]], flashM: 0.42 },
  guard: { count: 9, speed: 3.4, spread: 1.3, lifeS: 0.2, wideM: 0.022, tailS: 0.035, colors: [[0.6, 0.85, 1], [0.35, 0.6, 1]], flashM: 0.2 },
  dust: { count: 12, speed: 1.5, spread: 2.2, lifeS: 0.5, wideM: 0.05, tailS: 0.03, colors: [[0.12, 0.12, 0.13]], flashM: 0 },
}; // prettier-ignore
/** A flash is a star of this many points and lives so long, s. */
const STAR = { points: 7, lifeS: 0.1 };

interface Spark {
  at: Vector3;
  going: Vector3;
  ageS: number;
  lifeS: number;
  wideM: number;
  tailS: number;
  color: readonly [number, number, number];
  /** A ray of a flash does not fly, it only grows out of its middle. */
  ray: boolean;
}

export interface Sparks {
  burst(kind: SparkKind, at: readonly number[], along: readonly number[]): void;
  frame(dt: number): void;
  dispose(): void;
}

export function createSparks(scene: Scene): Sparks {
  const mesh = new Mesh('arena/sparks', scene);
  const positions = new Float32Array(MOST * 4 * 3);
  const colors = new Float32Array(MOST * 4 * 4);
  const data = new VertexData();
  Object.assign(data, {
    positions,
    colors,
    indices: Array.from({ length: MOST }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => k + i * 4)).flat(),
  });
  data.applyToMesh(mesh, true);
  const material = new StandardMaterial('arena/marker-sparks', scene);
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  // A blow lands between two bodies: its flash is seen through them.
  material.depthFunction = Constants.ALWAYS;
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = 0.999;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  const live: Spark[] = [];
  const [across, view, tail] = [new Vector3(), new Vector3(), new Vector3()];

  const add = (spark: Spark): void => {
    if (live.length >= MOST) live.shift();
    live.push(spark);
  };
  return {
    burst(kind, [x, y, z], [dx, dy, dz]) {
      const { count, speed, spread, lifeS, wideM, tailS, colors: tones, flashM } = KINDS[kind];
      const rand = (): number => Math.random() * 2 - 1;
      for (let i = 0; i < count; i++) {
        const going = new Vector3(dx! + rand() * spread, dy! * 0.5 + rand() * spread * 0.8 + 0.25, dz! + rand() * spread); // prettier-ignore
        going.normalize().scaleInPlace(speed * (0.35 + Math.random() * 0.8));
        add({
          ...{
            at: new Vector3(x, y, z),
            going,
            ageS: 0,
            lifeS: lifeS * (0.6 + Math.random() * 0.6),
          },
          ...{ wideM: wideM * (0.6 + Math.random() * 0.8), tailS, color: tones[i % tones.length]!, ray: false }, // prettier-ignore
        });
      }
      if (!flashM) return;
      const toEye = (scene.activeCamera?.globalPosition ?? Vector3.Up()).subtract(new Vector3(x, y, z)).normalize(); // prettier-ignore
      const right = Vector3.Cross(toEye, Vector3.Up()).normalize();
      const up = Vector3.Cross(right, toEye);
      for (let i = 0; i < STAR.points; i++) {
        const turn = ((i + Math.random() * 0.5) / STAR.points) * 2 * Math.PI;
        const size = flashM * (0.6 + Math.random() * 0.8);
        const going = right
          .scale(Math.cos(turn) * size)
          .addInPlace(up.scale(Math.sin(turn) * size));
        add({ at: new Vector3(x, y, z).addInPlace(toEye.scale(0.05)), going, ageS: 0, lifeS: STAR.lifeS, wideM: size * 0.34, tailS: 1, color: tones[0]!, ray: true }); // prettier-ignore
      }
    },
    frame(dt) {
      if (!live.length) return mesh.setEnabled(false);
      const eye = scene.activeCamera!.globalPosition;
      const slow = Math.exp(-DRAG * dt);
      for (let i = live.length - 1; i >= 0; i--) {
        const spark = live[i]!;
        spark.ageS += dt;
        if (spark.ageS >= spark.lifeS) {
          live.splice(i, 1);
          continue;
        }
        if (spark.ray) continue;
        spark.going.scaleInPlace(slow);
        spark.going.y -= GRAVITY * dt;
        spark.at.addInPlace(spark.going.scale(dt));
      }
      positions.fill(0);
      live.forEach(({ at, going, ageS, lifeS, wideM, tailS, color, ray }, i) => {
        const left = 1 - ageS / lifeS;
        const long = ray ? 0.55 + 0.45 * (1 - left) : tailS;
        tail.copyFrom(going).scaleInPlace(ray ? long : -long);
        eye.subtractToRef(at, view);
        Vector3.CrossToRef(tail, view, across);
        across.normalize().scaleInPlace((wideM / 2) * left);
        const head = i * 12;
        // A ray is wide in the middle and sharp at its end, a spark the other way round.
        at.addToRef(across, view);
        view.toArray(positions, head);
        at.subtractToRef(across, view);
        view.toArray(positions, head + 3);
        at.addToRef(tail, view);
        view.toArray(positions, head + 6);
        view.toArray(positions, head + 9);
        for (let k = 0; k < 4; k++) {
          const fade = left * (k < 2 ? 1 : ray ? 0.2 : 0.1);
          colors.set([color[0] * fade, color[1] * fade, color[2] * fade, 1], i * 16 + k * 4);
        }
      });
      mesh.setEnabled(live.length > 0);
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
      mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
    },
    dispose: () => mesh.dispose(false, true),
  };
}
