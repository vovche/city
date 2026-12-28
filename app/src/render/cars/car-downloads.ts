import type { CarOrder, CarsRequest } from './car-worker';

type Download =
  { order: CarOrder; bytes: ArrayBuffer | null } | { order: CarOrder; error: unknown };

const FILES_AHEAD = 3;
const LEAN_FILES_AHEAD = 2;

/** Start fetching during procedural models. Only the bytes arrive out of order. */
export async function* carDownloads(
  { orders, finest }: Pick<CarsRequest, 'orders' | 'finest'>,
  request: (url: string) => Promise<Response> = url => fetch(url),
): AsyncGenerator<Download> {
  const read = async (order: CarOrder): Promise<Download> => {
    try {
      const response = await request(order.url!);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { order, bytes: await response.arrayBuffer() };
    } catch (error) {
      return { order, error };
    }
  };

  const files = orders.filter(order => !order.hero);
  const pending = files.splice(0, finest ? LEAN_FILES_AHEAD : FILES_AHEAD).map(read);
  for (const order of orders) {
    if (order.hero) {
      yield { order, bytes: null };
      continue;
    }
    const file = await pending.shift()!;
    if (files.length) pending.push(read(files.shift()!));
    yield file;
  }
}
