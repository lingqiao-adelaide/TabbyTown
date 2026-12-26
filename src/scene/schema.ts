/**
 * The world as data. The game loads these files and the future environment
 * builder will write them. Positions are metres; rotations are degrees about Y.
 */
export const SCENE_VERSION = 1;

export type Vec3Tuple = [number, number, number];
export type Point2 = [x: number, z: number];
/** [minX, minZ, maxX, maxZ] */
export type Area = [number, number, number, number];

export interface SceneFile {
  version: number;
  name: string;
  environment: { sky: 'clear' | 'overcast'; startHour: number };
  structures: StructureDef[];
  objects: ObjectDef[];
  zones: ZoneDef[];
  markers: MarkerDef[];
  /** Who lives here. */
  people?: PersonDef[];
  dogs?: DogDef[];
  traffic?: TrafficDef;
  /** Places where people spend time, and the paths between them. */
  spots?: SpotDef[];
  ways?: WaysDef;
  /** Parts of the scene that are only built while the cat is near. Everything else is always there. */
  areas?: AreaDef[];
  /** Ways into other scenes. */
  doors?: DoorDef[];
}

/** One place within a scene, kept in a file of its own. */
export interface AreaDef {
  id: string;
  structures: StructureDef[];
  objects: ObjectDef[];
}

/** Leads to another scene: a cat that walks into `area` comes out of the door `door` there. */
export interface DoorDef {
  id: string;
  /** What lies behind it, for example "the library". */
  name: string;
  area: Area;
  to: string;
  door: string;
  /** Where a cat stands that comes out of this door: outside `area`, facing away from it. */
  position: Vec3Tuple;
  rotation?: number;
}

export interface WaysDef {
  points: Record<string, Point2>;
  links: [string, string][];
}

/** Somewhere a person can be. */
export interface SpotDef {
  id: string;
  /** Read after "Now:", for example "on the café sofa". */
  name: string;
  /** Where they sit or stand. Not needed for a stroll. */
  position?: Vec3Tuple;
  rotation?: number;
  /** `inside` is a front door: behind it nobody is seen. */
  pose?: PersonDef['pose'] | 'inside';
  /** The path point it hangs on, and the free place in front of it. */
  from?: string;
  enter?: Point2;
  /** Path points to walk past, again and again, instead of staying in one place. */
  stroll?: string[];
}

/** Places a person from the people catalogue. */
export interface PersonDef {
  id: string;
  /** Id in the people catalogue. */
  person: string;
  position: Vec3Tuple;
  rotation?: number;
  /** `sit` leaves the lap free; `table` rests the hands on a table. */
  pose: 'stand' | 'sit' | 'table';
  /** Walks round these points again and again instead of standing still. */
  route?: Point2[];
  /** The day: from each hour on, one of these spots. Someone without a plan stays put. */
  plan?: { at: number; spots: string[] }[];
}

/** A guard dog on a chain. */
export interface DogDef {
  id: string;
  /** Where it rests. */
  position: Vec3Tuple;
  rotation?: number;
  /** What the chain is fastened to, and how long the chain is, in metres. */
  stake: Vec3Tuple;
  chain: number;
  /** Things that the chain lies round, such as its kennel. */
  around?: Area[];
}

export interface CarDef {
  id: string;
  /** A file in public/assets/cars, with its measures in config/traffic.ts. */
  look: string;
}

/** Cars that drive about. They come from beyond the edge of the scene and leave there. */
export interface TrafficDef {
  /** Height of the road. */
  ground: number;
  cars: CarDef[];
  /** Ways through the scene. One that joins another road waits until nobody comes to where it joins. `turns`: into or out of a narrow place. */
  routes: { id: string; points: Point2[]; joins?: Point2; turns?: number }[];
  /** Places with room for only one turning car at a time. A joining car waits before them. */
  narrows?: Area[];
  /** Where cars stop for cats too. */
  crossings: Area[];
}

export type StructureDef = WallDef | SlabDef | RoofDef | GrassDef | HedgeDef;

/** Clipped hedge between two points. Too dense for a cat to pass. */
export interface HedgeDef {
  id: string;
  type: 'hedge';
  from: Point2;
  to: Point2;
  height: number;
  thickness?: number;
}

export interface WallDef {
  id: string;
  type: 'wall';
  from: Point2;
  to: Point2;
  height: number;
  base?: number;
  thickness?: number;
  /** Covers the side on your right when walking from `from` to `to`, and the edges. */
  material: string;
  /** The other side, for example plaster inside and brick outside. */
  leftMaterial?: string;
  openings?: OpeningDef[];
  /** Which sides get a skirting board, seen when walking from `from` to `to`. */
  skirting?: 'left' | 'right' | 'both';
}

export interface OpeningDef {
  type: 'doorway' | 'window' | 'catflap';
  /** Distance from the wall's `from` point to the middle of the opening. */
  at: number;
  width: number;
  height: number;
  /** Height of the bottom edge above the wall base. */
  sill?: number;
}

/** Floor, ceiling or ground. `top` is the height of its upper surface. */
export interface SlabDef {
  id: string;
  type: 'slab';
  area: Area;
  top: number;
  thickness?: number;
  material: string;
}

/** Gable roof. `area` includes the overhang; `base` is the height of the eaves. */
export interface RoofDef {
  id: string;
  type: 'roof';
  area: Area;
  base: number;
  height: number;
  ridge: 'x' | 'z';
  material: string;
  gableMaterial: string;
}

/** Living grass blades standing on whatever ground is at `top`. */
export interface GrassDef {
  id: string;
  type: 'grass';
  area: Area;
  top: number;
  /** Clumps per square metre. */
  density: number;
  /** Typical blade height in metres. */
  height: number;
  holes?: Area[];
}

export interface ObjectDef {
  id: string;
  prefab: string;
  position: Vec3Tuple;
  rotation?: number;
}

export interface ZoneDef {
  id: string;
  /** What players read; without one, the id. Several zones can share a name. */
  name?: string;
  /** Sets camera distance now, and sound and weather later. */
  type: 'indoor' | 'outdoor' | 'tight';
  area: Area;
}

export interface MarkerDef {
  /**
   * `catSpawn` is where the cat starts; `start` marks places players can choose to start.
   * `home` is where one player's cat lives: the first is home 0, and so on.
   */
  type: string;
  name?: string;
  /** For a home: the object whose sign says who lives there. */
  sign?: string;
  position: Vec3Tuple;
  rotation?: number;
}

/** One reusable kind of object: looks, physics, behaviour, placement rules. */
export interface Prefab {
  id: string;
  name: string;
  category: string;
  /**
   * Simple shapes. Without a model they are both the looks and the physics;
   * with one they are only the physics (and a fallback if the file is missing).
   */
  parts: PartDef[];
  model?: ModelDef;
  /**
   * Boxes [x, y, z, width, height, depth] over visible pieces that stick out of `parts`,
   * such as table legs. Made by `npm run shapes`.
   */
  guards?: number[][];
  body: 'fixed' | 'dynamic';
  /** Large enough to stop the camera like a wall, for example a house. */
  building?: boolean;
  /** Total mass in kilograms. Required for dynamic objects. */
  mass?: number;
  placement: { surface: 'floor' | 'wall' | 'any'; snap: number };
  /** Behaviours such as drinkable or breakable. */
  components?: ComponentDef[];
}

/**
 * One behaviour of a prefab. `at` and `size` [width, depth] mark the area,
 * relative to the object, where the cat uses it.
 */
export interface ComponentDef {
  type: string;
  at?: Vec3Tuple;
  size?: [number, number];
  /** The area is a circle as wide as `size` rather than a box. */
  round?: boolean;
  [setting: string]: unknown;
}

export interface ModelDef {
  /** File name in public/assets/models, without the extension. */
  file: string;
  /** Use only these named pieces of the file. */
  nodes?: string[];
  /** Moves single pieces, for models that come as a kit laid out in parts. */
  shift?: Record<string, Vec3Tuple>;
  scale?: number;
  /** Turn in degrees about Y. */
  rotation?: number;
  /** Move the chosen pieces so they stand centred on the object's origin. */
  center?: boolean;
  /** A lighter version of the file for when it is further away than `beyond` metres. */
  far?: { file: string; beyond: number };
}

export interface PartDef {
  shape: 'box' | 'rounded' | 'cylinder' | 'sphere' | 'lathe' | 'sign';
  /** Full size. Cylinder and lathe: diameter, height, diameter. */
  size: Vec3Tuple;
  /** Centre relative to the object's origin, which sits at its base. */
  at: Vec3Tuple;
  material: string;
  /** False for decoration the cat can pass through. */
  solid?: boolean;
  /** True for a part that only blocks movement and is never drawn. */
  hidden?: boolean;
  /** Corner radius of a rounded box. */
  radius?: number;
  /** Outline of a lathe shape as [radius, height] pairs, from its base. */
  profile?: [number, number][];
  /** Turn in degrees about X, Y and Z. */
  turn?: Vec3Tuple;
  /** Words on a flat `sign`, facing +Z. Lines are split at line breaks. */
  text?: string;
  ink?: string;
  font?: string;
  /** Drawn only as high as the object's container is full. */
  fill?: boolean;
}
