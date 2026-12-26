import { jet, pool } from './parts';
import type { ModelDef, PartDef, Prefab, Vec3Tuple } from '../../scene/schema';

const floor = { surface: 'floor', snap: 0.05 } as const;
const box = (size: Vec3Tuple, at: Vec3Tuple, material = 'wood.fence'): PartDef => ({ shape: 'box', size, at, material });
const tube = (d: number, h: number, material = 'stone', y = h / 2): PartDef => ({
  shape: 'cylinder', size: [d, h, d], at: [0, y, 0], material,
});
const thing = (id: string, name: string, category: string, model: ModelDef, parts: PartDef[], extra: Partial<Prefab> = {}): Prefab => ({
  id, name, category, body: 'fixed', placement: floor, model, parts, ...extra,
});
/** Plants the cat can walk straight through. */
const plant = (id: string, name: string, model: ModelDef): Prefab =>
  thing(id, name, 'plants', { center: true, ...model }, [{ ...tube(0.2, 0.2, 'grass'), solid: false }]);

const facade: PartDef[] = [
  box([9, 5.2, 7], [0, 2.6, 0], 'brick'),
  box([1.1, 2.1, 0.1], [0, 1.05, -3.52], 'paint.green'),
  box([1.3, 0.12, 0.7], [0, 0.06, -3.8], 'stone'),
  ...[[-2.7, 1.5], [2.7, 1.5], [-2.7, 4], [0, 4], [2.7, 4]].flatMap(([x, y]) => [
    box([1.5, 1.4, 0.08], [x!, y!, -3.5], 'paint.white'),
    box([0.62, 1.24, 0.1], [x! - 0.34, y!, -3.5], 'glass.dark'),
    box([0.62, 1.24, 0.1], [x! + 0.34, y!, -3.5], 'glass.dark'),
  ]),
];

export const outdoor: Prefab[] = [
  thing('tree.jacaranda', 'Shade tree', 'plants', { file: 'jacaranda_tree_light', scale: 0.36, far: { file: 'jacaranda_tree_far', beyond: 20 } }, [tube(0.36, 1.5, 'wood.dark')]),
  thing('stump', 'Tree stump', 'plants', { file: 'tree_stump_01', scale: 0.7 }, [tube(0.62, 0.24, 'wood.dark')]),
  plant('fern.large', 'Large fern', { file: 'fern_02', nodes: ['fern_02_b'] }),
  plant('fern.small', 'Small fern', { file: 'fern_02', nodes: ['fern_02_a'] }),
  plant('flowers.tall', 'Tall flowers', { file: 'flower_gazania', nodes: ['flower_gazania_h_LOD0'], scale: 1.3 }),
  plant('flowers.low', 'Low flowers', { file: 'flower_gazania', nodes: ['flower_gazania_f_LOD0'], scale: 1.3 }),
  plant('leafy.large', 'Leafy plant', { file: 'anthurium_botany_01', nodes: ['anthurium_botany_01_b'] }),
  thing('rock.pond', 'Pond rock', 'garden', { file: 'namaqualand_boulder_05', scale: 0.36 }, [box([0.4, 0.14, 0.22], [0, 0.07, 0], 'stone')]),
  thing('rock.large', 'Garden rock', 'garden', { file: 'namaqualand_boulder_05' }, [box([1.05, 0.42, 0.52], [0.03, 0.21, 0], 'stone')]),
  thing('table.picnic', 'Picnic table', 'garden', { file: 'wooden_picnic_table' }, [
    box([0.85, 0.05, 3], [0, 0.725, 0]),
    box([0.32, 0.05, 3], [-0.95, 0.43, 0]),
    box([0.32, 0.05, 3], [0.95, 0.43, 0]),
  ]),
  thing('table.bistro', 'Garden table and chairs', 'garden', { file: 'outdoor_table_chair_set_01' }, [
    box([0.7, 0.04, 0.69], [-0.08, 0.71, 0.075]),
    box([0.44, 0.04, 0.42], [0.02, 0.45, 0.58]),
    box([0.44, 0.04, 0.42], [-0.06, 0.45, -0.5]),
  ]),
  thing('planter.box', 'Planter', 'garden', { file: 'planter_box_01' }, [box([0.92, 0.42, 0.42], [0, 0.21, 0])]),
  thing('plant.potted', 'Potted plant', 'plants', { file: 'potted_plant_02' }, [tube(0.44, 0.33, 'brick')]),
  thing('plant.aloe', 'Small aloe', 'plants', { file: 'potted_plant_04' }, [tube(0.16, 0.16, 'ceramic')]),
  thing('gnome', 'Garden gnome', 'garden', { file: 'garden_gnome' }, [tube(0.22, 0.58, 'paint.red')]),
  {
    ...thing('watering-can', 'Watering can', 'garden', { file: 'watering_can_metal_01' }, [box([0.18, 0.2, 0.24], [0, 0.1, -0.03], 'steel')]),
    body: 'dynamic', mass: 1.1,
  },
  thing('car.covered', 'Covered car', 'street', { file: 'covered_car' }, [
    box([1.68, 0.72, 4.3], [0.04, 0.5, 0.02], 'steel'),
    box([1.35, 0.5, 2], [0.04, 1.1, -0.15], 'steel'),
  ]),
  {
    ...thing('lamp.street', 'Street lamp', 'street', { file: 'street_lamp_01' }, [tube(0.16, 3.8, 'steel')]),
    components: [{ type: 'lamp', at: [0, 3.25, 0], power: 26, range: 17 }],
  },
  thing('hydrant', 'Fire hydrant', 'street', {
    file: 'fire_hydrant', center: true,
    nodes: ['fire_hydrant', 'fire_hydrant_cap_01', 'fire_hydrant_cap_02', 'fire_hydrant_cap_03', 'fire_hydrant_chain'],
  }, [tube(0.26, 0.78, 'paint.red')]),
  thing('bin.metal', 'Metal bin', 'street', {
    file: 'metal_trash_can', center: true,
    nodes: ['metal_trash_can', 'metal_trash_can_handle_left', 'metal_trash_can_handle_right', 'metal_trash_can_lid'],
  }, [{ ...tube(0.56, 0.91, 'steel'), at: [0.1, 0.455, 0] }], { components: [{ type: 'bin', at: [0.1, 0, 0], size: [0.5, 0.5], round: true, top: 0.86 }] }),
  {
    id: 'pond', name: 'Pond', category: 'garden', body: 'fixed', placement: floor,
    parts: [{ ...tube(2.3, 0.02, 'water.pond', 0.005), solid: false }, jet(0.3, [0, 0, 0])],
    components: pool(2.1, 1.5, 0.015),
  },
  { id: 'house.brick', name: 'Neighbour house', category: 'buildings', body: 'fixed', placement: floor, parts: facade },
  {
    id: 'barrier.roadworks', name: 'Roadworks barrier', category: 'street', body: 'fixed', placement: floor,
    parts: [
      ...Array.from({ length: 6 }, (_, i) => box([2.4, 0.3, 0.06], [0, 0.17 + i * 0.3, 0], i % 2 ? 'paint.white' : 'paint.red')),
      box([0.08, 1.9, 0.12], [-1.16, 0.95, 0], 'steel'),
      box([0.08, 1.9, 0.12], [1.16, 0.95, 0], 'steel'),
    ],
  },
];
