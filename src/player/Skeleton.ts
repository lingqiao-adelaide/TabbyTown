import * as THREE from 'three';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = THREE.MathUtils.clamp;

/** Where a paw should be, in the cat's own space (Y up, Z forward). */
export interface PawTarget {
  y: number;
  z: number;
  /** Heel lift in radians, for pushing off and landing. */
  pitch: number;
}

/**
 * One leg: shoulder or hip, elbow or knee, ankle, paw. The model's bones have
 * no rotation at rest, so each joint is a simple turn about X.
 */
export class Leg {
  readonly restY: number;
  readonly restZ: number;
  readonly x: number;
  private readonly upper: THREE.Object3D;
  private readonly lower: THREE.Object3D;
  private readonly ankle: THREE.Object3D;
  private readonly paw: THREE.Object3D;
  private readonly side: number;
  private readonly rest = { upper: 0, lower: 0, upperLength: 0, lowerLength: 0 };
  private readonly point = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();

  constructor(private readonly cat: THREE.Object3D, end: 'Front' | 'Hind', which: 'L' | 'R') {
    const get = (part: string) => {
      const bone = cat.getObjectByName(`${end}_${part}_${which}`);
      if (!bone) throw new Error(`The cat model has no bone ${end}_${part}_${which}`);
      return bone;
    };
    this.upper = get('Upper');
    this.lower = get('Lower');
    this.ankle = get('Pastern');
    this.paw = get('Paw');
    const a = this.lower.position;
    const b = this.ankle.position;
    this.rest = {
      upper: Math.atan2(a.z, a.y), lower: Math.atan2(b.z, b.y),
      upperLength: Math.hypot(a.y, a.z), lowerLength: Math.hypot(b.y, b.z),
    };
    this.side = Math.sign(wrap(this.rest.upper - Math.atan2(a.z + b.z, a.y + b.y)));
    cat.updateMatrixWorld(true);
    this.paw.getWorldPosition(this.point);
    cat.worldToLocal(this.point);
    this.x = this.point.x;
    this.restY = this.point.y;
    this.restZ = this.point.z;
  }

  /** Bends the leg so the paw reaches the target. The body must be posed first. */
  solve(target: PawTarget): void {
    const parent = this.upper.parent!;
    // How far the body is already tilted, so the paw can stay level.
    this.ahead.set(0, 0, 1).transformDirection(parent.matrixWorld);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(this.cat.matrixWorld);
    const tilt = Math.atan2(-this.ahead.dot(up), Math.hypot(this.ahead.x, this.ahead.z));

    const foot = this.paw.position;
    const cos = Math.cos(target.pitch);
    const sin = Math.sin(target.pitch);
    this.point.set(
      this.x,
      target.y - (foot.y * cos - foot.z * sin),
      target.z - (foot.y * sin + foot.z * cos),
    );
    parent.worldToLocal(this.cat.localToWorld(this.point));
    const y = this.point.y - this.upper.position.y;
    const z = this.point.z - this.upper.position.z;

    const { upperLength: l1, lowerLength: l2 } = this.rest;
    const reach = clamp(Math.hypot(y, z), Math.abs(l1 - l2) + 0.004, l1 + l2 - 0.001);
    const aim = Math.atan2(z, y);
    const inner = Math.acos(clamp((l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach), -1, 1));
    const upperAngle = aim + this.side * inner;
    const lowerAngle = Math.atan2(
      Math.sin(aim) * reach - Math.sin(upperAngle) * l1,
      Math.cos(aim) * reach - Math.cos(upperAngle) * l1,
    );
    const turn1 = wrap(upperAngle - this.rest.upper);
    const turn2 = wrap(lowerAngle - this.rest.lower);
    this.upper.rotation.set(turn1, 0, 0);
    this.lower.rotation.set(wrap(turn2 - turn1), 0, 0);
    this.ankle.rotation.set(wrap(target.pitch - tilt - turn2), 0, 0);
    this.paw.rotation.set(-target.pitch * 0.7, 0, 0);
  }
}

/** Points each tail joint in a chosen direction, whatever the body is doing. */
const TAIL_RADIUS = 0.024;
const clampLift = (lift: number) => THREE.MathUtils.clamp(lift, -1.35, 1.5);
/** Ways to bend the tail out of the way, smallest first. */
const DODGES = [0.35, 0.7, 1.05, 1.4, 1.8, 2.2, 2.6].flatMap((by) => [
  { lift: by, swing: 0 }, { lift: 0, swing: by }, { lift: 0, swing: -by }, { lift: by * 0.7, swing: by * 0.7 }, { lift: by * 0.7, swing: -by * 0.7 }, { lift: -by, swing: 0 },
]);

export class Tail {
  readonly count: number;
  private readonly joints: THREE.Object3D[] = [];
  private readonly rest: THREE.Vector3[] = [];
  private readonly world = new THREE.Quaternion();
  private readonly parent = new THREE.Quaternion();
  private readonly root = new THREE.Quaternion();
  private readonly dir = new THREE.Vector3();
  private readonly lengths: number[] = [];
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();

  constructor(private readonly cat: THREE.Object3D) {
    for (let i = 1, bone; (bone = cat.getObjectByName(`Tail${i}`)); i++) this.joints.push(bone);
    this.count = this.joints.length;
    this.joints.forEach((_, i) => {
      const next = this.joints[i + 1] ?? this.joints[i]!;
      this.rest.push(next.position.clone().normalize());
    });
    cat.updateMatrixWorld(true);
    const ends = this.joints.map((j) => j.getWorldPosition(new THREE.Vector3()));
    this.joints.forEach((_, i) => this.lengths.push(i + 1 < this.count ? ends[i]!.distanceTo(ends[i + 1]!) : this.lengths[i - 1]!));
  }

  /**
   * Bends the wanted angles, joint by joint, so the tail goes round solid things
   * instead of through them. Returns whether anything was in the way.
   */
  steer(angles: { lift: number; swing: number }[], blocked: (x: number, y: number, z: number, radius: number) => boolean): boolean {
    this.joints[0]!.getWorldPosition(this.from);
    this.cat.getWorldQuaternion(this.parent);
    let bend = { lift: 0, swing: 0 };
    let dodged = false;
    angles.forEach((angle, i) => {
      const end = (lift: number, swing: number, share: number) => this.to
        .set(Math.sin(swing) * Math.cos(lift), Math.sin(lift), -Math.cos(swing) * Math.cos(lift))
        .applyQuaternion(this.parent).multiplyScalar(this.lengths[i]! * share).add(this.from);
      const free = (by: { lift: number; swing: number }, radius = TAIL_RADIUS) => [0.5, 1.15].every((share) => {
        const p = end(clampLift(angle.lift + by.lift), angle.swing + by.swing, share);
        return !blocked(p.x, p.y, p.z, radius);
      });
      if (!free(bend)) {
        // The least change that helps; keeps following the last joint if nothing does.
        const more = DODGES.map((by) => ({ lift: bend.lift + by.lift, swing: bend.swing + by.swing }));
        bend = more.find((by) => free(by)) ?? DODGES.find((by) => free(by))
          // Pressed right up against something: brushing it is fine, going in is not.
          ?? more.find((by) => free(by, 0.004)) ?? DODGES.find((by) => free(by, 0.004))
          ?? { lift: 1.5 - angle.lift, swing: 0 };
      }
      dodged ||= bend.lift !== 0 || bend.swing !== 0;
      angle.lift = clampLift(angle.lift + bend.lift);
      angle.swing += bend.swing;
      this.from.copy(end(angle.lift, angle.swing, 1));
    });
    return dodged;
  }

  /** Lift is radians above level; swing is radians to the side. */
  pose(angles: (joint: number) => { lift: number; swing: number }): void {
    this.cat.getWorldQuaternion(this.root).invert();
    this.joints[0]!.parent!.getWorldQuaternion(this.parent).premultiply(this.root);
    this.joints.forEach((joint, i) => {
      const { lift, swing } = angles(i);
      this.dir.set(Math.sin(swing) * Math.cos(lift), Math.sin(lift), -Math.cos(swing) * Math.cos(lift));
      this.world.setFromUnitVectors(this.rest[i]!, this.dir);
      joint.quaternion.copy(this.parent.invert()).multiply(this.world);
      this.parent.copy(this.world);
    });
  }
}
