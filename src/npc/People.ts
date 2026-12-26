import * as THREE from 'three';
import { FRIENDSHIP, PEOPLE, SENSES } from '../config/people';
import type { EventBus } from '../engine/EventBus';
import { Layer, RAPIER, seeing, type Physics, type Vec3 } from '../engine/Physics';
import { isRubbish } from '../systems/Rubbish';
import type { CatController } from '../player/CatController';
import type { World } from '../scene/World';
import type { CatLife, LifeEvents } from '../systems/CatLife';
import { Clock } from '../systems/Clock';
import { plansAt } from './Plans';
import { Ways } from './Ways';
import type { SpotDef } from '../scene/schema';
import { Person, type Street } from './Person';
import { PersonView, type PersonModel, type Touchable } from './PersonView';

export type PeopleSave = Record<string, number>;

/** Loads the model and movements for a look; null if they are missing. */
export type PersonLoader = (look: string, body: 'f' | 'm') => Promise<PersonModel | null>;

/** A cat as a person sees it. */
export interface SeenCat {
  position: THREE.Vector3;
  heading: number;
  view: Touchable & { scan(): void };
}

const names = (people: Person[]): string => {
  const [first, second] = people.map((p) => p.who.name);
  return people.length > 2 ? `${first} and ${people.length - 1} others` : second ? `${first} and ${second}` : first!;
};

/** Everybody in the neighbourhood, and how they react to the cat. */
export class People {
  readonly list: Person[] = [];
  private readonly views = new Map<Person, PersonView>();
  private readonly byId = new Map<string, Person>();
  private gifts = 0;
  private spots: ReadonlyMap<string, SpotDef> = new Map();
  private ways = new Ways();
  private loader: PersonLoader | null = null;
  private readonly models = new Map<string, Promise<PersonModel | null>>();
  /** How fond people are who are not in this scene. */
  private remembered: PeopleSave = {};
  private wait = 0;
  /** When playing together: whether this game moves a person, or only shows them. */
  leads: (person: Person) => boolean = () => true;
  /** The other cat a person is busy with, or null for this player's own. */
  company: (person: Person) => SeenCat | null = () => null;

  constructor(
    private readonly physics: Physics, private readonly world: World, private readonly cat: CatController,
    private readonly life: CatLife, events: EventBus<LifeEvents>,
    private readonly clock: Clock = new Clock(world.environment.startHour),
  ) {
    this.enter();
    events.on('cat:meow', () => {
      const listener = this.nearest(cat.feet, SENSES.hear);
      if (!listener) return;
      listener.notice();
      listener.like(FRIENDSHIP.meow);
      listener.say(listener.friendship >= 35 ? 'friend' : 'hello');
      listener.met = true;
    });
    events.on('cat:swat', () => {
      const victim = this.nearest(cat.feet, 0.75);
      if (!victim) return;
      const at = victim.position;
      const facing = Math.cos(Math.atan2(at.x - cat.feet.x, at.z - cat.feet.z) - cat.heading);
      if (facing < 0.6 || cat.feet.y - at.y > 0.8) return;
      victim.like(FRIENDSHIP.swat);
      victim.notice();
      victim.say('swat', true);
    });
    events.on('item:broken', ({ at }) => {
      const witnesses = this.near(at, SENSES.crash);
      witnesses.forEach((p) => {
        p.notice();
        p.like(p.who.staff ? FRIENDSHIP.crash * 2 : FRIENDSHIP.crash);
      });
      witnesses.slice(0, 2).forEach((p) => p.say('crash', true));
    });
    events.on('cat:woke', () => {
      const vet = this.list.find((p) => p.who.vet && this.distance(p, cat.feet) < 7);
      if (!vet) return;
      vet.met = true;
      vet.notice(4);
      vet.say('patient', true);
    });
    events.on('item:given', ({ to, prefab }) => {
      const person = this.byId.get(to);
      if (!person) return;
      const kind = isRubbish(prefab) ? 'rubbish' : person.who.likes.includes(prefab) ? 'liked' : 'other';
      person.met = true;
      person.like(FRIENDSHIP.gift[kind]);
      person.notice(3);
      person.say(kind, true);
    });
    events.on('item:binned', ({ to }) => {
      const witnesses = this.witnesses(to, SENSES.tidy);
      this.list.forEach((p) => !witnesses.includes(p) && p.like(FRIENDSHIP.tidy.heard));
      witnesses.forEach((p, i) => p.witness(FRIENDSHIP.tidy.seen, i < 2 ? 'tidy' : null));
      if (witnesses.length) events.emit('say', { text: `${names(witnesses)} saw that, and ${witnesses.length > 1 ? 'like' : 'likes'} you more now.` });
    });
    events.on('cat:peed', ({ at, where }) => {
      const witnesses = this.witnesses(at, SENSES.pee[where]);
      witnesses.forEach((p, i) => p.witness(FRIENDSHIP.pee[where], i < 2 ? (where === 'floor' ? 'peeFloor' : 'peeGarden') : null));
      if (witnesses.length) events.emit('say', { text: `${names(witnesses)} saw that. How embarrassing.` });
    });
  }

  /** Meets the people of the scene that was just loaded. Those of the last one went with it. */
  enter(): void {
    const { world } = this;
    this.remembered = this.save();
    this.views.clear();
    this.byId.clear();
    this.list.length = 0;
    this.spots = new Map(world.spots.map((s) => [s.id, s]));
    this.ways = new Ways(world.ways, world.spots);
    for (const def of world.people) {
      const who = PEOPLE[def.person];
      if (!who) throw new Error(`Nobody is called "${def.person}"`);
      const person = new Person(this.physics, def, who);
      world.adopt(person.entity);
      this.list.push(person);
      this.byId.set(def.id, person);
    }
    this.load(this.remembered);
    this.settle();
    if (this.loader) void this.loadViews(this.loader);
  }

  /** Fetches how everyone looks. The game can start before this is done. */
  async loadViews(load: PersonLoader): Promise<void> {
    this.loader = load;
    await Promise.all([...this.list].map(async (person) => {
      const { look, body } = person.who;
      if (!this.models.has(look)) this.models.set(look, load(look, body));
      const model = await this.models.get(look);
      if (!model || !this.list.includes(person) || this.views.has(person)) return;
      this.views.set(person, new PersonView(person, model));
    }));
  }

  /** Puts everyone where they are at this hour, for when time has jumped. */
  settle(): void {
    this.plan();
    this.list.forEach((p) => p.settle(this.street, this.cat.feet));
  }

  /** Where someone is or what they are up to, in words. */
  whereabouts(person: Person): string {
    return this.spots.get(person.spot)?.name ?? (person.def.plan ? 'on the way somewhere' : '');
  }

  private plan(): void {
    const plans = plansAt(this.world.people, this.spots, this.clock.total);
    for (const person of this.list) person.wish = plans.get(person.def.id) ?? null;
  }

  private get street(): Street {
    return {
      car: this.car,
      ways: this.ways, spots: this.spots, hour: this.clock.hour,
      crowded: (me) => {
        const { x, z } = me.position;
        const heading = me.facing;
        return this.list.some((p) => {
          if (p === me || p.inside) return false;
          const [dx, dz] = [p.position.x - x, p.position.z - z];
          const ahead = dx * Math.sin(heading) + dz * Math.cos(heading);
          return ahead > 0 && ahead < 2.4 && Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading)) < 0.7;
        });
      },
      free: (spot, me) => spot.pose === 'inside' || !this.list.some((p) => p !== me && p.spot === spot.id),
    };
  }

  /** `rush` is set while time runs fast: then nobody can walk all the way. */
  /** Whether a car is at a place, for people to stop for. */
  car: (x: number, z: number) => boolean = () => false;

  simulate(dt: number, rush = false): void {
    const { cat, life, street } = this;
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.5;
      this.plan();
    }
    const touched = life.action && (life.action.kind === 'pet' || life.action.kind === 'sleep') ? life.action.target?.entity.id : undefined;
    for (const person of this.list) {
      if (!this.leads(person)) {
        person.follow(dt);
        continue;
      }
      if (rush && person.wish && person.wish.id !== person.spot && touched !== person.def.id) person.settle(street, cat.feet);
      const stroked = touched === person.def.id && life.action!.time > 0.3;
      const gives = person.simulate(dt, { feet: cat.feet, heading: cat.heading, stroked, asleep: stroked && life.asleep }, street);
      if (gives) this.handOver(person);
      if (person.who.staff && cat.feet.y > 0.7 && cat.grounded && !life.action && this.distance(person, cat.feet) < 2.2 && !person.saying) {
        person.notice(1.5);
        person.like(FRIENDSHIP.counter * 0.02);
        person.say('counter');
      }
    }
  }

  render(dt: number, eye: THREE.Camera, catAt: THREE.Vector3, catHeading: number, cat: Touchable & { scan(): void }): void {
    const own: SeenCat = { position: catAt, heading: catHeading, view: cat };
    const scanned = new Set<SeenCat['view']>();
    for (const [person, view] of this.views) {
      const seen = this.company(person) ?? own;
      if (person.stroking && !scanned.has(seen.view)) {
        seen.view.scan();
        scanned.add(seen.view);
      }
      view.update(dt, eye, seen.position, seen.heading, seen.view);
    }
  }

  save(): PeopleSave {
    return { ...this.remembered, ...Object.fromEntries(this.list.filter((p) => p.met).map((p) => [p.def.id, Math.round(p.friendship * 10) / 10])) };
  }

  load(data: PeopleSave = {}): void {
    this.remembered = { ...data };
    for (const [id, friendship] of Object.entries(data)) {
      const person = this.byId.get(id);
      if (!person) continue;
      person.met = true;
      person.friendship = THREE.MathUtils.clamp(Number(friendship) || 0, 0, 100);
    }
  }

  private distance(person: Person, to: Vec3): number {
    const at = person.position;
    return Math.hypot(at.x - to.x, at.z - to.z);
  }

  private near(to: Vec3, reach: number): Person[] {
    return this.list.filter((p) => !p.inside && this.distance(p, to) < reach).sort((a, b) => this.distance(a, to) - this.distance(b, to));
  }

  private nearest(to: Vec3, reach: number): Person | undefined {
    return this.near(to, reach)[0];
  }

  /** Those near enough who have no wall in the way, the nearest first. */
  private witnesses(at: Vec3, reach: number): Person[] {
    return this.near(at, reach).filter(({ position: { x, y, z }, seated }) => {
      const eye = { x, y: y + (seated ? 0.7 : 1.5), z };
      const way = { x: at.x - x, y: at.y + 0.25 - eye.y, z: at.z - z };
      return Math.abs(way.y) < 2.5 && !this.physics.world.castRay(new RAPIER.Ray(eye, way), 0.97, true, undefined, seeing(Layer.structure));
    });
  }

  /** Puts a snack down between the person and the cat. */
  private handOver(person: Person): void {
    const { feet } = this.cat;
    const at = person.position;
    const far = Math.hypot(feet.x - at.x, feet.z - at.z) || 1;
    const step = Math.max(far - 0.22, far * 0.6) / far;
    this.world.addObject({
      id: `snack-${Date.now().toString(36)}-${++this.gifts}`, prefab: person.who.gives!,
      position: [at.x + (feet.x - at.x) * step, feet.y + 0.12, at.z + (feet.z - at.z) * step],
    });
  }
}
