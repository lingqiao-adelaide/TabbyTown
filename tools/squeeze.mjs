// Puts a compressed copy (.br) next to every file of the built game that gets clearly smaller by it: node tools/squeeze.mjs dist
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';

const squeeze = promisify(brotliCompress);
const kinds = new Set(['.html', '.js', '.css', '.json', '.svg', '.md', '.wasm', '.hdr', '.glb']);
const files = (await readdir(process.argv[2], { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && kinds.has(extname(f.name)));
let saved = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let file; (file = files.pop());) {
    const path = join(file.parentPath, file.name);
    const data = await readFile(path);
    const small = await squeeze(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
    if (small.length > data.length * 0.92) continue; // most models are packed already
    await writeFile(`${path}.br`, small);
    saved += data.length - small.length;
  }
}));
console.log(`Compressed copies save ${(saved / 1e6).toFixed(1)} MB`);
