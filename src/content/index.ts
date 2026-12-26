import type { SceneFile } from '../scene/schema';
import { PrefabRegistry } from '../scene/PrefabRegistry';
import { bakery } from './prefabs/bakery';
import { buildings } from './prefabs/buildings';
import { cafe } from './prefabs/cafe';
import { clinic } from './prefabs/clinic';
import { furniture } from './prefabs/furniture';
import { indoor } from './prefabs/indoor';
import { items } from './prefabs/items';
import { outdoor } from './prefabs/outdoor';
import { props } from './prefabs/props';
import { street } from './prefabs/street';
import shapes from './shapes.json';

export { createMaterials } from './materials';

const guards = shapes as Record<string, number[][]>;

export const createPrefabs = (): PrefabRegistry => new PrefabRegistry().register(
  ...[...furniture, ...props, ...outdoor, ...indoor, ...items, ...buildings, ...street, ...cafe, ...clinic, ...bakery]
    .map((prefab) => (guards[prefab.id] ? { ...prefab, guards: guards[prefab.id] } : prefab)),
);

/**
 * Every scene is a file `scenes/<id>.json`, or a folder with an `index.json` and one file
 * for each of its areas. They are found automatically and fetched when needed.
 */
const files = import.meta.glob<unknown>(['./scenes/*.json', './scenes/*/*.json'], { import: 'default' });

export const DEFAULT_SCENE = 'home';
/** Where a cat wakes up after fainting, on a `patient` marker. */
export const CLINIC = 'clinic';
/** What a scene is called in a sentence. */
export const sceneName = (id: string): string => (id === DEFAULT_SCENE ? 'the neighbourhood' : id === CLINIC ? 'the pet clinic' : id === 'bakery' ? 'the old bakery' : `the ${id.replaceAll('-', ' ')}`);
export const sceneIds: string[] = [...new Set(Object.keys(files).map((path) => path.split('/')[2]!.replace('.json', '')))];

/** Reads a scene and joins its areas to it. Areas may bring zones, people and paths of their own. */
export async function loadScene(id: string): Promise<SceneFile> {
  const single = files[`./scenes/${id}.json`];
  if (single) return await single() as SceneFile;
  const folder = `./scenes/${id}/`;
  if (!files[`${folder}index.json`]) throw new Error(`There is no scene "${id}"`);
  const names = Object.keys(files).filter((path) => path.startsWith(folder)).map((path) => path.slice(folder.length, -'.json'.length));
  const parts = await Promise.all(names.map(async (name) => ({ name, part: await files[`${folder}${name}.json`]!() as SceneFile })));
  const index = parts.find((p) => p.name === 'index')!.part;
  const areas = parts.filter((p) => p.name !== 'index');
  const all = [index, ...areas.map((a) => a.part)];
  const joined = <K extends 'zones' | 'markers' | 'people' | 'spots' | 'doors' | 'dogs'>(key: K) => all.flatMap((part) => (part[key] ?? []) as NonNullable<SceneFile[K]>[number][]);
  return {
    ...index,
    zones: joined('zones'), markers: joined('markers'), people: joined('people') as SceneFile['people'], spots: joined('spots') as SceneFile['spots'], doors: joined('doors') as SceneFile['doors'], dogs: joined('dogs') as SceneFile['dogs'],
    ways: { points: Object.assign({}, ...all.map((part) => part.ways?.points)), links: all.flatMap((part) => part.ways?.links ?? []) },
    areas: areas.map(({ name, part }) => ({ id: name, structures: part.structures ?? [], objects: part.objects ?? [] })),
  } as SceneFile;
}
