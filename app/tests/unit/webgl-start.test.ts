import { expect, test } from 'bun:test';
import { showGraphicsError } from '../../src/app/restart';

function failure(webgpu: boolean) {
  const calls: string[] = [];
  let text = '';
  let retry!: () => void;
  let back: (() => void) | undefined;
  showGraphicsError(
    {
      showError(message, onRetry, onBack) {
        text = message;
        retry = onRetry;
        back = onBack;
      },
    },
    webgpu,
    {
      href: 'https://example.test/drive?time=dusk&webgpu=1#play=room',
      reload: () => calls.push('reload'),
      replace: url => calls.push(String(url)),
      assign: url => calls.push(String(url)),
    },
  );
  return { text, retry, back, calls };
}

test('a failed WebGL start explains how to recover and waits for the player', () => {
  const { text, calls, retry, back } = failure(false);
  expect(text).toContain('WebGL');
  expect(text).toContain('апаратне прискорення');
  expect(text).not.toContain('інтернет');
  expect(calls).toEqual([]);
  retry();
  expect(calls).toEqual(['reload']);
  back?.();
  expect(calls).toEqual(['reload', '/']);
});

test('retrying after both engines failed gets a fresh canvas without forcing WebGPU again', () => {
  const { text, calls, retry } = failure(true);
  expect(text).toContain('WebGL');
  expect(calls).toEqual([]);
  retry();
  expect(calls).toEqual(['https://example.test/drive?time=dusk&webgpu=0#play=room']);
});
