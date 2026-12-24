// Reads the hedges of the map package; packages from before `vegetation.bin` have none.
import type { HedgeRow } from './hedge-mesh';

export async function loadHedges(root: string): Promise<HedgeRow[]> {
  const manifest = await fetch(`${root}/chunks.json`);
  if (!manifest.ok) return [];
  const { vegetation } = (await manifest.json()) as { vegetation?: string };
  if (!vegetation) return [];
  // Both files are written together, so they share the mark of their version.
  const version = vegetation.split('?')[1];
  const response = await fetch(`${root}/hedges.json${version ? `?${version}` : ''}`);
  return response.ok ? ((await response.json()) as HedgeRow[]) : [];
}
