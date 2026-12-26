import * as THREE from 'three';
import { DOG } from '../config/dogs';
import { Layer, RAPIER, type Physics, type Vec3 } from '../engine/Physics';
import { Entity } from '../scene/Entity';
import type { DogDef } from '../scene/schema';

const { clamp, lerp, damp, degToRad } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** What the dog has to go round. Low things it steps over. */
const SOLID = Layer.structure | Layer.furniture;
const CHEST = 0.42;

export const MOODS = ['sleep', 'rest', 'alert', 'chase', 'bite', 'home'] as const;
export type Mood = (typeof MOODS)[number];

/** A cat, as the dog notices it. */
export interface Prey {
  /** The player whose cat it is. */
  id: number;
  x: number;
  y: number;
  z: number;
  speed: number;
  sneaking: boolean;
  /** Lies in a faint: no fun to chase. */
  still: boolean;
}

/** What another player's game needs to show this dog, or to carry on with it. */
export interface DogState {
  x: number;
  z: number;
  heading: number;
  speed: number;
  mood: Mood;
  time: number;
  /** The player whose cat it is after. */
  target: number | null;
  /** The player whose game moves it, and how often that has changed. */
  driver: number;
  turn: number;
  barks: number;
  growls: number;
}

/** A guard dog on a chain. It rests until it notices a cat, and then goes for the nearest one. */
export class Dog {
  readonly entity: Entity;
  mood: Mood = 'rest';
  /** Seconds in this mood. */
  time = 0;
  speed = 0;
  /** The chain is stretched out and holds it back. */
  taut = false;
  target: number | null = null;
  driver = 0;
  turn = 0;
  /** Counted, so that everyone hears each one once. */
  barks = 0;
  growls = 0;
  /** What it looks at. */
  readonly eyes: Vec3 = { x: 0, y: 0, z: 0 };
  watching = false;

  private x: number;
  private z: number;
  private direction: number;
  private suspicion = 0;
  private lost = 0;
  private stuck = 0;
  private barkIn = 0;
  /** This time its jaws have closed on something. */
  private bitten = false;
  private drowsy = false;
  /** Where the cat it is after was, and how fast it moves. */
  private readonly prey = { id: -1, x: 0, z: 0, vx: 0, vz: 0 };
  private led: { x: number; z: number; heading: number; speed: number } | null = null;

  constructor(private readonly physics: Physics, readonly def: DogDef) {
    const [x, y, z] = def.position;
    [this.x, this.z] = [x, z];
    this.direction = degToRad(def.rotation ?? 0);
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z).setRotation(this.facing()));
    this.entity = new Entity(def.id, null, new THREE.Group(), body, []);
  }

  get position(): Vec3 {
    return { x: this.x, y: this.def.position[1], z: this.z };
  }

  get heading(): number {
    return this.direction;
  }

  get lying(): boolean {
    return this.mood === 'sleep' || this.mood === 'rest';
  }

  /** Where the chain is fastened to it. */
  get collar(): { x: number; z: number } {
    return { x: this.x + Math.sin(this.direction) * DOG.collar, z: this.z + Math.cos(this.direction) * DOG.collar };
  }

  /** How far a cat is from what the chain is fastened to. */
  fromStake(at: { x: number; z: number }): number {
    const [sx, , sz] = this.def.stake;
    return Math.hypot(at.x - sx, at.z - sz);
  }

  /** Does everything for one step. Returns the player whose cat was bitten just now. */
  simulate(dt: number, cats: readonly Prey[]): number | null {
    this.time += dt;
    this.barkIn -= dt;
    this.taut = false;
    const near = cats.filter((c) => !c.still && this.fromStake(c) < this.def.chain + DOG.cares && Math.abs(c.y - this.def.position[1]) < 3);
    const cat = this.choose(near, dt);
    this.watching = cat !== null && this.mood !== 'sleep';
    if (cat) Object.assign(this.eyes, { x: cat.x, y: cat.y + 0.15, z: cat.z });
    let bitten: number | null = null;
    switch (this.mood) {
      case 'sleep':
      case 'rest':
        this.speed = 0;
        if (this.suspicious(near, dt)) this.wake();
        else if (this.time > (this.mood === 'rest' ? DOG.awake : DOG.asleep)) this.feel(this.mood === 'rest' ? 'sleep' : 'rest');
        break;
      case 'alert':
        this.speed = 0;
        if (cat) this.turnTo(Math.atan2(cat.x - this.x, cat.z - this.z), dt * 0.6);
        if (this.time > (this.drowsy ? DOG.rise.asleep : DOG.rise.awake)) this.feel('chase');
        break;
      case 'chase':
        if (cat) {
          this.lost = 0;
          bitten = this.chase(cat, dt);
        } else {
          this.speed = Math.max(0, this.speed - DOG.brake * dt);
          this.lost += dt;
          if (this.lost > DOG.forgets) this.feel('home');
        }
        break;
      case 'bite':
        // Snapping, it still lunges after the cat.
        this.speed = this.time < DOG.bite.shut && !this.bitten ? Math.max(this.speed, 2) : 0;
        if (cat && this.time < DOG.bite.shut && !this.bitten) {
          this.turnTo(Math.atan2(cat.x - this.x, cat.z - this.z), dt);
          if (Math.hypot(cat.x - this.x, cat.z - this.z) > 0.92) this.advance(dt);
          if (this.time >= DOG.bite.snap && this.reaches(cat, 1.12)) {
            this.bitten = true;
            bitten = cat.id;
          }
        }
        if (cat && this.time > 0.35) this.turnTo(Math.atan2(cat.x - this.x, cat.z - this.z), dt * 0.35);
        if (this.time > (this.bitten ? DOG.bite.pause : DOG.bite.missed)) this.feel('chase');
        break;
      case 'home': {
        if (this.suspicious(near, dt)) {
          this.wake();
          break;
        }
        const [hx, , hz] = this.def.position;
        const far = Math.hypot(hx - this.x, hz - this.z);
        if (far > 0.12 && this.time < 12) this.go({ x: hx, z: hz }, DOG.speed.trot, dt);
        else {
          this.speed = 0;
          const turn = degToRad(this.def.rotation ?? 0);
          this.turnTo(turn, dt * 0.4);
          if (Math.abs(angleTo(this.direction, turn)) < 0.05) this.feel('rest');
        }
        break;
      }
    }
    this.hold();
    this.moveBody();
    return bitten;
  }

  /** A sound made it look up. */
  hear(at: Vec3): void {
    if (this.lying && Math.hypot(at.x - this.x, at.z - this.z) < DOG.notice.meow) this.suspicion = 1;
  }

  /** Back to where it rests, as if nothing had happened. */
  settle(): void {
    [this.x, , this.z] = this.def.position;
    this.direction = degToRad(this.def.rotation ?? 0);
    this.speed = this.suspicion = this.lost = 0;
    this.target = this.led = null;
    this.feel('rest');
    this.moveBody();
  }

  state(): DogState {
    const { x, z, heading, speed, mood, time, target, driver, turn, barks, growls } = this;
    return { x, z, heading, speed, mood, time, target, driver, turn, barks, growls };
  }

  /** Takes over what another player's game says about this dog. */
  lead(state: DogState): void {
    const { x, z, heading, speed, mood, time, target, driver, turn, barks, growls } = state;
    if (![x, z, heading, speed, time, driver, turn, barks, growls].every(Number.isFinite) || !MOODS.includes(mood)) return;
    if (this.fromStake({ x, z }) > this.def.chain + 1) return;
    this.led = { x, z, heading, speed };
    if (mood !== this.mood) this.bitten = mood === 'bite'; // whoever moved it has judged that
    Object.assign(this, { speed, mood, time, target: Number.isFinite(target) ? target : null, driver, turn, barks, growls });
  }

  /** Run instead of `simulate` while another player's game moves it. */
  follow(dt: number, cats: readonly Prey[]): void {
    this.time += dt;
    const cat = cats.find((c) => c.id === this.target);
    this.watching = cat !== undefined && !this.lying;
    if (cat) Object.assign(this.eyes, { x: cat.x, y: cat.y + 0.15, z: cat.z });
    const { led } = this;
    if (!led) return;
    // Runs on until the next message, then blends into that.
    led.x += Math.sin(led.heading) * led.speed * dt;
    led.z += Math.cos(led.heading) * led.speed * dt;
    const far = Math.hypot(led.x - this.x, led.z - this.z) > 2.5;
    const ease = (from: number, to: number) => (far ? to : damp(from, to, 16, dt));
    this.x = ease(this.x, led.x);
    this.z = ease(this.z, led.z);
    this.direction = ease(this.direction, this.direction + angleTo(this.direction, led.heading));
    this.hold();
    this.moveBody();
  }

  /** The nearest cat, but it does not change its mind all the time. */
  private choose(cats: readonly Prey[], dt: number): Prey | null {
    this.stuck += dt;
    const far = (c: Prey) => Math.hypot(c.x - this.x, c.z - this.z) - (c.id === this.target ? DOG.loyal : 0);
    const now = cats.find((c) => c.id === this.target);
    if (now && (this.stuck < DOG.stick || this.mood === 'bite')) return now;
    const best = cats.reduce<Prey | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
    if ((best?.id ?? null) !== this.target) this.stuck = 0;
    this.target = best?.id ?? null;
    return best;
  }

  /** Whether it is sure by now that there is a cat. */
  private suspicious(cats: readonly Prey[], dt: number): boolean {
    const notice = DOG.notice[this.mood === 'sleep' ? 'asleep' : 'awake'];
    let most = 0;
    for (const c of cats) {
      const reach = c.speed < 0.15 ? notice.still : c.sneaking ? notice.sneak : c.speed > 2.5 ? notice.run : notice.walk;
      most = Math.max(most, 1 - Math.hypot(c.x - this.x, c.z - this.z) / reach);
    }
    this.suspicion = most > 0 ? this.suspicion + dt * (0.8 + most) : Math.max(0, this.suspicion - dt * 0.3);
    return this.suspicion >= DOG.sure;
  }

  private wake(): void {
    this.suspicion = 0;
    this.growls++;
    this.drowsy = this.mood === 'sleep';
    this.feel(this.mood === 'home' ? 'chase' : 'alert');
  }

  private feel(mood: Mood): void {
    this.mood = mood;
    this.time = 0;
    this.lost = 0;
    if (mood === 'sleep' || mood === 'rest') this.target = null;
  }

  private chase(cat: Prey, dt: number): number | null {
    const [sx, , sz] = this.def.stake;
    const gap = Math.hypot(cat.x - this.x, cat.z - this.z);
    const soon = this.foresee(cat, Math.min(DOG.foresee, gap / DOG.speed.run), dt);
    const out = this.fromStake(soon);
    // As near to the cat as the chain allows.
    const most = this.def.chain - DOG.collar + 0.02;
    const goal = out > most ? { x: sx + ((soon.x - sx) / out) * most, z: sz + ((soon.z - sz) / out) * most } : soon;
    if (this.reaches(cat, 1)) {
      this.feel('bite');
      this.bitten = false;
      this.growls++;
      return null;
    }
    const left = Math.hypot(goal.x - this.x, goal.z - this.z);
    const high = cat.y - this.def.position[1] > DOG.bite.height;
    const aim = Math.atan2(cat.x - this.x, cat.z - this.z);
    const off = Math.abs(angleTo(this.direction, aim));
    if (gap < 0.92 && !high && off > DOG.bite.angle * 0.8) {
      // Beside it: a long dog cannot turn there. It gets clear first, then faces the cat.
      this.speed = Math.max(0, this.speed - DOG.brake * dt);
      if (this.speed < 0.5) this.advance(dt, off < Math.PI / 2 ? -2 : 2);
    } else if (gap < 1.5 && !high && off > 0.8 && this.speed < 2.5) {
      this.speed = Math.max(0, this.speed - DOG.brake * dt);
      this.turnTo(aim, dt);
    } else if (left > (out > most ? 0.15 : 0.5) && !(high && gap < 0.75)) this.go(goal, DOG.speed.run, dt, high ? 0.7 : 0);
    else {
      this.speed = Math.max(0, this.speed - DOG.brake * dt);
      this.turnTo(aim, dt);
    }
    if (this.barkIn <= 0) {
      this.barks++;
      // Out of breath while it runs.
      this.barkIn = DOG.bark * (this.speed > 2 ? 1.7 : 1) * (0.85 + Math.random() * 0.4);
    }
    return null;
  }

  /** Where the cat will be, if it goes on like this. */
  private foresee(cat: Prey, seconds: number, dt: number): { x: number; z: number } {
    const { prey } = this;
    if (prey.id !== cat.id) Object.assign(prey, { id: cat.id, x: cat.x, z: cat.z, vx: 0, vz: 0 });
    // It takes a moment to see that the cat has turned.
    prey.vx = damp(prey.vx, clamp((cat.x - prey.x) / dt, -7, 7), 6, dt);
    prey.vz = damp(prey.vz, clamp((cat.z - prey.z) / dt, -7, 7), 6, dt);
    [prey.x, prey.z] = [cat.x, cat.z];
    return { x: cat.x + prey.vx * seconds, z: cat.z + prey.vz * seconds };
  }

  private reaches(cat: Prey, slack: number): boolean {
    const [dx, dz] = [cat.x - this.x, cat.z - this.z];
    const up = cat.y - this.def.position[1];
    return Math.hypot(dx, dz) < DOG.bite.reach * slack && up < DOG.bite.height && up > -0.3
      && Math.abs(angleTo(this.direction, Math.atan2(dx, dz))) < DOG.bite.angle * slack;
  }

  private turnTo(want: number, dt: number): void {
    const { slow, fast } = DOG.turn;
    const rate = lerp(slow, fast, clamp(this.speed / DOG.speed.run, 0, 1));
    this.direction += clamp(angleTo(this.direction, want), -rate * dt, rate * dt);
  }

  /** Runs toward a place, round what is in the way, and slows down before `stop`. */
  private go(goal: { x: number; z: number }, top: number, dt: number, stop = 0): void {
    const [dx, dz] = [goal.x - this.x, goal.z - this.z];
    const far = Math.hypot(dx, dz);
    const want = this.wayRound(Math.atan2(dx, dz), Math.min(far, 1.5));
    this.turnTo(want, dt);
    const ahead = Math.cos(angleTo(this.direction, want));
    // It cannot run where it does not look.
    const wish = Math.min(top * clamp(ahead * 1.15, 0.1, 1), Math.sqrt(2 * DOG.brake * Math.max(0, far - stop)) + 0.2);
    this.speed += clamp(wish - this.speed, -DOG.brake * dt, DOG.accel * dt);
    this.advance(dt);
  }

  /** One step ahead, or as far as there is room. With `shuffle`, a small step at that speed, backward below 0. */
  private advance(dt: number, shuffle = 0): void {
    if (shuffle) {
      this.x += Math.sin(this.direction) * shuffle * dt;
      this.z += Math.cos(this.direction) * shuffle * dt;
      return; // `hold` keeps it out of what is behind it
    }
    const way = { x: Math.sin(this.direction), y: 0, z: Math.cos(this.direction) };
    const free = this.physics.castBall({ x: this.x, y: this.def.position[1] + CHEST, z: this.z }, way, DOG.radius, this.speed * dt + DOG.nose - DOG.radius, SOLID);
    const step = free === null ? this.speed * dt : clamp(free - (DOG.nose - DOG.radius), -0.02, this.speed * dt);
    if (step < this.speed * dt) this.speed = Math.max(0, step / dt);
    this.x += way.x * step;
    this.z += way.z * step;
  }

  /** The direction nearest to the wanted one in which nothing is in the way. */
  private wayRound(want: number, far: number): number {
    const from = { x: this.x, y: this.def.position[1] + CHEST, z: this.z };
    const free = (turn: number) => this.physics.castBall(from, { x: Math.sin(turn), y: 0, z: Math.cos(turn) }, DOG.radius + 0.06, far + 0.25, SOLID) === null;
    if (free(want)) return want;
    // Rather the side it is turned to already, so that it does not waver.
    const side = angleTo(want, this.direction) >= 0 ? 1 : -1;
    for (const by of [0.35, 0.7, 1.05, 1.4, 1.75]) for (const s of [side, -side]) if (free(want + s * by)) return want + s * by;
    return want;
  }

  /** Keeps it on its chain, and out of walls when it turns. */
  private hold(): void {
    const [sx, , sz] = this.def.stake;
    for (const [along, radius] of [[DOG.nose - 0.1, 0.1], [-DOG.rump + 0.1, 0.1]] as const) {
      const at = { x: this.x + Math.sin(this.direction) * along, y: this.def.position[1] + CHEST, z: this.z + Math.cos(this.direction) * along };
      if (!this.lying && this.physics.touchesBall(at, radius, SOLID)) {
        const back = -Math.sign(along) * 0.05;
        this.x += Math.sin(this.direction) * back;
        this.z += Math.cos(this.direction) * back;
      }
    }
    const { x, z } = this.collar;
    const far = Math.hypot(x - sx, z - sz);
    const over = far - this.def.chain;
    if (over > -0.03) this.taut = !this.lying;
    if (over <= 0) return;
    this.x -= ((x - sx) / far) * over;
    this.z -= ((z - sz) / far) * over;
    // The chain stops it, as far as it was running outward.
    const outward = (Math.sin(this.direction) * (x - sx) + Math.cos(this.direction) * (z - sz)) / far;
    this.speed *= 1 - clamp(outward, 0, 1) * 0.6;
  }

  private facing(): THREE.Quaternion {
    return new THREE.Quaternion().setFromAxisAngle(UP, this.direction);
  }

  private moveBody(): void {
    this.entity.body.setNextKinematicTranslation(this.position);
    this.entity.body.setNextKinematicRotation(this.facing());
  }
}
