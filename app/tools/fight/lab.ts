// The ring without the town: to look at the moves of the fighters up close and frame by frame.
// `bun run dev:client`, then http://localhost:41060/tools/fight/lab.html?a=bairak&b=malva&seed=3
// `window.lab` steps it by hand: lab.pause = true; lab.advance(30); lab.orders[0] = {pressed: 'rp'}.
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import '../../src/render/babylon-side-effects';
import { createBodies } from '../../src/fight/body/bodies';
import { createBout } from '../../src/fight/bout';
import { parseFightClips } from '../../src/fight/clips';
import { NO_ORDERS, type Orders } from '../../src/fight/fighter';
import { createMind } from '../../src/fight/mind';
import { HEROES, temperOf } from '../../src/fight/roster';
import { createFighterFigure, loadFighter } from '../../src/render/fight/fighter-figure';
import { readPeopleFile } from '../../src/render/avatars/people-assets';

const TILE_M = 1;
const query = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas')!;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.3, 0.34, 0.4, 1);
const camera = new ArcRotateCamera('eye', 0, 1.35, 3.6, new Vector3(0, 0.95, 0), scene);
camera.fov = 0.8;
camera.minZ = 0.05;
camera.attachControl(canvas);
const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
sky.intensity = 0.75;
sky.groundColor = new Color3(0.35, 0.33, 0.32);
new DirectionalLight('sun', new Vector3(-0.5, -1, -0.6), scene).intensity = 0.7;
for (let x = -4; x < 4; x++)
  for (let z = -4; z < 4; z++) {
    const tile = CreateBox('tile', { width: TILE_M, depth: TILE_M, height: 0.1 }, scene);
    tile.position.set(x + 0.5, -0.05, z + 0.5);
    const paint = new StandardMaterial('tile', scene);
    paint.specularColor = Color3.Black();
    paint.diffuseColor = (x + z) % 2 ? new Color3(0.55, 0.57, 0.6) : new Color3(0.47, 0.49, 0.53);
    tile.material = paint;
  }

const hero = (key: string, usual: number) =>
  HEROES.find(({ id }) => id === query.get(key)) ?? HEROES[usual]!;
const heroes = [hero('a', 0), hero('b', 1)] as const;
const clips = parseFightClips(await readPeopleFile('fight.bin'));
const files = await Promise.all(heroes.map(({ look }) => loadFighter(look.body as 'man')));
const ring = { x: 0, y: 0, z: 0, yaw: 0 };
const figures = heroes.map(({ look }, i) =>
  createFighterFigure(scene, files[i]!, look, [0xc4232b, 0x1f58b8][i]!, ring, i),
);
const bout = createBout(clips);
const bodies = createBodies(clips, [figures[0]!.bones, figures[1]!.bones]);
const seed = Number(query.get('seed') ?? 1);
const minds = ([0, 1] as const).map(i =>
  createMind(i, temperOf(heroes[i]!, 'hard'), seed + i * 97),
);

const lab = {
  pause: query.has('pause'),
  /** Null = the mind of that fighter decides. */
  orders: [null, null] as (Partial<Orders> | null)[],
  bout,
  bodies,
  camera,
  /** Lets so many sixtieths pass and draws the last one. */
  advance(frames: number) {
    for (let f = 0; f < frames; f++) {
      bout.step(
        [0, 1].map(i => {
          const own = lab.orders[i];
          if (!own) return minds[i]!(bout);
          const now = { ...NO_ORDERS, ...own };
          // A key is pressed once.
          lab.orders[i] = { ...own, pressed: null, side: 0, dash: 0 };
          return now;
        }) as [Orders, Orders],
      );
      const events = bout.events.splice(0);
      bodies.frame(bout.fighters, bout, events, 1 / 60);
    }
    const [a, b] = bout.fighters;
    camera.target.set((a.x + b.x) / 2, 0.95, (a.z + b.z) / 2);
    figures.forEach((figure, i) => figure.draw(bodies.bodies[i]!));
    scene.render();
  },
};
Object.assign(window, { lab });
engine.runRenderLoop(() => {
  if (!lab.pause) lab.advance(1);
});
