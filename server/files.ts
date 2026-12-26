import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.md': 'text/plain; charset=utf-8',
};
const YEAR = 'public, max-age=31536000, immutable';

interface File {
  path: string;
  size: number;
  type: string;
  tag: string;
  /** The size of its compressed copy, if `tools/squeeze.mjs` has made one. */
  small?: number;
  /** Its name changes with what is in it. */
  hashed: boolean;
}

/** Everything in a folder, looked up once: nothing outside it can ever be asked for. */
export async function serveFiles(folder: string, headers: Record<string, string>) {
  const files = new Map<string, File>();
  const found = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile() && !entry.name.startsWith('.'));
  for (const entry of found) {
    const path = join(entry.parentPath, entry.name);
    const url = `/${relative(folder, path).split(sep).join('/')}`;
    if (extname(path) === '.br') continue;
    const data = await readFile(path);
    files.set(url, {
      path, size: data.length, type: TYPES[extname(path)] ?? 'application/octet-stream',
      tag: `"${createHash('sha256').update(data).digest('base64url').slice(0, 20)}"`,
      hashed: /^\/assets\/[^/]+-[\w-]{8}\.(js|css|wasm)$/.test(url),
    });
  }
  for (const entry of found) {
    const path = join(entry.parentPath, entry.name);
    const whole = extname(path) === '.br' && files.get(`/${relative(folder, path).split(sep).join('/')}`.slice(0, -3));
    if (whole) whole.small = (await stat(path)).size;
  }

  return (request: IncomingMessage, response: ServerResponse): void => {
    const say = (status: number, more: Record<string, string | number> = {}) => response.writeHead(status, { ...headers, ...more });
    if (request.method !== 'GET' && request.method !== 'HEAD') return void say(405).end();
    const [asked = '/', query = ''] = (request.url ?? '/').split('?');
    const file = files.get(asked === '/' ? '/index.html' : asked);
    if (!file) return void say(404, { 'content-type': 'text/plain' }).end('Not here.');
    const about = {
      'content-type': file.type, etag: file.tag, vary: 'accept-encoding',
      // Models and pictures are asked for with the version of all of them.
      'cache-control': file.hashed || /(^|&)v=\w/.test(query) ? YEAR : 'no-cache',
    };
    if (request.headers['if-none-match']?.includes(file.tag)) return void say(304, about).end();
    const small = file.small && /\bbr\b/.test(String(request.headers['accept-encoding'])) ? file.small : undefined;
    say(200, { ...about, 'content-length': small ?? file.size, ...(small && { 'content-encoding': 'br' }) });
    if (request.method === 'HEAD') return void response.end();
    createReadStream(small ? `${file.path}.br` : file.path).on('error', () => response.destroy()).pipe(response);
  };
}
