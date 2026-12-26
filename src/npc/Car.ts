import * as THREE from 'three';
import { CAR_LOOKS, DRIVE, type CarLook } from '../config/traffic';
import { Layer, RAPIER, groups, type Physics, type Vec3 } from '../engine/Physics';
import { Entity } from '../scene/Entity';
import type { CarDef } from '../scene/schema';
import type { Route } from './Route';

/** What another player's game needs to show this car, or to carry on with it: route, way along it, speed, hoots, seconds until the next trip. */
export type CarState = [route: number, along: number, speed: number, hoots: number, wait: number];

/** One car on one of the routes. Where to go and when to stop is decided by `Traffic`. */
export class Car {
  readonly entity: Entity;
  readonly look: CarLook;
  route = 0;
  along = 0;
  speed = 0;
  /** Change of speed, for the view. */
  push = 0;
  /** Counted, so that everyone hears each one once. */
  hoots = 0;
  /** Above 0 it is away, and comes back after so many seconds. */
  wait = 0;
  /** How far along it has to stand still, and how fast it may go because of a cat. */
  stopAt = Infinity;
  spotted = false;
  hootIn = 0;
  lookIn = Math.random() * DRIVE.look;
  x = 0;
  z = 0;
  heading = 0;
  /** What others said is so much further on. */
  private behind = 0;

  constructor(private readonly physics: Physics, readonly def: CarDef, readonly ground: number) {
    this.look = CAR_LOOKS[def.look]!;
    this.entity = new Entity(def.id, null, new THREE.Group(), physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, ground - 50, 0)), []);
  }

  get away(): boolean {
    return this.wait > 0;
  }

  get position(): Vec3 {
    return { x: this.x, y: this.ground, z: this.z };
  }

  state(): CarState {
    const short = (n: number) => Math.round(n * 100) / 100;
    return [this.route, short(this.along), short(this.speed), this.hoots, short(this.wait)];
  }

  /** Follows what the driver's game says, without a visible jump. */
  lead([route, along, speed, hoots, wait]: CarState, sure: boolean, routes: number): void {
    if (![route, along, speed, hoots, wait].every(Number.isFinite) || !(route >= 0 && route < routes)) return;
    const jump = sure || Math.floor(route) !== this.route || (wait > 0) !== this.away || Math.abs(along - this.along) > 8;
    this.route = Math.floor(route);
    if (sure) this.hoots = hoots;
    [this.speed, this.wait] = [THREE.MathUtils.clamp(speed, 0, 20), wait];
    this.hoots = Math.max(this.hoots, Math.min(hoots, this.hoots + 1));
    if (jump) [this.along, this.behind] = [along, 0];
    else this.behind = along - this.along;
  }

  /** Goes on at its speed. */
  roll(dt: number): void {
    const catchUp = this.behind * Math.min(1, dt * 5);
    this.behind -= catchUp;
    this.along += this.speed * dt + catchUp;
  }

  /** Puts its body where it is on the way. `fresh` if it was not there before. */
  stand(route: Route, fresh = false): void {
    const { body } = this.entity;
    Object.assign(this, route.place(this.along));
    const at = { x: this.x, y: this.away ? this.ground - 50 : this.ground, z: this.z };
    const turn = { x: 0, y: Math.sin(this.heading / 2), z: 0, w: Math.cos(this.heading / 2) };
    if (fresh || Math.abs(body.translation().y - at.y) > 1) {
      body.setTranslation(at, false);
      body.setRotation(turn, false);
      this.entity.savePrevious();
    }
    body.setNextKinematicTranslation(at);
    body.setNextKinematicRotation(turn);
    this.harden(!this.away && this.speed < 0.02);
  }

  /** A car that stands is something to sit on or hide behind. One that moves is dealt with by `Traffic`. */
  private harden(on: boolean): void {
    const { body } = this.entity;
    if (on === body.numColliders() > 0) return;
    while (body.numColliders()) this.physics.world.removeCollider(body.collider(0), false);
    if (!on) return;
    const { half: [w, l], bonnet, roof, screen } = this.look;
    const add = (low: number, high: number, back: number, front: number, wide: number) => this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(wide, (high - low) / 2, (front - back) / 2).setTranslation(0, (low + high) / 2, (front + back) / 2)
        .setCollisionGroups(groups(Layer.furniture)).setFriction(0.7), body,
    );
    add(0.02, bonnet, -l, l, w);
    add(bonnet, roof, -l + 0.12, screen - 0.35, w * 0.78);
  }

  /** Where a point is, seen from the car: to its left and forward. */
  seen(x: number, z: number): { left: number; ahead: number } {
    const [dx, dz] = [x - this.x, z - this.z];
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    return { left: dx * cos - dz * sin, ahead: dx * sin + dz * cos };
  }

  /** How high it is at a place on it. */
  height(ahead: number): number {
    return ahead > this.look.screen ? this.look.bonnet : this.look.roof;
  }
}
