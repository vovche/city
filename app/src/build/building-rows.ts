import { sha256Hex } from '../app/sha256';
import type { BuildOptions } from './editor-types';

// The pinned map predates null entries for driveRails. Only extend the exact published
// combination of IDs, addresses and collision rows. A different order could edit the wrong house.
const LEGACY_ROWS = '32b1cdb037355ae4c3418a2234606624b9e1eab5b55ce3fd8d45b4419038383e';

/** After readProblem has validated the IDs. Never modify the shared package. */
export function alignBuildingRows(world: BuildOptions['world'], buildings: number[][]) {
  const ids = world.buildingIds as (string | null)[];
  if (ids.length === buildings.length) return { world, ids };
  const addresses = world.buildingAddresses;
  if (!Array.isArray(addresses) || ids.length >= buildings.length) return null;
  const bytes = new TextEncoder().encode(JSON.stringify([ids, addresses, buildings]));
  if (sha256Hex(bytes) !== LEGACY_ROWS) return null;
  const rails = new Array<null>(buildings.length - ids.length).fill(null);
  const buildingIds = ids.concat(rails);
  return {
    world: { ...world, buildingIds, buildingAddresses: addresses.concat(rails) },
    ids: buildingIds,
  };
}
