/// <reference lib="webworker" />
// Unpacks the tree library away from the main thread.
import { loadTreeLibrary } from './tree-file';
import type { TreeLibrary } from './tree-library';

export interface TreesRequest {
  root: string;
  lean: boolean;
}
/** No library at the address: null. */
export type TreesReply = { data: TreeLibrary | null } | { error: string };

self.onmessage = async ({ data: { root, lean } }: MessageEvent<TreesRequest>) => {
  try {
    const data = await loadTreeLibrary(root, lean);
    const pictures = data ? Object.values(data.pictures).flat() : [];
    const buffers = data ? [data.vertices.buffer, data.indices.buffer] : [];
    postMessage({ data } satisfies TreesReply, [...buffers, ...pictures] as Transferable[]);
  } catch (error) {
    postMessage({ error: String(error) } satisfies TreesReply);
  }
};
