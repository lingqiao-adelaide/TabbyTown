import * as THREE from 'three';
import { MaterialLibrary } from '../scene/MaterialLibrary';
import { fallingWater, openWater } from './water';

type Rgb = [number, number, number];

/** Repeatable random numbers, so textures look the same every run. */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiling texture painted per pixel. `metres` is the real size of one tile. */
function paint(size: number, metres: number, pixel: (x: number, y: number) => Rgb): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y);
      data.set([r, g, b, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / metres);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function speckle(base: Rgb, amount: number, metres: number, seed: number): THREE.DataTexture {
  const rnd = random(seed);
  return paint(128, metres, () => {
    const n = (rnd() - 0.5) * amount;
    return [base[0] + n, base[1] + n, base[2] + n];
  });
}

function planks(base: Rgb, boards: number, metres: number, seed: number): THREE.DataTexture {
  const rnd = random(seed);
  const size = 256;
  const board = size / boards;
  const tone = Array.from({ length: boards * 2 }, () => (rnd() - 0.5) * 34);
  const grain = Array.from({ length: size }, () => (rnd() - 0.5) * 16);
  return paint(size, metres, (x, y) => {
    const row = Math.floor(y / board);
    const shifted = (x + row * 97) % size;
    const seam = y % board < 1.5 || shifted % (size / 2) < 1.5;
    const n = tone[row * 2 + Math.floor(shifted / (size / 2))]! + grain[y]! + (rnd() - 0.5) * 6;
    const k = seam ? 0.55 : 1;
    return base.map((c) => Math.max(0, Math.min(255, (c + n) * k))) as Rgb;
  });
}

const surface = (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(options);

type LoadTexture = (name: string) => THREE.Texture;

/**
 * The shared material library. Given a texture loader it uses photo-scanned
 * surfaces; without one (in tests) it falls back to the painted patterns above.
 */
export function createMaterials(load?: LoadTexture): MaterialLibrary {
  const loaded = new Map<string, THREE.Texture>();
  /** `metres` is the real width of the scanned patch. */
  const scanned = (
    file: string, metres: number, fallback: THREE.MeshStandardMaterialParameters,
    options: THREE.MeshStandardMaterialParameters & { plainColor?: boolean } = {},
  ): THREE.MeshStandardMaterial => {
    if (!load) return surface(fallback);
    const { plainColor, ...rest } = options;
    const map = (kind: string, color = false) => {
      const key = `${file}_${kind}_${metres}`;
      if (loaded.has(key)) return loaded.get(key)!; // colours of one surface share its pictures
      const t = load(`${file}_${kind}`);
      loaded.set(key, t);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.setScalar(1 / metres);
      t.anisotropy = 8;
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const arm = map('arm');
    return surface({
      map: plainColor ? null : map('diff', true),
      normalMap: map('nor'), aoMap: arm, roughnessMap: arm, roughness: 1, ...rest,
    });
  };
  const plaster = (color: string, seed: number, base: Rgb) => scanned(
    'painted_plaster_wall', 2, { map: speckle(base, 8, 1, seed), roughness: 0.95 }, { color, plainColor: true },
  );

  const boards = (color: string) => scanned(
    'white_planks_clean', 1.8, { color, roughness: 0.7 }, { color, plainColor: true },
  );
  const stripes = (color: Rgb) => surface({
    map: paint(64, 0.5, (x) => (x < 32 ? color : [240, 234, 220])), roughness: 0.9, side: THREE.DoubleSide,
  });

  return new MaterialLibrary({
    'plaster.cream': plaster('#e6d3ae', 41, [226, 206, 170]),
    'plaster.rose': plaster('#d3a08c', 42, [206, 158, 138]),
    'plaster.blue': plaster('#a9bcc6', 43, [166, 184, 194]),
    'plaster.ochre': plaster('#cfa35a', 44, [204, 160, 90]),
    'brick.red': scanned('brick_4', 1, { map: speckle([150, 74, 52], 34, 0.4, 45), roughness: 0.95 }, { color: new THREE.Color(1.15, 1.1, 1.05) }),
    'brick.brown': scanned('red_brick_03', 1.6, { map: speckle([104, 62, 52], 26, 0.4, 46), roughness: 0.95 }, { color: new THREE.Color(1.7, 1.6, 1.5) }),
    'brick.pale': scanned('whitewashed_brick', 2, { map: speckle([196, 180, 160], 22, 0.4, 47), roughness: 0.95 }, { color: new THREE.Color(1.5, 1.42, 1.3) }),
    sandstone: scanned('sandstone_blocks_05', 3, { map: speckle([204, 184, 150], 22, 0.5, 48), roughness: 0.95 }, { color: new THREE.Color(1.3, 1.25, 1.2) }),
    'roof.clay': scanned('clay_roof_tiles_03', 2.6, { map: speckle([160, 78, 52], 26, 0.4, 49), roughness: 0.9 }),
    'roof.slate': scanned('roof_slates_02', 3, { map: speckle([104, 104, 100], 26, 0.4, 50), roughness: 0.9 }, { color: '#9aa0a6' }),
    cobbles: scanned('cobblestone_floor_08', 2, { map: speckle([140, 134, 126], 34, 0.4, 51), roughness: 0.9 }),
    'floor.herringbone': scanned('herringbone_parquet', 1.9, { map: planks([178, 128, 78], 8, 1, 52), roughness: 0.5 }),
    terrace: scanned('herringbone_pavement', 2, { map: speckle([140, 120, 100], 26, 0.4, 53), roughness: 0.9 }, { color: new THREE.Color(1.7, 1.55, 1.4) }),
    'tiles.check': scanned('floor_tiles_06', 3, { map: speckle([170, 162, 152], 26, 0.4, 54), roughness: 0.5 }),
    gravel: scanned('gravel_floor_02', 2, { map: speckle([188, 178, 160], 40, 0.2, 55), roughness: 1 }, { color: new THREE.Color(1.25, 1.18, 1.05) }),
    hedge: scanned('leafy_grass', 1.4, { map: speckle([44, 66, 32], 30, 0.2, 56), roughness: 1 }, { color: '#4c6335' }),
    'boards.green': boards('#29463c'),
    'boards.navy': boards('#2b3a55'),
    'boards.teal': boards('#2f6166'),
    'boards.white': boards('#e9e5da'),
    'paint.navy': surface({ color: '#2b3a55', roughness: 0.45 }),
    'paint.teal': surface({ color: '#2f6166', roughness: 0.45 }),
    'paint.mustard': surface({ color: '#c08f2c', roughness: 0.5 }),
    'paint.wine': surface({ color: '#6d2431', roughness: 0.45 }),
    'paint.black': surface({ color: '#23252a', roughness: 0.4 }),
    'paint.road': surface({ color: '#d9d6cc', roughness: 0.9 }),
    'awning.green': stripes([42, 78, 62]),
    'awning.red': stripes([158, 48, 42]),
    'awning.blue': stripes([52, 82, 120]),
    // Windows of houses nobody can enter: dark glass by day, lamplight in the evening.
    'glass.evening': surface({ color: '#1d2830', roughness: 0.06, metalness: 0.4, emissive: '#ffb765', emissiveIntensity: 0 }),
    'glass.late': surface({ color: '#1d2830', roughness: 0.06, metalness: 0.4, emissive: '#ffcf8c', emissiveIntensity: 0 }),
    'glow.warm': surface({ color: '#ffe2ae', emissive: '#ffc878', emissiveIntensity: 2.2 }),
    cushion: scanned('rough_linen', 0.27, { map: speckle([190, 120, 70], 18, 0.2, 57), roughness: 1 }, { color: '#c98a4b', plainColor: true }),
    pastry: surface({ map: speckle([196, 138, 72], 60, 0.06, 58), roughness: 0.8 }),
    peel: surface({ map: speckle([214, 178, 58], 44, 0.05, 64), roughness: 0.7 }),
    crust: surface({ map: speckle([176, 108, 50], 54, 0.09, 62), roughness: 0.85 }),
    dough: surface({ map: speckle([232, 214, 178], 18, 0.08, 63), roughness: 0.9 }),
    iron: surface({ color: '#6e6f72', roughness: 0.5, metalness: 0.8 }),
    embers: surface({ color: '#40140a', emissive: '#ff6a1e', emissiveIntensity: 2.6 }),
    'skin.fish': surface({ color: '#a9b8c2', roughness: 0.25, metalness: 0.5 }),
    'planter.clay': surface({ map: speckle([176, 96, 62], 22, 0.2, 61), roughness: 0.95 }),
    paper: surface({ color: '#f2eee4', roughness: 0.9 }),
    'fruit.orange': surface({ map: speckle([226, 124, 32], 22, 0.03, 59), roughness: 0.6 }),
    'fruit.green': surface({ map: speckle([122, 156, 58], 26, 0.04, 60), roughness: 0.6 }),
    'plaster.white': plaster('#e9e3d8', 1, [228, 222, 211]),
    'plaster.sage': plaster('#a3b096', 2, [166, 178, 156]),
    'paint.white': surface({ color: '#efece5', roughness: 0.45 }),
    'paint.sage': surface({ color: '#8d9c88', roughness: 0.5 }),
    'paint.red': surface({ color: '#b3261c', roughness: 0.5 }),
    'paint.green': surface({ color: '#2f4a3c', roughness: 0.45 }),
    'floor.oak': scanned('laminate_floor_02', 1.7, { map: planks([168, 122, 80], 8, 1.4, 3), roughness: 0.55 }, { color: new THREE.Color(1.55, 1.3, 1.05) }),
    'wood.oak': scanned('oak_veneer_01', 1.83, { map: planks([176, 130, 86], 2, 1.2, 4), roughness: 0.6 }),
    'wood.dark': scanned('oak_veneer_01', 1.83, { map: planks([92, 62, 44], 2, 1.2, 5), roughness: 0.55 }, { color: '#7d5a45' }),
    'wood.fence': scanned('weathered_planks', 2, { map: planks([140, 112, 86], 8, 1.2, 6), roughness: 0.9 }, { color: new THREE.Color(2.3, 1.95, 1.65) }),
    'fabric.blue': scanned('quatrefoil_jacquard_fabric', 0.28, { map: speckle([70, 92, 116], 26, 0.25, 7), roughness: 1 }, { color: '#51687f', plainColor: true }),
    'fabric.red': scanned('quatrefoil_jacquard_fabric', 0.28, { map: speckle([164, 58, 52], 40, 0.2, 8), roughness: 1 }),
    'fabric.linen': scanned('rough_linen', 0.27, { map: speckle([196, 188, 172], 14, 0.2, 21), roughness: 1 }, { color: '#cfc6b4', plainColor: true }),
    'fabric.sofa': scanned('rough_linen', 0.27, { map: speckle([84, 104, 112], 18, 0.2, 22), roughness: 1 }, { color: '#5f7a80', plainColor: true }),
    'fabric.white': scanned('cotton_jersey', 0.26, { map: speckle([232, 229, 222], 8, 0.2, 23), roughness: 1 }, { color: '#ebe7df', plainColor: true }),
    'fabric.duvet': scanned('cotton_jersey', 0.26, { map: speckle([150, 164, 178], 10, 0.2, 24), roughness: 1 }, { color: '#93a5b4', plainColor: true }),
    'fabric.towel': scanned('terry_cloth', 0.37, { map: speckle([176, 120, 92], 20, 0.2, 25), roughness: 1 }, { color: '#c08a6a', plainColor: true }),
    teddy: scanned('curly_teddy_natural', 0.34, { map: speckle([214, 200, 178], 26, 0.2, 26), roughness: 1 }),
    rope: scanned('hessian_230', 0.27, { map: speckle([190, 160, 116], 30, 0.1, 27), roughness: 1 }, { color: new THREE.Color(1.5, 1.35, 1.1) }),
    marble: scanned('marble_01', 1.5, { map: speckle([226, 224, 220], 8, 0.6, 28), roughness: 0.3 }, { color: new THREE.Color(1.25, 1.3, 1.4), roughness: 0.6 }),
    'tiles.wall': scanned('long_white_tiles', 1.27, { map: speckle([232, 234, 232], 6, 0.3, 29), roughness: 0.3 }),
    'tiles.floor': scanned('interior_tiles', 1.9, { map: speckle([186, 180, 170], 10, 0.5, 30), roughness: 0.6 }, { color: new THREE.Color(1.3, 1.3, 1.3) }),
    sand: surface({ map: speckle([206, 196, 178], 60, 0.12, 31), roughness: 1 }),
    kibble: surface({ map: speckle([128, 82, 48], 80, 0.05, 32), roughness: 1 }),
    'plastic.blue': surface({ color: '#5a86a3', roughness: 0.45 }),
    'plastic.black': surface({ color: '#1b1c1e', roughness: 0.4 }),
    porcelain: surface({ color: '#f6f6f3', roughness: 0.08 }),
    chrome: surface({ color: '#dfe3e6', roughness: 0.12, metalness: 1 }),
    'water.clear': surface({ color: '#9fc4cf', roughness: 0.02, transparent: true, opacity: 0.6 }),
    'fur.grey': surface({ map: speckle([120, 116, 112], 50, 0.03, 33), roughness: 1 }),
    leaf: surface({ color: '#5f8f4a', roughness: 0.8, side: THREE.DoubleSide }),
    gold: surface({ color: '#d9a441', roughness: 0.25, metalness: 1 }),
    cardboard: surface({ map: speckle([182, 140, 96], 14, 0.5, 9), roughness: 0.95 }),
    grass: scanned('leafy_grass', 2, { map: speckle([92, 124, 58], 46, 0.8, 10), roughness: 1 }, { color: '#a9c878' }),
    stone: scanned('concrete_pavement', 1.8, { map: speckle([150, 148, 142], 26, 0.6, 11), roughness: 0.85 }),
    paving: scanned('rectangular_paving', 2, { map: speckle([160, 146, 122], 26, 0.6, 12), roughness: 0.85 }),
    asphalt: scanned('asphalt_04', 4, { map: speckle([82, 82, 84], 26, 0.6, 13), roughness: 0.95 }, { color: '#a9a9ad' }),
    brick: scanned('brick_wall_006', 3, { map: speckle([150, 84, 62], 30, 0.4, 14), roughness: 0.95 }, { color: new THREE.Color(1.25, 1.2, 1.15) }),
    'roof.tiles': scanned('grey_roof_tiles', 3, { map: speckle([96, 98, 100], 26, 0.4, 15), roughness: 0.9 }),
    water: surface({ color: '#2d4a48', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.88 }),
    'water.pond': openWater(1.15, 0.24),
    'water.lake': openWater(3.5, 0.62),
    'water.fountain': openWater(1.7, 0.9),
    'water.fall': fallingWater(),
    'glass.dark': surface({ color: '#1d2830', roughness: 0.06, metalness: 0.4 }),
    ceramic: surface({ color: '#f1ede4', roughness: 0.2 }),
    steel: surface({ color: '#b9bdc0', roughness: 0.35, metalness: 0.9 }),
    glass: surface({
      color: '#dcebf2', roughness: 0.03, transparent: true, opacity: 0.12, depthWrite: false,
    }),
  });
}
