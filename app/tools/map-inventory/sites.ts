// Read world anchors as literals. Do not execute a site's code or mistake local axes for places.
import { parseSync, type ESTree } from 'vite';
import type { Pt } from '../../src/build/geometry';
import type { Evidence } from '../../src/build/inventory';
import type { Review } from '../things/reviewed';
import { read } from './input';

type Row = [number, number, number, number, number];
export type Things = Record<string, Row[]>;
const CAFE = 'app/tools/things/cafe.ts';
const PLACES = 'app/tools/things/places.ts';
const CONIFERS = 'app/src/site/town-conifers.ts';
const CORNER = 'armiiska-6';

function literal(n: ESTree.Node | null): unknown {
  if (!n) throw Error('Missing site literal');
  if (n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression')
    return literal(n.expression);
  if (n.type === 'Literal' && (typeof n.value === 'string' || typeof n.value === 'number'))
    return n.value;
  if (
    n.type === 'UnaryExpression' &&
    n.operator === '-' &&
    n.argument.type === 'Literal' &&
    typeof n.argument.value === 'number'
  )
    return -n.argument.value;
  if (n.type === 'ArrayExpression') return n.elements.map(literal);
  if (n.type === 'ObjectExpression')
    return Object.fromEntries(
      n.properties.map(p => {
        if (p.type !== 'Property' || p.computed || p.key.type !== 'Identifier')
          throw Error('Expected a named site property');
        return [p.key.name, literal(p.value)];
      }),
    );
  throw Error(`Unsupported site literal: ${n.type}`);
}
export function anchors(source: string, text = read(source)) {
  const file = parseSync(source, text);
  if (file.errors.length) throw Error(`Cannot parse ${source}`);
  return <T>(name: string): T => {
    for (const s of file.program.body) {
      const d = s.type === 'ExportNamedDeclaration' ? s.declaration : s;
      if (d?.type === 'VariableDeclaration' && d.kind === 'const')
        for (const v of d.declarations) {
          if (v.id.type === 'Identifier' && v.id.name === name) return literal(v.init) as T;
        }
    }
    throw Error(`Missing ${name} in ${source}`);
  };
}

interface Square {
  at: Pt;
  reach: number;
  from: number;
  names: string;
}
interface Offset {
  along: number;
  front: number;
}
const ROUNDING_M = 0.01;
export function match(rows: Row[], [x, z]: Pt, from = 0, reach = 0) {
  const candidates = rows.filter(([px, , pz]) => {
    const d = Math.hypot(px - x, pz - z);
    return d >= from - ROUNDING_M && d <= reach + ROUNDING_M;
  });
  const status: Evidence['status'] =
    candidates.length === 1 ? 'matched' : candidates.length ? 'ambiguous' : 'missing';
  return { status, row: candidates.length === 1 ? candidates[0] : undefined };
}

export function sites(records: Evidence[], things: Things) {
  for (const site of ['cathedral', 'cinema', 'lyceum', 'planetarium', 'police', 'school-world']) {
    const school = site === 'school-world';
    const source = `app/src/site/${site}${school ? '' : '/plan'}.ts`;
    const { x, z } = anchors(source)<{ x: number; z: number }>(
      school ? 'SCHOOL_SITE' : site === 'police' ? 'FACE' : 'CENTRE',
    );
    records.push({
      id: `site/${site}`,
      origin: 'authored',
      source,
      shape: 'point',
      points: [[x, z]],
    });
  }
  const get = anchors(CAFE);
  const { at, yaw, fence, ahead } = get<{ at: Pt; yaw: number; fence: number[]; ahead: number }>(
    'ARMIISKA',
  );
  const matched = new Set<Row>();
  function component(model: string, offset: Offset, turn = yaw, seed?: number) {
    const { along, front } = offset;
    const p: Pt = [
      at[0] - Math.cos(yaw) * along - Math.sin(yaw) * front,
      at[1] + Math.sin(yaw) * along - Math.cos(yaw) * front,
    ];
    const { status, row } = match(things[model] ?? [], p);
    const changed =
      row && (Math.abs(row[3] - turn) > 0.001 || (seed !== undefined && row[4] !== seed));
    if (row) matched.add(row);
    records.push({
      id: `${CORNER}/${model}${model === 'brick-fence' ? '/' + along : ''}`,
      group: CORNER,
      source: CAFE,
      origin: 'authored',
      shape: 'point',
      points: [p],
      intent: { yaw: turn, seed },
      observed: row,
      status: changed ? 'different' : status,
    });
  }
  component('summer-tent', { along: 0, front: 0 }, yaw, get('GREEN_SEED'));
  component('brick-cafe', get('HOUSE'));
  component('concrete-pole', get('POLE'));
  for (const along of fence) component('brick-fence', { along, front: ahead }, yaw + Math.PI);
  // Audit the intended post independently of the fitted street plan.
  component('brick-post', { along: fence.at(-1)! + 1.44, front: ahead }, yaw + Math.PI);
  for (const [kind, x, z, height] of anchors(CONIFERS)<[string, number, number, number][]>(
    'ROWS',
  )) {
    const group =
      kind === 'blue_spruce' && Math.hypot(x - at[0], z - at[1]) < 20 ? CORNER : undefined;
    records.push({
      id: `tree/${kind}/${x}/${z}`,
      source: CONIFERS,
      group,
      origin: 'authored',
      shape: 'point',
      points: [[x, z]],
      intent: { height },
    });
  }
  const squares = anchors(PLACES)<Square[]>('SQUARES');
  for (const square of squares) {
    const { at, from, reach } = square;
    const group = `square/${at.join('/')}`;
    records.push({
      id: group,
      group,
      source: PLACES,
      origin: 'mixed',
      shape: 'point',
      points: [at],
      intent: square,
    });
    const { row, status } = match(things['summer-tent'] ?? [], at, from, reach);
    // Never assign a tent to two squares, even when one area has more than one candidate.
    const conflict =
      row && squares.some(s => s !== square && match([row], s.at, s.from, s.reach).row);
    if (row && !conflict) matched.add(row);
    records.push({
      id: group + '/summer-tent',
      group,
      source: CAFE,
      origin: 'mixed',
      shape: 'point',
      points: row && !conflict ? [[row[0], row[2]]] : [at],
      intent: { at, from, reach },
      observed: conflict ? undefined : row,
      status: conflict ? 'ambiguous' : status,
    });
  }
  const source = 'app/tools/things/reviewed.ts';
  for (const { id, keep, clear } of anchors(source)<Review[]>('REVIEWED')) {
    const group = `reviewed/${id}`;
    for (const { name, x, z, yaw } of keep) {
      const { row, status } = match(things[name] ?? [], [x, z]);
      if (row) matched.add(row);
      records.push({
        id: `${group}/${name}`,
        group,
        source,
        origin: 'authored',
        shape: 'point',
        points: [[x, z]],
        intent: { yaw },
        observed: row,
        status: row && row[3] !== yaw ? 'different' : status,
      });
    }
    const { x, z, radius, models } = clear;
    const blocked = models.some(model =>
      things[model]?.some(([px, , pz]) => Math.hypot(px - x, pz - z) <= radius),
    );
    const segments = 24;
    const points = Array.from({ length: segments }, (_, i): Pt => {
      const a = (2 * Math.PI * i) / segments;
      return [x + radius * Math.cos(a), z + radius * Math.sin(a)];
    });
    records.push({
      id: `${group}/clear`,
      group,
      source,
      origin: 'excluded',
      shape: 'area',
      points,
      intent: clear,
      status: blocked ? 'different' : 'matched',
    });
  }
  return matched;
}
