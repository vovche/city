import { describe, expect, test } from 'bun:test';
import { groundFamily, materialGroundFamily } from '../../src/render/ground-plugin';
import type { Material } from '@babylonjs/core/Materials/material';

describe('ground material families', () => {
  test('roads keep lane tracks, yards and roundabout aprons do not', () => {
    expect(groundFamily('road_minor', '')).toBe('asphalt-road');
    expect(groundFamily('road_major', '')).toBe('asphalt-road');
    expect(groundFamily('road_service', '')).toBe('asphalt-road');
    expect(groundFamily('yard_asphalt', '')).toBe('asphalt-plain');
    expect(groundFamily('asphalt_plain', '')).toBe('asphalt-plain');
  });

  test('surfaces are classified by name before the texture fallback', () => {
    expect(groundFamily('sidewalk', '')).toBe('paving');
    expect(groundFamily('shoulder_dirt', '')).toBe('dirt');
    expect(groundFamily('road_dirt', '')).toBe('dirt');
    expect(groundFamily('road_marking', '')).toBe('marking');
    expect(groundFamily('ground_field_2', '')).toBe('zone');
    expect(groundFamily('green_grass', '')).toBe('zone');
    expect(groundFamily('terrain', '')).toBe('zone');
    expect(groundFamily('ground_grass_0', '')).toBe('zone');
    expect(groundFamily('mystery_material', '')).toBe('none');
  });

  test('merged outdoor batches fall back to their shared texture name', () => {
    expect(groundFamily('outdoor-batch/abc', 'ground-asphalt okhtyrka/atlases/x.jpg')).toBe(
      'asphalt-plain',
    );
    expect(groundFamily('outdoor-batch/def', 'ground-detail-field')).toBe('zone');
    expect(groundFamily('outdoor-batch/ghi', 'ground-dirt')).toBe('dirt');
    expect(groundFamily('outdoor-batch/jkl', 'ground-paving')).toBe('paving');
    expect(groundFamily('outdoor-batch/mno', 'ground-marking')).toBe('marking');
    expect(groundFamily('outdoor-batch/pqr', 'unknown-map')).toBe('none');
    expect(groundFamily('outdoor-batch/ter', 'terrain-sentinel.jpg')).toBe('zone');
    expect(groundFamily('fence_green', '')).toBe('none');
  });

  test('glTF textures named after their first material still classify merged batches', () => {
    // Babylon names a shared atlas texture "<first material> (Base Color) data:blob:...".
    const meta = ' (Base Color) data:blob:http://127.0.0.1/atlases/0dccce6b11f44114.jpg';
    expect(groundFamily('outdoor-batch/x', `path${meta}`)).toBe('dirt');
    expect(groundFamily('outdoor-batch/x', `road_dirt${meta}`)).toBe('dirt');
    expect(groundFamily('outdoor-batch/x', `sidewalk${meta}`)).toBe('paving');
    expect(groundFamily('outdoor-batch/x', `road_marking${meta}`)).toBe('marking');
    expect(groundFamily('outdoor-batch/x', `green_forest${meta}`)).toBe('zone');
    expect(groundFamily('outdoor-batch/x', `ground_field_0${meta}`)).toBe('zone');
    expect(groundFamily('outdoor-batch/x', `asphalt_plain${meta}`)).toBe('asphalt-plain');
    expect(groundFamily('outdoor-batch/x', `terrain${meta}`)).toBe('zone');
    expect(groundFamily('outdoor-batch/x', `mystery_material${meta}`)).toBe('none');
  });

  test('batched materials keep their family through the name marker', () => {
    expect(groundFamily('outdoor-batch/[ground:asphalt-road]/k', '')).toBe('asphalt-road');
    expect(groundFamily('outdoor-batch/[ground:zone]/k', 'asphalt_plain (Base Color)')).toBe(
      'zone',
    );
    expect(groundFamily('outdoor-batch/[ground:none]/k', '')).toBe('none');
    const plain = { name: 'sidewalk' } as unknown as Material;
    expect(materialGroundFamily(plain)).toBe('paving');
  });
});
