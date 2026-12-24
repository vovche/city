// `?debug=swatches`: every scanned surface on a board, to compare them with each other.
import type { PageCity } from './page-city';
import type { Session } from './session';

export async function showSwatches(s: Session, { renderer }: PageCity): Promise<void> {
  if (!s.params.debug.has('swatches')) return;
  const { createSurfaceSwatches } = await import('../render/city/surface-swatches');
  const { names, surface } = renderer.surfaces;
  renderer.add(createSurfaceSwatches(renderer.context, names, surface));
}
