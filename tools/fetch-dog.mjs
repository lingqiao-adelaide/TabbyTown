/**
 * Downloads the German shepherd from Microsoft's Rocketbox library (MIT licence) and turns it
 * into public/assets/dogs/shepherd.glb. Needs Blender. Its credit is with the people's, in
 * fetch-people.mjs. Usage: node tools/fetch-dog.mjs [folder to keep the downloads in]
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const FROM = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animals/Dog_GermanShepard_01/';
const OUT = 'public/assets/dogs';

const dir = process.argv[2] ?? await mkdtemp(join(tmpdir(), 'dog-assets-'));
const files = ['Export/Dog_GermanShepard_01.fbx', 'Textures/shepherd_dog_color.tga', 'Textures/shepherd_dog_bump.tga'];
const local = await Promise.all(files.map(async (file) => {
  const to = join(dir, file.split('/').pop());
  if (existsSync(to)) return to;
  const res = await fetch(FROM + file, { headers: { 'User-Agent': 'asset-fetch' } });
  if (!res.ok) throw new Error(`${res.status} for ${file}`);
  await writeFile(to, Buffer.from(await res.arrayBuffer()));
  return to;
}));
await mkdir(OUT, { recursive: true });
await run(BLENDER, ['-b', '--factory-startup', '-P', 'tools/dog-export.py', '--', ...local, resolve(OUT, 'shepherd.glb')], { maxBuffer: 1e8 });
