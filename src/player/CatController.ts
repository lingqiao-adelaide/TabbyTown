import { Layer, RAPIER, groups, seeing, type Physics, type Vec3 } from '../engine/Physics';
import { TUNING } from '../config/tuning';

const T = TUNING.cat;

export type CatState = 'idle' | 'walk' | 'run' | 'sneak' | 'jump' | 'fall' | 'land';

/** What the player wants, already in world directions. Any input source can make one. */
export interface CatIntent {
  /** Horizontal direction, length 0 to 1. */
  moveX: number;
  moveZ: number;
  run: boolean;
  sneak: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
}

export const NO_INTENT: CatIntent = {
  moveX: 0, moveZ: 0, run: false, sneak: false, jumpPressed: false, jumpHeld: false,
};

/** Height of the surface under a point, relative to paws at height `y`. */
export function groundBelow(physics: Physics, y: number, x: number, z: number): number {
  const above = 0.17;
  const ray = new RAPIER.Ray({ x, y: y + above, z }, { x: 0, y: -1, z: 0 });
  const hit = physics.world.castRay(ray, above + 0.04, true, undefined, seeing(Layer.structure | Layer.furniture));
  return hit && hit.timeOfImpact > 0 ? above - hit.timeOfImpact : 0;
}

/** Moves the cat through the physics world. Knows nothing about rendering or input. */
export class CatController {
  /** Metres to give way in the next step, for keeping out of another cat. */
  readonly giveWay = { x: 0, z: 0 };
  /** Position of the paws, now and one step ago. */
  readonly feet: Vec3 = { x: 0, y: 0, z: 0 };
  readonly prevFeet: Vec3 = { x: 0, y: 0, z: 0 };
  /** Facing angle: 0 looks along +Z, and it grows toward +X. */
  heading = 0;
  prevHeading = 0;
  state: CatState = 'idle';
  grounded = false;
  sneaking = false;
  /** Horizontal speed actually achieved. */
  speed = 0;
  verticalSpeed = 0;
  /** How far the body must slide along its heading to stay out of walls. */
  bodyShift = 0;
  /** Free distance behind the centre of the body, up to the tail's full reach. */
  tailRoom: number = T.tailReach;
  /** Downward speed of the most recent landing. */
  landingSpeed = 0;

  /** Set while it is in deep water: where it drifts to. Its legs then find no ground. */
  swimsTo: Vec3 | null = null;

  private velX = 0;
  private velZ = 0;
  private coyote = 0;
  private buffer = 0;
  private landTimer = 0;
  private assisted = false;
  private rising = false;
  /** In a small automatic hop up a step, which still counts as walking. */
  hopping = false;
  /** Set from the cat's condition: tired cats cannot run, hungry ones are slower. */
  canRun = true;
  speedScale = 1;
  private height: number = T.standHeight;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly mover: RAPIER.KinematicCharacterController;

  constructor(private readonly physics: Physics) {
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(this.halfSegment(), T.radius).setCollisionGroups(groups(Layer.cat)),
      this.body,
    );
    this.mover = physics.world.createCharacterController(T.skin);
    this.mover.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.mover.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    this.mover.setApplyImpulsesToDynamicBodies(true);
    this.mover.setCharacterMass(T.mass);
  }

  teleport(x: number, y: number, z: number, heading = this.heading): void {
    Object.assign(this.feet, { x, y, z });
    Object.assign(this.prevFeet, this.feet);
    this.heading = this.prevHeading = heading;
    this.velX = this.velZ = this.verticalSpeed = this.speed = 0;
    this.grounded = this.rising = this.hopping = false;
    this.coyote = this.buffer = this.landTimer = 0;
    this.swimsTo = null;
    this.placeBody();
  }

  /** Something throws the cat through the air. */
  fling(x: number, up: number, z: number): void {
    [this.velX, this.verticalSpeed, this.velZ] = [x, up, z];
    this.grounded = this.hopping = false;
    this.rising = false;
    this.assisted = true; // it cannot catch hold of an edge now
    this.coyote = this.buffer = 0;
  }

  /** Run once per fixed step, before the physics step. */
  step(dt: number, intent: CatIntent): void {
    if (this.swimsTo) return this.swim(this.swimsTo, dt);
    Object.assign(this.prevFeet, this.feet);
    this.prevHeading = this.heading;
    this.updateSneak(intent.sneak);

    const amount = Math.min(1, Math.hypot(intent.moveX, intent.moveZ));
    const wish = amount > 0.01
      ? { x: intent.moveX / Math.hypot(intent.moveX, intent.moveZ), z: intent.moveZ / Math.hypot(intent.moveX, intent.moveZ) }
      : null;
    const top = (this.sneaking ? T.sneakSpeed : intent.run && this.canRun ? T.runSpeed : T.walkSpeed) * this.speedScale;
    this.accelerate(wish, top * amount, dt);
    if (wish) this.turnToward(Math.atan2(wish.x, wish.z), dt);

    this.coyote = this.grounded ? T.coyoteTime : this.coyote - dt;
    this.buffer = intent.jumpPressed ? T.jumpBuffer : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      this.verticalSpeed = T.jumpSpeed;
      this.buffer = this.coyote = 0;
      this.grounded = false;
      this.rising = true;
      this.assisted = this.hopping = false;
    }

    let dy: number;
    if (this.grounded) {
      this.verticalSpeed = 0;
      dy = 0; // snapping holds the cat down; pushing into the floor makes it stutter
      this.mover.enableSnapToGround(T.snapDistance);
    } else {
      const cut = this.rising && this.verticalSpeed > 0 && !intent.jumpHeld;
      const g = T.gravity * (cut ? T.jumpCutGravity : 1);
      dy = this.verticalSpeed * dt - 0.5 * g * dt * dt;
      this.verticalSpeed = Math.max(this.verticalSpeed - g * dt, -T.maxFallSpeed);
      if (this.verticalSpeed <= 0) this.rising = false;
      this.mover.disableSnapToGround();
    }

    const { giveWay } = this;
    const want = { x: this.velX * dt + giveWay.x, y: dy, z: this.velZ * dt + giveWay.z };
    this.mover.computeColliderMovement(
      this.collider, want, undefined, seeing(Layer.structure | Layer.furniture | Layer.prop),
    );
    const moved = this.mover.computedMovement();
    const touching = this.mover.computedGrounded();

    if (dy > 0 && moved.y < dy * 0.5) this.verticalSpeed = Math.min(this.verticalSpeed, 0); // hit a ceiling
    const wasGrounded = this.grounded;
    const fallSpeed = -this.verticalSpeed;
    this.grounded = touching && this.verticalSpeed <= 0;
    if (this.grounded && !wasGrounded) {
      this.landingSpeed = fallSpeed;
      if (fallSpeed > T.hardLandingSpeed) this.landTimer = T.landTime;
      this.verticalSpeed = 0;
      this.assisted = this.hopping = false;
    }

    this.feet.x += moved.x;
    this.feet.y += moved.y;
    this.feet.z += moved.z;
    this.speed = Math.hypot(moved.x, moved.z) / dt;
    const pushed = giveWay.x !== 0 || giveWay.z !== 0;
    // Being pushed is not the cat's own speed, so it must not carry on afterwards.
    if (!pushed) [this.velX, this.velZ] = [moved.x / dt, moved.z / dt];
    giveWay.x = giveWay.z = 0;

    if (wish && !pushed && isBlocked(wish, want, moved)) this.climbEdge(wish, want, dt);
    this.body.setNextKinematicTranslation(this.centre());
    this.updateClearance();
    this.landTimer -= dt;
    this.state = this.pickState(wish !== null);
  }

  private swim(to: Vec3, dt: number): void {
    Object.assign(this.prevFeet, this.feet);
    this.prevHeading = this.heading;
    this.feet.x += (to.x - this.feet.x) * Math.min(1, 2.2 * dt);
    this.feet.y += (to.y - this.feet.y) * Math.min(1, 7 * dt);
    this.feet.z += (to.z - this.feet.z) * Math.min(1, 2.2 * dt);
    this.velX = this.velZ = this.verticalSpeed = this.landingSpeed = this.bodyShift = 0;
    this.giveWay.x = this.giveWay.z = 0;
    this.speed = T.walkSpeed; // its legs paddle
    this.grounded = true;
    this.rising = this.hopping = this.sneaking = false;
    this.coyote = this.buffer = 0;
    this.state = 'walk';
    this.body.setNextKinematicTranslation(this.centre());
  }

  /** Run instead of `step` while the cat is busy: glides it to the place it needs to be. */
  settle(dt: number, to: Vec3, heading: number): void {
    Object.assign(this.prevFeet, this.feet);
    this.prevHeading = this.heading;
    const k = 1 - Math.exp(-9 * dt);
    this.feet.x += (to.x - this.feet.x) * k;
    this.feet.y += (to.y - this.feet.y) * k;
    this.feet.z += (to.z - this.feet.z) * k;
    this.turnToward(heading, dt * 0.6);
    this.velX = this.velZ = this.verticalSpeed = this.speed = 0;
    this.grounded = true;
    this.rising = this.hopping = false;
    this.buffer = 0;
    this.state = 'idle';
    this.body.setNextKinematicTranslation(this.centre());
    this.updateClearance();
  }

  /** Height of the surface under a point, relative to the paws, for placing each foot. */
  groundOffset = (x: number, z: number): number => groundBelow(this.physics, this.feet.y, x, z);

  /** Whether something solid is at a point, for steering the tail round it. */
  blocked = (x: number, y: number, z: number, radius: number): boolean =>
    this.physics.touchesBall({ x, y, z }, radius, Layer.structure | Layer.furniture | Layer.prop);

  dispose(): void {
    this.physics.world.removeCharacterController(this.mover);
    this.physics.world.removeRigidBody(this.body);
  }

  private accelerate(wish: { x: number; z: number } | null, speed: number, dt: number): void {
    const dx = (wish ? wish.x * speed : 0) - this.velX;
    const dz = (wish ? wish.z * speed : 0) - this.velZ;
    const gap = Math.hypot(dx, dz);
    const max = (this.grounded ? T.groundAccel : T.airAccel) * dt;
    const k = gap > max ? max / gap : 1;
    this.velX += dx * k;
    this.velZ += dz * k;
  }

  private turnToward(target: number, dt: number): void {
    const diff = Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading));
    const max = T.turnRate * dt;
    const next = this.heading + Math.max(-max, Math.min(max, diff));
    // In a gap too narrow to turn round in, a cat backs out first.
    const tight = this.squeeze(next);
    if (tight > 0.01 && tight >= this.squeeze(this.heading)) return;
    this.heading = next;
  }

  private updateSneak(wanted: boolean): void {
    if (wanted === this.sneaking) return;
    if (!wanted && !this.hasHeadroom()) return; // stay low under furniture
    this.sneaking = wanted;
    this.height = wanted ? T.sneakHeight : T.standHeight;
    this.collider.setHalfHeight(this.halfSegment());
    this.placeBody();
  }

  private hasHeadroom(): boolean {
    const r = T.radius * 0.9;
    const reach = T.standHeight - T.radius - r;
    // Check over the head and rump too, not just the middle.
    return [0, T.noseReach - r, -T.rumpReach + r].every((along) => {
      const from = {
        x: this.feet.x + Math.sin(this.heading) * (along + this.bodyShift),
        y: this.feet.y + T.skin + T.radius,
        z: this.feet.z + Math.cos(this.heading) * (along + this.bodyShift),
      };
      const free = this.physics.castBall(from, { x: 0, y: 1, z: 0 }, r, reach, Layer.structure | Layer.furniture);
      return free === null || (along !== 0 && free === 0); // 0 means beside a wall, not under something
    });
  }

  /**
   * Called when something stops the cat. On the ground it hops up low steps;
   * in the air it is lifted over an edge that a jump only just missed.
   */
  private climbEdge(wish: { x: number; z: number }, want: Vec3, dt: number): void {
    if (this.assisted || this.verticalSpeed > 1.5) return;
    const reach = this.grounded ? T.stepHeight : T.ledgeReach;
    const edge = this.edgeAhead(wish, reach);
    if (edge === null) return;
    this.verticalSpeed = Math.sqrt(2 * T.gravity * (edge + 0.04));
    this.hopping = this.hopping || this.grounded;
    this.grounded = this.rising = false;
    this.assisted = true;
    // Keep the speed the edge took away, so the cat flows over it.
    this.velX = want.x / dt;
    this.velZ = want.z / dt;
  }

  /** Height above the paws of a flat surface just ahead, if one is within reach. */
  private edgeAhead(wish: { x: number; z: number }, reach: number): number | null {
    // Several points, so that thin rims such as a box edge are found too.
    const edges = [0.015, 0.035, 0.06].map((gap) => this.edgeAt(wish, reach, T.radius + gap));
    const found = edges.filter((e): e is number => e !== null);
    return found.length ? Math.max(...found) : null;
  }

  private edgeAt(wish: { x: number; z: number }, reach: number, ahead: number): number | null {
    const ray = new RAPIER.Ray(
      { x: this.feet.x + wish.x * ahead, y: this.feet.y + reach, z: this.feet.z + wish.z * ahead },
      { x: 0, y: -1, z: 0 },
    );
    const hit = this.physics.world.castRayAndGetNormal(
      ray, reach - 0.01, true, undefined, seeing(Layer.structure | Layer.furniture),
    );
    if (!hit || hit.timeOfImpact <= 0 || hit.normal.y < 0.7) return null;
    return reach - hit.timeOfImpact;
  }

  /** Free distance before and behind the middle of the body when facing `heading`. */
  private room(heading: number): { front: number; back: number } {
    const solid = Layer.structure | Layer.furniture | Layer.prop;
    const r = 0.055;
    const top = this.feet.y + this.height;
    // On the ground, low steps are ignored because the cat hops onto them.
    const low = Math.min(this.feet.y + (this.grounded || this.hopping ? 0.13 : 0.02), top - 2 * r);
    const measure = (sign: number, reach: number) => {
      const dir = { x: Math.sin(heading) * sign, y: 0, z: Math.cos(heading) * sign };
      const free = this.physics.castCapsule(this.feet, low, top, dir, r, reach - r, solid);
      return free === null ? reach : free + r;
    };
    return { front: measure(1, T.noseReach + 0.15), back: measure(-1, T.tailReach) };
  }

  /** How much of the body has no room at a heading, in metres. */
  private squeeze(heading: number): number {
    const { front, back } = this.room(heading);
    return Math.max(0, T.noseReach + T.rumpReach - front - back);
  }

  /** Finds how much room the long body has, so the view can keep it out of walls. */
  private updateClearance(): void {
    const { front, back } = this.room(this.heading);
    const needFront = Math.max(0, T.noseReach - front);
    const needBack = Math.max(0, T.rumpReach - back);
    if (needFront && needBack) {
      this.bodyShift = (needBack - needFront) / 2;
    } else {
      this.bodyShift = needFront
        ? -Math.min(needFront, back - T.rumpReach)
        : Math.min(needBack, front - T.noseReach);
    }
    this.tailRoom = back + this.bodyShift;
  }

  private pickState(moving: boolean): CatState {
    if (!this.grounded && !this.hopping) return this.verticalSpeed > 0 ? 'jump' : 'fall';
    if (this.landTimer > 0) return 'land';
    if (this.sneaking) return 'sneak';
    if (!moving && this.speed < 0.15) return 'idle';
    return this.speed > (T.walkSpeed + T.runSpeed) / 2 ? 'run' : 'walk';
  }

  private halfSegment(): number {
    return this.height / 2 - T.radius;
  }

  private centre(): Vec3 {
    return { x: this.feet.x, y: this.feet.y + T.skin + this.height / 2, z: this.feet.z };
  }

  private placeBody(): void {
    this.body.setTranslation(this.centre(), true);
    this.body.setNextKinematicTranslation(this.centre());
    this.physics.world.propagateModifiedBodyPositionsToColliders();
  }
}

function isBlocked(wish: { x: number; z: number }, want: Vec3, moved: Vec3): boolean {
  const wanted = want.x * wish.x + want.z * wish.z;
  return wanted > 1e-4 && moved.x * wish.x + moved.z * wish.z < wanted * 0.4;
}
