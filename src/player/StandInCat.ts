import * as THREE from 'three';
import type { Coat } from '../config/coats';
import type { CatPose, CatSlot, CatView } from './CatView';
import { Holder } from './Holder';

const { damp, clamp } = THREE.MathUtils;
const HIP_HEIGHT = 0.17;
const UPPER = 0.09;
const LOWER = 0.09;

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
  paw: THREE.Object3D;
  /** Smoothed paw target: distance ahead of the hip, and height off the ground. */
  reach: number;
  lift: number;
  phase: number;
  front: boolean;
}

/** Placeholder cat built from simple shapes and animated in code. */
export class StandInCat implements CatView {
  readonly root = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail: THREE.Group[] = [];
  private readonly legs: Leg[] = [];
  private readonly fur = new THREE.MeshStandardMaterial({ color: '#c47a3c', roughness: 0.95 });
  private readonly pale = new THREE.MeshStandardMaterial({ color: '#f0dcc0', roughness: 0.95 });
  private readonly dark = new THREE.MeshStandardMaterial({ color: '#2a1d16', roughness: 0.4 });
  private readonly eye = new THREE.MeshStandardMaterial({ color: '#a9c24a', roughness: 0.15 });
  private readonly holder = new Holder();
  private stride = 0;
  private time = 0;
  private squash = 0;
  private lastState: CatPose['state'] = 'idle';
  private shift = 0;

  hold(slot: CatSlot, thing: THREE.Object3D | null): void {
    this.holder.set(slot, thing, this.head, slot === 'mouth' ? [0, -0.02, 0.065] : [0, -0.03, -0.03]);
  }

  constructor() {
    this.torso.name = 'body';
    this.head.name = 'head';
    this.root.add(this.torso);
    this.torso.position.y = HIP_HEIGHT;
    this.ball(this.torso, this.fur, [0.062, 0.068, 0.17], [0, 0.03, 0]);
    this.ball(this.torso, this.fur, [0.066, 0.072, 0.085], [0, 0.03, -0.085]);
    this.ball(this.torso, this.pale, [0.05, 0.06, 0.06], [0, 0.02, 0.115]);

    this.head.position.set(0, 0.085, 0.175);
    this.torso.add(this.head);
    this.ball(this.head, this.fur, [0.056, 0.05, 0.055], [0, 0, 0]);
    this.ball(this.head, this.pale, [0.027, 0.02, 0.022], [0, -0.015, 0.046]);
    this.ball(this.head, this.dark, [0.007, 0.005, 0.005], [0, -0.006, 0.067]);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 4), this.fur);
      ear.position.set(side * 0.032, 0.055, -0.005);
      ear.rotation.z = -side * 0.25;
      ear.castShadow = true;
      ear.name = 'ear';
      this.head.add(ear);
      this.ball(this.head, this.eye, [0.01, 0.011, 0.007], [side * 0.023, 0.008, 0.046]);
      this.ball(this.head, this.dark, [0.003, 0.009, 0.003], [side * 0.024, 0.008, 0.052]);
    }

    let parent: THREE.Object3D = this.torso;
    for (let i = 0; i < 6; i++) {
      const joint = new THREE.Group();
      joint.name = 'tail';
      joint.position.set(0, i ? 0 : 0.055, i ? -0.05 : -0.155);
      const r = 0.017 - i * 0.001;
      this.ball(joint, i > 3 ? this.dark : this.fur, [r, r, 0.034], [0, 0, -0.025]);
      parent.add(joint);
      this.tail.push(joint);
      parent = joint;
    }

    // Diagonal pairs move together, as in a trot.
    this.addLeg(-1, true, 0);
    this.addLeg(1, false, 0);
    this.addLeg(1, true, Math.PI);
    this.addLeg(-1, false, Math.PI);
  }

  update(pose: CatPose, dt: number): void {
    this.time += dt;
    if (pose.state === 'land' && this.lastState !== 'land') {
      this.squash = clamp(pose.landingSpeed / 9, 0.2, 0.8);
    }
    this.lastState = pose.state;
    this.squash = damp(this.squash, 0, 12, dt);
    // Get out of the way at once, relax back gently.
    const urgent = Math.abs(pose.bodyShift) > Math.abs(this.shift);
    this.shift = damp(this.shift, pose.bodyShift, urgent ? 60 : 14, dt);

    this.root.position.copy(pose.position);
    this.root.position.x += Math.sin(pose.heading) * this.shift;
    this.root.position.z += Math.cos(pose.heading) * this.shift;
    this.root.rotation.y = pose.heading;

    const air = pose.state === 'jump' || pose.state === 'fall';
    const running = clamp((pose.speed - 1.8) / 3, 0, 1);
    const moving = clamp(pose.speed / 0.6, 0, 1);
    this.stride += pose.speed * dt * (20 - running * 9);
    const bounce = air ? 0 : Math.sin(this.stride * 2) * 0.006 * moving * (1 + running * 2);

    const hipHeight = (pose.sneaking ? 0.095 : HIP_HEIGHT) - this.squash * (pose.sneaking ? 0.02 : 0.08);
    this.torso.position.y = damp(this.torso.position.y, hipHeight, 20, dt) + bounce * 0.3;
    const pitch = air ? clamp(-pose.verticalSpeed * 0.09, -0.6, 0.5) : Math.sin(this.stride * 2) * 0.09 * running;
    this.torso.rotation.x = damp(this.torso.rotation.x, pitch, 14, dt);
    this.torso.rotation.z = damp(this.torso.rotation.z, clamp(-pose.turnSpeed * 0.025, -0.2, 0.2) * running, 10, dt);

    this.head.rotation.x = -this.torso.rotation.x * 0.7;
    this.head.rotation.y = damp(this.head.rotation.y, clamp(pose.turnSpeed * 0.08, -0.6, 0.6), 8, dt);
    this.head.position.y = damp(this.head.position.y, pose.sneaking ? 0.025 : 0.085, 16, dt);

    for (const leg of this.legs) this.poseLeg(leg, pose, air, moving, running, dt);
    // With something close behind, the tail stands up (or tucks sideways when low).
    const cramped = clamp((0.5 - pose.tailRoom) / 0.08, 0, 1);
    this.tail.forEach((joint, i) => {
      const usual = air ? 0.1 : pose.state === 'idle' ? 0.28 : pose.sneaking ? 0.02 : 0.22 - running * 0.16;
      const lift = pose.sneaking ? usual : THREE.MathUtils.lerp(usual, i ? 0 : 1.5 - this.torso.rotation.x, cramped);
      joint.rotation.x = damp(joint.rotation.x, lift, cramped ? 45 : 8, dt);
      const sway = Math.sin(this.time * (1.6 + moving * 3) - i * 0.6) * 0.13 * (1 - cramped * 0.8);
      joint.rotation.y = damp(joint.rotation.y, sway - clamp(pose.turnSpeed * 0.03, -0.2, 0.2) * (1 - cramped)
        + (pose.sneaking ? cramped * (i ? 0.1 : 1.5) : 0), cramped ? 20 : 8, dt);
    });
  }

  setOpacity(opacity: number): void {
    this.root.visible = opacity > 0.03;
    for (const m of [this.fur, this.pale, this.dark, this.eye]) {
      if (m.transparent !== opacity < 1) {
        m.transparent = opacity < 1;
        m.needsUpdate = true;
      }
      m.opacity = opacity;
    }
  }

  scan(): void {}

  /** Roughly a loaf. */
  topAt(x: number, z: number): number {
    const { position } = this.root;
    return Math.hypot(x - position.x, z - position.z) < 0.2 ? position.y + 0.27 : -Infinity;
  }

  wear(coat: Coat): void {
    this.fur.color.set(coat.fur?.[1] ?? '#c9742f');
    this.eye.color.set(coat.eyes);
  }

  setDistance(): void {}

  gapAt(x: number, y: number, z: number): number {
    return y - this.topAt(x, z);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    [this.fur, this.pale, this.dark, this.eye].forEach((m) => m.dispose());
  }

  private poseLeg(leg: Leg, pose: CatPose, air: boolean, moving: number, running: number, dt: number): void {
    let footZ: number;
    let lift: number;
    if (air) {
      footZ = leg.front ? 0.07 : -0.09;
      lift = 0.03;
    } else {
      // In a gallop front and back pairs separate instead of moving diagonally.
      const phase = this.stride + THREE.MathUtils.lerp(leg.phase, leg.front ? 0.4 : Math.PI, running);
      footZ = Math.sin(phase) * (0.045 + running * 0.05) * moving;
      lift = Math.max(0, Math.cos(phase)) * (0.03 + running * 0.03) * moving;
    }
    if (!air) {
      // Stand on whatever is really under this paw: a kerb, a step, a stone.
      const along = leg.hip.position.z + footZ;
      const sin = Math.sin(pose.heading);
      const cos = Math.cos(pose.heading);
      const x = this.root.position.x + cos * leg.hip.position.x + sin * along;
      const z = this.root.position.z - sin * leg.hip.position.x + cos * along;
      lift += pose.groundOffset(x, z);
    }
    // Smooth the target, then solve exactly, so paws never lag into the floor.
    leg.reach = damp(leg.reach, footZ, 30, dt);
    leg.lift = damp(leg.lift, lift, lift > leg.lift ? 60 : 30, dt);
    // Two-joint leg: solve hip and knee so the paw reaches its target.
    const tilt = this.torso.rotation.x;
    const hipHeight = this.torso.position.y - leg.hip.position.z * Math.sin(tilt);
    const down = Math.max(0.03, hipHeight - 0.014 - leg.lift);
    const reach = Math.min(Math.hypot(leg.reach, down), UPPER + LOWER - 0.001);
    const bend = Math.acos(clamp((reach * reach - UPPER * UPPER - LOWER * LOWER) / (2 * UPPER * LOWER), -1, 1));
    const side = leg.front ? 1 : -1; // elbows point back, knees forward
    const hip = -Math.atan2(leg.reach, down) + (side * bend) / 2 - this.torso.rotation.x;
    leg.hip.rotation.x = hip;
    leg.knee.rotation.x = -side * bend;
    leg.paw.rotation.x = -(hip - side * bend + this.torso.rotation.x); // keep the sole flat
  }

  private addLeg(side: number, front: boolean, phase: number): void {
    const hip = new THREE.Group();
    hip.position.set(side * 0.038, 0, front ? 0.105 : -0.11);
    const knee = new THREE.Group();
    hip.name = knee.name = front ? 'front leg' : 'back leg';
    knee.position.y = -UPPER;
    this.ball(hip, this.fur, [0.024, 0.058, front ? 0.026 : 0.036], [0, -UPPER / 2, 0]);
    this.ball(knee, this.fur, [0.016, 0.052, 0.017], [0, -LOWER / 2, 0]);
    const paw = new THREE.Group();
    paw.name = 'paw';
    paw.position.y = -LOWER;
    this.ball(paw, this.pale, [0.018, 0.012, 0.025], [0, 0, 0.008]);
    knee.add(paw);
    hip.add(knee);
    this.torso.add(hip);
    this.legs.push({ hip, knee, paw, phase, front, reach: 0, lift: 0 });
  }

  private ball(parent: THREE.Object3D, material: THREE.Material, r: number[], at: number[]): void {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), material);
    mesh.scale.set(r[0]!, r[1]!, r[2]!);
    mesh.position.set(at[0]!, at[1]!, at[2]!);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = parent.name;
    parent.add(mesh);
  }
}
