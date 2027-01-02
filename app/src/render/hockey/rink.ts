// The ice rink on the pitch of the stadium while it is winter, lit by its own lamps in the dark.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { boxBatch } from '../stadium-boxes';
import type { StadiumBuild } from '../stadium-build';
import { SHINE } from '../stadium-sheet';
import { createIceSheet } from './ice-sheet';
import { boards, createDoors, createGlass, nets } from './rink-frame';
import { benches, createHeaps, lamps, terraces } from './rink-side';

/** What the lamps of the masts add to everything about the ice, by the hour. */
const LAMPS = {
  day: { rink: 0.06, people: 0.06, bulbs: 0.15, ads: SHINE.paint },
  dusk: { rink: 0.3, people: 0.3, bulbs: 2.4, ads: 0.35 },
  night: { rink: 0.52, people: 0.52, bulbs: 3, ads: 0.55 },
} as const;
/** The ice is pale already, and the snow behind the boards is out of the light: they take less. */
const ICE_SHARE = 0.85;
const SNOW_SHARE = 0.25;

/** `ads`: the boards with advertisements stand in the same light. */
export function createRink(build: StadiumBuild, ads: StandardMaterial) {
  const { mesh: parent, height } = build;
  const scene = parent.getScene();
  const ice = createIceSheet(scene, parent);
  const solid = boxBatch();
  boards(solid.box);
  nets(solid.box);
  benches(solid.box);
  terraces(solid.box, height);
  const frame = solid.finish('rink/boards', scene, true);
  const doors = createDoors(scene, parent);
  const glow = boxBatch();
  lamps(glow.box, height);
  const lights = glow.finish('rink/lights', scene);
  for (const mesh of [frame, lights]) mesh.parent = parent;
  const snow = createHeaps(scene, parent, height);
  const clear = createGlass(scene, parent);
  const lit = [
    ...[ice.material, frame.material, snow.material, parent.material],
    ...doors.material(),
  ] as StandardMaterial[];
  // The stands are in the light of the lamps too (render/light/babylon-light-kinds.ts).
  parent.material!.name = 'rink/stands';
  let shown: keyof typeof LAMPS | '' = '';
  return {
    /** The lights of the masts: they fill what the sun leaves dark. */
    setTime(time: keyof typeof LAMPS): void {
      if (time === shown) return;
      shown = time;
      const { rink, bulbs, ads: paint } = LAMPS[time];
      for (const material of lit) material.emissiveColor.setAll(rink);
      ice.material.emissiveColor.setAll(rink * ICE_SHARE);
      (snow.material as StandardMaterial).emissiveColor.setAll(rink * SNOW_SHARE);
      (lights.material as StandardMaterial).emissiveColor.setAll(bulbs);
      ads.emissiveColor.setAll(paint);
    },
    /** How much the lamps add to a person on the ice. */
    people: (): number => LAMPS[shown || 'day'].people,
    doors: doors.step,
    dispose(): void {
      doors.dispose();
      for (const mesh of [ice.mesh, frame, lights, snow, clear]) mesh.dispose(false, true);
    },
  };
}
export type Rink = ReturnType<typeof createRink>;
