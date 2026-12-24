// Who holds how much memory of the GPU. WebGL cannot tell, so every owner says it himself.

export type MemoryKind = 'pages' | 'arrays' | 'maps' | 'layers';

export interface MemoryRow {
  kind: MemoryKind;
  name: string;
  bytes: number;
}

export interface MemoryLedger {
  /** `bytes` is asked only when somebody looks. Returns the way out of the book. */
  add(kind: MemoryKind, name: string, bytes: () => number): () => void;
  /** Largest first. */
  rows(): MemoryRow[];
  total(): number;
}

export function createMemoryLedger(): MemoryLedger {
  const owners = new Set<{ kind: MemoryKind; name: string; bytes: () => number }>();
  return {
    add(kind, name, bytes) {
      const owner = { kind, name, bytes };
      owners.add(owner);
      return () => void owners.delete(owner);
    },
    rows: () =>
      [...owners]
        .map(({ kind, name, bytes }) => ({ kind, name, bytes: bytes() }))
        .sort((a, b) => b.bytes - a.bytes),
    total() {
      let sum = 0;
      for (const { bytes } of owners) sum += bytes();
      return sum;
    },
  };
}

/** Bytes of a texture; `perPixel` 4 for RGBA8, 1 for BC7 and ASTC 4x4, 0.5 for BC1 and ETC2 RGB. */
export function textureBytes(
  side: number,
  {
    layers = 1,
    perPixel = 4,
    mips = true,
  }: { layers?: number; perPixel?: number; mips?: boolean } = {},
): number {
  return Math.round(side * side * layers * perPixel * (mips ? 4 / 3 : 1));
}
