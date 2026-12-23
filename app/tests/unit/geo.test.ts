import { describe, expect, test } from 'bun:test';
import { googleMapsUrl, latLonToLocal, localToLatLon, parseCoordinates } from '../../src/app/geo';

describe('Google Maps coordinates', () => {
  test('round-trips the Okhtyrka origin and an arbitrary point', () => {
    for (const [x, z] of [
      [0, 0],
      [573.9, 356.9],
      [-3084, -100],
    ] as const) {
      const { lat, lon } = localToLatLon(x, z);
      const local = latLonToLocal(lat, lon);
      expect(local.x).toBeCloseTo(x, 1);
      expect(local.z).toBeCloseTo(z, 1);
    }
  });

  test('builds a Google Maps link', () => {
    expect(googleMapsUrl(50.3115386, 34.8868923)).toBe(
      'https://www.google.com/maps?q=50.311539,34.886892',
    );
  });

  test('parses plain coordinates, q=, @ and !3d!4d links', () => {
    const expected = { lat: 50.3, lon: 34.9 };
    expect(parseCoordinates('50.3, 34.9')).toEqual(expected);
    expect(parseCoordinates('https://www.google.com/maps?q=50.3,34.9')).toEqual(expected);
    expect(parseCoordinates('https://www.google.com/maps/@50.3,34.9,15z')).toEqual(expected);
    expect(parseCoordinates('https://www.google.com/maps/place/X/data=!4m2!3d50.3!4d34.9')).toEqual(
      expected,
    );
  });

  test('rejects malformed or out-of-range input', () => {
    expect(parseCoordinates('')).toBeNull();
    expect(parseCoordinates('hello')).toBeNull();
    expect(parseCoordinates('91,34.9')).toBeNull();
    expect(parseCoordinates('50.3,200')).toBeNull();
  });
});
