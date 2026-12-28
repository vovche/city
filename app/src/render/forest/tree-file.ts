// Downloads the tree library; runs in a worker.
import { loadTrees, TREE_BARK_LAYERS, TREE_LEAF_LAYERS } from './tree-format';
import { readLibrary, type TreeLibrary } from './tree-library';

/** Pixels per side: phones do with half of everything, and the relief of leaves is soft anyway. */
const [LEAN_LEAVES, LEAN_BARK, RELIEF] = [512, 256, 512];

async function picture(url: string, size?: number): Promise<ImageBitmap | null> {
  const response = await fetch(url);
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
  return createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    ...(size && { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' as const }),
  });
}

async function pictures(
  url: (n: number) => string,
  most: number,
  size?: number,
): Promise<ImageBitmap[]> {
  const all = await Promise.all(Array.from({ length: most }, (_, n) => picture(url(n), size)));
  const missing = all.indexOf(null);
  return (missing < 0 ? all : all.slice(0, missing)) as ImageBitmap[];
}

/** Null when there is no library at this address. */
export async function loadTreeLibrary(root: string, lean: boolean): Promise<TreeLibrary | null> {
  // An own look first: a host may answer every address with its start page.
  const answer = await fetch(`${root}/trees.json`);
  if (!answer.ok || !answer.headers.get('content-type')?.includes('json')) return null;
  const none = Promise.resolve([] as ImageBitmap[]);
  const [shapes, ...sets] = await Promise.all([
    loadTrees(`${root}/`, !lean, answer),
    pictures(n => `${root}/leaves-${n}.webp`, TREE_LEAF_LAYERS, lean ? LEAN_LEAVES : undefined),
    lean ? none : pictures(n => `${root}/leaves-${n}-n.webp`, TREE_LEAF_LAYERS, RELIEF),
    pictures(n => `${root}/bark-${n}.webp`, TREE_BARK_LAYERS, lean ? LEAN_BARK : undefined),
  ]);
  const [leaves, leafNormals, trunks] = sets as [ImageBitmap[], ImageBitmap[], ImageBitmap[]];
  return readLibrary(shapes, { leaves, leafNormals, barks: trunks });
}
