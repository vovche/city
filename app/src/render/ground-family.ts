export type GroundFamily =
  'asphalt-road' | 'asphalt-plain' | 'paving' | 'dirt' | 'marking' | 'zone' | 'none';

const ROAD_ASPHALT = /^(road_(major|minor|service)|asphalt_plain|yard_asphalt)$/;
const TRACKED_ROAD = /^road_(major|minor|service)$/;
const FAMILY_MARKER = /\[ground:([a-z-]+)\]/;

/** Classifies a material by its name and its diffuse texture name (merged batches lose the name). */
export function groundFamily(materialName: string, textureLabel: string): GroundFamily {
  const name = materialName ?? '';
  const label = textureLabel ?? '';
  const marker = FAMILY_MARKER.exec(name);
  if (marker && marker[1] !== 'none') return marker[1] as GroundFamily;
  if (TRACKED_ROAD.test(name)) return 'asphalt-road';
  if (/^(asphalt_plain|yard_asphalt)$/.test(name)) return 'asphalt-plain';
  if (ROAD_ASPHALT.test(name)) return 'asphalt-plain';
  if (name === 'sidewalk' || name === 'sidewalk_pavers') return 'paving';
  if (/^(shoulder_dirt|road_dirt|road_gravel|path)$/.test(name)) return 'dirt';
  if (name === 'road_marking') return 'marking';
  if (/^(ground_|green_|terrain)/.test(name)) return 'zone';
  // Babylon names a shared atlas texture "<first material> (Base Color) data:..."; a batch
  // whose name lost the source material can still be classified from that first material.
  const firstMaterial = /^([a-z0-9_]+) \(Base Color\)/i.exec(label.trim());
  if (firstMaterial && /^outdoor-batch/.test(name)) return groundFamily(firstMaterial[1]!, '');
  if (/ground-paving/.test(label)) return 'paving';
  if (/ground-dirt/.test(label)) return 'dirt';
  if (/ground-marking/.test(label)) return 'marking';
  if (/ground-asphalt/.test(label)) return 'asphalt-plain';
  if (/^(ground-detail|terrain)/.test(label)) return 'zone';
  return 'none';
}
