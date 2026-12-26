import * as THREE from 'three';
import { DOG, DOG_LINES } from '../config/dogs';
import type { EventBus } from '../engine/EventBus';
import type { Physics } from '../engine/Physics';
import type { CatController } from '../player/CatController';
import type { World } from '../scene/World';
import type { CatLife, LifeEvents } from '../systems/CatLife';
import { Dog, type DogState, type Prey } from './Dog';
import { DogView, type DogModel } from './DogView';

/** Beyond this nobody can hear or notice the dog, so it is left alone. */
const ASLEEP_BEYOND = 45;
const SHOWN_WITHIN = 70;

/**
 * The guard dogs of a scene. Playing together, a dog is moved by the game of the player whose
 * cat it is after: for that player it is where they see it, so that dodging is fair.
 */
export class Dogs {
  readonly list: Dog[] = [];
  readonly root = new THREE.Group();
  /** This player, the cats of the others here, and who looks after a dog whose driver has gone. */
  me = 0;
  others: () => readonly Prey[] = () => [];
  present: (id: number) => boolean = (id) => id === 0;
  lead: () => number = () => 0;
  /** A dog went over to another player's game, which has to hear of it at once. */
  onHandover: ((dog: Dog) => void) | null = null;
  private readonly views = new Map<string, DogView>();
  private readonly heard = new Map<Dog, { barks: number; growls: number }>();
  private readonly known = new Set<string>();
  private model: (() => Promise<DogModel | null>) | null = null;

  constructor(
    private readonly physics: Physics, private readonly world: World, private readonly cat: CatController,
    private readonly life: CatLife, private readonly events: EventBus<LifeEvents>,
  ) {
    this.enter();
    events.on('cat:meow', () => this.list.forEach((dog) => dog.driver === this.me && dog.hear(cat.feet)));
  }

  /** Meets the dogs of the scene that was just loaded. */
  enter(): void {
    this.list.length = 0;
    this.heard.clear();
    for (const def of this.world.dogs) {
      const dog = new Dog(this.physics, def);
      this.world.adopt(dog.entity);
      dog.driver = this.me;
      this.list.push(dog);
      this.heard.set(dog, { barks: 0, growls: 0 });
    }
    for (const [id, view] of this.views) view.root.visible = this.list.some((d) => d.def.id === id);
    if (this.model) void this.loadViews(this.model);
  }

  /** Fetches how a dog looks. The game can start before this is done. */
  async loadViews(load: () => Promise<DogModel | null>): Promise<void> {
    this.model = load;
    await Promise.all(this.list.map(async (dog) => {
      const { id } = dog.def;
      if (this.views.has(id)) return;
      const model = await load();
      if (!model || this.views.has(id)) return;
      const view = new DogView(model, dog.def);
      this.views.set(id, view);
      this.root.add(view.root);
      view.root.visible = this.list.some((d) => d.def.id === id);
    }));
  }

  /** Moves the cat aside where it would stand inside a dog. Run before the cat's own step. */
  makeRoom(): void {
    const { feet, giveWay } = this.cat;
    for (const dog of this.list) {
      const { x, y, z } = dog.position;
      if (Math.abs(feet.y - y) > DOG.body.height || Math.hypot(feet.x - x, feet.z - z) > 1) continue;
      const [ox, oz] = [Math.sin(dog.heading), Math.cos(dog.heading)];
      const [dx, dz] = [feet.x - x, feet.z - z];
      const along = THREE.MathUtils.clamp(dx * ox + dz * oz, -DOG.body.half, DOG.body.half);
      const [ax, az] = [dx - ox * along, dz - oz * along];
      const far = Math.hypot(ax, az);
      const deep = Math.min(DOG.body.apart - far, 0.13);
      if (deep <= 0) continue;
      const [nx, nz] = far > 0.001 ? [ax / far, az / far] : [oz, -ox];
      giveWay.x += nx * deep;
      giveWay.z += nz * deep;
    }
  }

  simulate(dt: number): void {
    const { feet, sneaking, speed } = this.cat;
    if (!this.list.length) return;
    const cats: Prey[] = [{ id: this.me, x: feet.x, y: feet.y, z: feet.z, speed, sneaking, still: this.life.faint !== null }, ...this.others()];
    for (const dog of this.list) {
      const near = dog.fromStake(feet);
      if (!this.present(dog.driver) && this.lead() === this.me) {
        dog.driver = this.me;
        dog.turn++;
      }
      if (dog.driver !== this.me) dog.follow(dt, cats);
      else if (near < ASLEEP_BEYOND || !dog.lying) {
        if (dog.simulate(dt, cats) === this.me) this.life.bitten(DOG.bite.damage, DOG_LINES);
        if (dog.target !== null && dog.target !== this.me && this.present(dog.target)) {
          dog.driver = dog.target;
          dog.turn++;
          this.onHandover?.(dog);
        }
      }
      if (near < dog.def.chain + 4 && !this.known.has(dog.def.id)) {
        this.known.add(dog.def.id);
        this.events.emit('say', { text: DOG_LINES.first });
      }
      this.listen(dog);
    }
  }

  render(dt: number, eye: THREE.Vector3): void {
    for (const dog of this.list) {
      const view = this.views.get(dog.def.id);
      if (!view) continue;
      const far = eye.distanceTo(dog.entity.root.position);
      view.root.visible = far < SHOWN_WITHIN;
      if (view.root.visible) view.update(dt, dog, far);
    }
  }

  states(): Record<string, DogState> {
    return Object.fromEntries(this.list.map((d) => [d.def.id, d.state()]));
  }

  /** Takes over what another player says, if it is up to them. `sure` is for the first news about a scene. */
  hear(states: Record<string, DogState>, from: number, sure = false): void {
    for (const dog of this.list) {
      const state = states[dog.def.id];
      if (state && (sure || state.turn > dog.turn || (state.turn === dog.turn && from === dog.driver && from !== this.me))) dog.lead(state);
    }
  }

  private listen(dog: Dog): void {
    const heard = this.heard.get(dog)!;
    const at = dog.position;
    if (dog.barks > heard.barks) this.events.emit('dog:bark', { at });
    if (dog.growls > heard.growls) this.events.emit('dog:growl', { at });
    heard.barks = dog.barks;
    heard.growls = dog.growls;
  }
}
