import { createHash, randomInt } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { SAVE_CODE, SAVES_PATH, type KeptSave } from '../src/net/protocol.ts';
import { Allowances } from './limits.ts';

const [pack, unpack] = [promisify(gzip), promisify(gunzip)];
export const MAX_SAVE = 600_000;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000;

/**
 * Saved games in a folder. Whoever has the code has the game; there are no accounts, and
 * nothing is kept about anyone. The files are named after a hash, so they do not give the codes away.
 */
export class Saves {
  /** Work on one save at a time. */
  private readonly busy = new Map<string, Promise<unknown>>();

  constructor(private readonly folder: string, private readonly most = 200_000) {}

  static code(): string {
    return Array.from({ length: SAVE_CODE }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  }

  static valid(code: unknown): code is string {
    return typeof code === 'string' && code.length === SAVE_CODE && [...code].every((c) => LETTERS.includes(c));
  }

  async read(code: string): Promise<KeptSave | null> {
    try {
      return JSON.parse(String(await unpack(await readFile(this.file(code)), { maxOutputLength: MAX_SAVE * 2 }))) as KeptSave;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  /** Keeps a new game under a new code. Null if there is no room for more. */
  async create(save: unknown): Promise<{ code: string; rev: number } | null> {
    await mkdir(this.folder, { recursive: true });
    if ((await readdir(this.folder)).length >= this.most) return null;
    const code = Saves.code();
    await this.write(code, { rev: 1, save });
    return { code, rev: 1 };
  }

  /**
   * Replaces a save, if it is still the one (`rev`) the player started from. Otherwise another
   * device has been playing meanwhile, and that one is returned instead.
   */
  update(code: string, rev: number, save: unknown): Promise<{ rev: number } | { newer: KeptSave } | null> {
    return this.alone(code, async () => {
      const kept = await this.read(code);
      if (!kept) return null;
      if (kept.rev !== rev) return { newer: kept };
      await this.write(code, { rev: rev + 1, save });
      return { rev: rev + 1 };
    });
  }

  /** Removes a save at the player's wish. */
  remove(code: string): Promise<void> {
    return this.alone(code, () => unlink(this.file(code)).catch(() => {}));
  }

  /** Clears away games nobody has played for a long time. */
  async tidy(days: number): Promise<number> {
    let gone = 0;
    for (const name of await readdir(this.folder).catch(() => [])) {
      const file = join(this.folder, name);
      const age = Date.now() - (await stat(file).catch(() => null))?.mtimeMs! || 0;
      if (age > days * DAY && (await unlink(file).then(() => true, () => false))) gone++;
    }
    return gone;
  }

  private file(code: string): string {
    return join(this.folder, `${createHash('sha256').update(code).digest('hex')}.json.gz`);
  }

  /** Writes beside the old file first, so that a crash never leaves half a game. */
  private async write(code: string, kept: KeptSave): Promise<void> {
    const file = this.file(code);
    await writeFile(`${file}.new`, await pack(JSON.stringify(kept)));
    await rename(`${file}.new`, file);
  }

  private async alone<T>(code: string, work: () => Promise<T>): Promise<T> {
    const before = this.busy.get(code) ?? Promise.resolve();
    const mine = before.then(work, work);
    this.busy.set(code, mine);
    try {
      return await mine;
    } finally {
      if (this.busy.get(code) === mine) this.busy.delete(code);
    }
  }
}

const reads = async (request: IncomingMessage): Promise<string | null> => {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    if ((size += part.length) > MAX_SAVE) return null;
    parts.push(part);
  }
  return Buffer.concat(parts).toString();
};

/** Answers what the game asks about saves. Returns false if the request is about something else. */
export function savesHandler(saves: Saves, who: (request: IncomingMessage) => string) {
  // Codes cannot be guessed at this pace, and nobody plays faster than this.
  const asked = new Allowances(40, 0.5);
  const wrong = new Allowances(10, 1 / 30);
  const made = new Allowances(10, 1 / 600);
  setInterval(() => [asked, wrong, made].forEach((a) => a.tidy()), 60_000).unref();

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    if (request.url?.split('?')[0] !== SAVES_PATH) return false;
    const answer = (status: number, body: unknown = {}) => {
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(status >= 400 && { connection: 'close' }) });
      response.end(JSON.stringify(body));
      return true;
    };
    const { origin, host, authorization } = request.headers;
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) return answer(403);
    const from = who(request);
    if (!asked.of(from).take() || wrong.of(from).empty) return answer(429);
    try {
      // The code goes in a header: addresses end up in logs.
      const code = authorization?.replace(/^Save /, '');
      const { method } = request;
      let body: { rev?: unknown; save?: { version?: unknown } } = {};
      if (method === 'POST' || method === 'PUT') {
        const text = await reads(request);
        if (text === null) return answer(413);
        try {
          body = JSON.parse(text) as typeof body;
        } catch {
          return answer(400);
        }
        if (typeof body?.save !== 'object' || !body.save || typeof body.save.version !== 'number') return answer(400);
      }
      if (method === 'POST') {
        if (!made.of(from).take()) return answer(429);
        const kept = await saves.create(body.save);
        return kept ? answer(201, kept) : answer(507);
      }
      if (!Saves.valid(code)) return answer(400);
      if (method === 'GET') {
        const kept = await saves.read(code);
        if (!kept) wrong.of(from).take();
        return kept ? answer(200, kept) : answer(404);
      }
      if (method === 'PUT') {
        const done = await saves.update(code, Number(body.rev), body.save);
        if (!done) wrong.of(from).take();
        return !done ? answer(404) : 'newer' in done ? answer(409, done.newer) : answer(200, done);
      }
      if (method === 'DELETE') {
        await saves.remove(code);
        return answer(200);
      }
      return answer(405);
    } catch (error) {
      console.error('Saves:', error instanceof Error ? error.message : error);
      return response.headersSent ? true : answer(500);
    }
  };
}
