import { describe, expect, test } from 'bun:test';
import { MODE_ROUTE_PATHS, parseCam, parseModePath, parseParams } from '../../src/app/params';
import { DEFAULT_TUNING } from '../../src/app/stream-policy';

describe('mode', () => {
  test('the path picks one of exactly three modes and unknown paths drive', () => {
    expect(MODE_ROUTE_PATHS.map(parseModePath)).toEqual(['drive', 'fly', 'build']);
    expect(['/', '/FLY/', '/build//', '/garage', '/office'].map(parseModePath)).toEqual([
      'drive',
      'fly',
      'build',
      'drive',
      'drive',
    ]);
  });

  test('driving starts in the car unless ?drive=0 or a free camera asks otherwise', () => {
    expect(parseParams('').startInCar).toBe(true);
    expect(parseParams('?drive=0', '/drive').startInCar).toBe(false);
    expect(parseParams('?freecam=1,2,3,0,0').startInCar).toBe(false);
    expect(parseParams('', '/fly').startInCar).toBe(false);
    expect(parseParams('?drive=1', '/build').startInCar).toBe(false);
  });

  test('worker tiles never reach the editor, which reads whole GLBs', () => {
    expect(parseParams('?tiles=worker-binary').workerBinaryTiles).toBe(true);
    expect(parseParams('?tiles=worker-binary', '/build').workerBinaryTiles).toBe(false);
  });
});

describe('query', () => {
  test('defaults', () => {
    expect(parseParams('')).toEqual({
      mode: 'drive',
      startInCar: true,
      freecam: null,
      at: null,
      quality: null,
      frozen: false,
      touch: 'auto',
      camera: null,
      time: 'day',
      timeChoice: 'day',
      weather: 'clear',
      binaryTiles: false,
      workerBinaryTiles: false,
      minimal: null,
      radius: DEFAULT_TUNING,
      customRadius: false,
      debug: new Set(),
      pages: true,
      pagesAsked: false,
      governor: null,
      zp: true,
      season: 'auto',
      date: null,
    });
  });

  test('known values are read and junk falls back to the default', () => {
    expect(
      parseParams('?quality=high&frozen=1&touch=1&camera=orbit&time=night&minimal=0&zp=0'),
    ).toMatchObject({
      quality: 'high',
      frozen: true,
      touch: 'on',
      camera: 'orbit',
      time: 'night',
      minimal: false,
      zp: false,
      date: null,
    });
    expect(parseParams('?quality=ultra&touch=2&camera=side&time=noon&minimal=x')).toMatchObject({
      quality: null,
      touch: 'auto',
      camera: null,
      time: 'day',
      timeChoice: 'day',
      minimal: null,
    });
  });

  test('radius and debug lists', () => {
    expect(parseParams('?radius=200,600,300,900')).toMatchObject({
      customRadius: true,
      radius: { nearRadius: 200, farRadius: 600 },
    });
    expect(parseParams('?radius=junk').customRadius).toBe(false);
    expect([...parseParams('?debug=colliders, ,x').debug]).toEqual(['colliders', 'x']);
  });

  test('a camera pose is five finite numbers', () => {
    expect(parseCam('1,2.5,-3,0,0.1')).toEqual({ x: 1, y: 2.5, z: -3, yaw: 0, pitch: 0.1 });
    for (const text of [null, '', '1,2,3', '1,2,3,4,x']) expect(parseCam(text)).toBeNull();
  });
});
