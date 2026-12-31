// The tracks of the station for tests: routes over them and trains without a picture.
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createCrossingDynamics, parseCrossingManifest } from '../../src/drive/crossing-dynamics';
import { routeFromPoints, type RailPoint } from '../../src/drive/rail-routes';

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
export function disposeScenes(): void {
  for (const scene of scenes.splice(0)) scene.dispose();
  for (const engine of engines.splice(0)) engine.dispose();
}
function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

/** The tracks of the station from north-west to south-east, as in crossings.json. */
export const TRACKS: Record<string, readonly [number, number][]> = {
  platform: [[1945.3, -690.1], [2002.8, -674.4], [2101.6, -647.2], [2203.3, -619.2], [2246.8, -606.4]],
  second: [[1946.6, -697.2], [2103.8, -655.3], [2208.7, -626.6], [2247.3, -615.8]],
  third: [[1948.5, -704.4], [2106.7, -661.2], [2205.7, -634.5], [2246, -623.7]],
  fourth: [[1946.5, -709.9], [2104, -667.5], [2204.4, -640.2], [2246.8, -628.4]],
  fifth: [[1948, -715.1], [2109.8, -671], [2205.5, -644.8], [2249.6, -632.6]],
  lane: [[1947.9, -728.4], [1973.6, -725], [2090.7, -693.1], [2114.5, -686], [2152.6, -674.6], [2200.3, -655.5], [2253.3, -633.6]],
}; // prettier-ignore

/** One of them, with a kilometre of straight track added at both ends. */
export function routeOn(name: string) {
  const points = TRACKS[name]!;
  const beyond = (a: readonly number[], b: readonly number[]): RailPoint => {
    const l = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
    return [b[0]! + ((b[0]! - a[0]!) / l) * 1000, 33, b[1]! + ((b[1]! - a[1]!) / l) * 1000];
  };
  return routeFromPoints([
    beyond(points[1]!, points[0]!),
    ...points.map(([x, z]): RailPoint => [x, 33, z]),
    beyond(points.at(-2)!, points.at(-1)!),
  ]);
}
const manifest = parseCrossingManifest({
  format: 'bell-okhtyrka-crossings',
  version: 1,
  crossings: [],
  rails: [{ id: 'any', points: [[0, 0, 0], [1, 0, 0]] }],
})!; // prettier-ignore
export const trainsOn = (tracks: string[], elapsed?: () => number) =>
  createCrossingDynamics(sceneFor(), manifest, tracks.map(routeOn), elapsed);
