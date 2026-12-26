/** Gives up on a try after this long without any new data. */
const STALLED = 5000;
const TRIES = 6;
/** Browsers open about this many connections anyway; queueing here keeps waiting files from counting as stalled. */
const AT_ONCE = 6;

let running = 0;
const queue: (() => void)[] = [];

async function turn(): Promise<void> {
  if (running >= AT_ONCE) await new Promise<void>((go) => queue.push(go));
  else running++;
}
function done(): void {
  const next = queue.shift();
  if (next) next();
  else running--;
}

async function once(url: string): Promise<ArrayBuffer> {
  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), STALLED);
  try {
    const response = await fetch(url, { signal: abort.signal });
    if (!response.ok) throw new Missing(`${url}: ${response.status}`);
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const reader = response.body!.getReader();
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      parts.push(value);
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), STALLED);
    }
    return await new Blob(parts).arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

/** The server answered that the file is not there; asking again will not help. */
class Missing extends Error {}

/** Fetches a file, trying again when a shaky network drops or stalls it. */
export async function download(url: string): Promise<ArrayBuffer> {
  await turn();
  try {
    for (let i = 1; ; i++) {
      try {
        return await once(url);
      } catch (error) {
        if (error instanceof Missing || i >= TRIES) throw error;
        await new Promise((resolve) => setTimeout(resolve, 150 * i));
      }
    }
  } finally {
    done();
  }
}
