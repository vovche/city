// Reads `vegetation.bin` of the map package: planes of bytes, plants in the order of the cells.
import { LOOK_DRY, type PlantRow } from './plants';

const MAGIC = 0x31474556;
const HEADER_BYTES = 20;
const HEIGHT_STEP_M = 0.2;

/** `groundAt` gives the height of the ground, which the file leaves out. */
export function readVegetation(
  file: ArrayBuffer,
  groundAt: (x: number, z: number) => number,
): PlantRow[] {
  const view = new DataView(file);
  if (file.byteLength < HEADER_BYTES || view.getUint32(0, true) !== MAGIC)
    throw new Error('vegetation.bin: not a file of plants');
  const cell = view.getUint16(4, true);
  const side = view.getUint16(6, true);
  const x0 = view.getInt32(8, true);
  const z0 = view.getInt32(12, true);
  const count = view.getUint32(16, true);
  const planes = HEADER_BYTES + side * side * 2;
  if (file.byteLength < planes + count * 4) throw new Error('vegetation.bin: the file is cut off');
  const bytes = new Uint8Array(file, planes);
  const rows: PlantRow[] = [];
  let i = 0;
  for (let c = 0; c < side * side; c++) {
    const left = x0 + (c % side) * cell;
    const top = z0 + Math.floor(c / side) * cell;
    for (const end = i + view.getUint16(HEADER_BYTES + c * 2, true); i < end; i++) {
      const x = left + ((bytes[i]! + 0.5) / 256) * cell;
      const z = top + ((bytes[count + i]! + 0.5) / 256) * cell;
      const kind = bytes[count * 3 + i]!;
      rows.push({
        x,
        y: groundAt(x, z),
        z,
        height: Math.max(bytes[count * 2 + i]! * HEIGHT_STEP_M, 0.4),
        species: kind & 31,
        look: ((kind >> 5) & 3) | (kind & 128 ? LOOK_DRY : 0),
      });
    }
  }
  if (i !== count) throw new Error('vegetation.bin: cells and plants do not add up');
  return rows;
}
