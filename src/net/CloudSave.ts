import type { SaveFile, Store } from '../systems/Save';
import { SAVE_CODE, SAVES_PATH, type KeptSave } from './protocol';

const KEY = 'house-cat.cloud';
const EVERY = 30_000;
const PATIENCE = 5000;

interface Notes {
  code: string;
  /** Which version on the server the game here goes on from. */
  rev: number;
  /** Whether there is something here that the server has not got. */
  changed: boolean;
}
/** What to play with: the game that is here (`null`), or this one from the server. */
export type Found = SaveFile | null;
export type CloudState = 'off' | 'saved' | 'waiting';

/** "abcd efgh-jkmn" as it is kept. */
export const tidyCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const showCode = (code: string): string => code.replace(/(.{4})(?=.)/g, '$1-');

const isGame = (save: unknown): save is SaveFile => {
  const game = save as SaveFile | null;
  return typeof game === 'object' && !!game && typeof game.version === 'number' && Array.isArray(game.cat?.at) && !!game.life;
};

/**
 * Keeps a copy of the game on the server, under a secret code instead of an account.
 * The game in this browser always comes first: without a server everything works as before.
 */
export class CloudSave {
  /** The server has a game from another device that is newer than what is played here. */
  onNewer: ((save: SaveFile) => void) | null = null;
  onChange: (() => void) | null = null;
  state: CloudState = 'off';
  private notes: Notes | null;
  private latest: (() => SaveFile | null) | null = null;
  private sending: Promise<void> | null = null;
  private stopped = false;

  constructor(private readonly store: Store, private readonly ask: typeof fetch = (...a) => fetch(...a)) {
    this.notes = this.readNotes();
  }

  get code(): string | null {
    return this.notes?.code ?? null;
  }

  /** Before the game starts: whether another device has gone on with it. */
  async look(): Promise<Found> {
    if (!this.notes) return null;
    try {
      const kept = await this.fetch(this.notes.code);
      if (!kept) {
        // The server no longer knows it. What is here gets a new code.
        this.write(null);
        return null;
      }
      if (kept.rev === this.notes.rev || !isGame(kept.save)) return null;
      return this.take(kept);
    } catch {
      return null; // no server: play on with what is here
    }
  }

  /** Goes on with a game from another device. False if there is none with this code, null without a server. */
  async adopt(typed: string): Promise<SaveFile | false | null> {
    const code = tidyCode(typed);
    if (code.length !== SAVE_CODE) return false;
    try {
      const kept = await this.fetch(code);
      if (!kept || !isGame(kept.save)) return false;
      this.write({ code, rev: kept.rev, changed: false });
      return kept.save;
    } catch {
      return null;
    }
  }

  /** From now on sends the game now and then. `latest` gives what was last saved here. */
  begin(latest: () => SaveFile | null): void {
    this.latest = latest;
    setInterval(() => void this.send(), EVERY);
  }

  /** The game here was saved again. */
  touch(): void {
    if (this.notes && !this.notes.changed) this.write({ ...this.notes, changed: true });
  }

  /** Sends the game, if the server has not got it yet. */
  send(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.sending ??= this.push().finally(() => (this.sending = null));
    return this.sending;
  }

  /** Forgets the game, here and on the server. */
  async forget(): Promise<void> {
    this.stopped = true;
    const { code } = this;
    this.write(null);
    if (code) await this.request('DELETE', code).catch(() => {});
  }

  stop(): void {
    this.stopped = true;
  }

  private async push(): Promise<void> {
    const save = this.latest?.();
    if (!save || (this.notes && !this.notes.changed)) return;
    const { notes } = this;
    try {
      if (notes) this.write({ ...notes, changed: false }); // what is saved while this is on its way counts as new
      const answer = notes ? await this.request('PUT', notes.code, { rev: notes.rev, save }) : await this.request('POST', null, { save });
      if (this.stopped) return;
      if (answer.status === 409) {
        const kept = (await answer.json()) as KeptSave;
        if (!isGame(kept.save)) throw new Error('Not a game');
        this.stopped = true;
        this.onNewer?.(this.take(kept));
        return;
      }
      if (answer.status === 404) return this.write(null);
      if (!answer.ok) throw new Error(String(answer.status));
      const { code = notes!.code, rev } = (await answer.json()) as { code?: string; rev: number };
      this.write({ code, rev, changed: this.notes?.changed ?? false });
      this.tell('saved');
    } catch {
      if (notes && !this.stopped) this.write({ ...notes, changed: true });
      this.tell('waiting');
    }
  }

  private take(kept: KeptSave): SaveFile {
    this.write({ code: this.notes!.code, rev: kept.rev, changed: false });
    return kept.save as SaveFile;
  }

  private async fetch(code: string): Promise<KeptSave | null> {
    const answer = await this.request('GET', code);
    if (answer.status === 404 || answer.status === 400) return null;
    if (!answer.ok) throw new Error(String(answer.status));
    this.tell('saved');
    return (await answer.json()) as KeptSave;
  }

  private request(method: string, code: string | null, body?: unknown): Promise<Response> {
    return this.ask(SAVES_PATH, {
      method, cache: 'no-store', signal: AbortSignal.timeout(PATIENCE),
      headers: { ...(code && { authorization: `Save ${code}` }), ...(body !== undefined && { 'content-type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  }

  private tell(state: CloudState): void {
    this.state = state;
    this.onChange?.();
  }

  private readNotes(): Notes | null {
    try {
      const notes = JSON.parse(this.store.getItem(KEY) ?? 'null') as Notes | null;
      return notes && typeof notes.code === 'string' && Number.isFinite(notes.rev) ? notes : null;
    } catch {
      return null;
    }
  }

  private write(notes: Notes | null): void {
    this.notes = notes;
    try {
      if (notes) this.store.setItem(KEY, JSON.stringify(notes));
      else this.store.removeItem(KEY);
    } catch {
      // Storage is blocked; then the code only lasts for this visit.
    }
  }
}
