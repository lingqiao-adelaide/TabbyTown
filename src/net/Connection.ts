import { PULSE, ROOMS_PATH, type FromServer, type ToServer } from './protocol';

/** A line to the room server. Tests use one without a network. */
export interface Line {
  send(message: ToServer): void;
  close(): void;
  onMessage: ((message: FromServer) => void) | null;
  onClose: (() => void) | null;
}

/** Without a word from the server for this long, the connection is as good as lost. */
const SILENCE = PULSE * 2.6;

/** Opens a line to the server this page came from. */
export function connect(patience = 6000): Promise<Line> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${ROOMS_PATH}`);
    const line: Line = {
      send: (message) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message)),
      close: () => socket.close(1000),
      onMessage: null,
      onClose: null,
    };
    let heard = 0;
    let over = false;
    /** A dead connection can take minutes to close, so nobody waits for that. */
    const end = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      clearInterval(watch);
      socket.onmessage = null;
      if (socket.readyState !== WebSocket.CLOSED) socket.close(4000); // not a goodbye
      reject(new Error('No room server'));
      line.onClose?.();
    };
    const timer = setTimeout(end, patience);
    // Counts its own ticks: after sleep, or in a hidden page, the clock has moved on but nothing could arrive.
    const watch = setInterval(() => socket.readyState === WebSocket.OPEN && (heard += 1000) > SILENCE && end(), 1000);
    socket.onopen = () => {
      clearTimeout(timer);
      resolve(line);
    };
    socket.onmessage = (e) => {
      heard = 0;
      const message = JSON.parse(String(e.data)) as FromServer;
      if (message.t !== 'pulse') line.onMessage?.(message);
    };
    socket.onclose = end;
  });
}
