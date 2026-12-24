/// <reference lib="webworker" />
// Loads a tile file, or takes it from the cache of the browser, and answers with a page.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { HttpError, resolveCachedBlob } from '../../app/world-cache';
import { buildPage, builtBuffers, type BuiltPage } from './page-build';
import type { PackOptions } from './page-pack';

export interface PageRequest extends PackOptions {
  request: number;
  url: string;
  bytes?: number | null | undefined;
}

export type PageReply =
  { request: number; built: BuiltPage } | { request: number; error: string; status?: number };

async function load(url: string, bytes?: number | null): Promise<ArrayBuffer> {
  const blob = await resolveCachedBlob(url, undefined, bytes);
  const response = blob ?? (await fetch(url));
  if ('ok' in response && !response.ok) throw new HttpError(response.status, url);
  return response.arrayBuffer();
}

self.onmessage = async ({ data }: MessageEvent<PageRequest>) => {
  const { request, url, bytes, ...options } = data;
  try {
    const built = await buildPage(await load(url, bytes), MeshoptDecoder, options);
    postMessage({ request, built } satisfies PageReply, [...new Set(builtBuffers(built))]);
  } catch (error) {
    const reply: PageReply = {
      request,
      error: error instanceof Error ? error.message : String(error),
      ...(error instanceof HttpError && { status: error.status }),
    };
    postMessage(reply);
  }
};
