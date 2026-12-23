import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import {
  BAKE_DEV_PREFIX,
  bakeMiddleware,
  bakePort,
  bakePreviewDevPlugin,
} from '../../tools/bake-preview-plugin';

const ID = '9feada5a-fcf1-4802-a795-4200e4813aba';
const ROOT = BAKE_DEV_PREFIX;
const JOB = `${ROOT}/${ID}`;
const ASSET = `${JOB}/okhtyrka`;
const WRITE = { 'x-bell-bake': '1', 'content-type': 'application/json' };
const seen: { method?: string; url?: string; headers: IncomingHttpHeaders; body: string }[] = [];

function port(server: Server): number {
  return (server.address() as AddressInfo).port;
}

async function listen(server: Server): Promise<Server> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

function close(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
}

let fixtureRoot: string;
let service: Server;
let vite: ViteDevServer;
let devPort: number;
let onServiceDisconnect: (() => void) | undefined;

beforeAll(async () => {
  service = await listen(
    createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      seen.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: Buffer.concat(chunks).toString(),
      });
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Set-Cookie', 'bad=1');
      if (req.url?.endsWith('/redirect.json')) {
        res.writeHead(302, { Location: '/elsewhere' }).end();
      } else if (req.url?.endsWith('/slow.glb')) {
        res.once('close', () => onServiceDisconnect?.());
        res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
        res.write(Buffer.from([1]));
      } else if (req.url?.endsWith('/error.json')) {
        res.writeHead(404).end('missing');
      } else if (req.url?.endsWith('.glb')) {
        res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': '3' });
        res.end(req.method === 'HEAD' ? undefined : Buffer.from([0, 128, 255]));
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
      }
    }),
  );
  const previous = process.env.BELL_BAKE_PORT;
  process.env.BELL_BAKE_PORT = String(port(service));
  try {
    fixtureRoot = mkdtempSync(join(tmpdir(), 'cb-b5-plugin-'));
    vite = await createViteServer({
      root: fixtureRoot,
      optimizeDeps: { noDiscovery: true },
      configFile: false,
      envDir: false,
      appType: 'custom',
      plugins: [bakePreviewDevPlugin()],
      server: { host: '127.0.0.1', port: 0, ws: false, watch: null },
    });
    vite.httpServer!.listen(0, '127.0.0.1');
    await once(vite.httpServer!, 'listening');
    devPort = (vite.httpServer!.address() as AddressInfo).port;
  } finally {
    if (previous === undefined) delete process.env.BELL_BAKE_PORT;
    else process.env.BELL_BAKE_PORT = previous;
  }
});

afterAll(async () => {
  await vite?.close();
  if (service?.listening) await close(service);
  if (fixtureRoot) rmSync(fixtureRoot, { recursive: true, force: true });
});

interface Response {
  status: number | undefined;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

function call(
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string[];
    port?: number;
  } = {},
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const client = request(
      {
        hostname: '127.0.0.1',
        port: options.port ?? devPort,
        agent: false,
        path,
        method: options.method,
        headers: options.headers,
      },
      async res => {
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of res) chunks.push(chunk);
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
        } catch (error) {
          reject(error);
        }
      },
    );
    client.on('error', reject);
    for (const chunk of options.body ?? []) client.write(chunk);
    client.end();
  });
}

describe('bake development proxy', () => {
  test('validates the port and excludes build and preview', () => {
    const defaultPort = process.env.BELL_BAKE_PORT;
    delete process.env.BELL_BAKE_PORT;
    try {
      expect(bakePort()).toBe(41062);
    } finally {
      if (defaultPort !== undefined) process.env.BELL_BAKE_PORT = defaultPort;
    }
    expect(bakePort('1')).toBe(1);
    expect(bakePort('65535')).toBe(65535);
    for (const bad of ['', '0', '65536', ' 41062', '41062\n', '1e3', '+1', '1.0', '0xff']) {
      expect(() => bakePort(bad)).toThrow('BELL_BAKE_PORT');
    }
    const apply = bakePreviewDevPlugin().apply;
    if (typeof apply !== 'function') throw Error('Missing development guard');
    expect(apply({}, { command: 'serve', mode: 'development' })).toBe(true);
    expect(apply({}, { command: 'serve', mode: 'production', isPreview: true })).toBe(false);
    expect(apply({}, { command: 'build', mode: 'production' })).toBe(false);
  });

  test('passes unrelated Vite paths and proxies reads with the original query stripped', async () => {
    const count = seen.length;
    expect((await call(ROOT + '-other')).status).toBe(404);
    expect(seen).toHaveLength(count);
    expect((await call(ROOT + '?discard=yes')).status).toBe(200);
    expect(seen.at(-1)?.url).toBe('/bake');
    expect((await call(JOB)).status).toBe(200);
    const file = `${ASSET}/tiles/lod-1/12_03.glb`;
    const response = await call(file);
    expect(response.body).toEqual(Buffer.from([0, 128, 255]));
    expect(response.headers['content-type']).toBe('model/gltf-binary');
    const head = await call(file, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.headers['content-length']).toBe('3');
    expect(head.body).toHaveLength(0);
    for (const ext of ['json', 'jpg', 'png', 'webp', 'bin', 'bct', 'ktx2']) {
      expect((await call(`${ASSET}/_atlas/trees-v2.${ext}`)).status).toBe(200);
    }
  });

  test('blocks invalid paths and methods before opening an upstream request', async () => {
    const count = seen.length;
    for (const path of [
      `${ROOT}/`,
      `${ROOT}/not-a-uuid`,
      `${ASSET}/../main.json`,
      `${ASSET}/./main.json`,
      `${ASSET}/%2e%2e/main.json`,
      `${ASSET}/lod%2fmain.json`,
      `${ASSET}/lod\\main.json`,
      `${ASSET}//main.json`,
      `${ASSET}/main.html`,
      `${JOB}/accept/extra`,
    ])
      expect((await call(path)).status).toBe(404);
    for (const [path, method] of [
      [ROOT, 'HEAD'],
      [JOB, 'POST'],
      [ASSET + '/tile.glb', 'DELETE'],
    ]) {
      expect((await call(path!, { method })).status).toBe(405);
    }
    expect(seen).toHaveLength(count);
  });

  test('requires loopback host and same origin and answers preflights without CORS', async () => {
    const count = seen.length;
    const origin = `http://127.0.0.1:${devPort}`;
    const rejected: Record<string, string>[] = [
      { origin: 'null' },
      { origin: 'https://outside.example' },
      { origin: 'http://localhost:41060' },
      { 'sec-fetch-site': 'cross-site' },
      { host: 'outside.example' },
      { host: 'localhost:bad' },
    ];
    for (const headers of rejected) {
      const response = await call(ROOT, { headers });
      expect(response.status).toBe(403);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    }
    const preflight = await call(ROOT, {
      method: 'OPTIONS',
      headers: { origin, 'access-control-request-method': 'POST' },
    });
    expect(preflight.status).toBe(405);
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
    expect(seen).toHaveLength(count);
    expect((await call(ROOT, { headers: { origin } })).status).toBe(200);
  });

  test('forwards only the needed request headers and protects mutations', async () => {
    const count = seen.length;
    expect((await call(ROOT, { method: 'POST', body: ['{}'] })).status).toBe(403);
    expect((await call(JOB, { method: 'DELETE' })).status).toBe(403);
    expect(
      (
        await call(ROOT, {
          method: 'POST',
          headers: { ...WRITE, 'content-type': 'text/plain' },
          body: ['{}'],
        })
      ).status,
    ).toBe(415);
    expect((await call(ROOT, { method: 'POST', headers: WRITE, body: ['{'] })).status).toBe(400);
    expect(seen).toHaveLength(count);
    for (const path of [ROOT, JOB + '/accept', JOB + '/activate']) {
      const response = await call(path, {
        method: 'POST',
        headers: {
          ...WRITE,
          origin: `http://127.0.0.1:${devPort}`,
          authorization: 'Bearer secret',
          cookie: 'private=1',
          'x-forwarded-host': 'outside.example',
        },
        body: ['{"hello":', '1}'],
      });
      expect(response.status).toBe(200);
      const forwarded = seen.at(-1)!;
      expect(forwarded.body).toBe('{"hello":1}');
      expect(forwarded.headers['x-bell-bake']).toBe('1');
      expect(forwarded.headers['content-type']).toBe('application/json');
      for (const header of ['origin', 'authorization', 'cookie', 'x-forwarded-host']) {
        expect(forwarded.headers[header]).toBeUndefined();
      }
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.headers['cache-control']).toBe('no-store');
    }
    expect((await call(JOB, { method: 'DELETE', headers: WRITE })).status).toBe(200);
    expect(seen.at(-1)?.method).toBe('DELETE');
    expect(seen.at(-1)?.headers['x-bell-bake']).toBe('1');
  });

  test('limits declared and streamed POST size before contacting upstream', async () => {
    const count = seen.length;
    const oversized = 8 * 1024 * 1024 + 1;
    expect(
      (
        await call(ROOT, {
          method: 'POST',
          headers: { ...WRITE, 'content-length': String(oversized) },
        })
      ).status,
    ).toBe(413);
    expect(
      (
        await call(ROOT, {
          method: 'POST',
          headers: { ...WRITE, 'transfer-encoding': 'chunked' },
          body: [' '.repeat(oversized - 64 * 1024), ' '.repeat(64 * 1024)],
        })
      ).status,
    ).toBe(413);
    expect(seen).toHaveLength(count);
  });

  test('prevents redirects and caching upstream errors', async () => {
    const count = seen.length;
    const redirect = await call(ASSET + '/redirect.json');
    expect(redirect.status).toBe(502);
    expect(redirect.headers.location).toBeUndefined();
    expect(seen).toHaveLength(count + 1);
    const missing = await call(ASSET + '/error.json');
    expect(missing.status).toBe(404);
    expect(missing.headers['cache-control']).toBe('no-store');
  });

  test('closes the upstream stream if the client disconnects', async () => {
    const disconnected = new Promise<void>(resolve => (onServiceDisconnect = resolve));
    const client = request(
      {
        hostname: '127.0.0.1',
        port: devPort,
        path: ASSET + '/slow.glb',
      },
      res => res.once('data', () => client.destroy()),
    );
    client.end();
    await disconnected;
    onServiceDisconnect = undefined;
  });

  test('returns an uncached 503 when the upstream listener is gone', async () => {
    const gone = await listen(createServer());
    const gonePort = port(gone);
    await close(gone);
    const handler = bakeMiddleware(gonePort);
    const proxy = await listen(createServer((req, res) => handler(req, res, () => res.end())));
    try {
      const response = await call(ROOT, { port: port(proxy) });
      expect(response.status).toBe(503);
      expect(response.headers['cache-control']).toBe('no-store');
    } finally {
      await close(proxy);
    }
  });
});
