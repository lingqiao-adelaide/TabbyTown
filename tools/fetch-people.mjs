/**
 * Downloads the realistic people from Microsoft's Rocketbox library (MIT licence),
 * converts them with Blender and writes small files to public/assets/people.
 * Run: npm run people [-- <folder with downloaded sources>]
 * Set BLENDER if Blender is not in its usual macOS place.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const run = promisify(execFile);
const OUT = 'public/assets/people';
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const REPO = 'microsoft/Microsoft-Rocketbox';
const RAW = `https://raw.githubusercontent.com/${REPO}/master/`;

export const PEOPLE = [
  'Adults/Female_Adult_04', 'Adults/Female_Adult_05', 'Adults/Female_Adult_07', 'Adults/Female_Adult_15', 'Adults/Female_Adult_17',
  'Adults/Male_Adult_03', 'Adults/Male_Adult_06', 'Adults/Male_Adult_08', 'Adults/Male_Adult_12', 'Adults/Male_Adult_13', 'Adults/Male_Adult_14',
  'Professions/Chef_Female_01', 'Professions/Gardener_Male_01', 'Professions/Delivery_Male_01',
  'Professions/Medical_Female_01', 'Professions/Medical_Male_01',
];
/** Name in the game: name in the library. */
const MOVES = {
  sit: 'sit_chair_idle_neutral_01', sitLook: 'sit_chair_idle_look_around', sitThink: 'sit_chair_gestic_thoughtful',
  table: 'sit_table_idle_neutral_01', tableLook: 'sit_table_idle_look_around',
  stand: 'idle_neutral_01', standLook: 'idle_look_around_01', wait: 'idle_waiting_01', walk: 'walk_neutral',
  crouchIn: 'crouch_in', crouch: 'crouch_idle', crouchOut: 'crouch_out',
  talk: 'gestic_talk_neutral_01', chat: 'gestic_talk_relaxed_01',
};

const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'asset-fetch' } });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
};

async function download(dir) {
  const { tree } = JSON.parse(await get(`https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`));
  const paths = tree.map((t) => t.path);
  const jobs = [];
  for (const person of PEOPLE) {
    const who = person.split('/')[1];
    for (const p of paths) {
      if (!p.startsWith(`Assets/Avatars/${person}/`)) continue;
      const wanted = p.endsWith(`/${who}.fbx`) || (p.endsWith('.tga') && !/specular|wrinkle/.test(p));
      if (wanted) jobs.push([p, `src/${who}__${p.split('/').pop()}`]);
    }
  }
  for (const body of ['f', 'm']) {
    for (const name of Object.values(MOVES)) {
      const found = paths.filter((p) => p.endsWith(`/${body}_${name}.max.fbx`)).sort((a, b) => b.includes('static') - a.includes('static'));
      if (found[0]) jobs.push([found[0], `anim/${body}_${name}.fbx`]);
    }
  }
  await Promise.all(['src', 'anim'].map((d) => mkdir(join(dir, d), { recursive: true })));
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let job; (job = jobs.shift());) if (!existsSync(join(dir, job[1]))) await writeFile(join(dir, job[1]), await get(RAW + job[0]));
  }));
}

const source = process.argv[2] ?? await mkdtemp(join(tmpdir(), 'cat-people-'));
const plain = join(source, 'glb');
await download(source);
// Only what is not there yet, a few at a time.
const missing = PEOPLE.map((p) => p.split('/')[1]).filter((who) => !existsSync(join(plain, `${who}.glb`))).map((who) => `src/${who}__`);
if (!existsSync(join(plain, 'f_walk_neutral.glb'))) missing.push('anim/f_', 'anim/m_');
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let only; (only = missing.shift());) {
    await run(BLENDER, ['-b', '--factory-startup', '-P', 'tools/people-export.py', '--', source, plain], { env: { ...process.env, ONLY: only }, maxBuffer: 1e8 });
  }
}));

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await mkdir(OUT, { recursive: true });

await Promise.all(PEOPLE.map(async (person) => {
  const who = person.split('/')[1];
  const doc = await io.read(join(plain, `${who}.glb`));
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${OUT}/${who.toLowerCase()}.glb`, doc);
}));

/** Bones that carry the movement; the face is moved in code. */
const wanted = (name) => /^Bip01( (Pelvis|Spine\d?|Neck|Head|[LR] (Clavicle|UpperArm|Forearm|Hand|Finger\d+|Thigh|Calf|Foot|Toe0)))?$/.test(name);

/** Root positions of one movement, as a flat x, y, z list that may be changed in place. */
const rootPath = (doc, name) => {
  const animation = doc.getRoot().listAnimations().find((a) => a.getName() === name);
  const channel = animation.listChannels().find((c) => c.getTargetNode().getName() === 'Bip01' && c.getTargetPath() === 'translation');
  const input = channel.getSampler().getInput().getArray();
  const output = channel.getSampler().getOutput();
  return { times: input, values: output.getArray(), keep: (v) => output.setArray(v) };
};

/** Walking on the spot: the game moves the person, so the recording must not. */
function stayPut(doc, name) {
  const { times, values, keep } = rootPath(doc, name);
  const last = times.length - 1;
  const span = times[last] - times[0];
  const drift = [0, 2].map((k) => values[last * 3 + k] - values[k]);
  console.log(`  ${name}: ${Math.hypot(...drift).toFixed(3)} m in ${span.toFixed(2)} s`);
  for (let i = 0; i <= last; i++) {
    const part = (times[i] - times[0]) / span;
    values[i * 3] -= drift[0] * part;
    values[i * 3 + 2] -= drift[1] * part;
  }
  keep(values);
}

/** Moves a recording so that it starts where the one before it ended. */
function follow(doc, name, before) {
  const from = rootPath(doc, before).values;
  const { values, keep } = rootPath(doc, name);
  const shift = [0, 2].map((k) => from[from.length - 3 + k] - values[k]);
  console.log(`  ${name}: moved ${Math.hypot(...shift).toFixed(3)} m to join ${before}`);
  for (let i = 0; i < values.length; i += 3) {
    values[i] += shift[0];
    values[i + 2] += shift[1];
  }
  keep(values);
}

for (const body of ['f', 'm']) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  const nodes = new Map();
  for (const [name, file] of Object.entries(MOVES)) {
    const from = await io.read(join(plain, `${body}_${file}.glb`));
    const animation = doc.createAnimation(name);
    for (const channel of from.getRoot().listAnimations()[0].listChannels()) {
      const bone = channel.getTargetNode().getName();
      const path = channel.getTargetPath();
      // Everyone keeps their own bone lengths, so only the root may move.
      if (!wanted(bone) || (path !== 'rotation' && !(bone === 'Bip01' && path === 'translation'))) continue;
      if (!nodes.has(bone)) {
        nodes.set(bone, doc.createNode(bone));
        scene.addChild(nodes.get(bone));
      }
      const s = channel.getSampler();
      const copy = (a) => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(copy(s.getInput())).setOutput(copy(s.getOutput())).setInterpolation('LINEAR');
      animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(bone)).setTargetPath(path).setSampler(sampler));
    }
  }
  console.log(`moves-${body}`);
  stayPut(doc, 'walk');
  follow(doc, 'crouch', 'crouchIn');
  follow(doc, 'crouchOut', 'crouch');
  await doc.transform(resample({ tolerance: 0.0004 }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${OUT}/moves-${body}.glb`, doc);
}

const credits = 'public/assets/CREDITS.md';
const old = await readFile(credits, 'utf8');
const text = old.split('\n## People')[0].trimEnd();
const cars = old.split('\n## Cars')[1];
await writeFile(credits, `${text}

## People

People, their movements and the guard dog come from the [Microsoft Rocketbox avatar library](https://github.com/${REPO}),
Copyright (c) 2020 Microsoft, [MIT licence](https://github.com/${REPO}/blob/master/LICENSE.md).
Changed: converted to glTF and compressed by \`tools/fetch-people.mjs\`; petting, looking and blinking are added in code.
The dog was made smoother and given a new skeleton by \`tools/fetch-dog.mjs\`; its fur and all its movements are made in code.

The licence text:

${(await get(`${RAW}LICENSE.md`)).toString().trim().split('\n').map((l) => `> ${l}`.trimEnd()).join('\n')}
${cars ? `\n## Cars${cars}` : ''}`);
