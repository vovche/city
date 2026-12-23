// Surface details of a hero car: thin panels laid over the shell in its (a, b) parameters —
// side glass, chrome strips, headlamps with DRL signatures, grille and intakes, the rear light
// bar, plates, door seams and handles, skirts, splitter and diffuser. Positions are given in body
// z (straight part) or as plan-width fractions on the rounded nose/tail.
import type { HeroBuilder } from './hero-builder';
import { bodyPatch, type PatchSpec } from './hero-body';
import { addHeroParts } from './hero-parts';
import { Slot } from './hero-slots';
import type { HeroSurface } from './hero-surface';

const SEAM_HALF_M = 0.0035;
const GLASS_LIFT_M = 0.002;
const TRIM_LIFT_M = 0.003;
const LAMP_LIFT_M = 0.004;
const SIGNATURE_LIFT_M = 0.007;

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};

export function addHeroDetails(builder: HeroBuilder, surface: HeroSurface): void {
  const { spec } = surface;
  const az = surface.aOfZ;
  const nose = surface.aOfCorner;
  const tail = (fraction: number): number => 3 - surface.aOfCorner(fraction);
  const patch = (p: Omit<PatchSpec, 'stepsA' | 'stepsB'> & Partial<PatchSpec>): void =>
    bodyPatch(builder, surface, { stepsA: 24, stepsB: 4, ...p });
  const fixed = (value: number) => (): number => value;
  /** Inverse of the body station: z of a straight-part station a. */
  const zOf = (a: number): number =>
    surface.bodyZ[0] + (a - 1) * (surface.bodyZ[1] - surface.bodyZ[0]);

  // Side glass: front door, rear door (top edge dips into the C-pillar kink).
  const frontGlass = [spec.cowlZ + 0.05, spec.bPillarZ - 0.035] as const;
  const rearGlass = [spec.bPillarZ + 0.035, spec.cPillarZ - 0.015] as const;
  patch({
    slot: Slot.glass,
    a0: az(frontGlass[0]),
    a1: az(frontGlass[1]),
    b0: fixed(2.07),
    b1: fixed(2.93),
    offset: GLASS_LIFT_M,
    stepsA: 30,
  });
  patch({
    slot: Slot.glass,
    a0: az(rearGlass[0]),
    a1: az(rearGlass[1]),
    b0: a => 2.07 + 0.6 * smooth(spec.cPillarZ - 0.3, spec.cPillarZ, zOf(a)),
    b1: fixed(2.93),
    offset: GLASS_LIFT_M,
    stepsA: 30,
  });
  // Chrome belt and roof-drip lines framing the glasshouse.
  patch({
    slot: Slot.chrome,
    a0: az(spec.cowlZ + 0.04),
    a1: az(spec.cPillarZ + 0.02),
    b0: fixed(2.95),
    b1: fixed(3.0),
    offset: TRIM_LIFT_M,
    stepsA: 40,
    stepsB: 1,
  });
  patch({
    slot: Slot.chrome,
    a0: az(spec.roofFrontZ - 0.25),
    a1: az(spec.cPillarZ + 0.06),
    b0: fixed(1.94),
    b1: fixed(2.02),
    offset: TRIM_LIFT_M,
    stepsA: 40,
    stepsB: 1,
  });
  // Cowl panel under the windshield.
  patch({
    slot: Slot.plastic,
    a0: az(spec.cowlZ - 0.09),
    a1: az(spec.cowlZ + 0.01),
    b0: fixed(0),
    b1: fixed(2.95),
    offset: 0.0015,
    stepsA: 3,
    stepsB: 12,
  });

  // Door shut lines and handles.
  for (const z of [spec.frontDoorZ, spec.bPillarZ, spec.rearDoorZ]) {
    patch({
      slot: Slot.well,
      a0: az(z - SEAM_HALF_M),
      a1: az(z + SEAM_HALF_M),
      b0: fixed(3.0),
      b1: fixed(7.45),
      offset: 0.0012,
      stepsA: 1,
      stepsB: 24,
    });
  }
  patch({
    slot: Slot.well,
    a0: az(spec.frontDoorZ),
    a1: az(spec.rearDoorZ),
    b0: fixed(7.42),
    b1: fixed(7.47),
    offset: 0.0012,
    stepsA: 30,
    stepsB: 1,
  });
  const handles = [spec.bPillarZ - 0.32, spec.rearDoorZ - 0.3];
  for (const z of handles) {
    patch({
      slot: Slot.well,
      a0: az(z - 0.095),
      a1: az(z + 0.095),
      b0: fixed(4.12),
      b1: fixed(4.5),
      offset: 0.0015,
      stepsA: 6,
      stepsB: 3,
    });
    patch({
      slot: Slot.gloss,
      a0: az(z - 0.085),
      a1: az(z + 0.085),
      b0: fixed(4.17),
      b1: fixed(4.42),
      offset: 0.007,
      stepsA: 6,
      stepsB: 3,
    });
    patch({
      slot: Slot.chrome,
      a0: az(z - 0.08),
      a1: az(z + 0.08),
      b0: fixed(4.19),
      b1: fixed(4.23),
      offset: 0.0085,
      stepsA: 6,
      stepsB: 1,
    });
  }
  // Hood shut lines (sides, along the belt keypoint) and trunk lid line.
  patch({
    slot: Slot.well,
    a0: nose(0.6),
    a1: az(spec.cowlZ - 0.09),
    b0: fixed(2.985),
    b1: fixed(3.025),
    offset: 0.0012,
    stepsA: 30,
    stepsB: 1,
  });
  if (!spec.hatch) {
    patch({
      slot: Slot.well,
      a0: az(spec.rearBaseZ + 0.04),
      a1: az(spec.rearBaseZ + 0.048),
      b0: fixed(0),
      b1: fixed(3.0),
      offset: 0.0012,
      stepsA: 1,
      stepsB: 12,
    });
    patch({
      slot: Slot.well,
      a0: az(spec.rearBaseZ + 0.04),
      a1: tail(0.5),
      b0: fixed(2.985),
      b1: fixed(3.025),
      offset: 0.0012,
      stepsA: 24,
      stepsB: 1,
    });
  }

  // Side skirts between the arches.
  const skirt0 = spec.archZ[0] + spec.archRadius + 0.005;
  const skirt1 = spec.archZ[1] - spec.archRadius - 0.005;
  patch({
    slot: Slot.gloss,
    a0: az(skirt0),
    a1: az(skirt1),
    b0: fixed(7.15),
    b1: fixed(8.0),
    offset: 0.002,
    stepsA: 30,
    stepsB: 3,
  });

  // Headlamps: swept housings wrapping the nose corner, a DRL blade along the top and an
  // L-shaped hook at the inner end, two projector modules.
  const lampIn = nose(0.4);
  const lampOut = az(spec.noseZ + spec.noseRound + 0.16);
  const lampSpan = (a: number): number => (a - lampIn) / (lampOut - lampIn);
  patch({
    slot: Slot.lamp,
    a0: lampIn,
    a1: lampOut,
    b0: fixed(4.07),
    b1: a => 5.25 - 0.75 * smooth(0.1, 1, lampSpan(a)),
    offset: LAMP_LIFT_M,
    stepsA: 30,
    stepsB: 6,
  });
  patch({
    slot: Slot.drl,
    a0: lampIn + 0.01,
    a1: lampOut - 0.01,
    b0: fixed(4.11),
    b1: fixed(4.2),
    offset: SIGNATURE_LIFT_M,
    stepsA: 30,
    stepsB: 1,
  });
  patch({
    slot: Slot.drl,
    a0: lampIn + 0.01,
    a1: lampIn + 0.04,
    b0: fixed(4.11),
    b1: fixed(5.12),
    offset: SIGNATURE_LIFT_M,
    stepsA: 2,
    stepsB: 6,
  });
  for (const [f0, f1] of [
    [0.52, 0.62],
    [0.68, 0.78],
  ] as const) {
    patch({
      slot: Slot.chrome,
      a0: nose(f0),
      a1: nose(f1),
      b0: fixed(4.35),
      b1: fixed(4.85),
      offset: 0.0055,
      stepsA: 4,
      stepsB: 3,
    });
  }

  // Grille: slim upper slot between the lamps, wide lower intake with slats, corner intakes.
  patch({
    slot: Slot.gloss,
    a0: 0,
    a1: nose(0.36),
    b0: fixed(4.3),
    b1: fixed(4.95),
    offset: 0.003,
    stepsA: 10,
    stepsB: 3,
  });
  patch({
    slot: Slot.chrome,
    a0: 0,
    a1: nose(0.36),
    b0: fixed(4.22),
    b1: fixed(4.28),
    offset: 0.0035,
    stepsA: 10,
    stepsB: 1,
  });
  patch({
    slot: Slot.plastic,
    a0: 0,
    a1: nose(0.52),
    b0: fixed(5.4),
    b1: a => 6.85 - 0.25 * smooth(0.2, 0.52, a),
    offset: 0.003,
    stepsA: 16,
    stepsB: 6,
  });
  for (let i = 0; i < 4; i++) {
    const b = 5.62 + i * 0.3;
    patch({
      slot: Slot.gloss,
      a0: 0,
      a1: nose(0.5) - 0.02 * i,
      b0: fixed(b),
      b1: fixed(b + 0.08),
      offset: 0.0055,
      stepsA: 12,
      stepsB: 1,
    });
  }
  // Corner intakes: slanted blades, taller towards the corner.
  const cornerIn = nose(0.68);
  const cornerOut = nose(0.94);
  const cornerT = (a: number): number => (a - cornerIn) / (cornerOut - cornerIn);
  patch({
    slot: Slot.gloss,
    a0: cornerIn,
    a1: cornerOut,
    b0: a => 6.2 - 0.45 * cornerT(a),
    b1: fixed(6.85),
    offset: 0.003,
    stepsA: 8,
    stepsB: 4,
  });
  patch({
    slot: Slot.drl,
    a0: cornerIn + 0.02,
    a1: cornerOut,
    b0: a => 6.2 - 0.45 * cornerT(a),
    b1: a => 6.26 - 0.45 * cornerT(a),
    offset: 0.005,
    stepsA: 6,
    stepsB: 1,
  });
  // Front plate on the intake, splitter band below.
  patch({
    slot: Slot.plate,
    a0: 0,
    a1: nose(0.31),
    b0: fixed(6.0),
    b1: fixed(6.5),
    offset: 0.008,
    stepsA: 6,
    stepsB: 2,
  });
  patch({
    slot: Slot.plastic,
    a0: 0,
    a1: az(skirt0 - 0.4),
    b0: fixed(7.2),
    b1: fixed(8.0),
    offset: 0.002,
    stepsA: 24,
    stepsB: 3,
  });

  // Rear: wrap-around lamps joined by a light bar, smoked centre panel, reflectors, plate.
  const tailOut = az(spec.tailZ - spec.tailRound - 0.14);
  const tailIn = tail(0.5);
  patch({
    slot: Slot.gloss,
    a0: tailIn,
    a1: 3,
    b0: fixed(4.1),
    b1: fixed(4.85),
    offset: 0.0025,
    stepsA: 10,
    stepsB: 3,
  });
  const tailTop = (a: number): number => 4.6 + 0.35 * smooth(tailOut, tailIn, a);
  patch({
    slot: Slot.lens,
    a0: tailOut,
    a1: tailIn,
    b0: fixed(4.08),
    b1: tailTop,
    offset: LAMP_LIFT_M,
    stepsA: 26,
    stepsB: 4,
  });
  // LED signature: a bright blade along the top, a second one lower in the lens, joined by the bar.
  patch({
    slot: Slot.tail,
    a0: tailOut + 0.01,
    a1: 3,
    b0: fixed(4.18),
    b1: fixed(4.34),
    offset: SIGNATURE_LIFT_M,
    stepsA: 36,
    stepsB: 1,
  });
  patch({
    slot: Slot.tail,
    a0: tailOut + 0.05,
    a1: tailIn - 0.01,
    b0: a => tailTop(a) - 0.24,
    b1: a => tailTop(a) - 0.1,
    offset: SIGNATURE_LIFT_M,
    stepsA: 26,
    stepsB: 1,
  });
  patch({
    slot: Slot.tail,
    a0: tailOut + 0.02,
    a1: tailOut + 0.05,
    b0: fixed(4.18),
    b1: a => tailTop(a) - 0.1,
    offset: SIGNATURE_LIFT_M,
    stepsA: 2,
    stepsB: 4,
  });
  // Bumper split line under the lamps.
  patch({
    slot: Slot.well,
    a0: az(spec.archZ[1] + spec.archRadius + 0.02),
    a1: 3,
    b0: fixed(5.42),
    b1: fixed(5.46),
    offset: 0.0012,
    stepsA: 30,
    stepsB: 1,
  });
  patch({
    slot: Slot.lens,
    a0: az(spec.tailZ - spec.tailRound - 0.05),
    a1: tail(0.85),
    b0: fixed(6.55),
    b1: fixed(6.66),
    offset: 0.004,
    stepsA: 8,
    stepsB: 1,
  });
  patch({
    slot: Slot.gloss,
    a0: tail(0.34),
    a1: 3,
    b0: fixed(5.68),
    b1: fixed(6.32),
    offset: 0.003,
    stepsA: 6,
    stepsB: 3,
  });
  patch({
    slot: Slot.plate,
    a0: tail(0.31),
    a1: 3,
    b0: fixed(5.74),
    b1: fixed(6.26),
    offset: 0.006,
    stepsA: 6,
    stepsB: 3,
  });
  // Diffuser band.
  patch({
    slot: Slot.plastic,
    a0: az(skirt1 + 0.42),
    a1: 3,
    b0: fixed(6.9),
    b1: fixed(8.0),
    offset: 0.002,
    stepsA: 24,
    stepsB: 4,
  });

  addHeroParts(builder, surface);
}
