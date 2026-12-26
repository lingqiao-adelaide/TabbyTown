import * as THREE from 'three';
import { Layer, RAPIER, groups, type Physics } from '../engine/Physics';
import type { ModelSource } from '../engine/Assets';
import { Entity } from './Entity';
import { floorShade } from './floorShade';
import { joinBoxes, joinParts, partGeometry, partTurn } from './geometry';
import type { MaterialLibrary } from './MaterialLibrary';
import type { PrefabRegistry } from './PrefabRegistry';
import { signMaterial } from './sign';
import { buildGrass } from './structures/grass';
import { HEDGE_THICKNESS, buildHedgeLeaves } from './structures/hedge';
import { describeRoof, type Box, type Description } from './structures/describe';
import { placeModel } from './placeModel';
import { AreaState, Areas, REACH, type Site } from './Areas';
import type { DogDef, DoorDef, GrassDef, MarkerDef, ObjectDef, PartDef, PersonDef, Prefab, SceneFile, SpotDef, StructureDef, TrafficDef, Vec3Tuple, WaysDef, ZoneDef } from './schema';
import { WALL_THICKNESS, wallLength, wallPieces } from './structures/wall';
import { validateScene } from './validate';

const UP = new THREE.Vector3(0, 1, 0);
/** Metres from which something can be noticed, for every metre of its size. */
const HIDE_PER_METRE = 26;
const yaw = (degrees = 0) => new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(degrees));

/**
 * The running world built from a scene file. Structures and objects can be
 * added, moved and removed at any time, which is what the builder will need.
 */
export class World {
  readonly root = new THREE.Group();
  environment: SceneFile['environment'] = { sky: 'clear', startHour: 9 };
  zones: ZoneDef[] = [];
  markers: MarkerDef[] = [];
  people: PersonDef[] = [];
  dogs: DogDef[] = [];
  traffic: TrafficDef | undefined;
  spots: SpotDef[] = [];
  ways: WaysDef | undefined;
  doors: DoorDef[] = [];
  /** Goes up whenever something comes or goes, for those who keep lists of things. */
  version = 0;
  /** Gets the looks of newly fetched things ready to be drawn, so they appear without a hitch. */
  warm: ((looks: THREE.Object3D[]) => Promise<unknown>) | null = null;
  /** Told about objects that appear or disappear while playing, for sharing with others. */
  onAdded: ((def: ObjectDef) => void) | null = null;
  onRemoved: ((entity: Entity) => void) | null = null;
  private readonly looks = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>();
  private readonly hideable = new Map<string, Hideable[]>();
  private entities = new Map<string, Entity>();
  private byBody = new Map<number, Entity>();
  private areas = new Areas([]);
  /** Makes the solid parts of each thing. */
  private readonly shells = new Map<string, () => void>();
  /** Things that can change: they always exist, but far from the cat they stand still. */
  private readonly loose = new Set<string>();
  /** Words written on signs, which outlast the signs. */
  private readonly words = new Map<string, string>();
  private readonly sizes = new Map<string, number>();
  private readonly ready = new Set<string>();
  private readonly asked = new Set<string>();
  private ticks = 0;

  constructor(
    private readonly physics: Physics,
    private readonly prefabs: PrefabRegistry,
    private readonly materials: MaterialLibrary,
    private readonly models: ModelSource | null = null,
  ) {}

  /**
   * Replaces the current contents. Throws, changing nothing, if the file is invalid.
   * With `whole` false, the areas are left out until `arrive` or `tend` builds those near the cat.
   */
  load(data: unknown, whole = true): void {
    const errors = validateScene(data, this.prefabs, this.materials);
    if (errors.length) throw new Error(`Invalid scene:\n- ${errors.join('\n- ')}`);
    const scene = data as SceneFile;
    this.clear();
    this.environment = scene.environment;
    this.zones = scene.zones;
    this.markers = scene.markers;
    this.people = scene.people ?? [];
    this.dogs = scene.dogs ?? [];
    this.traffic = scene.traffic;
    this.spots = scene.spots ?? [];
    this.ways = scene.ways;
    this.doors = scene.doors ?? [];
    const areas = scene.areas ?? [];
    for (const { structures } of whole ? [scene, ...areas] : [scene]) structures.forEach((s) => this.addStructure(s));
    for (const { objects } of whole ? [scene, ...areas] : [scene]) objects.forEach((o) => this.build(o));
    if (whole) return;
    this.areas = new Areas(areas.map((area) => {
      const fixed: ObjectDef[] = [];
      for (const def of area.objects) {
        if (this.changes(this.prefabs.get(def.prefab))) this.freeze(this.build(def));
        else fixed.push(def);
      }
      return new AreaState(area, fixed, this.site);
    }));
  }

  /** Builds everything around a point at once, for when the cat appears there. */
  arrive(x: number, z: number): void {
    this.areas.tend(x, z, Infinity);
    this.wake();
    this.physics.step(); // lets queries see what was built
  }

  /** Whether all the cat could touch is there; builds it at once if need be. */
  attend(x: number, z: number): boolean {
    return this.areas.attend(x, z);
  }

  /** Builds and clears away areas as the cat moves about, a little at a time. */
  tend(x: number, z: number, milliseconds = 2): boolean {
    const done = this.areas.tend(x, z, milliseconds);
    if (this.ticks++ % 12 === 0) this.wake();
    return done;
  }

  /** What is there of each area, for the tuning readout. */
  get levels(): Record<string, number> {
    return Object.fromEntries(this.areas.list.map((a) => [a.id, a.level]));
  }

  /** The door that leads on from a place. */
  doorAt(x: number, y: number, z: number): DoorDef | undefined {
    return this.doors.find(({ area: [x0, z0, x1, z1], position }) => x > x0 && x < x1 && z > z0 && z < z1 && Math.abs(y - position[1]) < 1);
  }

  private readonly site: Site = {
    has: (id) => this.entities.has(id),
    build: (def) => void ('structure' in def ? this.makeStructure(def.structure, false) : this.build(def.object, false)),
    take: (id) => this.drop(id),
    solid: (id) => this.entities.get(id)?.solid ?? false,
    setSolid: (id, on) => this.setSolid(id, on),
    landmark: (def) => {
      if ('structure' in def) return def.structure.type !== 'grass';
      const { prefab, position: [x, , z] } = def.object;
      const size = this.sizeOf(prefab);
      return size * HIDE_PER_METRE > REACH.detailed && (size >= 6 || !this.isIndoor(x, z));
    },
    fetched: (prefabs) => this.fetched(prefabs),
  };

  private fetched(prefabs: readonly string[]): boolean {
    if (!this.models) return true;
    const missing = prefabs.filter((id) => !this.ready.has(id));
    if (!missing.length) return true;
    const fresh = missing.filter((id) => !this.asked.has(id));
    fresh.forEach((id) => this.asked.add(id));
    if (fresh.length) {
      void this.fetch(fresh);
    }
    return false;
  }

  private async fetch(prefabs: string[]): Promise<void> {
    await this.models?.loadModels(prefabs.flatMap((id) => this.filesOf(id)));
    if (prefabs.length) await this.warm?.(prefabs.map((id) => this.visual(id))).catch(() => {});
    prefabs.forEach((id) => this.ready.add(id));
  }

  /** Fetches all that is needed to show a scene to a cat at a certain place, and `others`: prefabs it may bring along. */
  async prepare(data: unknown, x: number, z: number, others: readonly string[] = []): Promise<void> {
    const scene = data as Partial<SceneFile>;
    const near = (scene.areas ?? []).filter((area) => new AreaState(area, area.objects, this.site).distance(x, z) <= REACH.seen);
    const used = [
      ...[scene, ...near].flatMap((part) => part.objects ?? []),
      ...(scene.areas ?? []).flatMap((area) => area.objects.filter((o) => this.prefabs.has(o.prefab) && this.changes(this.prefabs.get(o.prefab)))),
    ].map((o) => o.prefab);
    const missing = [...new Set([...used, ...others])].filter((id) => this.prefabs.has(id) && !this.ready.has(id));
    missing.forEach((id) => this.asked.add(id));
    await this.fetch(missing);
  }

  /** Whether something can be moved, broken or emptied, and so has to be remembered. */
  private changes(prefab: Prefab): boolean {
    return prefab.body === 'dynamic' || !!prefab.components?.some((c) => c.type === 'container');
  }

  /** Loose things fall only where there is something to fall on. */
  private wake(): void {
    for (const id of this.loose) {
      const { body } = this.entities.get(id)!;
      const { x, z } = body.translation();
      const solid = this.areas.solidAt(x, z);
      if (solid !== body.isEnabled()) body.setEnabled(solid);
    }
  }

  private freeze(entity: Entity): void {
    this.loose.add(entity.id);
    entity.body.setEnabled(false);
  }

  private setSolid(id: string, on: boolean): void {
    const entity = this.require(id);
    if (entity.solid === on) return;
    entity.solid = on;
    if (on) return this.shells.get(id)?.();
    while (entity.body.numColliders()) this.physics.world.removeCollider(entity.body.collider(0), false);
  }

  /** How far a prefab reaches across, in metres. */
  private sizeOf(prefabId: string): number {
    let size = this.sizes.get(prefabId);
    if (size === undefined) {
      const look = this.visual(prefabId);
      this.sizes.set(prefabId, (size = new THREE.Box3().setFromObject(look).getSize(new THREE.Vector3()).length()));
    }
    return size;
  }

  clear(): void {
    this.areas = new Areas([]);
    [...this.entities.keys()].forEach((id) => this.drop(id));
    this.words.clear();
    this.doors = [];
    this.zones = [];
    this.markers = [];
    this.people = [];
    this.dogs = [];
    this.traffic = undefined;
    this.spots = [];
    this.ways = undefined;
  }

  private filesOf(prefabId: string): string[] {
    const { model } = this.prefabs.get(prefabId);
    return model ? [model.file, ...(model.far ? [model.far.file] : [])] : [];
  }

  addStructure(def: StructureDef): Entity {
    return this.makeStructure(def, true);
  }

  private makeStructure(def: StructureDef, solid: boolean): Entity {
    this.assertFree(def.id);
    if (def.type === 'grass') {
      return this.track(new Entity(def.id, null, buildGrass(def), this.createBody('fixed', [0, def.top, 0])));
    }
    const { position, degrees, boxes, extra } = this.describe(def);
    const root = new THREE.Group();
    const body = this.createBody('fixed', position, degrees);
    for (const { geometry, material, clear } of joinBoxes(boxes)) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = !clear;
      root.add(mesh);
    }
    if (extra) root.add(...extra);
    return this.track(new Entity(def.id, null, root, body), solid, () => {
      for (const b of boxes) {
        if (b.solid === false) continue;
        const collider = RAPIER.ColliderDesc.cuboid(b.size[0] / 2, b.size[1] / 2, b.size[2] / 2)
          .setTranslation(...b.at)
          .setCollisionGroups(groups(Layer.structure));
        if (b.turn) collider.setRotation(b.turn);
        this.physics.world.createCollider(collider, body);
      }
    });
  }

  addObject(def: ObjectDef): Entity {
    const entity = this.build(def);
    if (this.areas.list.length && this.changes(this.prefabs.get(def.prefab))) {
      this.loose.add(def.id);
      this.wake();
    }
    this.onAdded?.(def);
    return entity;
  }

  private build(def: ObjectDef, isSolid = true): Entity {
    this.assertFree(def.id);
    const prefab = this.prefabs.get(def.prefab);
    const root = this.visual(def.prefab);
    const body = this.createBody(prefab.body, def.position, def.rotation);
    const solid = prefab.parts.filter((p) => p.solid !== false && p.shape !== 'sign');
    const layer = prefab.body === 'dynamic' ? Layer.prop : prefab.building ? Layer.structure : Layer.furniture;

    const zone = this.zoneAt(def.position[0], def.position[2]);
    if (prefab.body === 'fixed' && prefab.placement.surface === 'floor' && zone && zone.type !== 'outdoor') {
      const shade = floorShade(prefab.parts);
      if (shade) root.add(shade);
    }
    return this.track(new Entity(def.id, def.prefab, root, body, prefab.components, def), isSolid, () => {
      for (const part of solid) {
        const collider = partCollider(part)
          .setTranslation(...part.at)
          .setCollisionGroups(groups(layer))
          .setFriction(0.7)
          .setRestitution(0.1);
        if (part.turn) collider.setRotation(partTurn(part));
        if (prefab.mass) collider.setMass(prefab.mass / solid.length);
        this.physics.world.createCollider(collider, body);
      }
      for (const [x, y, z, w, h, d] of (prefab.guards ?? []) as [number, number, number, number, number, number][]) {
        this.physics.world.createCollider(
          RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setCollisionGroups(groups(layer)).setFriction(0.7), body,
        );
      }
    });
  }

  /** Just the looks of a prefab, for example to show it in the cat's mouth. */
  visual(prefabId: string): THREE.Group {
    const prefab = this.prefabs.get(prefabId);
    const root = new THREE.Group();
    let model = prefab.model && placeModel(prefab.model, this.models?.model(prefab.model.file) ?? null);
    const { far } = prefab.model ?? {};
    const light = far && placeModel(prefab.model!, this.models?.model(far.file) ?? null);
    if (model && light) model = new THREE.LOD().addLevel(model, 0).addLevel(light, far.beyond);
    for (const part of prefab.parts) {
      if (part.shape !== 'sign') continue;
      const mesh = this.sharedMesh(...this.signLook(prefabId, part));
      mesh.position.set(...part.at);
      mesh.quaternion.copy(partTurn(part));
      mesh.castShadow = false;
      mesh.userData.sign = part;
      root.add(mesh);
    }
    if (model) return root.add(model);
    for (const { geometry, material } of this.joined(prefab)) root.add(this.sharedMesh(geometry, material));
    for (const part of prefab.parts) {
      if (part.hidden || !part.fill) continue;
      const mesh = new THREE.Mesh(partGeometry(part), this.materials.get(part.material));
      mesh.position.set(...part.at);
      if (part.turn) mesh.quaternion.copy(partTurn(part));
      mesh.userData.fill = part.fill ? part.size[1] : 0;
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    return root;
  }

  /** Takes in something made elsewhere, such as a person, so it can be found, faded and used. */
  adopt(entity: Entity): Entity {
    this.assertFree(entity.id);
    return this.track(entity);
  }

  /** Hides what is too far away to notice. Small things vanish sooner than big ones. */
  hideFar(eye: THREE.Vector3): void {
    const inside = this.isIndoor(eye.x, eye.z);
    for (const [id, things] of this.hideable) {
      const entity = this.entities.get(id)!;
      for (const { object, centre, range, indoor } of things) {
        // Through a window, or from inside looking out, small things matter less.
        const reach = indoor === null || indoor === inside ? range : range * 0.45;
        object.visible = eye.distanceToSquared(centre ?? entity.root.position) < reach * reach;
      }
    }
  }

  /** Changes the words on an object's signs. */
  write(id: string, text: string): void {
    this.words.set(id, text);
    const signs: THREE.Mesh[] = [];
    this.entities.get(id)?.root.traverse((o) => o.userData.sign && signs.push(o as THREE.Mesh));
    if (!signs.length || signs[0]!.userData.text === text) return;
    const old = signs[0]!.userData.text === undefined ? null : signs[0]!.material as THREE.MeshStandardMaterial;
    const material = signMaterial({ ...(signs[0]!.userData.sign as PartDef), text });
    for (const mesh of signs) {
      mesh.material = material;
      mesh.userData.text = text;
    }
    old?.map?.dispose(); // the first words are shared with every copy, later ones are not
    old?.dispose();
  }

  hasPrefab(id: string): boolean {
    return this.prefabs.has(id);
  }

  move(id: string, position: Vec3Tuple, rotation = 0): void {
    const entity = this.require(id);
    const [x, y, z] = position;
    entity.body.setTranslation({ x, y, z }, true);
    entity.body.setRotation(yaw(rotation), true);
    this.physics.world.propagateModifiedBodyPositionsToColliders();
    entity.savePrevious();
    entity.interpolate(1);
    this.measure(entity);
  }

  remove(id: string): void {
    this.onRemoved?.(this.require(id));
    this.drop(id);
  }

  private drop(id: string): void {
    const entity = this.require(id);
    this.version++;
    this.shells.delete(id);
    this.loose.delete(id);
    if (this.words.has(id)) entity.root.traverse((o) => {
      const { material, userData } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (userData.text === undefined) return;
      material.map?.dispose(); // written for this sign alone
      material.dispose();
    });
    this.entities.delete(id);
    this.byBody.delete(entity.body.handle);
    this.hideable.delete(id);
    entity.dispose();
    this.physics.world.removeRigidBody(entity.body); // also removes its colliders
  }

  get(id: string): Entity | undefined {
    return this.entities.get(id);
  }

  all(): Iterable<Entity> {
    return this.entities.values();
  }

  entityOf(collider: RAPIER.Collider): Entity | undefined {
    const body = collider.parent();
    return body ? this.byBody.get(body.handle) : undefined;
  }

  marker(type: string): MarkerDef | undefined {
    return this.markers.find((m) => m.type === type);
  }

  private isIndoor(x: number, z: number): boolean {
    const type = this.zoneAt(x, z)?.type;
    return type !== undefined && type !== 'outdoor';
  }

  /** The most specific zone at a point: the smallest one containing it. */
  zoneAt(x: number, z: number): ZoneDef | undefined {
    const size = (zone: ZoneDef) => (zone.area[2] - zone.area[0]) * (zone.area[3] - zone.area[1]);
    return this.zones
      .filter(({ area: [x0, z0, x1, z1] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1)
      .sort((a, b) => size(a) - size(b))[0];
  }

  beforeStep(): void {
    for (const e of this.entities.values()) if (e.moves) e.savePrevious();
  }

  interpolate(alpha: number): void {
    for (const e of this.entities.values()) if (e.moves) e.interpolate(alpha);
  }

  /** Turns a measured structure into boxes to draw and collide with. */
  private describe(def: Exclude<StructureDef, GrassDef>): Description {
    if (def.type === 'hedge') {
      const [w, h, d] = [wallLength(def), def.height, def.thickness ?? HEDGE_THICKNESS];
      return {
        position: [def.from[0], 0, def.from[1]],
        degrees: along(def),
        boxes: [{ size: [w, h, d], at: [w / 2, h / 2, 0], material: this.materials.get('hedge') }],
        extra: buildHedgeLeaves(def),
      };
    }
    const material = this.materials.get(def.material);
    if (def.type === 'slab') {
      const [x0, z0, x1, z1] = def.area;
      const t = def.thickness ?? 0.2;
      return {
        position: [(x0 + x1) / 2, def.top - t / 2, (z0 + z1) / 2],
        degrees: 0,
        boxes: [{ size: [x1 - x0, t, z1 - z0], at: [0, 0, 0], material }],
      };
    }
    if (def.type === 'roof') return describeRoof(def, material, this.materials.get(def.gableMaterial));

    const t = def.thickness ?? WALL_THICKNESS;
    const left = def.leftMaterial ? this.materials.get(def.leftMaterial) : material;
    const sides = left === material ? material : [material, material, material, material, material, left];
    const boxes = wallPieces(def).map((p): Box => ({
      size: [p.u1 - p.u0, p.y1 - p.y0, p.kind === 'glass' ? 0.02 : p.kind === 'frame' ? t + 0.04 : t],
      at: [(p.u0 + p.u1) / 2, (p.y0 + p.y1) / 2, 0],
      material: p.kind === 'solid' ? sides : this.materials.get(p.kind === 'glass' ? 'glass' : 'paint.white'),
      clear: p.kind === 'glass',
      solid: p.kind !== 'frame',
    }));
    // Skirting boards run along the foot of the wall, stopping at doorways.
    for (const [side, sign] of [['right', 1], ['left', -1]] as const) {
      if (def.skirting !== side && def.skirting !== 'both') continue;
      for (const p of wallPieces(def)) {
        if (p.kind !== 'solid' || p.y0 > 0) continue;
        const [u0, u1] = [Math.max(p.u0, t / 2), Math.min(p.u1, wallLength(def) - t / 2)];
        boxes.push({
          size: [u1 - u0, 0.1, 0.015], at: [(u0 + u1) / 2, 0.07, sign * (t / 2 + 0.007)],
          material: this.materials.get('paint.white'), solid: false,
        });
      }
    }
    return {
      position: [def.from[0], def.base ?? 0, def.from[1]],
      degrees: along(def),
      boxes,
    };
  }

  private createBody(kind: 'fixed' | 'dynamic', at: Vec3Tuple, degrees = 0): RAPIER.RigidBody {
    const desc = kind === 'dynamic'
      ? RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.2).setAngularDamping(0.8).setCcdEnabled(true)
      : RAPIER.RigidBodyDesc.fixed();
    return this.physics.world.createRigidBody(desc.setTranslation(...at).setRotation(yaw(degrees)));
  }

  private track(entity: Entity, solid = true, shell?: () => void): Entity {
    this.version++;
    if (shell) this.shells.set(entity.id, shell);
    entity.solid = solid;
    if (solid) shell?.();
    this.entities.set(entity.id, entity);
    this.byBody.set(entity.body.handle, entity);
    entity.interpolate(1);
    this.root.add(entity.root);
    this.measure(entity);
    const words = this.words.get(entity.id);
    if (words !== undefined) this.write(entity.id, words);
    return entity;
  }

  /** Works out from how far away an entity can still be seen. */
  private measure(entity: Entity): void {
    const things: Hideable[] = [];
    const add = (object: THREE.Object3D, range: number, fixed: boolean, indoor: boolean | null) => {
      const box = new THREE.Box3().setFromObject(object);
      if (!box.isEmpty()) things.push({ object, range, indoor, centre: fixed ? box.getCenter(new THREE.Vector3()) : null });
    };
    if (!entity.moves) {
      // Thousands of things stand still: place them once instead of every frame.
      entity.root.traverse((o) => {
        o.matrixAutoUpdate = false;
        o.updateMatrix();
      });
    }
    entity.root.updateMatrixWorld(true);
    entity.root.traverse((o) => o.userData.range && add(o, o.userData.range as number, true, null));
    if (entity.prefabId) {
      const size = new THREE.Box3().setFromObject(entity.root).getSize(new THREE.Vector3()).length();
      const at = entity.body.translation();
      const indoor = this.isIndoor(at.x, at.z);
      const range = Math.max(size * HIDE_PER_METRE, 14);
      if (size < 6) add(entity.root, indoor ? Math.min(range, 20) : range, !entity.moves, indoor);
    }
    if (things.length) this.hideable.set(entity.id, things);
    else this.hideable.delete(entity.id);
  }

  /** The drawn parts of a prefab, joined by material and shared by every copy. */
  private joined(prefab: Prefab) {
    let look = this.looks.get(prefab.id);
    if (!look) {
      const byMaterial = new Map<string, PartDef[]>();
      for (const part of prefab.parts) {
        if (part.hidden || part.fill || part.shape === 'sign') continue;
        byMaterial.set(part.material, [...(byMaterial.get(part.material) ?? []), part]);
      }
      look = [...byMaterial].map(([material, parts]) => ({ geometry: joinParts(parts), material: this.materials.get(material) }));
      this.looks.set(prefab.id, look);
    }
    return look;
  }

  private signLook(prefabId: string, part: PartDef): [THREE.BufferGeometry, THREE.Material] {
    const key = `${prefabId}|${part.text}|${part.at.join()}`;
    let look = this.looks.get(key);
    if (!look) this.looks.set(key, (look = [{ geometry: partGeometry(part), material: signMaterial(part) }]));
    return [look[0]!.geometry, look[0]!.material];
  }

  private sharedMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    // What shines must not stand in its own light.
    mesh.castShadow = !(material as THREE.MeshStandardMaterial).emissive?.getHex();
    mesh.receiveShadow = true;
    mesh.userData.shared = true;
    return mesh;
  }

  private assertFree(id: string): void {
    if (this.entities.has(id)) throw new Error(`"${id}" already exists`);
  }

  private require(id: string): Entity {
    const entity = this.entities.get(id);
    if (!entity) throw new Error(`Nothing called "${id}"`);
    return entity;
  }
}

interface Hideable {
  object: THREE.Object3D;
  /** Null when being indoors or not makes no difference. */
  indoor: boolean | null;
  /** Null for things that move: then the entity's own position counts. */
  centre: THREE.Vector3 | null;
  range: number;
}

/** Turn that points local +X from `from` to `to`. */
const along = ({ from, to }: { from: readonly number[]; to: readonly number[] }) =>
  THREE.MathUtils.radToDeg(-Math.atan2(to[1]! - from[1]!, to[0]! - from[0]!));

function partCollider({ shape, size: [x, y, z] }: PartDef): RAPIER.ColliderDesc {
  switch (shape) {
    case 'box':
    case 'sign':
    case 'rounded':
      return RAPIER.ColliderDesc.cuboid(x / 2, y / 2, z / 2);
    case 'cylinder':
    case 'lathe':
      return RAPIER.ColliderDesc.cylinder(y / 2, x / 2);
    case 'sphere':
      return RAPIER.ColliderDesc.ball(x / 2);
  }
}
