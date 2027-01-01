import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { seasonNow } from '../season/state';
import type { StadiumBuild } from './stadium-build';
import type { CrowdData } from './avatars/crowd-data';
import { rigOf } from './avatars/crowd-data';
import { createCrowdRenderer, ROW_FLOATS } from './avatars/crowd-renderer';
import { levelOf } from './avatars/crowd-format';
import { createCrowdPose, createCrowdRig, writeCrowdPose } from './avatars/crowd-pose';
import type { PeopleClips } from './avatars/people-clips';
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import { dress } from './avatars/crowd-wardrobe';

/** A place in the stands, in metres of the stadium; `side` 1 is the main stand. */
export interface FanPlace {
  x: number;
  y: number;
  z: number;
  side: number;
}
const COLUMNS = 8;
/** Every seat of both stands. */
export function standPlaces({ wide }: Pick<StadiumBuild, 'wide'>): FanPlace[] {
  const places: FanPlace[] = [];
  for (const side of [-1, 1])
    for (let r = 0; r < (side === 1 ? 7 : 5); r++)
      for (let block = -2; block <= 2; block++)
        for (let col = 0; col < COLUMNS; col++)
          places.push({
            x: block * 12 + (col - 3.5) * 1.35,
            y: 0.56 + r * 0.44,
            z: side * (wide + 4.8 + r * 0.91),
            side,
          });
  return places;
}

/** `colors`: what the fans of the two teams wear, by the side of the pitch. */
export function stadiumFans(
  build: StadiumBuild,
  data: CrowdData,
  clips: PeopleClips,
  places = standPlaces(build),
  colors: readonly [number, number] = [0x8850d1, 0xff8000],
) {
  const variants = PEOPLE_VARIANTS.filter(
    v => v.shape === 'manSlim' || v.shape === 'womanSlim' || v.shape === 'manFull',
  );
  const rigs = new Map<number, ReturnType<typeof createCrowdRig>>();
  const crowd = createCrowdRenderer(build.mesh.getScene(), data, {
    name: 'ped-crowd-fans',
    rows: places.length,
  });
  const seats: (() => void)[] = [];
  const angle = build.mesh.rotation.y;
  let roar = false,
    clock = 0;
  crowd.beginList();
  for (const place of places) {
    const { side } = place;
    const row = seats.length;
    const seed = (row * 197 + 113) % 809;
    const variant = variants[seed % variants.length]!;
    const index = data.manifest.shapes.findIndex(s => s.key === variant.shape);
    const shape = data.manifest.shapes[index]!;
    if (!rigs.has(index)) rigs.set(index, createCrowdRig(rigOf(data, index), clips));
    const rig = rigs.get(index)!;
    const pose = createCrowdPose();
    const look = dress(
      {
        id: seed,
        variant,
        look: seed % 2 ? 'a' : 'b',
        habit: 'plain',
        running: false,
        evening: false,
      },
      shape,
    );
    if (seed % 4 === 0) {
      look.palette[1] = colors[side === 1 ? 1 : 0];
      // By winter the shirt is under a coat.
      if (seasonNow.winter) look.palette[8] = look.palette[1]!;
    }
    crowd.setLook(row, look, shape);
    for (const part of look.parts) crowd.add(levelOf(shape.parts[part]!, 2), row);
    const { x, z } = build.point(place.x + ((seed % 5) - 2) * 0.12, place.z);
    pose.x = x;
    pose.z = z;
    pose.y = build.mesh.position.y + place.y;
    pose.scale = variant.heightM / shape.heightM;
    const yaw = angle + (side === 1 ? Math.PI : 0) + ((seed % 7) - 3) * 0.08;
    pose.root[1] = Math.sin(yaw / 2);
    pose.root[3] = Math.cos(yaw / 2);
    seats.push(() => {
      pose.act = roar ? (seed % 3 ? 'cheer' : 'wave_both') : seed % 7 ? 'sit_bench' : 'clap';
      pose.actWeight = 1;
      pose.actS = clock + seed * 0.235;
      writeCrowdPose(rig, pose, crowd.rows, row * ROW_FLOATS);
    });
  }
  crowd.endList();
  const share = Math.ceil(seats.length / 4);
  let next = 0,
    group = 0;
  return {
    frame(now: number, loud: boolean) {
      if (now < next && loud === roar) return;
      clock = now / 1000;
      const all = next === 0 || loud !== roar;
      roar = loud;
      next = now + (loud ? 65 : 130);
      const from = all ? 0 : share * (group++ % 4),
        to = all ? seats.length : Math.min(seats.length, from + share);
      for (let i = from; i < to; i++) seats[i]!();
      crowd.uploadRows(from, to);
    },
    /** Light of lamps the town knows nothing of. */
    setLamp(lamp: number): void {
      (crowd.mesh.material as StandardMaterial).emissiveColor.setAll(lamp);
    },
    dispose: () => crowd.dispose(),
  };
}
