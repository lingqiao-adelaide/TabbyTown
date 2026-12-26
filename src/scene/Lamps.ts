import * as THREE from 'three';
import type { Entity } from './Entity';
import type { World } from './World';

/** Lights that can shine at once. Those indoors cast shadows, so they do not shine through walls. */
const INDOOR = 2;
const OUTDOOR = 3;
/** Lamps further from the viewer than this are not worth a light. */
const REACH = { indoor: 26, outdoor: 32 };
const CHOOSE_EVERY = 0.4;
const COLOUR = '#ffc987';
/** Glass and bulbs of lamp models, by the name of their material. */
const GLASS = /_(glass|globe|light)$/;

interface Lamp { at: THREE.Vector3; power: number; range: number; indoor: boolean }
interface Bulb { light: THREE.PointLight; lamp: Lamp | null; next: Lamp | null; level: number }

/**
 * Lets every object with a `lamp` component shine in the dark. There are many lamps
 * and few lights: the lamps nearest to the viewer get them.
 */
export class Lamps {
  readonly root = new THREE.Group();
  private readonly bulbs: Bulb[];
  private lamps: Lamp[] = [];
  private wait = 0;
  private seen = -1;
  private readonly known = new WeakMap<Entity, Lamp>();

  constructor(private readonly world: World, private readonly glowing: { material: THREE.MeshStandardMaterial; strength: number }[]) {
    this.bulbs = Array.from({ length: INDOOR + OUTDOOR }, (_, i) => {
      const light = new THREE.PointLight(COLOUR, 0, 10, 2);
      if (i < INDOOR) {
        light.castShadow = true;
        light.shadow.mapSize.set(512, 512);
        light.shadow.camera.near = 0.05;
        light.shadow.bias = -0.002;
        light.shadow.normalBias = 0.03;
        light.shadow.autoUpdate = false; // rooms stand still, so once is enough
      }
      this.root.add(light);
      return { light, lamp: null, next: null, level: 0 };
    });
    this.find();
  }

  /** Looks for lamps again, for when some were added or moved. */
  find(): void {
    this.seen = this.world.version;
    const glass = new Set<THREE.MeshStandardMaterial>();
    this.lamps = [];
    for (const entity of this.world.all()) {
      const lamp = entity.component('lamp');
      if (!lamp) continue;
      const old = this.known.get(entity);
      if (old) {
        this.lamps.push(old);
        continue;
      }
      entity.root.updateMatrixWorld(true);
      const at = entity.root.localToWorld(new THREE.Vector3(...(lamp.at ?? [0, 0, 0])));
      const zone = this.world.zoneAt(at.x, at.z);
      const found = { at, power: Number(lamp.power ?? 8), range: Number(lamp.range ?? 9), indoor: zone !== undefined && zone.type !== 'outdoor' };
      this.known.set(entity, found);
      this.lamps.push(found);
      entity.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = false; // it would shade its own light
        const material = o.material as THREE.MeshStandardMaterial;
        if (GLASS.test(material.name)) glass.add(material);
      });
    }
    for (const material of glass) {
      if (this.glowing.some((g) => g.material === material)) continue;
      material.emissive.set(COLOUR);
      material.emissiveMap = null;
      this.glowing.push({ material, strength: 3 });
    }
  }

  /** `on` runs from 0, all lamps off, to 1. */
  update(viewer: THREE.Vector3, on: number, dt: number): void {
    // By day there are no lights at all, which is quicker to draw.
    this.root.visible = on > 0;
    for (const { material, strength } of this.glowing) material.emissiveIntensity = on * strength;
    if ((this.wait -= dt) <= 0) {
      this.wait = CHOOSE_EVERY;
      if (this.seen !== this.world.version) this.find();
      this.choose(viewer);
    }
    for (const bulb of this.bulbs) {
      const { light } = bulb;
      const stays = bulb.lamp === bulb.next;
      bulb.level = THREE.MathUtils.damp(bulb.level, stays && bulb.lamp ? 1 : 0, 6, dt);
      if (!stays && bulb.level < 0.03) {
        bulb.level = 0;
        bulb.lamp = bulb.next;
        if (bulb.lamp) {
          light.position.copy(bulb.lamp.at);
          light.distance = bulb.lamp.range;
          light.shadow.needsUpdate = true;
        }
      }
      light.intensity = (bulb.lamp?.power ?? 0) * bulb.level * on;
    }
  }

  private choose(viewer: THREE.Vector3): void {
    for (const indoor of [true, false]) {
      const bulbs = this.bulbs.slice(indoor ? 0 : INDOOR, indoor ? INDOOR : undefined);
      const mine = new Set(bulbs.map((b) => b.next));
      // A lamp that already shines keeps its light unless another is clearly nearer.
      const far = (lamp: Lamp) => lamp.at.distanceTo(viewer) - (mine.has(lamp) ? 1.5 : 0);
      const best = this.lamps.filter((l) => l.indoor === indoor && far(l) < REACH[indoor ? 'indoor' : 'outdoor'])
        .sort((a, b) => far(a) - far(b)).slice(0, bulbs.length);
      const fresh = best.filter((l) => !mine.has(l));
      for (const bulb of bulbs) if (!bulb.next || !best.includes(bulb.next)) bulb.next = fresh.shift() ?? null;
    }
  }
}
