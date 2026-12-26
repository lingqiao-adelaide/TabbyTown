import { createServer, type IncomingMessage } from 'node:http';
import { resolve } from 'node:path';
import { serveFiles } from './files.ts';
import { Saves, savesHandler } from './saves.ts';
import { serveRooms } from './sockets.ts';

/** The game on the internet: its files, the rooms and the saved games, in one program. */
const { PORT = '8080', GAME_DIR = 'dist', SAVES_DIR = 'saves', ADDRESS_HEADER = '', MAX_PLAYERS_ONLINE = '400', KEEP_DAYS = '365' } = process.env;

/** Behind a proxy everyone seems to come from the same address; the proxy says in a header who it really is. */
const who = (request: IncomingMessage): string => {
  const told = ADDRESS_HEADER && String(request.headers[ADDRESS_HEADER.toLowerCase()] ?? '').split(',')[0]!.trim();
  return told || String(request.socket.remoteAddress);
};

const files = await serveFiles(resolve(GAME_DIR), {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
});
const saves = new Saves(resolve(SAVES_DIR));
const keep = savesHandler(saves, who);

const http = createServer((request, response) => {
  if (request.url === '/healthz') return void response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ rooms: rooms.count }));
  keep(request, response).then((done) => done || files(request, response), () => response.destroy());
});
http.requestTimeout = 60_000;
const rooms = serveRooms(http, { who, most: Number(MAX_PLAYERS_ONLINE) });

const tidy = () => void saves.tidy(Number(KEEP_DAYS)).then((n) => n && console.log(`Removed ${n} saves nobody used for ${KEEP_DAYS} days`), (e) => console.error(e));
tidy();
setInterval(tidy, 86_400_000).unref();

http.listen(Number(PORT), () => console.log(`House Cat is on port ${PORT}`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    http.close(() => process.exit(0));
    http.closeAllConnections();
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
