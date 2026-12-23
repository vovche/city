// Only imported by the local Vite preview. All commands are same-origin and use immutable job ids.
import { sha256Hex } from '../app/sha256';

const CONTROL_TIMEOUT_MS = 15_000;
const CANCEL_TIMEOUT_MS = 4000;
const ENDPOINT = '/__bell-dev/bake';
const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SHA = /^[a-f0-9]{64}$/;
export type Scope = 'data' | 'full';
export interface BakeJob {
  id: string;
  scope: Scope;
  status: 'running' | 'failed' | 'ready' | 'cancelled';
  phase: string;
  editsSha256: string;
  error?: string;
  entityId?: string;
  tiles?: { rebuilt: number; reused: number; removed: number };
}
export interface Revision {
  version: 1;
  tiles: Record<string, string>;
  editsSha256: string;
  driveSha256: string;
  worldSha256: string;
}
export const sha = (text: string) => sha256Hex(new TextEncoder().encode(text));

export function packageRoot(id: string): string {
  if (!ID.test(id)) throw Error('Некоректний номер збірки.');
  return ENDPOINT + '/' + id + '/okhtyrka';
}

async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(CONTROL_TIMEOUT_MS);
  const res = await fetch(ENDPOINT + path, {
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-bell-bake': '1' },
          body: JSON.stringify(body),
        }),
  });
  if (!res.ok) {
    const error = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(
      error?.error ??
        (res.status === 503
          ? 'Запустіть локальну службу запікання.'
          : 'Не вдалося отримати збірку · HTTP ' + res.status),
    );
  }
  return (await res.json()) as T;
}

export async function latestPackage(): Promise<string> {
  const { preview } = await api<{ preview: string | null }>('');
  if (!preview) throw Error('Немає готової локальної збірки.');
  return packageRoot(preview);
}
export async function revision(root: string, signal?: AbortSignal): Promise<Revision | undefined> {
  if (root === '/okhtyrka') return;
  const res = await fetch(root + '/revision.json', { cache: 'no-store', signal });
  if (!res.ok) throw Error('Відсутній опис локальної збірки.');
  const v = (await res.json()) as Revision;
  if (
    v?.version !== 1 ||
    !v.tiles ||
    typeof v.tiles !== 'object' ||
    ![v.editsSha256, v.driveSha256, v.worldSha256, ...Object.values(v.tiles)].every(
      x => typeof x === 'string' && SHA.test(x),
    )
  )
    throw Error('Некоректні підписи локальної збірки.');
  return v;
}

/** A preview may be several jobs away from the currently displayed package, or a rollback.
 * Public city GLBs have no fingerprint yet. Their read-only region was copied by attach_region. */
export function changedTiles(
  chunks: readonly { id: string }[],
  before?: Record<string, string>,
  after?: Record<string, string>,
): Set<string> {
  for (const index of [before, after])
    if (
      index &&
      (Object.keys(index).length !== chunks.length || chunks.some(c => !Object.hasOwn(index, c.id)))
    )
      throw Error('Межі тайлів у збірках відрізняються.');
  return new Set(
    chunks
      .filter(({ id }) => (before && after ? before[id] !== after[id] : !/^r\d+_\d+$/.test(id)))
      .map(c => c.id),
  );
}

function delay(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export async function runBake(
  scope: Scope,
  edits: string,
  signal: AbortSignal,
  progress: (state: BakeJob) => void,
  interval = 900,
): Promise<BakeJob> {
  signal.throwIfAborted();
  const expected = sha(edits);
  // Read the id even if the user cancels during POST, so we can release the service's one slot.
  const request = scope === 'full' ? { scope, edits, deferActivation: true } : { scope, edits };
  let job = await api<BakeJob>('', request);
  const id = job.id;
  packageRoot(id);
  try {
    for (;;) {
      signal.throwIfAborted();
      if (job.id !== id || job.scope !== scope || job.editsSha256 !== expected)
        throw Error('Збірка не відповідає сесії.');
      progress(job);
      if (job.status === 'ready') return job;
      if (job.status !== 'running') throw Error(job.error ?? 'Збірку скасовано.');
      signal.throwIfAborted();
      await delay(signal, interval);
      job = await api<BakeJob>('/' + id, undefined, signal);
    }
  } finally {
    if (job.status === 'running')
      await fetch(ENDPOINT + '/' + id, {
        method: 'DELETE',
        headers: { 'x-bell-bake': '1' },
        signal: AbortSignal.timeout(CANCEL_TIMEOUT_MS),
        keepalive: true,
      }).catch(() => {});
  }
}
export async function activateBake(job: BakeJob): Promise<void> {
  packageRoot(job.id);
  const reply = await api<{ active: boolean }>('/' + job.id + '/activate', {
    editsSha256: job.editsSha256,
  });
  if (!reply.active) throw Error('Служба не підтвердила вибір карти.');
}

export async function acceptBake(job: BakeJob, password: string): Promise<void> {
  packageRoot(job.id);
  const res = await api<{ accepted: boolean }>('/' + job.id + '/accept', {
    password,
    editsSha256: job.editsSha256,
  });
  if (!res.accepted) throw Error('Файл не записано.');
}
