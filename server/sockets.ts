import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { PULSE, ROOMS_PATH } from '../src/net/protocol.ts';
import { Allowance, Allowances } from './limits.ts';
import { Rooms } from './rooms.ts';

/** Large enough for the state of all scenes, and no more. */
const MAX_MESSAGE = 3_000_000;
/** A connection this far behind is hopeless: it is better off starting again. */
const MAX_BEHIND = 3_000_000;
/** Closing for good, as against losing the connection. Browsers say 1001 when a page is left. */
const GOODBYE = new Set([1000, 1001, 1005]);

export interface HttpLike {
  on(event: 'upgrade', listener: (request: IncomingMessage, socket: Duplex, head: Buffer) => void): unknown;
  on(event: 'close', listener: () => void): unknown;
}
export interface SocketOptions {
  who: (request: IncomingMessage) => string;
  /** Where others on the local network find the game. */
  addresses?: (request: IncomingMessage) => string[];
  /** Connections in all, and from one address. */
  most?: number;
  mostEach?: number;
}

/** Runs the rooms on a web server. */
export function serveRooms(http: HttpLike, { who, addresses = () => [], most = 1000, mostEach = 16 }: SocketOptions): Rooms {
  const rooms = new Rooms();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: { threshold: 1024, serverNoContextTakeover: true, clientNoContextTakeover: true } });
  const alive = new WeakSet<WebSocket>();
  const open = new Map<string, number>();
  /** Wrong room codes. */
  const wrong = new Allowances(15, 1 / 10);

  http.on('upgrade', (request, socket, head) => {
    const { host, origin } = request.headers;
    if (request.url?.split('?')[0] !== ROOMS_PATH) return; // the development server uses this too
    const from = who(request);
    // Only pages of this very game may connect, not other websites.
    if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return void socket.destroy();
    if (sockets.clients.size >= most || (open.get(from) ?? 0) >= mostEach) return void socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    sockets.handleUpgrade(request, socket, head, (ws) => {
      open.set(from, (open.get(from) ?? 0) + 1);
      // A busy game says about 80 things a second.
      const words = new Allowance(1500, 300);
      const bytes = new Allowance(MAX_MESSAGE * 2, 400_000);
      const visitor = rooms.visit((message) => {
        if (ws.readyState !== ws.OPEN) return;
        if (ws.bufferedAmount > MAX_BEHIND) ws.terminate();
        else ws.send(message);
      }, { addresses: addresses(request), guess: () => wrong.of(from).take(), mayGuess: () => !wrong.of(from).empty });
      alive.add(ws);
      ws.on('pong', () => alive.add(ws));
      ws.on('message', (data: Buffer) => {
        if (words.take() && bytes.take(data.length)) visitor.receive(String(data));
        else ws.terminate();
      });
      ws.on('close', (code) => {
        const left = (open.get(from) ?? 1) - 1;
        if (left > 0) open.set(from, left);
        else open.delete(from);
        if (GOODBYE.has(code)) visitor.leave();
        else visitor.lose();
      });
      ws.on('error', () => ws.terminate());
    });
  });

  // A computer that went to sleep never says goodbye. The pulse lets the game notice the same about us.
  let beat = 0;
  const check = setInterval(() => {
    beat++;
    wrong.tidy();
    for (const ws of sockets.clients) {
      if (ws.readyState === ws.OPEN) ws.send('{"t":"pulse"}');
      if (beat % 2) continue;
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, PULSE);
  check.unref();
  http.on('close', () => clearInterval(check));
  return rooms;
}
