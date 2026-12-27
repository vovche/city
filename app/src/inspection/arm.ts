import type { DynamicObstacles } from '../drive/drive-arms';
import { FIRST_COACH } from './lane';
import { ARM_M, PIVOT_M, offset, type Heading } from './roadside';

export const OUTBOUND = -1;
export const RETURN = -2;
const LIFT_S = 1.15;
const END_OF_CONTACT = 0.918;

/** One moving arm shared by traffic, driver collision and drawing. The
 * railway deck exemption still belongs to the original crossings. */
export function createPostArm(stop: Heading, slot = OUTBOUND) {
  const a = offset(stop, PIVOT_M, 0),
    b = offset(stop, PIVOT_M - ARM_M, 0);
  const minX = Math.min(a.x, b.x),
    minZ = Math.min(a.z, b.z),
    maxX = Math.max(a.x, b.x),
    maxZ = Math.max(a.z, b.z);
  const body = { ...stop, ...offset(stop, PIVOT_M - ARM_M / 2, 0), length: 0.25, width: ARM_M };
  let lift = 0;
  let admitted: number | null = null;
  const raised = () => lift * lift * (3 - 2 * lift);
  return {
    slot,
    get closed() {
      return lift === 0;
    },
    get raised() {
      return raised();
    },
    get clearedCoach() {
      return lift >= END_OF_CONTACT && admitted !== null && admitted <= FIRST_COACH
        ? FIRST_COACH - admitted
        : null;
    },
    move(dt: number, open: boolean, permit: number | null) {
      admitted = permit;
      lift = Math.max(0, Math.min(1, lift + (open ? dt : -dt) / LIFT_S));
    },
    get down() {
      return lift < END_OF_CONTACT;
    },
    body,
    alongside(rail: DynamicObstacles | null): DynamicObstacles {
      return {
        // A following car must stop even while the preceding one has a green light.
        heldAtArm(id, index) {
          if (id !== slot) return rail?.heldAtArm?.(id, index) ?? false;
          return admitted !== index;
        },
        onDeck(id, x, z) {
          return id !== slot && !!rail?.onDeck(id, x, z);
        },
        forEachArm(x1, z1, x2, z2, visit) {
          rail?.forEachArm(x1, z1, x2, z2, visit);
          if (x1 > maxX || z1 > maxZ || x2 < minX || z2 < minZ) return;
          visit(slot, 'inspection', a.x, a.z, b.x, b.z, lift < END_OF_CONTACT, true);
        },
      };
    },
  };
}

export type PostArm = ReturnType<typeof createPostArm>;
