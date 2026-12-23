// B4 budget base: the generated index against the published package and budgets.py.
import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import raw from '../../src/build/tile-budget-index.json';
import {
  checkTileBudgetIndex,
  parseTileBudgetIndex,
  tileBudgetHeatmap,
  tileGeometry,
  tileIdAt,
  NEAR_LIMIT_SHARE,
} from '../../src/build/tile-budget';

const PKG = 'public/okhtyrka';
const hasPackage = existsSync(join(PKG, 'chunks.json'));
const BUDGETS_JSON = '../map/budgets.json';
const BUDGETS_PY = '../map/generator/budgets.py';
/** B4 acceptance: base error against budgets.py at most 20 % on at least 5 tiles. */
const MAX_BASE_ERROR = 0.2;
const ETALON_TILES = ['0_0', '2_8', '4_4', '5_5', '6_6', '7_2', '9_9'];

const index = parseTileBudgetIndex(raw)!;
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

describe('B4 tile budget index', () => {
  test('parses, covers the 10×10 near city and keeps budgets.json tier low', () => {
    expect(index).not.toBeNull();
    expect(index.tiles).toHaveLength(100);
    expect(index.limits).toMatchObject({ tier: 'low', meshes: null });
    if (BUDGETS_JSON) {
      const low = json(BUDGETS_JSON).tiers.low;
      expect(index.limits.bytes).toBe(low.tileNearBytesMax);
      expect(index.limits.triangles).toBe(low.tileNearTrianglesMax);
      // budgets.json has no mesh/draw-call limit; none may be invented.
      expect(Object.keys(low).some(k => /mesh|draw/i.test(k))).toBe(false);
    }
    expect(parseTileBudgetIndex({ ...raw, version: 2 })).toBeNull();
    expect(parseTileBudgetIndex({ ...raw, limits: { ...raw.limits, meshes: 200 } })).toBeNull();
  });

  test('rejects a corrupt grid or a model that would produce infinite or missing costs', () => {
    for (const patch of [
      { tiles: raw.tiles.slice(1) },
      { tiles: [{ ...raw.tiles[0], id: '10000_0', col: 10000 }, ...raw.tiles.slice(1)] },
      { model: { ...raw.model, familyMeshes: {} } },
      { model: { ...raw.model, bytesPerTriangle: -3 } },
      { limits: { ...raw.limits, triangles: 0 } },
    ])
      expect(parseTileBudgetIndex({ ...raw, ...patch })).toBeNull();
  });

  test('rejects a tile that moved to different coordinates even if its cost is unchanged', () => {
    const chunks = index.tiles.map(t => ({ ...t, ...tileGeometry(index, t) }));
    chunks[0]!.centre[0] += 100;
    expect(checkTileBudgetIndex(index, { manifest: { world: index.world, chunks } })).toMatchObject(
      { ok: false, reason: 'tiles' },
    );
  });

  test('tile geometry matches chunks.json centres and bounds', () => {
    if (!hasPackage) return;
    const chunks = json(join(PKG, 'chunks.json')).chunks as {
      id: string;
      centre: number[];
      bounds: number[];
    }[];
    for (const tile of index.tiles) {
      const chunk = chunks.find(c => c.id === tile.id)!;
      const g = tileGeometry(index, tile);
      expect(g.centre).toEqual(chunk.centre as [number, number]);
      expect(g.bounds).toEqual(chunk.bounds as [number, number, number, number]);
      expect(tileIdAt(index, g.centre[0], g.centre[1])).toBe(tile.id);
    }
    expect(tileIdAt(index, 99_999, 0)).toBeNull();
  });

  test('is fresh for the loaded package and refuses stale metadata', () => {
    if (!hasPackage) return;
    const manifest = json(join(PKG, 'chunks.json'));
    const worldVersion = readFileSync(join(PKG, 'world.version'), 'utf8');
    expect(checkTileBudgetIndex(index, { worldVersion, manifest })).toEqual({ ok: true });
    const other = checkTileBudgetIndex(index, { worldVersion: 'osm-okhtyrka-000', manifest });
    expect(other).toMatchObject({ ok: false, reason: 'world' });
    const changed = {
      ...manifest,
      chunks: manifest.chunks.map((c: { id: string; bytes: number }) =>
        c.id === '5_5' ? { ...c, bytes: c.bytes + 1 } : c,
      ),
    };
    expect(checkTileBudgetIndex(index, { worldVersion, manifest: changed })).toMatchObject({
      ok: false,
      reason: 'tiles',
    });
    expect(checkTileBudgetIndex(null, { worldVersion })).toMatchObject({ reason: 'missing' });
    const refused = tileBudgetHeatmap(index, other);
    expect(refused.ok).toBe(false);
  });

  test(`base error ≤ ${MAX_BASE_ERROR * 100} % against budgets.py on ${ETALON_TILES.length} tiles`, () => {
    if (!hasPackage || !BUDGETS_PY) return;
    const manifest = json(join(PKG, 'chunks.json'));
    const dir = mkdtempSync(join(tmpdir(), 'b4-budget-'));
    const rows: string[] = [];
    try {
      for (const id of ETALON_TILES) {
        const chunk = manifest.chunks.find((c: { id: string }) => c.id === id);
        // A one-tile package: budgets.py's tileNear* and spawnTile* rules then read this tile.
        writeFileSync(
          join(dir, 'chunks.json'),
          JSON.stringify({ world: manifest.world, spawn: id, chunks: [chunk] }),
        );
        const run = Bun.spawnSync([
          'python3',
          '-I',
          BUDGETS_PY,
          '--package',
          dir,
          '--tier',
          'low',
          '--json',
        ]);
        const rules = JSON.parse(run.stdout.toString()).data.rules as {
          id: string;
          value: number;
        }[];
        const value = (rule: string) => rules.find(r => r.id === rule)!.value;
        const tile = index.tiles.find(t => t.id === id)!;
        const bytesError = Math.abs(tile.bytes - value('tileNearBytes')) / value('tileNearBytes');
        const triError =
          Math.abs(tile.triangles - value('tileNearTriangles')) / value('tileNearTriangles');
        rows.push(
          `${id} ${tile.bytes}/${value('tileNearBytes')} ${tile.triangles}/${value('tileNearTriangles')}`,
        );
        expect(bytesError).toBeLessThanOrEqual(MAX_BASE_ERROR);
        expect(triError).toBeLessThanOrEqual(MAX_BASE_ERROR);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(rows).toHaveLength(ETALON_TILES.length);
  });

  test('reproducible from the package GLB headers (--check)', () => {
    if (!hasPackage || !BUDGETS_JSON) return;
    const run = Bun.spawnSync(['bun', 'tools/city-tile-budget-index.ts', '--check']);
    expect(run.stderr.toString()).toBe('');
    expect(run.exitCode).toBe(0);
  });

  test('heat map without a session equals the base and classifies by the limits', () => {
    const heat = tileBudgetHeatmap(index, { ok: true });
    if (!heat.ok) throw Error(heat.message);
    expect(heat.tiles).toHaveLength(100);
    for (const cell of heat.tiles) {
      expect(cell.projected).toEqual(cell.base);
      const over =
        cell.base.bytes > index.limits.bytes || cell.base.triangles > index.limits.triangles;
      expect(cell.usage.level === 'over').toBe(over);
      if (!over) expect(cell.usage.level === 'near').toBe(cell.usage.worst >= NEAR_LIMIT_SHARE);
    }
    expect(heat.inBudget + heat.over.length).toBe(100);
  });
});
