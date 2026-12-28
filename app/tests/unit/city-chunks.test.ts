import { expect, test } from 'bun:test';
import { cityChunks } from '../../tools/city-chunks';

function graph(dependencies: Record<string, string[]>) {
  const modules = new Map(
    Object.entries(dependencies).map(([name, imports]) => [
      `/src/${name}.ts`,
      { importedIds: imports.map(path => `/src/${path}.ts`) },
    ]),
  );
  return { getModuleInfo: (id: string) => modules.get(id) ?? null };
}

test('the game shares only already required modules with the studio and survey', () => {
  const ctx = graph({
    'app/app': ['loop', 'vehicle', 'sky', 'camera'],
    loop: ['timing', 'loop'],
    'car-studio/studio': ['vehicle', 'camera', 'studio-only'],
    poltava: ['sky'],
    corridor: ['camera'],
  });
  const name = cityChunks('/src');
  expect(name('/src/timing.ts', ctx)).toBe('city-shared');
  expect(name('/src/vehicle.ts', ctx)).toBe('city-shared-cars');
  expect(name('/src/sky.ts', ctx)).toBe('city-shared-flight');
  expect(name('/src/camera.ts', ctx)).toBe('city-shared-cars-flight');
  expect(name('/src/studio-only.ts', ctx)).toBeUndefined();
  expect(name('/src/optional.ts', ctx)).toBeUndefined();
});

test('early imports never depend on the game bundle, including after a rebuild', () => {
  const name = cityChunks('/src');
  for (const entry of [
    'main',
    'start/start-screen',
    'ui/friends/lobby',
    'app/world-source',
    'stats/browser',
  ]) {
    const ctx = graph({ 'app/app': ['shared'], [entry]: ['helper'], helper: ['shared'] });
    expect(name('/src/shared.ts', ctx)).toBeUndefined();
  }
  expect(name('/src/shared.ts', graph({ 'app/app': ['shared'] }))).toBe('city-shared');
  expect(name('/src/shared.ts', graph({}))).toBeUndefined();
});
