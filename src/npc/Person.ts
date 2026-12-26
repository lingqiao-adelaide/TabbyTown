import * as THREE from 'three';
import { sharing, FRIENDSHIP, LINES, greetings, PET_SPOTS, SENSES, type LineKind, type Personality } from '../config/people';
import { Layer, RAPIER, groups, seeing, type Physics, type Vec3 } from '../engine/Physics';
import { Entity } from '../scene/Entity';
import type { ComponentDef, PersonDef, SpotDef } from '../scene/schema';
import { onto, type Point, type Ways } from './Ways';

const { clamp, damp, degToRad } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export type Stance = 'stand' | 'sit' | 'table' | 'walk' | 'crouch';

/** What a person can notice about the cat each step. */
export interface CatSight {
  feet: Vec3;
  heading: number;
  /** This person is stroking the cat, or has it asleep in their lap. */
  stroked: boolean;
  asleep: boolean;
}

/** What another player's game needs to show this person. */
export interface PersonState {
  x: number;
  z: number;
  heading: number;
  stance: Stance;
  speed: number;
  next: number;
  looking: boolean;
  stroking: boolean;
  saying: string;
  y: number;
  pose: Pose;
  /** Where they have settled or stroll; empty on the way. */
  spot: string;
}

/** `inside` means behind their front door. */
export type Pose = PersonDef['pose'] | 'inside';
const POSES: readonly Pose[] = ['stand', 'sit', 'table', 'inside'];
/** What surrounds a person on foot. */
export interface Street {
  ways: Ways;
  spots: ReadonlyMap<string, SpotDef>;
  hour: number;
  /** Whether somebody is right ahead on the path. */
  crowded(person: Person): boolean;
  /** Whether a seat or standing place is free of other people. */
  free(spot: SpotDef, person: Person): boolean;
  /** Whether a car is at a place. */
  car(x: number, z: number): boolean;
}

const STANCES: readonly Stance[] = ['stand', 'sit', 'table', 'walk', 'crouch'];
const WALK_SPEED = 1.25;
const SAY_SECONDS = 3.4;
/** Seconds to sit down or get up. */
const SIT_DOWN = 0.9;
/** Metres people keep to their right when they meet. */
const ASIDE = 0.23;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** One human: where they are, what they are doing and how they feel about the cat. */
export class Person {
  readonly entity: Entity;
  stance: Stance;
  /** Attention on the cat, and hand on the cat, eased by the view. */
  looking = false;
  stroking = false;
  speed = 0;
  friendship = 0;
  met = false;
  saying = '';

  pose: Pose;
  /** Where they want to be at this hour. Null for people who always stay where they are. */
  wish: SpotDef | null = null;
  spot = '';
  private home: { x: number; y: number; z: number; heading: number };
  private heading: number;
  /** The points of the way they walk, and whether it goes round and round. */
  private route: Point[];
  private loop = true;
  private bound = '';
  private aside = 0;
  /** The way to where a stroll begins. */
  private approach: Point[] = [];
  /** Sitting down or getting up: from here to `home`, or back. */
  private shift: { time: number; from: Vec3; to: Vec3; turn: number; then: Pose } | null = null;
  private next = 1;
  private pause = 0;
  private sayLeft = 0;
  private quiet = 0;
  private greeted = 0;
  private shareWait: number = 6;
  /** The cat did something so nice that the next meeting is certain to be rewarded. */
  private grateful = false;
  private busy = 0;
  private hour = 12;
  private readonly components: ComponentDef[] = [];
  private lastLine = '';
  /** Where another player's game has this person. */
  private led: { x: number; y: number; z: number; heading: number } | null = null;

  constructor(private readonly physics: Physics, readonly def: PersonDef, readonly who: Personality) {
    const [x, y, z] = def.position;
    this.heading = degToRad(def.rotation ?? 0);
    this.home = { x, y, z, heading: this.heading };
    this.route = (def.route ?? []).map(([px, pz]) => ({ x: px, z: pz }));
    this.stance = def.pose;
    this.pose = def.pose;
    const body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z).setRotation(this.turn()),
    );
    this.entity = new Entity(def.id, null, new THREE.Group(), body, this.components);
    this.build();
  }

  get facing(): number {
    return this.heading;
  }

  get inside(): boolean {
    return this.pose === 'inside';
  }

  /** Gives the body the shape of someone standing, sitting, or gone. */
  private take(pose: Pose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.build();
  }

  private build(): void {
    const { body } = this.entity;
    while (body.numColliders()) this.physics.world.removeCollider(body.collider(0), false);
    const block = (desc: RAPIER.ColliderDesc, at: Vec3) =>
      this.physics.world.createCollider(desc.setTranslation(at.x, at.y, at.z).setCollisionGroups(groups(Layer.furniture)), body);
    if (this.pose === 'stand') {
      block(RAPIER.ColliderDesc.cylinder(0.85, 0.19), { x: 0, y: 0.86, z: 0 });
    } else if (this.seated) {
      block(RAPIER.ColliderDesc.cuboid(0.19, 0.38, 0.12), { x: 0, y: 0.95, z: -0.06 });
      block(RAPIER.ColliderDesc.cuboid(0.18, 0.07, 0.2), { x: 0, y: 0.52, z: 0.22 });
      block(RAPIER.ColliderDesc.cuboid(0.13, 0.22, 0.09), { x: 0, y: 0.23, z: 0.44 });
    }
    this.components.splice(0, Infinity, ...(this.inside ? [] : this.behaviours()));
  }

  /** Puts them where they want to be at once, without walking. */
  settle(street: Street, cat?: Vec3): void {
    const { wish } = this;
    if (!wish) return;
    this.shift = null;
    this.speed = 0;
    this.busy = this.pause = 0;
    if (wish.stroll) {
      this.startStroll(wish, street);
      this.approach = []; // no need to walk there
      // Somewhere along the way rather than always at its start.
      this.next = 1 + Math.floor(Math.random() * (this.route.length - 1));
      const { x, z } = this.route[this.next - 1]!;
      this.moveTo({ x, y: this.ground(x, z), z }, true);
      this.take('stand');
      this.stance = 'walk';
      return;
    }
    const [sx, , sz] = wish.position!;
    if (cat && Math.hypot(cat.x - sx, cat.z - sz) < 0.6) {
      // The cat has the seat: wait in front of it.
      const [x, z] = wish.enter!;
      this.moveTo({ x, y: this.ground(x, z), z }, true);
      this.take('stand');
      this.spot = '';
      this.bound = wish.id;
      this.loop = false;
      this.approach = [];
      this.route = [{ x, z }];
      this.next = 0;
      return;
    }
    this.arrive(wish);
    this.moveTo(this.home, true);
    this.heading = this.home.heading;
    this.entity.body.setRotation(this.turn(), true);
  }

  get seated(): boolean {
    return this.pose === 'sit' || this.pose === 'table';
  }

  get position(): Vec3 {
    return this.entity.body.translation();
  }

  get bond(): string {
    return [...FRIENDSHIP.levels].reverse().find((l) => this.friendship >= l.from)!.name;
  }

  /** Does everything for one step. Returns true when they want to hand over food. */
  simulate(dt: number, cat: CatSight, street: Street): boolean {
    const at = this.position;
    const dx = cat.feet.x - at.x;
    const dz = cat.feet.z - at.z;
    const distance = Math.hypot(dx, dz);
    const near = distance < SENSES.see && Math.abs(cat.feet.y - at.y) < 1.6;
    this.sayLeft -= dt;
    this.quiet -= dt;
    this.greeted -= dt;
    this.shareWait -= dt;
    if (this.sayLeft <= 0) this.saying = '';
    this.hour = street.hour;
    if (this.inside) {
      this.looking = this.stroking = false;
      if (this.wish && this.wish.id !== this.spot) this.leave(street);
      return false;
    }

    this.stroking = cat.stroked;
    this.busy = cat.stroked ? 1.6 : Math.max(0, this.busy - dt);
    this.looking = near && (this.busy > 0 || distance < 2.4 || Math.sin(at.x * 7 + this.greeted) > -0.4);

    const crouches = !this.seated && cat.stroked;
    if (crouches) this.stance = 'crouch';
    else if (this.stance === 'crouch' && this.busy <= 0) this.stance = 'stand';

    if (near && distance < 2.2 && this.greeted <= 0) {
      this.greeted = 50;
      if (this.friendship >= 35) this.notice(); // time for a friend
      if (this.met) this.say(this.friendship >= 35 ? 'friend' : 'hello');
      this.met = true;
    }
    if (cat.stroked) {
      this.met = true;
      this.like((cat.asleep ? FRIENDSHIP.lap : FRIENDSHIP.stroke) * dt);
      if (this.quiet <= 0) this.say(cat.asleep && this.sayLeft < -6 ? 'lap' : 'stroke');
    }

    this.takeOver(street);
    // Nobody gets up while a cat enjoys them.
    if (this.wish && !this.shift && this.busy <= 0 && this.stance !== 'crouch' && this.wish.id !== (this.spot || this.bound)) this.leave(street);
    if (this.shift) this.shiftOn(dt);
    else if (this.route.length && !crouches && this.stance !== 'crouch') this.walk(dt, dx, dz, distance, cat, street);
    else {
      this.speed = 0;
      // Crouched, the cat belongs beside the front foot rather than straight ahead.
      const [sx, sz] = this.spots[0]!;
      const aside = crouches || this.stance === 'crouch' ? Math.atan2(sx, sz) : 0;
      if (!this.seated) this.face(this.busy > 0 ? Math.atan2(dx, dz) - aside : this.route.length ? this.heading : this.home.heading, dt);
    }

    const shares = this.who.gives && !cat.asleep && this.friendship >= FRIENDSHIP.shares.from && this.shareWait <= 0 && near && distance < 1.6 && this.busy > 0 && !cat.stroked;
    if (!shares) return false;
    const { chance, every } = sharing(this.friendship);
    if (!this.grateful && Math.random() > chance) {
      this.shareWait = FRIENDSHIP.shares.again;
      return false;
    }
    this.grateful = false;
    this.shareWait = every;
    this.say('share', true);
    return true;
  }

  state(): PersonState {
    const { x, z } = this.position;
    const { heading, stance, speed, next, looking, stroking, saying, pose, spot } = this;
    return { x, y: this.position.y, z, heading, stance, speed, next, looking, stroking, saying, pose, spot };
  }

  /** Takes over what another player's game says about this person. */
  lead(state: PersonState): void {
    const { x, y, z, heading, speed, next, stance, saying, pose, spot } = state;
    if (![x, y, z, heading, speed, next].every(Number.isFinite) || !STANCES.includes(stance) || !POSES.includes(pose)) return;
    this.led = { x, y, z, heading };
    this.take(pose);
    this.shift = null;
    // Should this game take over, it finds the way again from here.
    if (this.def.plan) {
      this.spot = this.bound = typeof spot === 'string' ? spot : '';
      this.route = this.approach = [];
    }
    Object.assign(this, { stance, speed, next: Math.max(0, Math.floor(next)), looking: !!state.looking, stroking: !!state.stroking });
    if (typeof saying === 'string' && saying && saying !== this.saying) {
      this.saying = saying.slice(0, 120);
      this.sayLeft = SAY_SECONDS;
    }
  }

  /** Run instead of `simulate` while another player's game moves this person. */
  follow(dt: number): void {
    this.sayLeft -= dt;
    if (this.sayLeft <= 0) this.saying = '';
    if (!this.led) return;
    const at = this.position;
    const far = Math.hypot(this.led.x - at.x, this.led.z - at.z) > 3;
    const ease = (from: number, to: number) => (far ? to : damp(from, to, 9, dt));
    this.heading = ease(this.heading, this.heading + angleTo(this.heading, this.led.heading));
    this.entity.body.setNextKinematicTranslation({ x: ease(at.x, this.led.x), y: ease(at.y, this.led.y), z: ease(at.z, this.led.z) });
    this.entity.body.setNextKinematicRotation(this.turn());
  }

  like(amount: number): void {
    this.friendship = clamp(this.friendship + amount, 0, 100);
  }

  say(kind: LineKind, now = false): void {
    if (this.quiet > 0 && !now) return;
    const now_ = kind === 'hello' ? greetings(this.hour) : [];
    const lines = [...LINES[kind], ...now_, ...now_].filter((l) => l !== this.lastLine);
    this.saying = this.lastLine = lines[Math.floor(Math.random() * lines.length)]!;
    this.sayLeft = SAY_SECONDS;
    this.quiet = SAY_SECONDS + 1.6;
  }

  /** The cat did something good, or something they mind, right before their eyes. */
  witness(amount: number, kind: LineKind | null): void {
    this.met = true;
    this.like(amount);
    this.notice(3.5);
    if (kind) this.say(kind, true);
    this.grateful = amount > 0;
    this.shareWait = amount > 0 ? Math.min(this.shareWait, 3) : Math.max(this.shareWait, FRIENDSHIP.upset);
    this.greeted = Math.max(this.greeted, amount > 0 ? 0 : FRIENDSHIP.upset);
  }

  /** Stops whatever they were doing to pay attention for a moment. */
  notice(seconds = 2.5): void {
    this.busy = Math.max(this.busy, seconds);
    this.pause = Math.max(this.pause, seconds);
  }

  private get spots() {
    const { pose } = this;
    const body = this.who.body === 'm' ? 'M' : 'F';
    return PET_SPOTS[pose === 'table' ? pose : `${pose === 'stand' ? 'crouch' : 'sit'}${body}` as const];
  }

  /** What the cat can do with a person sitting or standing here. */
  private behaviours(): ComponentDef[] {
    const { name } = this.who;
    const front = this.seated ? 0.35 : 0;
    const list: ComponentDef[] = [{ type: 'friendly', at: [0, 0, front], size: [0.55, 0.55], name, seated: this.seated, spots: this.spots }];
    if (this.pose === 'sit') list.push({ type: 'sleepable', at: [0, 0.6, 0.2], size: [0.16, 0.18], name });
    return list;
  }

  /** Carries on from what another player's game was doing with this person. */
  private takeOver(street: Street): void {
    const here = street.spots.get(this.spot);
    if (!here) return;
    if (here.stroll) {
      if (!this.route.length) this.startStroll(here, street);
      return;
    }
    const [x, y, z] = here.position!;
    this.home = { x, y, z, heading: degToRad(here.rotation ?? 0) };
    const at = this.position;
    if (!this.shift && Math.hypot(x - at.x, y - at.y, z - at.z) > 0.03) this.sitOrRise(this.home, this.home.heading, here.pose ?? 'stand');
  }

  /** Gets up, if need be, and sets out for the place they want to be. */
  private leave(street: Street): void {
    const wish = this.wish!;
    const old = street.spots.get(this.spot);
    this.spot = '';
    if (this.inside) {
      // Out of the door, onto the step.
      const [x, z] = old?.enter ?? [this.position.x, this.position.z];
      this.moveTo({ x, y: this.ground(x, z), z }, true);
      this.take('stand');
      this.stance = 'stand';
    } else if (this.seated && old?.enter) {
      const [x, z] = old.enter;
      this.sitOrRise({ x, y: this.ground(x, z), z }, Math.atan2(x - this.position.x, z - this.position.z), 'stand');
    }
    if (wish.stroll) return this.startStroll(wish, street);
    this.bound = wish.id;
    this.loop = false;
    this.route = street.ways.route(old?.enter ? { x: old.enter[0], z: old.enter[1] } : this.position, `@${wish.id}`);
    this.next = 0;
  }

  private startStroll(wish: SpotDef, street: Street): void {
    const stops = wish.stroll!;
    this.spot = this.bound = wish.id;
    this.loop = true;
    const lap = stops.flatMap((stop, i) => street.ways.route(street.ways.at(stop)!, stops[(i + 1) % stops.length]!).slice(1));
    this.route = lap;
    this.next = 0;
    // Join the lap at its nearest point, by the paths.
    const { x, z } = this.position;
    let nearest = 0;
    lap.forEach((p, i) => Math.hypot(p.x - x, p.z - z) < Math.hypot(lap[nearest]!.x - x, lap[nearest]!.z - z) && (nearest = i));
    this.route = [...lap.slice(nearest), ...lap.slice(0, nearest)];
    this.approach = street.ways.routeTo(this.position, this.route[0]!);
  }

  /** Takes up the place they came for. */
  private arrive(spot: SpotDef): void {
    const [x, y, z] = spot.position!;
    this.spot = this.bound = spot.id;
    this.home = { x, y, z, heading: degToRad(spot.rotation ?? 0) };
    this.route = this.approach = [];
    this.speed = 0;
    const pose = spot.pose ?? 'stand';
    this.take(pose);
    this.stance = pose === 'inside' ? 'stand' : pose;
  }

  private sitOrRise(to: Vec3, turn: number, then: Pose): void {
    this.shift = { time: 0, from: { ...this.position }, to, turn, then };
    this.speed = 0;
    // The body shrinks out of the way of table and chair while moving.
    this.take(then);
    this.stance = then === 'inside' ? 'stand' : then;
  }

  private shiftOn(dt: number): void {
    const { shift } = this;
    if (!shift) return;
    shift.time += dt;
    const t = smooth(Math.min(shift.time / SIT_DOWN, 1));
    const mix = (a: number, b: number) => a + (b - a) * t;
    this.moveTo({ x: mix(shift.from.x, shift.to.x), y: mix(shift.from.y, shift.to.y), z: mix(shift.from.z, shift.to.z) });
    this.heading += angleTo(this.heading, shift.turn) * Math.min(1, dt * 7);
    this.entity.body.setNextKinematicRotation(this.turn());
    if (shift.time >= SIT_DOWN) this.shift = null;
  }

  private moveTo(at: Vec3, now = false): void {
    if (now) {
      this.entity.body.setTranslation(at, true);
      this.entity.savePrevious();
    } else this.entity.body.setNextKinematicTranslation(at);
  }

  /** Height of the floor, pavement or road at a point. */
  private ground(x: number, z: number): number {
    const top = this.position.y + 0.6;
    const hit = this.physics.world.castRay(new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 }), 1.6, true, undefined, seeing(Layer.structure));
    return hit ? top - hit.timeOfImpact : this.position.y;
  }

  private walk(dt: number, dx: number, dz: number, distance: number, cat: CatSight, street: Street): void {
    const at = this.position;
    const path = this.approach.length ? this.approach : this.route;
    const goal = path[this.next % path.length]!;
    const last = !this.loop && path === this.route && this.next >= path.length - 1;
    const left = Math.hypot(goal.x - at.x, goal.z - at.z);
    const spot = last ? street.spots.get(this.bound) : undefined;
    if (left < (last ? 0.12 : 0.35) || (last && left < 0.5 && this.speed < 0.05 && this.pause > 0)) {
      if (last) {
        this.finish(dt, cat, street, spot!);
        return;
      }
      this.next++;
      if (path === this.approach && this.next >= path.length) {
        this.approach = [];
        this.next = 0;
      }
      return;
    }
    // Aim a little ahead on the line, and keep right when others come along.
    this.aside = damp(this.aside, street.crowded(this) ? ASIDE : 0, 3, dt);
    const from = path[(this.next - 1 + path.length) % path.length]!;
    const long = Math.hypot(goal.x - from.x, goal.z - from.z) || 1;
    let [tx, tz] = [goal.x, goal.z];
    if (this.next > 0 && left > 0.9) {
      const here = onto(at, from, goal);
      const share = Math.min(1, here.share + 0.9 / long);
      const [ux, uz] = [(goal.x - from.x) / long, (goal.z - from.z) / long];
      tx = from.x + ux * long * share - uz * this.aside;
      tz = from.z + uz * long * share + ux * this.aside;
    }
    const want = Math.atan2(tx - at.x, tz - at.z);
    const ahead = distance < SENSES.yield && Math.abs(cat.feet.y - at.y) < 0.6 && Math.cos(Math.atan2(dx, dz) - this.heading) > 0.35;
    if (ahead && this.pause <= 0) {
      this.pause = 1.8;
      if (this.speed > 0.3) this.say('yield');
    }
    this.pause -= dt;
    const car = street.car(at.x + Math.sin(want) * 0.75, at.z + Math.cos(want) * 0.75);
    const moving = this.pause <= 0 && !car;
    const turn = angleTo(this.heading, want);
    const pace = last ? Math.min(1, 0.3 + left) : 1;
    this.speed = damp(this.speed, moving ? WALK_SPEED * pace * clamp(1.15 - Math.abs(turn), 0.12, 1) : 0, moving ? 3 : 9, dt);
    this.stance = this.speed > 0.12 ? 'walk' : 'stand';
    if (moving) this.heading += clamp(turn, -2.6 * dt, 2.6 * dt);
    const [x, z] = [at.x + Math.sin(this.heading) * this.speed * dt, at.z + Math.cos(this.heading) * this.speed * dt];
    this.moveTo({ x, y: this.def.plan ? damp(at.y, this.ground(x, z), 12, dt) : at.y, z });
    this.entity.body.setNextKinematicRotation(this.turn());
  }

  /** At the end of the way: sits down, stands there or goes in, once the place is free. */
  private finish(dt: number, cat: CatSight, street: Street, spot: SpotDef): void {
    const [x, y, z] = spot.position!;
    const catInSeat = Math.hypot(cat.feet.x - x, cat.feet.z - z) < 0.55;
    this.speed = 0;
    this.stance = 'stand';
    this.face(Math.atan2(x - this.position.x, z - this.position.z), dt);
    if (catInSeat || !street.free(spot, this)) {
      if (catInSeat && spot.pose !== 'stand') this.say('seat');
      return;
    }
    const heading = degToRad(spot.rotation ?? 0);
    this.arrive(spot);
    if (this.inside) this.moveTo(this.home, true);
    else this.sitOrRise({ x, y, z }, heading, this.pose);
  }

  private face(want: number, dt: number): void {
    const turn = angleTo(this.heading, want);
    if (Math.abs(turn) < 0.01) return;
    this.heading += clamp(turn * 4 * dt, -2.6 * dt, 2.6 * dt);
    this.entity.body.setNextKinematicRotation(this.turn());
  }

  private turn(): THREE.Quaternion {
    return new THREE.Quaternion().setFromAxisAngle(UP, this.heading);
  }
}
