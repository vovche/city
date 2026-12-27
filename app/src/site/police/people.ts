// What the people of the station do: the duty officer, the officer of the processing room, the
// guard of the corridor, one at the guard post, the other detained and a woman waiting.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { remembranceStart } from '../../calendar/remembrance';
import type { ClipName } from '../../render/avatars/people-clips';
import { createFigures, type Cast, type Figure } from './figures';
import { BUNK_TOP_M, CELL_ITEMS, CELL_WIDTH_M, MINE } from './plan';

const CAST: readonly Cast[] = [
  { officer: true, woman: true, seed: 3 },
  { officer: true, seed: 0 },
  { officer: true, seed: 1 },
  { officer: true, seed: 2 },
  { officer: false, seed: 4 },
  { officer: false, seed: 1 },
  { officer: false, seed: 3 },
  { officer: false, woman: true, seed: 2 },
];
const CORRIDOR_V = 5.9;
/** Where the guard walks between, and stands to watch the player's cell. */
const BEAT = [2, 12];
const WATCH = { u: MINE * CELL_WIDTH_M + 1.4, v: CORRIDOR_V };

/** What the story asks of the officers right now. */
export type Duty = 'calm' | 'desk' | 'photo' | 'lead' | 'meal' | 'open';

export interface People {
  meshes: Mesh[];
  duty(next: Duty): void;
  /** The guard walks behind the prisoner. */
  follow(u: number, v: number): void;
  step(dt: number, floorY: number): void;
  dispose(): void;
}

export async function createPeople(scene: Scene): Promise<People> {
  const figures = await createFigures(scene, CAST);
  const [desk, clerk, guard, post, sleeper, walker, sitter, visitor] = figures.list as [
    Figure, Figure, Figure, Figure, Figure, Figure, Figure, Figure,
  ]; // prettier-ignore
  const put = (f: Figure, u: number, v: number, du: number, dv: number, lift = 0): void => {
    Object.assign(f, { u, v, lift });
    f.face(du, dv);
  };
  const bench = (f: Figure, cell: number): void => {
    put(f, cell * CELL_WIDTH_M + CELL_ITEMS.bench.u0 + 0.2, 8.7, -1, 0);
    f.clip = 'sit_bench';
  };
  put(desk, 12.6, 2.5, -1, 0);
  put(clerk, 16.4, 2.6, -1, -1);
  put(guard, BEAT[0]!, CORRIDOR_V, 1, 0);
  put(post, 18, 9.75, 0, -1);
  put(sleeper, CELL_ITEMS.bunk.u0 + 0.42, 9.3, 0, -1, BUNK_TOP_M);
  sleeper.clip = 'lie_bunk';
  put(walker, 2 * CELL_WIDTH_M + 2, 8, 0, -1);
  bench(sitter, 3);
  put(visitor, 5.3, 2.2, 1, 0);
  visitor.clip = 'sit_bench';
  post.clip = 'sit_bench';

  let duty: Duty = 'calm';
  let t = 0;
  let beat = 1;
  let rest = 0;
  let behind = { u: 0, v: 0 };
  const cycle = (period: number, list: readonly (ClipName | null)[]): ClipName | null =>
    list[Math.floor(t / period) % list.length]!;

  const patrol = (dt: number): void => {
    if (rest > 0) {
      rest -= dt;
      guard.clip = rest > 1.5 ? 'think' : null;
      return;
    }
    if (guard.walk(BEAT[beat]!, CORRIDOR_V, dt, 0.8)) {
      beat = 1 - beat;
      rest = 4;
    }
  };

  return {
    meshes: figures.meshes,
    duty(next) {
      duty = next;
    },
    follow(u, v) {
      behind = { u, v };
    },
    step(dt, floorY) {
      if (remembranceStart(Date.now()) !== null) return figures.frame(dt, floorY);
      t += dt;
      desk.clip =
        duty === 'desk' ? cycle(2.2, ['talk', 'nod_yes']) : cycle(5, [null, 'think', 'talk', null]);
      desk.face(-1, 0);
      if (duty === 'photo') {
        if (clerk.walk(15.7, 2.6, dt)) {
          clerk.face(0, -1);
          clerk.clip = cycle(2.5, ['point', null]);
        }
      } else if (clerk.walk(16.6, 2.6, dt)) {
        clerk.face(-1, -0.4);
        clerk.clip = cycle(6, ['talk', null, 'nod_yes', null]);
      }

      if (duty === 'lead') {
        guard.clip = null;
        if (Math.hypot(behind.u - guard.u, behind.v - guard.v) > 0.9)
          guard.walk(behind.u, behind.v, dt, 1.6);
      } else if (duty === 'meal' || duty === 'open') {
        if (guard.walk(WATCH.u + 1, WATCH.v, dt, 1.4)) {
          guard.face(0, 1);
          guard.clip = duty === 'meal' ? cycle(3, ['point', 'nod_yes', null]) : null;
        }
      } else patrol(dt);

      post.clip = cycle(9, ['sit_bench', 'sit_eat', 'sit_bench']);
      // The one on the bunk sits up now and then.
      if (Math.floor(t / 22) % 2 === 0) {
        put(sleeper, CELL_ITEMS.bunk.u0 + 0.42, 9.3, 0, -1, BUNK_TOP_M);
        sleeper.clip = 'lie_bunk';
      } else bench(sleeper, 0);
      const pace = Math.floor(t / 14) % 3;
      if (pace === 0) {
        const at = Math.floor(t / 2.6) % 2;
        if (walker.walk(2 * CELL_WIDTH_M + (at ? 3 : 1), 7.6, dt, 0.8)) walker.face(0, -1);
        walker.clip = null;
      } else if (walker.walk(2 * CELL_WIDTH_M + 2, 8, dt, 0.8)) {
        walker.face(0, -1);
        walker.clip = pace === 1 ? 'jumping_jacks' : cycle(4, ['think', 'shrug', null]);
      }
      sitter.clip = 'sit_bench';
      figures.frame(dt, floorY);
    },
    dispose: () => figures.dispose(),
  };
}
