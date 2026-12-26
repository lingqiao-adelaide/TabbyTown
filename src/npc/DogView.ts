import * as THREE from 'three';
import { DOG } from '../config/dogs';
import { Fur } from '../player/Fur';
import { gaitAt, pawAt, strideRate, type Gait } from '../player/gait';
import { Leg, Tail, type PawTarget } from '../player/Skeleton';
import type { DogDef } from '../scene/schema';
import { Chain } from './Chain';
import type { Dog } from './Dog';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
export interface DogModel {
  scene: THREE.Object3D;
}

/** A dog has longer legs than a cat, so it takes longer steps, and fewer. */
const GAITS: [speed: number, gait: Gait][] = [
  [0.9, { sweep: 0.3, duty: 0.62, lift: 0.05, bounce: 0.004, flex: 0.02, phase: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 } }],
  [2.4, { sweep: 0.4, duty: 0.5, lift: 0.075, bounce: 0.012, flex: 0.03, phase: { HL: 0, FL: 0.5, HR: 0.5, FR: 1 } }],
  [6.0, { sweep: 0.5, duty: 0.27, lift: 0.11, bounce: 0.035, flex: 0.24, phase: { HL: 0, FL: 0.5, HR: 0.12, FR: 0.62 } }],
];
/** The body tips around this point. */
const PIVOT = new THREE.Vector3(0, 0.45, 0);
/** How far it sinks when it lies down. */
const LIE = 0.315;
/** Where the collar sits, and the ring under it that the chain hangs from, on the neck bone. */
const COLLAR = { at: [0, 0.047, 0.032] as const, tilt: 0.75, wide: 0.127, deep: 0.137 };
type Corner = 'HL' | 'HR' | 'FL' | 'FR';
interface Limb extends PawTarget { corner: Corner; leg: Leg; front: boolean }

const REST = { lie: 0, doze: 0, low: 0, lunge: 0, pull: 0, up: 0 };
type Posture = typeof REST;

/** The German shepherd: a skinned model with fur, moved in code, and its chain. */
export class DogView {
  readonly root = new THREE.Group();
  readonly chain: Chain;
  private readonly body = new THREE.Group();
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly limbs: Limb[];
  private readonly tail: Tail;
  private readonly fur: Fur | null = null;
  private readonly rootRest: THREE.Vector3;
  private readonly ring = new THREE.Object3D();
  private readonly posture: Posture = { ...REST };
  private readonly spot = new THREE.Vector3();
  private readonly stake: THREE.Vector3;
  private time = Math.random() * 50;
  private stride = 0;
  private speed = 0;
  private bend = 0;
  private lean = 0;
  private heading: number | null = null;
  private barks = 0;
  private sinceBark = Infinity;
  private look = 0;
  private nod = 0;

  constructor(model: DogModel, def: DogDef) {
    this.body.add(model.scene);
    model.scene.traverse((o) => this.bones.set(o.name, o));
    this.rootRest = this.bone('Root').position.clone();
    this.limbs = (['HL', 'HR', 'FL', 'FR'] as const).map((corner) => {
      const front = corner[0] === 'F';
      const leg = new Leg(this.body, front ? 'Front' : 'Hind', corner[1] as 'L' | 'R');
      return { corner, leg, front, y: leg.restY, z: leg.restZ, pitch: 0 };
    });
    this.tail = new Tail(this.body);
    let skin: THREE.SkinnedMesh | null = null;
    model.scene.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      skin = o;
    });
    if (skin) this.fur = new Fur(skin, { shells: 12, length: 0.026, density: 430, bare: [0.56, 0.62] });
    this.wearCollar();
    const [x, y, z] = def.stake;
    this.stake = new THREE.Vector3(x, y + 0.075, z);
    this.chain = new Chain(def.chain + 0.24, y, def.around);
    this.root.add(this.body, this.chain.mesh);
  }

  update(dt: number, dog: Dog, far: number): void {
    const { root } = dog.entity;
    this.time += dt;
    this.fur?.setStep(far < 9 ? 1 : far < 20 ? 2 : 4);
    const heading = 2 * Math.atan2(root.quaternion.y, root.quaternion.w);
    const turned = this.heading === null || dt <= 0 ? 0 : Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)) / dt;
    this.heading = heading;
    this.body.position.copy(root.position);
    this.body.rotation.y = heading;
    if (dog.barks !== this.barks) this.sinceBark = 0;
    this.barks = dog.barks;
    this.sinceBark += dt;

    const { posture: p } = this;
    const snap = dog.mood === 'bite' ? smoothstep(dog.time, 0, 0.1) * (1 - smoothstep(dog.time, 0.3, 0.75)) : 0;
    const want: Posture = {
      lie: dog.lying ? 1 : 0, doze: dog.mood === 'sleep' ? 1 : 0,
      low: dog.mood === 'alert' ? 0.7 : dog.mood === 'chase' ? (dog.taut ? 0 : 0.5) : dog.mood === 'bite' && dog.time > 0.6 ? 0.8 : 0,
      lunge: 0, pull: dog.taut && dog.mood === 'chase' ? 1 : 0, up: 0,
    };
    for (const key of Object.keys(REST) as (keyof Posture)[]) p[key] = damp(p[key], want[key], key === 'lie' ? (dog.lying ? 3.2 : 9) : 8, dt);
    p.lunge = snap;
    this.speed = damp(this.speed, dog.speed, 14, dt);
    this.bend = damp(this.bend, clamp(turned * 0.09, -0.4, 0.4), 9, dt);
    this.lean = damp(this.lean, clamp(turned * 0.045, -0.22, 0.22) * clamp(this.speed / 4, 0, 1), 8, dt);

    this.poseBody(dog, dt);
    this.body.updateMatrixWorld(true);
    this.poseLegs(dt);
    this.poseTail(dog);
    this.body.updateMatrixWorld(true);
    this.ring.getWorldPosition(this.spot);
    this.chain.update(dt, this.stake, this.spot);
  }

  private poseBody(dog: Dog, dt: number): void {
    const { posture: p } = this;
    const gait = gaitAt(this.speed, GAITS);
    const moving = clamp(this.speed / 0.4, 0, 1) * (1 - p.lie);
    this.stride += strideRate(gait, this.speed) * dt;
    const beat = this.stride * Math.PI * 2;
    const flex = Math.sin(beat + 0.6) * gait.flex * moving;
    const bounce = Math.sin(beat * (gait.flex > 0.12 ? 1 : 2)) * gait.bounce * moving;
    // A bark goes through the whole body.
    const bark = this.sinceBark < 0.3 ? Math.sin((this.sinceBark / 0.3) * Math.PI) : 0;

    const root = this.bone('Root');
    root.rotation.set(p.low * 0.05 + p.lunge * 0.2 - p.pull * (0.16 + bark * 0.07) - bark * 0.03, 0, -this.lean);
    root.position.copy(this.rootRest).sub(PIVOT).applyEuler(root.rotation).add(PIVOT);
    root.position.y += bounce - p.lie * LIE - p.low * 0.03 - moving * clamp(this.speed / 6, 0, 1) * 0.045 - p.lunge * 0.05;
    root.position.z += p.lunge * 0.07 - p.low * 0.02;

    const breath = Math.sin(this.time * (p.doze > 0.5 ? 1.6 : 3.4)) * 0.012 * (1 - moving);
    this.bone('Hips').rotation.set(-flex * 0.5, 0, 0);
    this.bone('Spine').rotation.set(flex, this.bend * 0.4, 0);
    this.bone('Chest').rotation.set(-flex * 0.5 + breath, this.bend * 0.4, 0);

    // The head follows the cat; at rest it looks about now and then.
    const { x, y, z } = dog.eyes;
    this.spot.set(x, y, z);
    this.body.worldToLocal(this.spot);
    const flat = Math.hypot(this.spot.x, this.spot.z - 0.45);
    const seen = dog.watching && flat > 0.05;
    const idle = p.lie * (1 - p.doze) * Math.sin(this.time * 0.45) * Math.max(0, Math.sin(this.time * 0.17)) * 0.9;
    this.look = damp(this.look, seen ? clamp(Math.atan2(this.spot.x, Math.max(0.05, this.spot.z - 0.45)), -1.1, 1.1) : idle + this.bend * 0.7, 7, dt);
    this.nod = damp(this.nod, seen ? clamp(Math.atan2(0.62 - this.spot.y, Math.max(0.25, flat)), -0.6, 0.75) : 0, 7, dt);
    const down = p.low * 0.3 + p.lunge * 0.55 + clamp(this.speed / 6, 0, 1) * 0.18 - p.pull * 0.12;
    const neck = [this.bone('Shoulders'), this.bone('Neck1'), this.bone('Neck2')] as const;
    neck[0].rotation.set(p.doze * 0.28 + down * 0.15, this.look * 0.12, 0);
    neck[1].rotation.set(down * 0.8 + p.doze * 0.75 - p.lie * (1 - p.doze) * 0.1 - bark * 0.12, this.look * 0.3, 0);
    neck[2].rotation.set(down * 0.4 + p.doze * 0.35 + this.nod * 0.15 - bark * 0.1, this.look * 0.25, 0);
    this.bone('Head').rotation.set(-down * 0.85 - p.doze * 0.95 + this.nod * 0.75 - bark * 0.22 + flex * 0.4 - p.lunge * 0.25, this.look * 0.4, Math.sin(this.time * 0.7) * 0.04 * (1 - moving));
    // Bared teeth while it is angry, wide open to bark and to bite, panting on the run.
    const open = dog.mood === 'bite' ? 1 - smoothstep(dog.time, DOG.bite.snap, DOG.bite.shut) : 0;
    this.bone('Jaw').rotation.x = Math.max(bark * 0.5, open * 0.55, p.low * 0.06, moving * (0.12 + Math.sin(this.time * 16) * 0.05));
    const back = Math.max(p.low * 0.8, p.lunge, moving * 0.5, p.doze * 0.3);
    for (const [name, side] of [['Ear_L', 1], ['Ear_R', -1]] as const) {
      const twitch = Math.max(0, Math.sin(this.time * 1.1 + side * 2) - 0.985) * 20;
      this.bone(name).rotation.set(-back * 0.7, side * twitch * 0.5, -side * back * 0.25);
    }
  }

  private poseLegs(dt: number): void {
    void dt;
    const { posture: p } = this;
    const gait = gaitAt(this.speed, GAITS);
    const moving = clamp(this.speed / 0.4, 0, 1);
    for (const limb of this.limbs) {
      const { leg, front } = limb;
      const step = pawAt(gait, this.stride + gait.phase[limb.corner]);
      let y = leg.restY + step.y * moving;
      let z = leg.restZ + step.z * moving;
      let pitch = step.pitch * moving;
      if (front) {
        // Pulling at the chain, it paws the air in front.
        const paw = Math.max(0, Math.sin(this.time * 7 + (limb.corner === 'FL' ? 0 : Math.PI)));
        y += p.pull * (0.05 + paw * 0.07);
        z += p.pull * (0.05 + paw * 0.05) + p.lunge * 0.08;
        pitch += p.pull * 0.35;
      } else z += p.pull * 0.05 - p.lunge * 0.05;
      // Lying down: forelegs stretched out along the ground, hind legs folded under the hips.
      z = lerp(z, front ? leg.restZ + 0.19 : leg.restZ + 0.12, p.lie);
      y = lerp(y, front ? 0.035 : 0.045, p.lie);
      pitch = lerp(pitch, front ? -1.25 : -1.3, p.lie);
      Object.assign(limb, { y, z, pitch });
      leg.solve(limb);
    }
  }

  private poseTail(dog: Dog): void {
    const { posture: p } = this;
    const run = clamp(this.speed / 5, 0, 1);
    const angry = dog.mood === 'chase' || dog.mood === 'alert' || dog.mood === 'bite' ? 1 : 0;
    const sway = Math.sin(this.time * (angry ? 6 : 1.4));
    this.tail.pose((i) => {
      const along = i / 3;
      let lift = lerp(-1.05 + along * 0.55, 0.05 + along * 0.25, Math.max(run, angry * 0.75));
      let swing = sway * (0.06 + along * 0.16) - this.bend * 0.5 * along;
      // On the ground, round the hip.
      lift = lerp(lift, i === 0 ? -0.42 : i === 1 ? -0.12 : 0, p.lie);
      swing = lerp(swing, 0.25 + along * 1.1, p.lie);
      return { lift, swing };
    });
  }

  private wearCollar(): void {
    const neck = this.bone('Neck1');
    const [x, y, z] = COLLAR.at;
    const leather = new THREE.MeshStandardMaterial({ color: '#4a2a1c', roughness: 0.6 });
    const iron = new THREE.MeshStandardMaterial({ color: '#9a9c9f', roughness: 0.35, metalness: 0.9 });
    const strap = new THREE.Group();
    strap.position.set(x, y, z);
    strap.rotation.x = COLLAR.tilt;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.034, 40, 1, true).scale(COLLAR.wide, 1, COLLAR.deep), leather);
    leather.side = THREE.DoubleSide;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.004, 6, 14), iron);
    loop.position.set(0, -0.012, COLLAR.deep + 0.008);
    this.ring.position.copy(loop.position).add(new THREE.Vector3(0, -0.014, 0.004));
    for (const m of [band, loop]) m.castShadow = m.receiveShadow = true;
    strap.add(band, loop, this.ring);
    neck.add(strap);
  }

  private bone(name: string): THREE.Object3D {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`The dog model has no bone "${name}"`);
    return bone;
  }
}
