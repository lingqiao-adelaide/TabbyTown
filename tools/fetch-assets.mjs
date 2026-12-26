/**
 * Downloads free CC0 assets from polyhaven.com, shrinks them for the web and
 * writes them to public/assets with a credits file. Run: npm run assets
 * Files that already exist are kept; delete one to fetch it again.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const OUT = 'public/assets';

const TEXTURES = [
  'leafy_grass', 'asphalt_04', 'concrete_pavement', 'rectangular_paving', 'brick_wall_006',
  'painted_plaster_wall', 'laminate_floor_02', 'oak_veneer_01', 'quatrefoil_jacquard_fabric',
  'weathered_planks', 'grey_roof_tiles',
  'rough_linen', 'cotton_jersey', 'curly_teddy_natural', 'hessian_230', 'marble_01', 'long_white_tiles',
  'interior_tiles', 'terry_cloth',
  'cobblestone_floor_08', 'red_brick_03', 'brick_4', 'whitewashed_brick', 'sandstone_blocks_05', 'clay_roof_tiles_03',
  'roof_slates_02', 'herringbone_parquet', 'herringbone_pavement', 'floor_tiles_06', 'gravel_floor_02', 'white_planks_clean',
];
const MODELS = [
  'jacaranda_tree', 'fern_02', 'flower_gazania', 'shrub_04', 'anthurium_botany_01', 'covered_car',
  'street_lamp_01', 'metal_trash_can', 'wooden_picnic_table', 'planter_box_01', 'potted_plant_02',
  'potted_plant_04', 'garden_gnome', 'watering_can_metal_01', 'outdoor_table_chair_set_01',
  'fire_hydrant', 'tree_stump_01', 'namaqualand_boulder_05',
  'mid_century_lounge_chair', 'modern_coffee_table_01', 'modern_wooden_cabinet', 'television_02',
  'wooden_display_shelves_01', 'side_table_01', 'drawer_cabinet', 'wooden_table_02', 'dining_chair_02',
  'modern_ceiling_lamp_01', 'hanging_picture_frame_02', 'fancy_picture_frame_01', 'ornate_mirror_01',
  'wall_clock', 'electric_stove', 'vintage_microwave', 'vintage_electric_kettle', 'brass_pot_01',
  'ceramic_vase_01', 'ceramic_vase_02', 'wicker_basket_01', 'throw_pillows_01', 'cardboard_box_01',
  'rubber_duck_toy', 'desk_lamp_arm_01', 'alarm_clock_01',
  'CoffeeCart_01', 'CashRegister_01', 'croissant', 'carrot_cake', 'strawberry_chocolate_cake', 'tea_set_01',
  'standing_chalkboard_01', 'round_wooden_table_02', 'bar_chair_round_01', 'painted_wooden_chair_01', 'painted_wooden_bench',
  'hanging_industrial_lamp', 'wooden_bookshelf_worn', 'sofa_02', 'pachira_aquatica_01', 
  'modular_street_seating', 'street_lamp_02', 'utility_box_01', 'planter_box_02', 'concrete_cat_statue', 'food_apple_01',
  'bananas', 'plastic_crate_01', 'wooden_crate_01', 'planter_pot_clay', 'wine_bottles_01', 'coffee_table_round_01',
  'periwinkle_plant', 'classic_laptop', 'shrub_02',
];
/** Share of triangles to keep for models that are heavier than a game needs. */
const SIMPLIFY = {
  namaqualand_boulder_05: 0.08, tree_stump_01: 0.25, fire_hydrant: 0.25, potted_plant_02: 0.3,
  garden_gnome: 0.3, street_lamp_01: 0.4, watering_can_metal_01: 0.4,
  dining_chair_02: 0.4, desk_lamp_arm_01: 0.4, wicker_basket_01: 0.5, modern_wooden_cabinet: 0.6, drawer_cabinet: 0.6,
  cardboard_box_01: 0.4,
  CoffeeCart_01: 0.6, carrot_cake: 0.15, strawberry_chocolate_cake: 0.15, tea_set_01: 0.2, bar_chair_round_01: 0.3,
  hanging_industrial_lamp: 0.4, modular_street_seating: 0.35, street_lamp_02: 0.35,
  planter_box_02: 0.4, wooden_bookshelf_worn: 0.5, concrete_cat_statue: 0.3, food_apple_01: 0.12, bananas: 0.08, plastic_crate_01: 0.4,
  wooden_crate_01: 0.5, wine_bottles_01: 0.12, periwinkle_plant: 0.4, croissant: 0.4, classic_laptop: 0.4,
};
/** Day, sunset, dusk and night, with how sharp each needs to be. */
const SKIES = {
  kloofendal_48d_partly_cloudy_puresky: '2k', qwantani_sunset_puresky: '2k', qwantani_dusk_2_puresky: '1k', qwantani_night_puresky: '2k',
};

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'asset-fetch' } });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
const files = async (id) => JSON.parse(await get(`https://api.polyhaven.com/files/${id}`));

async function texture(id) {
  const maps = { diff: 'Diffuse', nor: 'nor_gl', arm: 'arm' };
  const missing = Object.keys(maps).filter((m) => !existsSync(`${OUT}/textures/${id}_${m}.webp`));
  if (!missing.length) return;
  const list = await files(id);
  await Promise.all(missing.map(async (m) => {
    const jpg = await get(list[maps[m]]['1k'].jpg.url);
    await sharp(jpg).webp({ quality: m === 'nor' ? 88 : 82 }).toFile(`${OUT}/textures/${id}_${m}.webp`);
  }));
}

async function model(id) {
  const out = `${OUT}/models/${id}.glb`;
  if (existsSync(out)) return;
  const dir = await mkdtemp(join(tmpdir(), 'cat-assets-'));
  try {
    const source = (await files(id)).gltf?.['1k'].gltf;
    if (!source) throw new Error(`${id} is not offered as glTF`);
    const { url, include } = source;
    await Promise.all([[`${id}.gltf`, url], ...Object.entries(include).map(([p, f]) => [p, f.url])].map(async ([p, u]) => {
      const file = join(dir, p);
      if (!file.startsWith(dir)) throw new Error(`Unexpected path ${p}`);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, await get(u));
    }));
    const full = join(dir, 'full.glb');
    const tree = id === 'jacaranda_tree';
    const ratio = SIMPLIFY[id];
    await run('npx', ['gltf-transform', 'optimize', join(dir, `${id}.gltf`), tree || ratio ? full : out,
      '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '1024',
      '--simplify', 'false', '--flatten', 'false', '--join', 'false', '--instance', 'false', '--palette', 'false']);
    if (tree) {
      await run('node', ['tools/thin-foliage.mjs', full, out, '0.1', '0.08']);
      // Lighter copies for rows of trees and for trees far away.
      await run('node', ['tools/thin-foliage.mjs', full, `${OUT}/models/${id}_light.glb`, '0.022', '0.03']);
      await run('node', ['tools/thin-foliage.mjs', full, `${OUT}/models/${id}_far.glb`, '0.006', '0.008']);
    }
    if (ratio) {
      const light = join(dir, 'light.glb');
      await run('npx', ['gltf-transform', 'simplify', full, light, '--ratio', String(ratio), '--error', '0.004']);
      await run('npx', ['gltf-transform', 'meshopt', light, out]);
    }
  } catch (error) {
    await rm(out, { force: true }); // never leave half a file behind
    throw error;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function sky(id) {
  const out = `${OUT}/sky/${id}.hdr`;
  if (!existsSync(out)) await writeFile(out, await get((await files(id)).hdri[SKIES[id]].hdr.url));
}

await Promise.all(['textures', 'models', 'sky'].map((d) => mkdir(`${OUT}/${d}`, { recursive: true })));
const jobs = [
  ...TEXTURES.map((id) => () => texture(id)),
  ...MODELS.map((id) => () => model(id)),
  ...Object.keys(SKIES).map((id) => () => sky(id)),
];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = jobs.shift());) await job().catch((error) => console.warn('Skipped:', error.message.split('\n')[0]));
}));
async function cat(id) {
  const out = `${OUT}/cats/${id}.glb`;
  if (existsSync(out)) return;
  const dir = await mkdtemp(join(tmpdir(), 'cat-assets-'));
  try {
    const full = join(dir, 'full.glb');
    await writeFile(full, await get(`https://vinish-models.pages.dev/cats/${id}.glb`));
    // Not compressed further: the fur needs exact positions.
    await run('npx', ['gltf-transform', 'simplify', full, out, '--ratio', '0.45', '--error', '0.002']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
await mkdir(`${OUT}/cats`, { recursive: true });
await cat('orange-tabby');
// The people have their own script, which adds their credits at the end.
const people = existsSync(`${OUT}/CREDITS.md`) ? (await readFile(`${OUT}/CREDITS.md`, 'utf8')).split('\n## People')[1] : undefined;
await writeFile(`${OUT}/CREDITS.md`, `# Asset credits

## Cat

"Orange Tabby" by [vinish.dev](https://vinish.dev/free-3d-models/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Changed: simplified, with fur layers and new animation added. This credit must stay visible to players.

## Everything else

All files below come from [Poly Haven](https://polyhaven.com) and are free under
[CC0](https://polyhaven.com/license). They were resized and compressed by \`tools/fetch-assets.mjs\`.

${[...TEXTURES, ...MODELS, ...Object.keys(SKIES)].map((id) => `- [${id}](https://polyhaven.com/a/${id})`).join('\n')}
${people ? `\n## People${people}` : ''}`);
