// What a machine starts with, from a quick look at it. The governor corrects a wrong guess.
// Pure; `readMachine` in machine-look.ts collects the facts.
import type { Quality } from '../quality-levels';

export interface MachineFacts {
  /** Name of the GPU, empty where the browser hides it. */
  gpu: string;
  /** The main pointer is a finger. */
  touch: boolean;
  /** GB as the browser tells it (8 at most), or null. */
  memoryGb: number | null;
  threads: number;
  pixelRatio: number;
}

export type TierName = 'weakPhone' | 'phone' | 'laptop' | 'desktop';

export interface MachineTier {
  name: TierName;
  /** Quality when the player has not chosen one. */
  quality: Quality;
  /** Render pixels per CSS pixel at the start, capped by those of the screen. */
  pixels: number;
  /** Shortest time a frame is shown, ms: 33 holds a weak phone at an even 30. */
  frameMs: number;
  /** Side of a scanned surface and of its relief, pixels. */
  surfacePixels: number;
  reliefPixels: number;
  /** GPU memory of the pages, MB. */
  pagesMb: number;
  /** Bytes sent to the GPU per frame while the game runs. */
  uploadBytes: number;
  /** Good windows of two seconds before the governor gives something back. */
  patience: number;
}

const KB = 1024;
export const TIERS: Record<TierName, MachineTier> = {
  weakPhone: {
    name: 'weakPhone',
    quality: 'low',
    pixels: 1,
    frameMs: 33,
    surfacePixels: 256,
    reliefPixels: 128,
    pagesMb: 48,
    uploadBytes: 256 * KB,
    patience: 30,
  },
  phone: {
    name: 'phone',
    quality: 'low',
    pixels: 1.35,
    frameMs: 16,
    surfacePixels: 512,
    reliefPixels: 256,
    pagesMb: 80,
    uploadBytes: 256 * KB,
    patience: 30,
  },
  laptop: {
    name: 'laptop',
    quality: 'medium',
    pixels: 2,
    frameMs: 16,
    surfacePixels: 1024,
    reliefPixels: 512,
    pagesMb: 160,
    uploadBytes: 512 * KB,
    patience: 6,
  },
  desktop: {
    name: 'desktop',
    quality: 'high',
    pixels: 2,
    frameMs: 6,
    surfacePixels: 1024,
    reliefPixels: 512,
    pagesMb: 320,
    uploadBytes: 1024 * KB,
    patience: 5,
  },
};

const number = (text: string, pattern: RegExp): number => Number(pattern.exec(text)?.[1] ?? NaN);

/** Phones and tablets whose GPU is known to be slow. */
function isWeakPhone({ gpu, memoryGb }: MachineFacts): boolean {
  if (memoryGb !== null && memoryGb <= 3) return true;
  const adreno = number(gpu, /adreno.*?(\d{3})/i);
  if (adreno) return adreno < 640 || (adreno >= 700 && adreno < 720);
  const mali = number(gpu, /mali-[gt](\d+)/i);
  // Mali-G31 ... G68 are the small ones; G71, G72, G76 are old; three digits are new and large.
  if (mali) return mali < 77 || (mali >= 300 && mali < 615);
  return /powervr|mali-4|vivante|videocore/i.test(gpu);
}

/** Cards with memory of their own, and Apple's large ones. */
const DISCRETE = /geforce|rtx|gtx|quadro|radeon (rx|pro)|arc\(tm\) [ab]\d|apple m\d/i;

export function pickTier(facts: MachineFacts): MachineTier {
  if (facts.touch) return isWeakPhone(facts) ? TIERS.weakPhone : TIERS.phone;
  // Integrated graphics, few threads or a hidden name: rather start modest.
  return DISCRETE.test(facts.gpu) && facts.threads > 4 ? TIERS.desktop : TIERS.laptop;
}

/**
 * The same machine at the quality the player asked for. Low on a desktop draws like a phone but
 * without its limits; a phone that must show medium keeps its memory and its upload limits.
 */
export function tierFor(tier: MachineTier, quality: Quality): MachineTier {
  if (quality === tier.quality) return tier;
  const surfaces = quality === 'low' ? TIERS.phone : TIERS.laptop;
  const { surfacePixels, reliefPixels } = surfaces;
  if (quality === 'low') return { ...tier, quality, pixels: 1, surfacePixels, reliefPixels };
  return { ...tier, quality, pixels: Math.max(tier.pixels, 1.5), surfacePixels, reliefPixels };
}
