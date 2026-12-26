import * as THREE from 'three';
import { isRubbish } from './Rubbish';
import { ashore, waterAt, type Deep } from './Water';
import { ITEMS } from '../config/items';
import { LIFE, RUBBISH, isNight, partOf, type Harm, type Need, type Part } from '../config/life';
import type { PetSpot } from '../config/people';
import { TUNING } from '../config/tuning';
import type { EventBus } from '../engine/EventBus';
import { Layer, type Physics, type Vec3 } from '../engine/Physics';
import type { CatController } from '../player/CatController';
import type { CatView } from '../player/CatView';
import type { Entity } from '../scene/Entity';
import type { ObjectDef } from '../scene/schema';
import type { World } from '../scene/World';
import { findItem, findTarget, type ActionKind, type Target } from './Interaction';
import { Inventory, type InventorySave, type Item } from './Inventory';
import { Status, type StatusSave } from './Status';

export interface LifeEvents {
  /** A short line of text for the player. */
  say: { text: string };
  'need:low': { need: Need };
  'action:start': { kind: ActionKind };
  'action:end': { kind: ActionKind };
  'cat:meow': { sad: boolean };
  'cat:swat': { hit: boolean };
  /** Something hurt the cat. */
  'cat:hurt': { amount: number };
  /** The cat has no strength left; nothing more happens until it is brought round. */
  'cat:fainted': { harm: Harm };
  'cat:woke': { harm: Harm };
  /** The cat has fallen into deep water. */
  'cat:splash': { at: Vec3 };
  /** A guard dog makes itself heard. */
  'dog:bark': { at: Vec3 };
  'dog:growl': { at: Vec3 };
  /** A driver hoots, or runs into this cat. */
  'car:hoot': { at: Vec3 };
  'car:hit': { at: Vec3 };
  'item:picked': { prefab: string };
  'item:used': { prefab: string };
  'item:broken': { id: string; at: Vec3 };
  /** Something was thrown into a bin. */
  'item:binned': { prefab: string; from: Vec3; to: Vec3 };
  /** The cat relieves itself where people may mind: on the bare floor, or in a garden. */
  'cat:peed': { at: Vec3; where: 'floor' | 'garden' };
  'item:given': { to: string; prefab: string };
}

/** What the cat keeps doing for a while; the rest is done at once. */
type Lasting = Exclude<ActionKind, 'bin'>;

export interface Action {
  kind: Lasting;
  time: number;
  target: Target | null;
  stand: Vec3;
  heading: number;
}

/** What has changed in the world since the scene was loaded. */
export interface WorldSave {
  levels: Record<string, number>;
  /** Every object id that existed, so objects added to the scene later still appear. */
  known: string[];
  loose: { id: string; prefab: string; at: number[]; turn: number[] }[];
  broken: ObjectDef[];
  usedUp: string[];
}

export interface LifeSave extends WorldSave {
  status: StatusSave;
  inventory: InventorySave;
}

const LOW_LINES: Record<Need, string> = {
  food: 'Your tummy rumbles.',
  water: 'Your mouth feels dry.',
  toilet: 'You really need to go.',
  energy: 'You are too tired to run.',
  fun: 'You are bored.',
};
const EMPTY_LINES = {
  food: 'You are starving. Find something to eat, quickly!',
  water: 'You are parched. Find something to drink, quickly!',
};
/** Names of things that are tidied up rather than kept. */
const LITTER = /^(shard|puddle)-/;
/** Action time jumps here once the toilet is done and only burying is left. */
export const DIGGING = 100;
/** Distance from the cat's middle to what it eats or scratches. */
const STAND_OFF: Partial<Record<ActionKind, number>> = { eat: 0.25, drink: 0.25, scratch: 0.19 };

const headingOf = (entity: Entity): number => {
  const { y, w } = entity.body.rotation();
  return 2 * Math.atan2(y, w);
};
/** The heading at right angles to a direction that takes the least turning. */
const across = (direction: number, heading: number): number =>
  direction + (Math.sin(heading - direction) >= 0 ? 1 : -1) * (Math.PI / 2);

/** Everything the cat does besides moving: needs, actions, items and mischief. */
export class CatLife {
  readonly status: Status;
  readonly inventory: Inventory;
  action: Action | null = null;
  /** What E and F would use right now. */
  target: Target | null = null;
  item: Entity | null = null;
  /** Seconds since the last swat and meow, which the cat model shows. */
  sinceSwat = Infinity;
  sinceMeow = Infinity;

  /** Set while the cat lies in a faint. `left` counts down once it has been brought round. */
  faint: { harm: Harm; time: number; left: number } | null = null;
  /** The deep water the cat has fallen into, and for how long it has been there. */
  private swimming: { water: Deep; time: number } | null = null;
  private dry: Vec3 = { x: 0, y: 0, z: 0 };
  private airborne = false;
  private sinceHurt = Infinity;

  /** When playing together: whether this game decides what happens to a loose object. */
  decides: (entity: Entity) => boolean = () => true;
  /** Whether another cat is using this already. */
  taken: (target: Target) => boolean = () => false;
  /** Added to the names of things this game makes, so two games never use the same. */
  tag = '';

  /** The time of day, for how the cat feels. */
  hour: () => number = () => 10;
  private part: Part | null = null;

  private readonly levels = new Map<string, number>();
  private readonly fallSpeed = new Map<string, number>();
  private readonly visited = new Set<string>();
  private readonly litter = new Set<string>();
  /** Things eaten for good, so they do not come back when the game is loaded. */
  private readonly usedUp = new Set<string>();
  private readonly puddles = new Map<string, number>();
  private broken: ObjectDef[] = [];
  private refill: { id: string; wait: number } | null = null;
  private swatPending = false;
  private counter = 0;

  constructor(
    private readonly physics: Physics,
    private readonly world: World,
    private readonly cat: CatController,
    private readonly view: Pick<CatView, 'hold'>,
    private readonly events: EventBus<LifeEvents>,
  ) {
    this.status = new Status((need) => {
      events.emit('need:low', { need });
      this.say(LOW_LINES[need]);
    }, (need) => {
      if (this.asleep) this.stop(); // nobody sleeps through that
      this.say(EMPTY_LINES[need]);
    }, () => this.say('You feel weak. Everything is going dim.'));
    this.inventory = new Inventory(
      (prefab) => ITEMS[prefab]?.size === 'small',
      () => this.showCarried(),
    );
    this.fillAll();
  }

  private fillAll(): void {
    for (const entity of this.world.all()) {
      const container = entity.component('container');
      if (container) this.setLevel(entity, Number(container.start ?? 100));
    }
  }

  /** The cat has come into another scene, which looks as it was left, if it has been there before. */
  enter(left: WorldSave | null): void {
    this.stop();
    this.target = this.item = this.refill = null;
    this.swatPending = false;
    [this.levels, this.fallSpeed, this.visited, this.litter, this.usedUp, this.puddles].forEach((c) => c.clear());
    this.broken = [];
    this.fillAll();
    if (!left) return;
    this.loadWorld(left);
    this.noteMissing(left);
  }

  /** What was carried off, or is with another cat, must not grow back here. */
  private noteMissing(data: WorldSave): void {
    const here = new Set([...this.missing(), ...data.loose.map((o) => o.id)]);
    data.known.forEach((id) => !here.has(id) && this.usedUp.add(id));
  }

  /** What the cat can be seen doing. */
  get showing(): Lasting | null {
    return this.faint ? 'sleep' : this.action?.kind ?? null;
  }

  get asleep(): boolean {
    return this.action?.kind === 'sleep';
  }

  /** From 0, wide awake, to 1, nodding off: by the hour, and when worn out. */
  get sleepy(): number {
    if (this.status.conditions.has('zoomies')) return 0;
    return Math.max(partOf(this.hour()).sleepy * (this.status.needs.energy > 90 ? 0.5 : 1), this.status.isLow('energy') ? 1 : 0);
  }

  /** A new part of the day begins. */
  private greet(part: Part): void {
    if (this.asleep) return;
    if (part.line) this.say(part.line);
    if (part.zoomies && !this.status.isLow('energy')) this.status.begin('zoomies');
  }

  /** Den storage is open to the cat only while it is there. */
  get atDen(): boolean {
    for (const entity of this.world.all()) {
      if (!entity.component('den')) continue;
      const at = entity.body.translation();
      if (Math.hypot(at.x - this.cat.feet.x, at.z - this.cat.feet.z) < 0.6) return true;
    }
    return false;
  }

  /** The cat cannot do anything now. */
  private get helpless(): boolean {
    return this.faint !== null || this.swimming !== null;
  }

  /** Run after the physics step. */
  simulate(dt: number): void {
    this.sinceSwat += dt;
    this.sinceMeow += dt;
    if (this.faint) return this.lie(this.faint, dt);
    const part = partOf(this.hour());
    if (this.part && part !== this.part && part.name !== this.part.name) this.greet(part);
    this.part = part;
    this.status.update(dt, { running: this.cat.state === 'run', asleep: this.asleep, pace: part.pace });
    this.cat.canRun = this.status.canRun;
    this.cat.speedScale = this.status.speedScale;
    if (this.swatPending && this.sinceSwat >= LIFE.swat.hitAt) this.hit();
    if (this.action) this.act(this.action, dt);
    else if (!this.swimming) this.look();
    this.watchBreakables();
    this.watchPlaces();
    this.paddle(dt);
    this.watchDangers(dt);
    this.passTime(dt);
    if (this.status.health <= 0 && this.cat.grounded) return this.collapse();
    if (this.status.needs.toilet <= 0 && !this.action) this.accident();
  }

  private collapse(): void {
    this.stop();
    this.target = this.item = null;
    this.swatPending = false;
    this.faint = { harm: this.status.harm, time: 0, left: Infinity };
    this.events.emit('cat:fainted', { harm: this.faint.harm });
  }

  private lie(faint: NonNullable<CatLife['faint']>, dt: number): void {
    faint.time += dt;
    if ((faint.left -= dt) > 0) return;
    this.faint = null;
    this.events.emit('cat:woke', { harm: faint.harm });
  }

  /** Someone has looked after the cat: in a moment it gets up again. */
  comeRound(): void {
    this.status.recover();
    this.airborne = false;
    if (this.swimming && this.cat.swimsTo) this.getOut();
    this.swimming = null;
    if (this.faint) this.faint.left = LIFE.faint.dizzy;
  }

  /** Hard landings, and things that hurt to walk on. */
  private watchDangers(dt: number): void {
    const { feet, grounded, landingSpeed, speed } = this.cat;
    this.sinceHurt += dt;
    const { from, each } = LIFE.health.fall;
    if (this.airborne && grounded && landingSpeed > from && this.status.health > 0) this.injure((landingSpeed - from) * each, 'Ouch! That was too high.');
    this.airborne = !grounded;
    if (!grounded || this.sinceHurt < LIFE.health.pause) return;
    for (const entity of this.world.all()) {
      const danger = entity.component('hazard');
      if (!danger || (danger.moving && speed < 0.2)) continue;
      const { x, y, z } = entity.body.translation();
      const [ox, oy, oz] = danger.at ?? [0, 0, 0];
      const [w, d] = danger.size ?? [0.1, 0.1];
      if (Math.abs(y + oy - feet.y) > 0.06) continue;
      const turn = headingOf(entity);
      const [dx, dz] = [feet.x - x, feet.z - z];
      const along = dx * Math.cos(turn) - dz * Math.sin(turn) - ox;
      const across_ = dx * Math.sin(turn) + dz * Math.cos(turn) - oz;
      if (Math.abs(along) > w / 2 || Math.abs(across_) > d / 2) continue;
      return this.injure(Number(danger.damage ?? 10), String(danger.line ?? 'Ouch!'));
    }
  }

  private injure(amount: number, line: string): void {
    if (this.status.relaxed) return;
    this.sinceHurt = 0;
    this.stop();
    this.status.hurt(amount, 'injury');
    this.status.begin('hurt');
    this.sinceMeow = 0;
    this.say(line);
    this.events.emit('cat:hurt', { amount });
  }

  /** A car has run into the cat. However well it was, it now needs the vet. */
  runOver(lines: { hit: string; relaxed: string }): void {
    if (this.helpless) return;
    this.stop();
    if (this.status.relaxed) return this.say(lines.relaxed);
    this.drop();
    this.status.hurt(Infinity, 'car');
    this.sinceHurt = this.sinceMeow = 0;
    this.say(lines.hit);
    this.events.emit('cat:hurt', { amount: 100 });
  }

  /** A dog has caught the cat, which drops everything and may run for a moment, however sore it is. */
  bitten(amount: number, lines: { bitten: string; relaxed: string }): void {
    if (this.helpless) return;
    if (this.status.relaxed) {
      this.stop();
      return this.say(lines.relaxed);
    }
    this.injure(amount, lines.bitten);
    this.status.begin('fright');
    this.drop();
  }

  /** E: use the target, else the thing in the mouth, else groom. */
  use(): void {
    if (this.helpless) return;
    if (this.action) return this.stop();
    if (!this.cat.grounded) return;
    if (this.target?.action === 'bin') return this.throwAway(this.target);
    if (this.target?.action === 'pet' && this.inventory.mouth) return this.give(this.target.entity.id);
    if (this.target) return this.begin(this.target.action, this.target);
    if (this.inventory.mouth && ITEMS[this.inventory.mouth.prefab]?.use) return this.useItem();
    if (this.cat.speed < 0.2) this.begin('groom', null);
  }

  /** Throws the rubbish in the mouth into a bin. */
  private throwAway({ entity, component }: Target): void {
    const item = this.inventory.release();
    if (!item) return;
    this.target = null;
    this.status.add('fun', RUBBISH.fun);
    this.say('In it goes. You feel like a very good cat.');
    const { feet, heading } = this.cat;
    const [x, , z] = component.at ?? [0, 0, 0];
    const to = entity.root.localToWorld(new THREE.Vector3(x, Number(component.top ?? 0.8), z));
    this.events.emit('item:binned', { prefab: item.prefab, from: { x: feet.x + Math.sin(heading) * 0.2, y: feet.y + 0.2, z: feet.z + Math.cos(heading) * 0.2 }, to: { x: to.x, y: to.y, z: to.z } });
  }

  /** Hands the thing in the mouth to a person. */
  private give(to: string): void {
    const item = this.inventory.release();
    if (!item) return;
    if (!isRubbish(item.prefab)) this.usedUp.add(item.id);
    this.status.add('fun', 6);
    this.events.emit('item:given', { to, prefab: item.prefab });
  }

  stop(): void {
    if (!this.action) return;
    const { kind } = this.action;
    this.action = null;
    this.events.emit('action:end', { kind });
  }

  /** F: pick up, or drop what is in the mouth. */
  pickOrDrop(): void {
    if (this.action || this.helpless) return;
    if (this.inventory.mouth) return this.drop();
    if (!this.item) return;
    const { id, prefabId } = this.item;
    this.item = null;
    this.forget(id);
    this.world.remove(id);
    this.inventory.hold({ id, prefab: prefabId! });
    this.events.emit('item:picked', { prefab: prefabId! });
    if (isRubbish(prefabId)) this.say('Rubbish. There should be a bin close by.');
  }

  drop(): void {
    const item = this.inventory.release();
    if (!item) return;
    const { feet, heading } = this.cat;
    const ahead = { x: Math.sin(heading), y: 0, z: Math.cos(heading) };
    const from = { x: feet.x, y: feet.y + 0.17, z: feet.z };
    const free = this.physics.castBall(from, ahead, 0.05, 0.3, Layer.structure | Layer.furniture) ?? 0.3;
    this.placeItem(item, [from.x + ahead.x * free, from.y, from.z + ahead.z * free]);
  }

  /** R: mouth to pouch. */
  stash(): void {
    if (this.helpless) return;
    const result = this.inventory.stash();
    if (result === 'too-big') this.say('That is too big for the pouch.');
    if (result === 'full') this.say('The pouch is full.');
  }

  /** 1 to 8: pouch to mouth. */
  take(slot: number): void {
    if (this.helpless) return;
    if (this.inventory.pouch[slot] && !this.inventory.take(slot)) this.say('Your mouth is full.');
  }

  /** Uses up, chews or wears the thing in the mouth. */
  useItem(): void {
    const { mouth } = this.inventory;
    const use = mouth && ITEMS[mouth.prefab]?.use;
    if (!mouth || !use || this.helpless) return;
    if (use.wear) this.inventory.wear();
    else if (!use.keep) {
      this.inventory.release();
      this.usedUp.add(mouth.id);
    }
    for (const [need, amount] of Object.entries(use.needs ?? {})) this.status.add(need as Need, amount);
    if (use.condition) this.status.begin(use.condition);
    this.events.emit('item:used', { prefab: mouth.prefab });
    this.say(use.message);
  }

  swat(): void {
    if (this.helpless) return;
    if (this.action) return this.stop();
    if (this.sinceSwat < LIFE.swat.cooldown) return;
    this.sinceSwat = 0;
    this.swatPending = true;
  }

  meow(): void {
    if (this.asleep || this.helpless || this.sinceMeow < 0.7) return;
    this.sinceMeow = 0;
    this.events.emit('cat:meow', { sad: this.status.mood === 'grumpy' });
    for (const entity of this.world.all()) {
      if (!entity.component('container')) continue;
      const at = entity.body.translation();
      const near = Math.hypot(at.x - this.cat.feet.x, at.z - this.cat.feet.z) < LIFE.refill.distance;
      if (near && this.level(entity) < LIFE.refill.emptyBelow) this.refill = { id: entity.id, wait: LIFE.refill.delay };
    }
  }

  level(entity: Entity): number {
    return this.levels.get(entity.id) ?? Infinity;
  }

  save(): LifeSave {
    return { status: this.status.save(), inventory: this.inventory.save(), ...this.saveWorld() };
  }

  /** `everything` includes shards and puddles, which are not worth saving. */
  saveWorld(everything = false): WorldSave {
    const loose = [...this.world.all()].filter((e) =>
      e.prefabId && (this.litter.has(e.id) ? everything : e.body.isDynamic()));
    return {
      levels: Object.fromEntries(this.levels),
      known: [...this.missing(), ...loose.map((e) => e.id)],
      loose: loose.map((e) => {
        const p = e.body.translation();
        const q = e.body.rotation();
        return { id: e.id, prefab: e.prefabId!, at: [p.x, p.y, p.z], turn: [q.x, q.y, q.z, q.w] };
      }),
      broken: this.broken,
      usedUp: [...this.usedUp],
    };
  }

  load(data: LifeSave): void {
    this.loadSelf(data);
    this.loadWorld(data);
  }

  /** Only what goes with the cat, not the world around it. */
  loadSelf(data: Pick<LifeSave, 'status' | 'inventory'>): void {
    this.status.load(data.status);
    this.inventory.load(data.inventory, (prefab) => this.world.hasPrefab(prefab));
  }

  /**
   * Takes over how somebody else says this scene is: that replaces everything loose in it.
   * A `guest` leaves its own belongings at home.
   */
  visit(data: WorldSave, guest = true): void {
    this.stop();
    this.target = this.item = null;
    if (guest) this.inventory.load({ mouth: null, worn: null, pouch: [], den: [] }, () => false);
    [this.usedUp, this.litter, this.puddles, this.fallSpeed].forEach((c) => c.clear());
    this.refill = null;
    const theirs = new Set(data.loose.map((o) => o.id));
    for (const entity of [...this.world.all()]) {
      const loose = entity.prefabId && (entity.body.isDynamic() || LITTER.test(entity.id));
      if (loose && !theirs.has(entity.id)) this.world.remove(entity.id);
    }
    this.loadWorld(data);
    data.loose.forEach(({ id }) => LITTER.test(id) && this.litter.add(id));
    this.noteMissing(data);
  }

  /** Another player put something in the world. */
  noteAdded(id: string): void {
    this.usedUp.delete(id);
    this.broken = this.broken.filter((o) => o.id !== id);
    if (LITTER.test(id)) this.litter.add(id);
  }

  /** Another player broke, took or used something up. Call before it is removed. */
  noteRemoved(entity: Entity, broken: boolean): void {
    const { id, home } = entity;
    if (this.item?.id === id) this.item = null;
    if (this.target?.entity === entity) this.target = null;
    if (this.action?.target?.entity === entity) this.stop();
    this.forget(id);
    if (this.litter.delete(id)) return;
    if (broken && home) this.broken.push(home);
    else if (!isRubbish(entity.prefabId)) this.usedUp.add(id); // there will be other rubbish
  }

  isBroken(id: string): boolean {
    return this.broken.some((o) => o.id === id);
  }

  /** How full every container is. */
  get fills(): ReadonlyMap<string, number> {
    return this.levels;
  }

  fill(id: string, level: number): void {
    const entity = this.world.get(id);
    if (entity?.component('container')) this.setLevel(entity, level);
  }

  private loadWorld(data: WorldSave): void {
    data.usedUp.forEach((id) => this.usedUp.add(id));
    for (const [id, level] of Object.entries(data.levels)) this.fill(id, level);
    const here = new Set(data.loose.map((o) => o.id));
    for (const entity of [...this.world.all()]) {
      if (entity.body.isDynamic() && data.known.includes(entity.id) && !here.has(entity.id)) this.world.remove(entity.id);
    }
    for (const { id, prefab, at, turn } of data.loose) {
      if (!this.world.hasPrefab(prefab)) continue;
      const entity = this.world.get(id) ?? this.world.addObject({ id, prefab, position: [at[0]!, at[1]!, at[2]!] });
      if (!entity.body.isDynamic()) continue;
      entity.body.setTranslation({ x: at[0]!, y: at[1]!, z: at[2]! }, true);
      entity.body.setRotation({ x: turn[0]!, y: turn[1]!, z: turn[2]!, w: turn[3]! }, true);
      entity.savePrevious();
    }
    this.broken = data.broken.filter((o) => this.world.hasPrefab(o.prefab));
  }

  /** Objects that are gone from the world: broken, carried or used up. */
  private missing(): string[] {
    return [...this.broken.map((o) => o.id), ...this.inventory.all().map((i) => i.id), ...this.usedUp];
  }

  private say(text: string): void {
    this.events.emit('say', { text });
  }

  private look(): void {
    const { feet, heading, grounded } = this.cat;
    this.target = grounded ? findTarget(this.world, feet, heading, TUNING.cat.noseReach - 0.05, this.usable) : null;
    this.item = this.inventory.mouth ? null
      : findItem(this.world, feet, heading, TUNING.cat.noseReach, LIFE.pickUpReach);
  }

  /** A chair with someone on it is no bed; their lap is. */
  private usable = (target: Target): boolean =>
    (target.action !== 'bin' || isRubbish(this.inventory.mouth?.prefab)) && !this.taken(target) && this.free(target);

  private free = ({ action, component, spot }: Target): boolean =>
    action !== 'sleep' || component.name !== undefined
    || !this.physics.touchesBox({ x: spot.x, y: spot.y + 0.22, z: spot.z }, { x: 0.2, y: 0.2, z: 0.2 }, 0, Layer.structure | Layer.furniture);

  private begin(kind: Lasting, target: Target | null): void {
    const { feet, heading } = this.cat;
    if ((kind === 'eat' || kind === 'drink') && target) {
      if (this.level(target.entity) < 2) return this.say('The bowl is empty. Try meowing.');
      if (this.status.needs[kind === 'eat' ? 'food' : 'water'] > 97) return this.say(kind === 'eat' ? 'You are full.' : 'You are not thirsty.');
    }
    if (kind === 'toilet' && this.status.needs.toilet > 92) return this.say('You do not need to go.');
    const stand = { x: feet.x, y: feet.y, z: feet.z };
    let facing = heading;
    if (target) {
      const { spot } = target;
      const off = STAND_OFF[kind];
      if (kind === 'pet') {
        facing = this.besidePerson(target, stand);
      } else if (off) {
        const dx = spot.x - feet.x;
        const dz = spot.z - feet.z;
        const far = Math.hypot(dx, dz);
        if (far > 0.05) {
          facing = Math.atan2(dx, dz);
          stand.x = spot.x - (dx / far) * off;
          stand.z = spot.z - (dz / far) * off;
        }
      } else {
        Object.assign(stand, { x: spot.x, y: spot.y + TUNING.cat.skin, z: spot.z });
        // In a lap the cat lies across it, not with its head in someone's coat.
        if (target.component.name) facing = across(headingOf(target.entity), heading);
      }
    }
    if (kind === 'drink') ashore(this.world, stand);
    this.action = { kind, target, stand, heading: facing, time: 0 };
    this.target = this.item = null;
    this.events.emit('action:start', { kind });
  }

  /**
   * Finds a free place next to a person where a hand can reach the cat's back.
   * The cat never faces them, so nobody has to reach over its head.
   */
  private besidePerson({ entity, component }: Target, stand: Vec3): number {
    const { feet, heading } = this.cat;
    const at = entity.body.translation();
    const now = Math.atan2(feet.x - at.x, feet.z - at.z);
    // People on their feet turn to the cat, so any side of them will do.
    const turns = component.seated ? [headingOf(entity)] : [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3.1].map((by) => now + by);
    let best = Infinity;
    let facing = Math.atan2(at.x - feet.x, at.z - feet.z); // without room, stay here and look up at them
    for (const turn of turns) {
      for (const [i, [sx, sz, way]] of (component.spots as PetSpot[]).entries()) {
        const front = component.seated ? turn : turn - Math.atan2(sx, sz);
        const x = at.x + Math.cos(front) * sx + Math.sin(front) * sz;
        const z = at.z - Math.sin(front) * sx + Math.cos(front) * sz;
        const far = Math.hypot(x - feet.x, z - feet.z) + i * 0.12;
        if (far >= best) continue;
        const side = across(way === 'across' ? front : front + Math.PI / 2, heading);
        if (!this.fits(x, feet.y, z, side)) continue;
        best = far;
        facing = side;
        Object.assign(stand, { x, z });
      }
    }
    return facing;
  }

  /** Whether the whole cat, nose to rump, has room and ground under it. */
  private fits(x: number, y: number, z: number, heading: number): boolean {
    const solid = Layer.structure | Layer.furniture | Layer.prop;
    const middle = { x: x + Math.sin(heading) * 0.03, y: y + 0.21, z: z + Math.cos(heading) * 0.03 };
    if (this.physics.touchesBox(middle, { x: 0.15, y: 0.26, z: 0.46 }, heading, solid)) return false;
    const drop = this.physics.castBall({ x, y: y + 0.12, z }, { x: 0, y: -1, z: 0 }, 0.05, 0.2, solid);
    return drop !== null && Math.abs(drop - 0.07) < 0.05;
  }

  private act(action: Action, dt: number): void {
    action.time += dt;
    const { status } = this;
    if (action.time < 0.35) return; // still getting into position
    switch (action.kind) {
      case 'eat':
      case 'drink': {
        const need = action.kind === 'eat' ? 'food' : 'water';
        const gained = status.add(need, (action.kind === 'eat' ? LIFE.eat.food : LIFE.drink.water) * dt);
        status.add('toilet', -gained * LIFE.digestion);
        const { entity } = action.target!;
        const container = entity.component('container');
        if (container) this.setLevel(entity, this.level(entity) - (gained / 50) * Number(container.uses ?? 30));
        if (status.needs[need] >= 100 || this.level(entity) <= 0) this.stop();
        break;
      }
      case 'toilet':
        // In a garden, that is; a litter box bothers nobody.
        if (action.time - dt < 0.35 && action.target?.component.dirty) this.events.emit('cat:peed', { at: { ...this.cat.feet }, where: 'garden' });
        if (action.time < DIGGING) {
          status.add('toilet', LIFE.toiletRate * dt);
          if (status.needs.toilet >= 100) action.time = DIGGING;
        } else if (action.time > DIGGING + LIFE.toiletDig) {
          if (action.target?.component.dirty) status.begin('dirty');
          this.stop();
        }
        break;
      case 'sleep': {
        status.add('energy', LIFE.sleep.energy * (status.isLow('water') ? LIFE.sleep.thirstyFactor : 1) * dt);
        if (status.needs.energy < 100) break;
        if (action.target?.component.name && action.time < LIFE.sleep.lap) break; // laps are for staying
        if (isNight(this.hour())) break; // until the sun comes up, or the player has had enough
        if (action.time > LIFE.sleep.morningAfter) this.morning();
        status.begin('cosy');
        this.stop();
        break;
      }
      case 'scratch':
        status.add('fun', (Number(action.target?.component.fun ?? 20) / 20) * LIFE.scratchFun * dt);
        if (action.time > 5) this.stop();
        break;
      case 'pet':
        status.add('fun', LIFE.pet.fun * dt);
        if (action.time < LIFE.pet.seconds) break;
        status.begin('cosy');
        this.stop();
        break;
      case 'groom':
        if (action.time < LIFE.groomTime) break;
        if (status.conditions.has('dirty')) this.say('All clean.');
        status.end('dirty');
        this.stop();
        break;
    }
  }

  /** After a good sleep the humans have filled the bowls and tidied up. */
  private morning(): void {
    for (const entity of this.world.all()) if (entity.component('container')) this.setLevel(entity, 100);
    this.litter.forEach((id) => this.removeObject(id));
    this.litter.clear();
    for (const def of this.broken) if (!this.world.get(def.id)) this.world.addObject(def);
    this.broken = [];
    this.visited.clear();
    this.say(this.hour() < 11 ? 'Good morning. The bowls are full.' : 'That was a good nap. The bowls are full.');
  }

  private hit(): void {
    this.swatPending = false;
    const { reach, speed, lift, maxImpulse, toyFun } = LIFE.swat;
    const { feet, heading } = this.cat;
    let hit = false;
    for (const entity of this.world.all()) {
      const { body } = entity;
      if (!entity.prefabId || !body.isDynamic()) continue;
      const at = body.translation();
      const away = { x: at.x - feet.x, z: at.z - feet.z };
      const far = Math.hypot(away.x, away.z);
      const height = at.y - feet.y;
      if (far > reach + 0.08 || height < -0.12 || height > 0.35) continue;
      if (far > 0.05 && Math.cos(Math.atan2(away.x, away.z) - heading) < 0.55) continue;
      const push = Math.min(body.mass(), maxImpulse / speed);
      // Slightly to one side, like a real paw.
      const angle = heading + 0.25;
      body.applyImpulse({ x: Math.sin(angle) * speed * push, y: lift * push, z: Math.cos(angle) * speed * push }, true);
      body.applyTorqueImpulse({ x: 0, y: push * 0.02, z: 0 }, true);
      hit = true;
    }
    if (hit) this.status.add('fun', toyFun);
    this.events.emit('cat:swat', { hit });
  }

  /** Fragile things break when something stops them suddenly. */
  private watchBreakables(): void {
    for (const entity of [...this.world.all()]) {
      if (!entity.prefabId || !entity.body.isDynamic() || !this.decides(entity)) continue;
      if (entity.body.translation().y < -5) {
        this.rescue(entity);
        continue;
      }
      if (!entity.component('breakable')) continue;
      const v = entity.body.linvel();
      const speed = Math.hypot(v.x, v.y, v.z);
      const lost = (this.fallSpeed.get(entity.id) ?? 0) - speed;
      this.fallSpeed.set(entity.id, speed);
      if (lost > LIFE.breakSpeed) this.shatter(entity);
    }
  }

  private shatter(entity: Entity): void {
    const { x, y, z } = entity.body.translation();
    const { id } = entity;
    if (entity.home) this.broken.push(entity.home);
    this.forget(id);
    this.world.remove(id);
    for (let i = 0; i < LIFE.shards; i++) {
      const a = (i / LIFE.shards) * Math.PI * 2;
      const shard = this.world.addObject({
        id: `shard-${this.tag}${++this.counter}`, prefab: 'shard', rotation: i * 77,
        position: [x + Math.cos(a) * 0.05, y + 0.04 + i * 0.008, z + Math.sin(a) * 0.05],
      });
      shard.body.setLinvel({ x: Math.cos(a) * 0.9, y: 0.8, z: Math.sin(a) * 0.9 }, true);
      this.litter.add(shard.id);
    }
    this.status.add('fun', LIFE.breakFun);
    this.events.emit('item:broken', { id, at: { x, y, z } });
  }

  /** Nothing is ever lost: things that leave the world come back. */
  private rescue(entity: Entity): void {
    const { id, prefabId, home } = entity;
    this.forget(id);
    this.world.remove(id);
    if (this.litter.delete(id)) return;
    if (ITEMS[prefabId!]) this.inventory.den.push({ id, prefab: prefabId! });
    else if (home) this.broken.push(home);
  }

  private watchPlaces(): void {
    const { feet } = this.cat;
    const zone = this.world.zoneAt(feet.x, feet.z)?.id;
    if (zone && !this.visited.has(zone)) {
      this.visited.add(zone);
      if (this.visited.size > 1) this.status.add('fun', LIFE.explore.fun);
    }
    const found = waterAt(this.world, feet);
    if (!found) {
      if (this.cat.grounded && !this.swimming) ashore(this.world, (this.dry = { ...feet }));
      return;
    }
    if (found.deep && !this.action) return this.fallIn(found.water);
    if (!this.status.conditions.has('wet')) this.say('Wet paws. Awful. And further in it gets deep.');
    this.status.begin('wet');
  }

  /** Nothing to stand on: the cat paddles where it is. */
  private fallIn(water: Deep): void {
    if (this.swimming) return;
    const { feet } = this.cat;
    this.stop();
    this.drop();
    this.target = this.item = null;
    this.swatPending = false;
    const away = Math.hypot(feet.x - water.x, feet.z - water.z);
    const k = Math.min(1, (water.radius * 0.7) / Math.max(away, 0.01));
    this.cat.swimsTo = { x: water.x + (feet.x - water.x) * k, y: water.level - LIFE.swim.depth, z: water.z + (feet.z - water.z) * k };
    this.swimming = { water, time: 0 };
    this.status.begin('wet');
    this.sinceMeow = 0;
    this.say('Splash! There is no ground here!');
    this.events.emit('cat:splash', { at: { x: feet.x, y: water.level, z: feet.z } });
  }

  private paddle(dt: number): void {
    const { swimming, cat } = this;
    if (!swimming) return;
    // Something has put it elsewhere.
    if (!cat.swimsTo) this.swimming = null;
    else if ((swimming.time += dt) > LIFE.swim.seconds && this.status.health > 0) {
      if (this.status.relaxed) this.getOut();
      else {
        cat.swimsTo.y = swimming.water.level - LIFE.swim.under;
        this.status.hurt(Infinity, 'deep');
      }
    }
  }

  /** Back to where the cat last stood on dry ground. */
  private getOut(): void {
    this.swimming = null;
    this.cat.teleport(this.dry.x, this.dry.y + 0.02, this.dry.z);
    this.say('You scramble out, soaked. Cats and deep water do not mix.');
  }

  private passTime(dt: number): void {
    if (this.refill && (this.refill.wait -= dt) <= 0) {
      const entity = this.world.get(this.refill.id);
      if (entity) this.setLevel(entity, 100);
      this.refill = null;
      this.say('Someone heard you. The bowl is full again.');
    }
    for (const [id, left] of this.puddles) {
      if (left > dt) this.puddles.set(id, left - dt);
      else {
        this.puddles.delete(id);
        this.litter.delete(id);
        this.removeObject(id);
      }
    }
  }

  private accident(): void {
    const { feet } = this.cat;
    if (!this.cat.grounded) return;
    const id = `puddle-${this.tag}${++this.counter}`;
    this.world.addObject({ id, prefab: 'puddle', position: [feet.x, feet.y, feet.z] });
    this.puddles.set(id, LIFE.accident.puddleSeconds);
    this.litter.add(id);
    this.status.add('toilet', LIFE.accident.toilet);
    this.status.add('fun', LIFE.accident.fun);
    this.say('Oh no. Nobody saw that.');
    this.events.emit('cat:peed', { at: { ...feet }, where: 'floor' });
  }

  private setLevel(entity: Entity, level: number): void {
    const next = Math.min(100, Math.max(0, level));
    this.levels.set(entity.id, next);
    entity.setFill(next / 100);
  }

  private placeItem(item: Item, position: [number, number, number]): void {
    // Something from another scene may happen to have the same name as a thing here.
    let { id } = item;
    while (this.world.get(id)) id += '+';
    const entity = this.world.addObject({ id, prefab: item.prefab, position });
    entity.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.cat.heading), true);
  }

  private showCarried(): void {
    const { mouth, worn } = this.inventory;
    this.view.hold('mouth', mouth && this.world.visual(mouth.prefab));
    this.view.hold('neck', worn && this.world.visual(worn.prefab));
  }

  private removeObject(id: string): void {
    this.forget(id);
    if (this.world.get(id)) this.world.remove(id);
  }

  private forget(id: string): void {
    this.fallSpeed.delete(id);
  }
}

/** Text for the prompt that goes with a target. */
export const ACTION_LABELS: Record<ActionKind, string> = {
  eat: 'Eat', drink: 'Drink', toilet: 'Use toilet', sleep: 'Sleep', scratch: 'Scratch', groom: 'Groom', pet: 'Say hello', bin: 'Throw away',
};
