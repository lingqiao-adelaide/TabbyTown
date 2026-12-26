import type { IncomingMessage, ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { Plugin } from 'vite';
import { Saves, savesHandler } from './saves.ts';
import { serveRooms, type HttpLike } from './sockets.ts';

type Web = HttpLike & { address(): unknown };
interface Middlewares {
  use(handle: (request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) => void): unknown;
}
const who = (request: IncomingMessage) => String(request.socket.remoteAddress);

/** Addresses of this computer on the local network, if the game listens there. */
const addressesFor = (http: Web) => (request: IncomingMessage): string[] => {
  const { address } = (http.address() ?? {}) as { address?: string };
  if (address === '127.0.0.1' || address === '::1') return [];
  const port = request.socket.localPort;
  return Object.values(networkInterfaces()).flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal && !n.cidr?.endsWith('/32')) // /32 is a VPN
    .map((n) => `http://${n!.address}:${port}`);
};

function serve(http: Web | null, middlewares: Middlewares): void {
  if (http) serveRooms(http, { who, addresses: addressesFor(http) });
  const keep = savesHandler(new Saves('saves'), who);
  middlewares.use((request, response, next) => void keep(request, response).then((done) => done || next(), next));
}

/** Runs the rooms and keeps the saves inside the game's own web server, at home and on the local network. */
export const roomServer = (): Plugin => ({
  name: 'house-cat-rooms',
  configureServer: (server) => serve(server.httpServer as Web | null, server.middlewares),
  configurePreviewServer: (server) => serve(server.httpServer as unknown as Web, server.middlewares),
});
