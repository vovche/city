// SHA-256 fallback used when crypto.subtle is unavailable (plain http on a LAN address).
// Expected values are checked against node:crypto inside the test, never copied blindly.
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { sha256Hex, worldHashFromBytes } from '../../src/app/sha256';

function referenceHex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

describe('sha256Hex', () => {
  test('matches node:crypto for the published empty and "abc" vectors', () => {
    const vectors = [
      {
        text: '',
        hex: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
      {
        text: 'abc',
        hex: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      },
    ];
    for (const vector of vectors) {
      const bytes = new TextEncoder().encode(vector.text);
      // Independent oracle first: the published vector must be real.
      expect(referenceHex(bytes)).toBe(vector.hex);
      expect(sha256Hex(bytes)).toBe(vector.hex);
    }
  });

  test('matches node:crypto for one million "a" characters', () => {
    const bytes = new TextEncoder().encode('a'.repeat(1_000_000));
    const expected = 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0';
    expect(referenceHex(bytes)).toBe(expected);
    expect(sha256Hex(bytes)).toBe(expected);
  });
});

describe('worldHashFromBytes', () => {
  test('is the same with and without crypto.subtle (plain http on a LAN address)', async () => {
    const bytes = new TextEncoder().encode('{"spawn":{}}');
    const hash = referenceHex(bytes).slice(0, 16);
    expect(await worldHashFromBytes(bytes, crypto.subtle)).toBe(hash);
    expect(await worldHashFromBytes(bytes, undefined)).toBe(hash);
  });
});
