/// <reference lib="webworker" />
// Loads the file of a landmark model and answers with its page.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { resolveCachedBlob } from '../../../app/world-cache';
import type { CityPage } from '../page-format';
import { buildHero, type HeroQuery } from './hero-build';

export interface HeroRequest extends HeroQuery {
  request: number;
  url: string;
  bytes?: number | null | undefined;
}
export type HeroReply = { request: number; page: CityPage } | { request: number; error: string };

async function load(url: string, bytes?: number | null): Promise<ArrayBuffer> {
  const answer = (await resolveCachedBlob(url, undefined, bytes)) ?? (await fetch(url));
  if ('ok' in answer && !answer.ok) throw new Error(`${answer.status} ${url}`);
  return answer.arrayBuffer();
}

self.onmessage = async ({ data }: MessageEvent<HeroRequest>) => {
  const { request, url, bytes, ...query } = data;
  try {
    const page = await buildHero(await load(url, bytes), MeshoptDecoder, query);
    postMessage({ request, page } satisfies HeroReply, [page.vertices, page.indices]);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    postMessage({ request, error: text } satisfies HeroReply);
  }
};
