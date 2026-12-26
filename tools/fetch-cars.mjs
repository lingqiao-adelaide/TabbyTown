/**
 * Downloads the cars from Mint's free library (CC0) and turns them into public/assets/cars/*.glb,
 * with wheels that can turn. Needs Blender. Usage: node tools/fetch-cars.mjs [folder for the downloads]
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const FROM = 'https://mint.gg/free-3d-models/download/';
const OUT = 'public/assets/cars';
/** Name here, name there, length, wheel radius, and how far before and behind the middle the axles are. */
const CARS = [
  ['red', '1990s-compact-hatchback', 3.65, 0.295, 1.088, -1.222],
  ['taxi', 'black-city-taxi', 4.5, 0.365, 1.493, -1.228],
  ['van', 'compact-cargo-van', 3.65, 0.312, 1.13, -1.223],
  ['wine', 'burgundy-hatchback-car', 3.95, 0.322, 1.112, -1.336],
  ['blue', 'blue-hatchback-car', 3.95, 0.325, 1.15, -1.316],
  ['delivery', 'electric-delivery-van', 3.75, 0.292, 1.246, -1.205],
];

const dir = process.argv[2] ?? await mkdtemp(join(tmpdir(), 'car-assets-'));
await mkdir(OUT, { recursive: true });
await Promise.all(CARS.map(async ([name, theirs, ...numbers]) => {
  const file = join(dir, `${theirs}.glb`);
  if (!existsSync(file)) {
    const res = await fetch(`${FROM}${theirs}.glb`, { headers: { 'User-Agent': 'asset-fetch' } });
    if (!res.ok) throw new Error(`${res.status} for ${theirs}`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  }
  const { stdout } = await run(BLENDER, ['-b', '--factory-startup', '-P', 'tools/car-export.py', '--', file, resolve(OUT, `${name}.glb`), ...numbers.map(String)], { maxBuffer: 1e8 });
  console.log(name, stdout.split('\n').filter((l) => /^Wheel|rror/.test(l)).join(' | '));
}));

const CREDITS = 'public/assets/CREDITS.md';
const HEAD = '## Cars';
const text = (await readFile(CREDITS, 'utf8')).split(`\n${HEAD}`)[0].trimEnd();
await writeFile(CREDITS, `${text}\n\n${HEAD}\n\nThe moving cars come from [Mint's free 3D models](https://mint.gg/free-realistic-3d-car-models) and are CC0 1.0 (public domain):\n${
  CARS.map(([, theirs]) => `[${theirs}](https://mint.gg/free-3d-models/${theirs})`).join(', ')}. \`tools/fetch-cars.mjs\` gave them their size and separate wheels.\n`);
