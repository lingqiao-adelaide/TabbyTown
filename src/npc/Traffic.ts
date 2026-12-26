import * as THREE from 'three';
import { isNight } from '../config/life';
import { CAR_LINES, DRIVE } from '../config/traffic';
import type { EventBus } from '../engine/EventBus';
import type { Physics } from '../engine/Physics';
import type { CatController } from '../player/CatController';
import type { World } from '../scene/World';
import type { CatLife, LifeEvents } from '../systems/CatLife';
import { Car, type CarState } from './Car';
import { CarView } from './CarView';
import type { Prey } from './Dog';
import type { People } from './People';
import { Route, onRoad } from './Route';

const SHOWN_WITHIN = 150;
/** Half a cat's width, and what is kept free round it. */
const CAT = 0.14;

interface Walker { x: number; z: number; vx: number; vz: number }

/**
 * The cars of a scene. Playing together, one game drives them all, and tells the others; whether
 * a cat is hit is judged by its own player's game, where the car is seen to come.
 */
export class Traffic {
  readonly list: Car[] = [];
  readonly root = new THREE.Group();
  routes: Route[] = [];
  me = 0;
  others: () => readonly Prey[] = () => [];
  /** Whether this game drives. */
  leads: () => boolean = () => true;
  private readonly views = new Map<string, CarView>();
  private readonly heard = new Map<Car, number>();
  private readonly trail = new Map<number, Walker>();
  /** For routes that turn: the narrow place, from where to where along the way it is, and where to let others go first. */
  private turns: ({ narrow: number; from: number; to: number; join: { x: number; z: number; line: number } | null } | null)[] = [];
  /** Which car may turn in each narrow place. */
  private readonly turning = new Map<number, Car>();
  private model: ((look: string) => Promise<THREE.Object3D | null>) | null = null;
  /** Seconds in which the cat cannot be hit again. */
  private spared = 0;
  private known = false;

  constructor(
    private readonly physics: Physics, private readonly world: World, private readonly cat: CatController, private readonly life: CatLife,
    private readonly people: People, private readonly events: EventBus<LifeEvents>, private readonly hour: () => number,
  ) {
    people.car = (x, z) => this.list.some((car) => {
      // Past one that has stopped for them people walk on.
      if (car.away || car.speed < 0.1 || Math.hypot(car.x - x, car.z - z) > 3.5) return false;
      const { left, ahead: on } = car.seen(x, z);
      return Math.abs(left) < car.look.half[0] + 0.3 && Math.abs(on) < car.look.half[1] + 0.3;
    });
    this.enter();
  }

  /** Puts the cars of the scene that was just loaded on their ways. */
  enter(): void {
    const def = this.world.traffic;
    this.list.length = 0;
    this.heard.clear();
    this.trail.clear();
    this.spared = 0;
    this.routes = (def?.routes ?? []).map((r) => new Route(r.points));
    this.turning.clear();
    this.turns = (def?.routes ?? []).map((r, i) => {
      const area = r.turns === undefined ? undefined : def!.narrows?.[r.turns];
      const inside = area && this.routes[i]!.inside(area);
      return inside ? { narrow: r.turns!, from: inside[0], to: inside[1], join: r.joins ? { x: r.joins[0], z: r.joins[1], line: this.routes[i]!.nearest(...r.joins) } : null } : null;
    });
    for (const one of def?.cars ?? []) {
      const car = new Car(this.physics, one, def!.ground);
      this.world.adopt(car.entity);
      this.list.push(car);
      this.heard.set(car, 0);
      this.send(car, true);
      car.stand(this.routes[car.route]!, true);
    }
    for (const [id, view] of this.views) view.root.visible = this.list.some((c) => c.def.id === id);
    if (this.model) void this.loadViews(this.model);
  }

  async loadViews(load: (look: string) => Promise<THREE.Object3D | null>): Promise<void> {
    this.model = load;
    await Promise.all(this.list.map(async ({ def, look }) => {
      if (this.views.has(def.id)) return;
      const model = await load(def.look);
      if (!model || this.views.has(def.id)) return;
      const view = new CarView(model, look);
      this.views.set(def.id, view);
      this.root.add(view.root);
      view.root.visible = this.list.some((c) => c.def.id === def.id);
    }));
  }

  /** Chooses a car's next trip. `anywhere`: it is on its way already. */
  private send(car: Car, anywhere = false): void {
    const free = this.routes.map((route, i) => ({ i, along: anywhere ? Math.random() * route.length : 0 })).filter(({ i, along }) => {
      const { x, z } = this.routes[i]!.point(along);
      const turn = this.turns[i];
      if (anywhere && ((turn && along > turn.from - 12 && along < turn.to + 5) || this.nearAnyone(x, z))) return false;
      return this.list.every((c) => c === car || c.away || Math.hypot(c.x - x, c.z - z) > 16);
    });
    const pick = free[Math.floor(Math.random() * free.length)];
    if (!pick) {
      car.wait = 2;
      return;
    }
    car.route = pick.i;
    car.along = pick.along;
    car.wait = 0;
    car.stopAt = Infinity;
    car.speed = DRIVE.speed * 0.8;
  }

  private nearAnyone(x: number, z: number): boolean {
    return [...this.people.list.map((p) => p.position), this.cat.feet, ...this.others()].some((p) => Math.hypot(p.x - x, p.z - z) < 14);
  }

  /** Moves the cat aside where a car rolls against it. Run before the cat's own step. */
  makeRoom(): void {
    const { feet, giveWay } = this.cat;
    this.touch((car, left, ahead, wide, long) => {
      if (car.speed < 0.02) return;
      const [side, end] = [wide - Math.abs(left), long - Math.abs(ahead)];
      const [l, a] = side < end ? [Math.sign(left) * side || side, 0] : [0, Math.sign(ahead) * end + (ahead > 0 ? car.speed / 60 : 0)];
      const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
      giveWay.x += THREE.MathUtils.clamp(l * cos + a * sin, -0.25, 0.25);
      giveWay.z += THREE.MathUtils.clamp(-l * sin + a * cos, -0.25, 0.25);
    }, feet);
  }

  /** Every car that a cat at a place is in touch with. */
  private touch(then: (car: Car, left: number, ahead: number, wide: number, long: number) => void, { x, y, z }: { x: number; y: number; z: number }): void {
    for (const car of this.list) {
      if (car.away || Math.hypot(car.x - x, car.z - z) > 4) continue;
      const { left, ahead } = car.seen(x, z);
      const [wide, long] = [car.look.half[0] + CAT, car.look.half[1] + CAT];
      if (Math.abs(left) < wide && Math.abs(ahead) < long && y - car.ground < car.height(ahead) - 0.06) then(car, left, ahead, wide, long);
    }
  }

  simulate(dt: number): void {
    if (!this.list.length) return;
    const { feet } = this.cat;
    const leads = this.leads();
    const walkers = leads ? this.walkers(dt) : null;
    for (const car of this.list) {
      const before = car.speed;
      const wasAway = car.away;
      if (car.away) {
        car.wait -= dt;
        if (!car.away) {
          if (leads) this.send(car);
          else car.wait = 0.01; // its driver says when
        }
      } else {
        if (walkers) this.drive(car, walkers, dt);
        car.roll(dt);
        if (car.along >= this.routes[car.route]!.length - 1.5) {
          car.speed = 0;
          const [least, most] = isNight(this.hour()) ? DRIVE.wait.night : DRIVE.wait.day;
          car.wait = leads ? least + Math.random() * (most - least) : 0.01;
        }
      }
      car.push = THREE.MathUtils.damp(car.push, car.away || wasAway ? 0 : (car.speed - before) / dt, 8, dt);
      car.stand(this.routes[car.route]!, wasAway !== car.away);
      if (car.hoots > this.heard.get(car)!) this.events.emit('car:hoot', { at: car.position });
      this.heard.set(car, car.hoots);
      if (!this.known && !car.away && Math.hypot(car.x - feet.x, car.z - feet.z) < 13 && this.world.zoneAt(feet.x, feet.z)?.type === 'outdoor') {
        this.known = true;
        this.events.emit('say', { text: CAR_LINES.first });
      }
    }
    this.judge(dt);
  }

  /** Whether this player's cat has been run into. */
  private judge(dt: number): void {
    if ((this.spared -= dt) > 0 || this.life.faint) return;
    this.touch((car, left, ahead, wide, long) => {
      // Running into its side is no worse than running into a wall.
      if (this.spared > 0 || car.speed < DRIVE.harmless || ahead < 0 || long - ahead > wide - Math.abs(left)) return;
      this.spared = 2;
      const { along, aside, up } = DRIVE.throw;
      const out = (left < 0 ? -1 : 1) * aside;
      const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
      const on = car.speed * along;
      this.cat.fling(on * sin + out * cos, up, on * cos - out * sin);
      this.life.runOver(CAR_LINES);
      this.events.emit('car:hit', { at: car.position });
    }, this.cat.feet);
  }

  /** Everyone on foot, with where they are going. */
  private walkers(dt: number): { people: Walker[]; cats: (Walker & { y: number; down: boolean })[] } {
    const people = this.people.list.filter((p) => !p.inside).map(({ position: { x, z }, facing: heading, speed }) => ({ x, z, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed }));
    const { feet } = this.cat;
    const all = [{ id: this.me, ...feet, still: this.life.faint !== null || this.life.status.health <= 0 }, ...this.others()];
    const cats = all.map(({ id, x, y, z, still }) => {
      const was = this.trail.get(id) ?? { x, z, vx: 0, vz: 0 };
      const k = Math.min(1, dt * 8);
      const now = {
        x, z, vx: was.vx + (THREE.MathUtils.clamp((x - was.x) / dt, -8, 8) - was.vx) * k, vz: was.vz + (THREE.MathUtils.clamp((z - was.z) / dt, -8, 8) - was.vz) * k,
      };
      this.trail.set(id, now);
      return { ...now, y, down: still };
    });
    return { people, cats };
  }

  private drive(car: Car, on: ReturnType<Traffic['walkers']>, dt: number): void {
    car.hootIn -= dt;
    if ((car.lookIn -= dt) <= 0) {
      car.lookIn += DRIVE.look;
      this.look(car, on);
    }
    const route = this.routes[car.route]!;
    let most: number = DRIVE.speed;
    // Slow down in time for bends.
    for (let d = 0; d < 14; d += 2) {
      const bend = Math.abs(route.bend(car.along + d));
      if (bend > 0.01) most = Math.min(most, Math.sqrt(DRIVE.bend / bend + 2 * DRIVE.brake * 0.7 * d));
    }
    const free = car.stopAt - car.along;
    if (free < Infinity) most = Math.min(most, Math.sqrt(2 * DRIVE.brake * Math.max(0, free)));
    if (free <= 0.05) most = 0;
    if (car.spotted) most = Math.min(most, Math.max(DRIVE.cat.slowest, car.speed - DRIVE.cat.brake * dt));
    if (car.speed > most) car.speed = Math.max(most, car.speed - DRIVE.hard * dt);
    else car.speed = Math.min(most, car.speed + DRIVE.accel * dt);
    if (car.speed < 0.05 && most < 0.1) car.speed = 0;
  }

  /** Looks along the way for anything that is there, or soon will be. */
  private look(car: Car, { people, cats }: ReturnType<Traffic['walkers']>): void {
    const route = this.routes[car.route]!;
    const nose = car.along + car.look.half[1];
    const reach = car.speed ** 2 / (2 * DRIVE.brake) + 9;
    const wide = car.look.half[0];
    const slow = car.speed < DRIVE.harmless;
    let stop = Infinity;
    let hoot = false;
    car.spotted = false;
    const cars = this.list.filter((c) => c !== car && !c.away && Math.hypot(c.x - car.x, c.z - car.z) < reach + 12);
    // A cat on the roof, or under the bumper of a car that stands: better not to start.
    for (const cat of cats) {
      const { left, ahead } = car.seen(cat.x, cat.z);
      if (Math.abs(left) > wide + 0.12 || Math.abs(ahead) > car.look.half[1] + 0.6) continue;
      if (cat.down || slow) [stop, hoot] = [car.along, !cat.down];
      if (cat.down && car.speed > 0) stop = car.along;
    }
    const turn = this.turns[car.route];
    if (turn && nose < turn.from + 0.6 && nose + reach > turn.from && !this.mayTurn(car, turn)) stop = Math.min(stop, turn.from - car.look.half[1]);
    // Someone may have come in the meantime: look again before nosing out.
    if (turn?.join && nose < turn.join.line + 0.6 && nose + reach > turn.join.line && this.comes(turn.join, turn.narrow, 4)) stop = Math.min(stop, turn.join.line - car.look.half[1]);
    for (let d = 0; d <= reach && nose + d < route.length; d += 0.75) {
      const at = route.point(nose + d);
      const until = car.along + d - DRIVE.gap;
      if (until >= stop) break;
      if (people.some((p) => passes(at, ahead(p, DRIVE.foresee.person), wide + 0.6))) stop = until;
      if (cars.some((c) => this.inTheWay(car, c, at, d))) stop = Math.min(stop, until - 0.6);
      for (const cat of cats) {
        if (cat.y - car.ground > 1) continue;
        const zebra = this.world.traffic!.crossings.some((area) => onRoad(area, cat, 0.5) && onRoad(area, at));
        const near = zebra || passes(at, ahead(cat, DRIVE.foresee.cat), wide + 0.45);
        if (!near) continue;
        if (cat.down || zebra || slow) stop = Math.min(stop, until);
        else if (d < DRIVE.cat.seen) car.spotted = hoot = true;
      }
    }
    car.stopAt = stop < Infinity ? Math.max(stop, car.along) : Infinity;
    if (hoot && car.hootIn <= 0) {
      car.hootIn = DRIVE.cat.hoot * (0.8 + Math.random() * 0.8);
      car.hoots++;
    }
  }

  /** Whether a car on the bigger road will soon be where another wants to join. */
  private comes(join: { x: number; z: number }, narrow: number, seconds: number): boolean {
    return this.list.some((c) => !c.away && this.turns[c.route]?.narrow !== narrow && passes(join, moving(c, seconds), 3.2));
  }

  /** Takes the narrow place for a car, if nobody else is in it or comes where it wants to join. */
  private mayTurn(car: Car, { narrow, from, join }: NonNullable<Traffic['turns'][number]>): boolean {
    const now = this.turning.get(narrow);
    if (now === car) return true;
    if (now) {
      const its = this.turns[now.route];
      if (!now.away && its?.narrow === narrow && now.along - now.look.half[1] < its.to && now.along > its.from - 40) return false;
    }
    // First come, first served.
    if (this.list.some((c) => c !== car && !c.away && c.route === car.route && c.along > car.along && c.along < from)) return false;
    if (join && this.comes(join, narrow, DRIVE.foresee.car)) return false;
    this.turning.set(narrow, car);
    return true;
  }

  /** Whether another car is on this one's way: in front of it, not coming the other way in its own lane. */
  private inTheWay(car: Car, other: Car, at: { x: number; z: number }, d: number): boolean {
    const { left, ahead: on } = other.seen(at.x, at.z);
    if (Math.abs(left) > other.look.half[0] + car.look.half[0] + 0.05 || Math.abs(on) > other.look.half[1] + 0.3) return false;
    // Two that are waiting for each other: the first in the list goes.
    return !(d < 1 && other.speed < 0.1 && this.list.indexOf(car) < this.list.indexOf(other) && car.seen(other.x, other.z).ahead < 0);
  }

  render(dt: number, eye: THREE.Vector3, night: number): void {
    for (const car of this.list) {
      const view = this.views.get(car.def.id);
      if (!view) continue;
      const { left, ahead: on } = car.seen(eye.x, eye.z);
      const [w, l] = car.look.half;
      // One that drives over the camera is not shown from inside.
      const inside = Math.abs(left) < w + 0.12 && Math.abs(on) < l + 0.12 && eye.y < car.entity.root.position.y + car.look.roof + 0.1;
      view.root.visible = !car.away && !inside && eye.distanceTo(car.entity.root.position) < SHOWN_WITHIN;
      if (view.root.visible) view.update(dt, car, this.routes[car.route]!.bend(car.along + 0.6), night);
    }
  }

  /** The car that is heard best: how near it is, and how fast. */
  nearest(ear: THREE.Vector3): { far: number; speed: number } | null {
    let best: { far: number; speed: number } | null = null;
    for (const car of this.list) {
      if (car.away) continue;
      const far = Math.hypot(car.x - ear.x, car.z - ear.z);
      if (!best || far < best.far) best = { far, speed: car.speed };
    }
    return best;
  }

  states(): CarState[] {
    return this.list.map((c) => c.state());
  }

  /** Takes over what the driver's game says. `sure` is for the first news about a scene. */
  hear(states: CarState[], sure = false): void {
    if (!Array.isArray(states)) return;
    this.list.forEach((car, i) => {
      const state = states[i];
      if (!Array.isArray(state)) return;
      const wasAway = car.away;
      car.lead(state, sure, this.routes.length);
      if (sure) this.heard.set(car, car.hoots);
      if (sure || wasAway !== car.away) car.stand(this.routes[car.route]!, true);
    });
  }
}

type Line = [x: number, z: number, x1: number, z1: number];
const ahead = ({ x, z, vx, vz }: Walker, seconds: number): Line => [x, z, x + vx * seconds, z + vz * seconds];
const moving = (c: Car, seconds: number): Line =>
  // One that stands may start at any moment.
  ahead({ x: c.x, z: c.z, vx: Math.sin(c.heading) * Math.max(c.speed, 3), vz: Math.cos(c.heading) * Math.max(c.speed, 3) }, seconds);
/** Whether a line comes that near to a point. */
function passes({ x, z }: { x: number; z: number }, [ax, az, bx, bz]: Line, near: number): boolean {
  const [dx, dz] = [bx - ax, bz - az];
  const long = dx * dx + dz * dz;
  const t = long ? THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / long, 0, 1) : 0;
  return Math.hypot(ax + dx * t - x, az + dz * t - z) < near;
}
