import { request, type IncomingMessage, type ServerResponse } from 'node:http';
import type { TLSSocket } from 'node:tls';
import type { Plugin } from 'vite';

export const BAKE_DEV_PREFIX = '/__bell-dev/bake';
const DEFAULT_PORT = 41062;
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const DIR = /^[a-z0-9_-][a-z0-9_.-]*$/i;
const FILE = /^[a-z0-9_-][a-z0-9_.-]*\.(json|glb|jpg|png|webp|bin|bct|ktx2)$/i;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i;
const LOOPBACK_ADDR = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOOPBACK_HOST = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const JSON_TYPE = /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i;
const RESPONSE_HEADERS = ['content-type', 'content-length', 'content-encoding'] as const;

function hostName(host: string | undefined): string {
  if (!host) return '';
  if (host.startsWith('[')) return host.slice(0, host.indexOf(']') + 1).toLowerCase();
  return host.split(':')[0]!.toLowerCase();
}

/** Loopback peer, loopback Host header (no DNS rebinding), not a cross-site fetch. */
function isLocalRequest(req: IncomingMessage): boolean {
  if (!LOOPBACK_ADDR.has(req.socket?.remoteAddress ?? '')) return false;
  if (!LOOPBACK_HOST.has(hostName(req.headers.host))) return false;
  const site = req.headers['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none';
}

type BakeMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => void;

export function bakePort(raw = process.env.BELL_BAKE_PORT): number {
  if (raw === undefined) return DEFAULT_PORT;
  const port = Number(raw);
  if (!/^[0-9]+$/.test(raw) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('BELL_BAKE_PORT must be a decimal port from 1 to 65535');
  }
  return port;
}

function sameOrigin(req: IncomingMessage): boolean {
  const host = req.headers.host ?? '';
  if (!LOCAL_HOST.test(host)) return false;
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  const scheme = (req.socket as TLSSocket).encrypted ? 'https' : 'http';
  try {
    return origin === new URL(`${scheme}://${host}`).origin;
  } catch {
    return false;
  }
}

function routeMethods(path: string): readonly string[] {
  const [, root, id, scope, ...parts] = path.split('/');
  if (root !== 'bake') return [];
  if (id === undefined) return ['GET', 'POST'];
  if (!UUID.test(id)) return [];
  if (scope === undefined) return ['GET', 'DELETE'];
  if ((scope === 'activate' || scope === 'accept') && parts.length === 0) return ['POST'];
  if (
    scope === 'okhtyrka' &&
    FILE.test(parts.at(-1) ?? '') &&
    parts.slice(0, -1).every(p => DIR.test(p))
  ) {
    return ['GET', 'HEAD'];
  }
  return [];
}

function send(res: ServerResponse, status: number, message: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(message);
}

function readJson(
  req: IncomingMessage,
  res: ServerResponse,
  forward: (body: Buffer) => void,
): void {
  if (!JSON_TYPE.test(req.headers['content-type'] ?? '') || req.headers['content-encoding']) {
    req.resume();
    return send(res, 415, 'expected application/json');
  }
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) {
    req.resume();
    return send(res, 413, 'body too large');
  }

  let size = 0;
  const chunks: Buffer[] = [];
  function cleanup() {
    req.off('data', onData);
    req.off('end', onEnd);
    res.off('close', cleanup);
    chunks.length = 0;
  }
  function onData(chunk: Buffer) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      cleanup();
      req.resume();
      return send(res, 413, 'body too large');
    }
    chunks.push(chunk);
  }
  function onEnd() {
    const body = Buffer.concat(chunks, size);
    cleanup();
    try {
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    } catch {
      return send(res, 400, 'invalid JSON');
    }
    forward(body);
  }
  res.once('close', cleanup);
  req.on('data', onData);
  req.once('end', onEnd);
}

function proxy(
  req: IncomingMessage,
  res: ServerResponse,
  port: number,
  path: string,
  body?: Buffer,
): void {
  const headers: Record<string, string> = {};
  if (req.method === 'POST' || req.method === 'DELETE') headers['x-bell-bake'] = '1';
  if (body) {
    headers['content-type'] = 'application/json';
    headers['content-length'] = String(body.length);
  }

  const upstream = request({ hostname: '127.0.0.1', port, path, method: req.method, headers });
  let response: IncomingMessage | undefined;
  const cancel = () => {
    response?.destroy();
    upstream.destroy();
  };
  res.once('close', () => {
    if (!res.writableFinished) cancel();
  });

  upstream.once('error', () => {
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) res.destroy();
    else send(res, 503, 'bake service unavailable');
  });
  upstream.once('response', reply => {
    response = reply;
    const status = reply.statusCode ?? 502;
    if (status >= 300 && status < 400) {
      cancel();
      return send(res, 502, 'unexpected bake service redirect');
    }
    reply.once('error', () => res.destroy());
    res.statusCode = status;
    for (const name of RESPONSE_HEADERS) {
      const value = reply.headers[name];
      if (value !== undefined) res.setHeader(name, value);
    }
    reply.pipe(res);
  });
  upstream.end(body);
}

export function bakeMiddleware(port: number): BakeMiddleware {
  return (req, res, next) => {
    // Check the raw target before URL parsing or any Vite path rewriting.
    const pathname = (req.url ?? '').split('?', 1)[0]!;
    const suffix = pathname.slice(BAKE_DEV_PREFIX.length);
    if (!pathname.startsWith(BAKE_DEV_PREFIX) || (suffix && !/^[\/\\%]/.test(suffix))) {
      return next();
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const reject = (status: number, message: string) => {
      req.resume();
      send(res, status, message);
    };
    if (!isLocalRequest(req) || !sameOrigin(req)) return reject(403, 'forbidden');
    if (req.headers.upgrade) return reject(400, 'unexpected upgrade');

    const path = '/bake' + suffix;
    const methods = routeMethods(path);
    if (methods.length === 0) return reject(404, 'unknown bake route');
    const method = req.method ?? '';
    if (!methods.includes(method)) {
      res.setHeader('Allow', methods.join(', '));
      return reject(405, 'method not allowed');
    }
    if ((method === 'POST' || method === 'DELETE') && req.headers['x-bell-bake'] !== '1') {
      return reject(403, 'missing bake header');
    }
    if (method === 'POST') return readJson(req, res, body => proxy(req, res, port, path, body));
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0) {
      return reject(400, 'unexpected body');
    }
    proxy(req, res, port, path);
  };
}

export function bakePreviewDevPlugin(): Plugin {
  return {
    name: 'bell-bake-dev',
    enforce: 'pre',
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,
    configureServer(server) {
      // Vite installs CORS before configureServer, including its own OPTIONS response.
      server.middlewares.stack.unshift({ route: '', handle: bakeMiddleware(bakePort()) });
    },
  };
}
