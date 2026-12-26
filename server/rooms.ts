import { randomInt, randomUUID } from 'node:crypto';
import {
  CODE_LENGTH, COME_BACK, MAX_PLAYERS, NAME_LENGTH, type FromServer, type Player, type ToServer,
} from '../src/net/protocol.ts';

/** Letters that are hard to mix up when read aloud. */
const LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ';

interface Member {
  player: Player;
  send: (message: FromServer) => void;
  key: string;
  /** Set while the connection is lost: stops waiting for it. */
  stopWaiting?: () => void;
}
interface Room {
  code: string;
  members: Map<number, Member>;
  nextId: number;
  /** Arrivals in scenes so far. */
  arrivals: number;
}

export interface Visitor {
  receive(text: string): void;
  /** Goes for good. */
  leave(): void;
  /** The connection broke; the player may come back. */
  lose(): void;
}

const text = (value: unknown, length: number): string =>
  (typeof value === 'string' ? value : '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, length);

/**
 * Brings players together under a short code and passes on what they say.
 * It knows nothing about cats, so the game can change without changing it.
 */
export class Rooms {
  private readonly rooms = new Map<string, Room>();

  constructor(
    private readonly random: () => number = () => randomInt(1 << 30) / (1 << 30),
    /** Does something later, and returns how to call it off. */
    private readonly later: (work: () => void, seconds: number) => () => void = (work, seconds) => {
      const timer = setTimeout(work, seconds * 1000);
      timer.unref();
      return () => clearTimeout(timer);
    },
    private readonly most = 1000,
  ) {}

  /**
   * Someone opened a connection. `addresses` are where others can find this game.
   * `guess` is told of every wrong code, and `mayGuess` says whether another try is allowed.
   */
  visit(sendText: (text: string) => void, { addresses = [], guess = () => {}, mayGuess = () => true }: { addresses?: string[]; guess?: () => void; mayGuess?: () => boolean } = {}): Visitor {
    let room: Room | null = null;
    let me: Member | null = null;
    const send = (message: FromServer) => sendText(JSON.stringify(message));

    const enter = (to: Room, looks: { name: unknown; coat: unknown; home?: unknown }) => {
      const source = to.members.size ? this.keeper(to) : null;
      const id = to.nextId++;
      me = { send, key: randomUUID(), player: { id, name: text(looks.name, NAME_LENGTH) || `Cat ${id}`, coat: text(looks.coat, 24), home: this.freeHome(to, looks.home), scene: '', since: 0, away: false } };
      room = to;
      to.members.set(id, me);
      send({ t: 'joined', room: to.code, you: id, players: this.players(to), keeper: this.keeper(to), source, addresses, key: me.key });
      this.announce(to, id);
    };

    const handle = (message: ToServer) => {
      if (me && me.send !== send) return; // the player has come back on another line
      switch (message?.t) {
        case 'create': {
          if (room) return;
          if (this.rooms.size >= this.most) return send({ t: 'error', why: 'busy' });
          const fresh: Room = { code: this.newCode(), members: new Map(), nextId: 1, arrivals: 0 };
          this.rooms.set(fresh.code, fresh);
          return enter(fresh, message);
        }
        case 'join': {
          if (room) return;
          if (!mayGuess()) return send({ t: 'error', why: 'busy' });
          const found = this.rooms.get(text(message.room, 12).toUpperCase());
          if (!found) {
            guess();
            return send({ t: 'error', why: 'no-room' });
          }
          if (found.members.size >= MAX_PLAYERS) return send({ t: 'error', why: 'full' });
          return enter(found, message);
        }
        case 'back': {
          if (room) return;
          const found = mayGuess() ? this.rooms.get(text(message.room, 12)) : undefined;
          const same = found && [...found.members.values()].find((m) => m.key === message.key);
          if (!same) {
            guess();
            return send({ t: 'error', why: 'no-room' });
          }
          same.stopWaiting?.();
          same.stopWaiting = undefined;
          [room, me] = [found, same];
          // Until their game has caught up, others look after things.
          me.player.away = true;
          me.send = send;
          send({ t: 'back', players: this.players(room), keeper: this.keeper(room) });
          return this.announce(room, me.player.id);
        }
        case 'looks':
          if (!room || !me) return;
          me.player.name = text(message.name, NAME_LENGTH) || me.player.name;
          me.player.coat = text(message.coat, 24);
          me.player.home = this.freeHome(room, message.home, me);
          return this.announce(room);
        case 'away':
          if (!room || !me || me.player.away === !!message.on) return;
          me.player.away = !!message.on;
          return this.announce(room);
        case 'place':
          if (!room || !me) return;
          me.player.scene = text(message.scene, 40);
          me.player.since = ++room.arrivals;
          return this.announce(room);
        case 'say': {
          if (!room || !me || !message.word) return;
          const said: FromServer = { t: 'said', from: me.player.id, scene: text(message.scene, 40), word: message.word };
          if (message.to !== undefined) return room.members.get(message.to)?.send(said);
          for (const [id, member] of room.members) if (id !== me.player.id) member.send(said);
          return;
        }
        default:
          send({ t: 'error', why: 'bad' });
      }
    };

    return {
      receive: (raw) => {
        let message: ToServer;
        try {
          message = JSON.parse(raw) as ToServer;
        } catch {
          return send({ t: 'error', why: 'bad' });
        }
        handle(message);
      },
      leave: () => {
        if (room && me && me.send === send) this.remove(room, me);
        room = me = null;
      },
      lose: () => {
        const [from, who] = [room, me];
        room = me = null;
        if (!from || !who || who.send !== send) return;
        who.send = () => {}; // whoever comes back asks how things are
        who.player.away = true;
        who.stopWaiting = this.later(() => this.remove(from, who), COME_BACK);
        this.announce(from);
      },
    };
  }

  private remove(room: Room, { player, stopWaiting }: Member): void {
    stopWaiting?.();
    if (!room.members.delete(player.id)) return;
    if (room.members.size) this.announce(room);
    else this.rooms.delete(room.code);
  }

  get count(): number {
    return this.rooms.size;
  }

  private players(room: Room): Player[] {
    return [...room.members.values()].map((m) => ({ ...m.player }));
  }

  /** The home someone wishes for if nobody has it, else the one they had, else the first free one. */
  private freeHome(room: Room, wish: unknown, me?: Member): number {
    const taken = new Set([...room.members.values()].filter((m) => m !== me).map((m) => m.player.home));
    const all = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
    return [wish, me?.player.home, ...all].find((n): n is number => all.includes(n as number) && !taken.has(n as number)) ?? 0;
  }

  /** The player whose game looks after everything nobody is near: the first one who is there. */
  private keeper(room: Room): number {
    const players = this.players(room);
    return (players.find((p) => !p.away) ?? players[0]!).id;
  }

  private announce(room: Room, except?: number): void {
    const message: FromServer = { t: 'players', players: this.players(room), keeper: this.keeper(room) };
    for (const [id, member] of room.members) if (id !== except) member.send(message);
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(this.random() * LETTERS.length)]).join('');
      if (!this.rooms.has(code)) return code;
    }
  }
}
