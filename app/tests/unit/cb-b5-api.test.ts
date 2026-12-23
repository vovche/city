import { afterEach, expect, test } from 'bun:test';
import { activateBake, runBake, sha, type BakeJob } from '../../src/build/bake-api';

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
});
function mock(handler: (path: string, init: RequestInit) => Promise<Response> | Response) {
  globalThis.fetch = (async (url: string, options: RequestInit) =>
    handler(url, options)) as typeof fetch;
}
const root = '/__bell-dev/bake';
const file = '{"format":"bell-okhtyrka.edits","version":2}\n';
const id = '01a56e95-d217-4a01-8c0e-c4312277aaba';
const pending: BakeJob = {
  id,
  scope: 'full',
  status: 'running',
  phase: 'lock',
  editsSha256: sha(file),
};

test('the browser explicitly activates a full package only after its local checks', async () => {
  const calls: string[] = [];
  mock((path, init) => {
    calls.push(path);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    if (path === root) {
      expect(JSON.parse(String(init.body))).toEqual({
        edits: file,
        scope: 'full',
        deferActivation: true,
      });
      return Response.json(pending);
    }
    if (path === root + '/' + id) return Response.json({ ...pending, status: 'ready' });
    expect(JSON.parse(String(init.body))).toEqual({ editsSha256: sha(file) });
    return Response.json({ active: true });
  });
  const job = await runBake('full', file, new AbortController().signal, () => {}, 0);
  expect(calls).toEqual([root, root + '/' + id]);
  await activateBake(job);
  expect(calls.at(-1)).toBe(root + '/' + id + '/activate');
});

test('cancelling before the initial POST resolves still releases the returned id, with timeouts', async () => {
  const abort = new AbortController();
  let answer!: (r: Response) => void;
  const attempts: Array<[string, string, boolean]> = [];
  mock((path, init) => {
    attempts.push([path, init.method!, !!init.signal]);
    if (init.method === 'POST')
      return new Promise(res => {
        answer = res;
      });
    return Response.json({ ...pending, status: 'cancelled' });
  });
  const job = runBake('full', file, abort.signal, () => {}, 0);
  abort.abort(new Error('session changed'));
  answer(Response.json(pending));
  await expect(job).rejects.toThrow('session changed');
  expect(attempts).toEqual([
    [root, 'POST', true],
    [root + '/' + id, 'DELETE', true],
  ]);
});

test('a pre-cancelled request never posts, even for data', async () => {
  const abort = new AbortController();
  abort.abort(new Error('already cancelled'));
  let calls = 0;
  mock(() => {
    calls++;
    return Response.json(pending);
  });
  await expect(runBake('data', file, abort.signal, () => {})).rejects.toThrow('already cancelled');
  expect(calls).toBe(0);
});

test('a late poll for a different session, job or scope is never displayed or activated', async () => {
  for (const change of [
    { id: id.slice(0, -1) + '6' },
    { editsSha256: sha('other') },
    { scope: 'data' },
  ]) {
    const paths: string[] = [];
    mock(path => {
      paths.push(path);
      return Response.json(path === root ? pending : { ...pending, ...change, status: 'ready' });
    });
    const phases: string[] = [];
    const job = runBake('full', file, new AbortController().signal, x => phases.push(x.phase), 0);
    await expect(job).rejects.toThrow('не відповідає');
    expect(phases).toEqual(['lock']);
    expect(paths).toEqual([root, root + '/' + id]);
  }
});

test('a cancelled polling delay never downloads the next result', async () => {
  const abort = new AbortController();
  const log: string[] = [];
  mock((_, init) => {
    log.push(init.method ?? 'GET');
    return Response.json(pending);
  });
  const result = runBake(
    'full',
    file,
    abort.signal,
    () => queueMicrotask(() => abort.abort(new Error('stop'))),
    10000,
  );
  await expect(result).rejects.toThrow('stop');
  expect(log).toEqual(['POST', 'DELETE']);
});
