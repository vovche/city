// Starts grass, flowers and bushes around the player; `zpOff=cover` leaves them out.
import { addCover } from '../render/cover/add-cover';
import type { WorldSource } from '../render/world';
import type { PageCity } from './page-city';
import type { Session } from './session';

export function startCover(
  s: Session,
  city: PageCity,
  { chunks = [] }: WorldSource,
  vegetation?: string,
): void {
  if (new URLSearchParams(location.search).get('zpOff')?.split(',').includes('cover')) return;
  void addCover(s, city, chunks, vegetation).catch(error => console.warn('cover', error));
}
