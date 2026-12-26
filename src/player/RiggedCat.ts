import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import type { Coat } from '../config/coats';
import type { CatAction, CatPose, CatSlot, CatView } from './CatView';
import { CoatPaint } from './CoatPaint';
import { Eyelids } from './Eyelids';
import { Fur } from './Fur';
import { gaitAt, pawAt, strideRate } from './gait';
import { Holder } from './Holder';
import { Surface } from './Surface';
import { Leg, Tail, type PawTarget } from './Skeleton';

const { damp, clamp, lerp } = THREE.MathUtils;
/** Point the body tips around in the air, roughly its centre of mass. */
const PIVOT = new THREE.Vector3(0, 0.17, 0);
const SIT_AFTER = 7;
const DROWSY_AFTER = 2;

/** How each action changes the body. Everything not listed is 0. */
const REST = {
  /** Metres the body sinks, and radians its front tips down. */
  drop: 0, tip: 0,
  /** Head and neck reaching down, in radians. */
  neck: 0, head: 0,
  sit: 0, curl: 0, rear: 0, tailUp: 0, groom: 0, eyes: 0,
  /** Head turned toward the person stroking it, in radians. */
  aside: 0,
};
type Posture = typeof REST;
const POSTURES: Record<CatAction, Partial<Posture>> = {
  eat: { drop: 0.03, tip: 0.24, neck: 0.62, head: 0.42 },
  drink: { drop: 0.03, tip: 0.24, neck: 0.62, head: 0.42 },
  toilet: { sit: 0.75, tailUp: 1 },
  sleep: { drop: 0.15, neck: 0.3, head: 0.1, curl: 1, eyes: 1 },
  scratch: { rear: 1 },
  pet: { neck: -0.18, head: -0.12, tailUp: 0.8, eyes: 0.72, aside: 0.5 },
  groom: { sit: 1, groom: 1, eyes: 0.75 },
};

type Corner = 'HL' | 'HR' | 'FL' | 'FR';
interface Limb extends PawTarget {
  corner: Corner;
  leg: Leg;
  front: boolean;
  /** Smoothed height of the ground under this paw. */
  ground: number;
}

export interface CatModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

/** The realistic cat: a skinned model with layered fur, animated in code. */
export class RiggedCat implements CatView {
  readonly root = new THREE.Group();
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly limbs: Limb[];
  private readonly tail: Tail;
  private readonly fur: Fur | null;
  private readonly surface: Surface | null;
  private readonly paint: CoatPaint | null;
  private readonly materials: { material: THREE.Material; transparent: boolean }[] = [];
  private readonly sitPose = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly sitRoot = new THREE.Vector3();
  private readonly tailNow: { lift: number; swing: number }[];
  private readonly rootRest: THREE.Vector3;
  private readonly holder = new Holder();
  private readonly eyelids: Eyelids;
  private readonly posture: Posture = { ...REST };

  private time = 0;
  private stride = 0;
  private still = 0;
  private air = 0;
  private sneak = 0;
  private sit = 0;
  private squash = 0;
  private pitch = 0;
  private lean = 0;
  private bend = 0;
  private shift = 0;
  private speed = 0;
  private glance = 0;
  private lastState: CatPose['state'] = 'idle';

  constructor(model: CatModel, fur = true) {
    this.root.add(model.scene);
    model.scene.traverse((o) => this.bones.set(o.name, o));
    this.rootRest = this.bone('Root').position.clone();
    this.limbs = (['HL', 'HR', 'FL', 'FR'] as const).map((corner) => {
      const front = corner[0] === 'F';
      const leg = new Leg(this.root, front ? 'Front' : 'Hind', corner[1] as 'L' | 'R');
      return { corner, leg, front, ground: 0, y: leg.restY, z: leg.restZ, pitch: 0 };
    });
    this.tail = new Tail(this.root);
    this.tailNow = Array.from({ length: this.tail.count }, () => ({ lift: -0.5, swing: 0 }));
    this.readSitPose(model.animations);
    this.eyelids = new Eyelids(this.bone('Head'));

    let skin: THREE.SkinnedMesh | null = null;
    model.scene.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const material = o.material as THREE.MeshStandardMaterial;
      o.frustumCulled = false; // bones move it outside its original bounds
      o.castShadow = material.name !== 'Whisker';
      o.receiveShadow = true;
      this.materials.push({ material, transparent: material.transparent });
      if (material.name === 'Fur') skin = o;
    });
    this.surface = skin ? new Surface(skin) : null;
    this.paint = skin ? new CoatPaint(skin, this.materials.map((m) => m.material as THREE.MeshStandardMaterial)) : null;
    this.fur = fur && skin ? new Fur(skin, TUNING.fur) : null;
  }

  update(pose: CatPose, dt: number): void {
    this.time += dt;
    this.updateMood(pose, dt);
    this.placeRoot(pose, dt);
    this.poseBody(pose, dt);
    this.root.updateMatrixWorld(true);
    this.poseLegs(pose, dt);
    this.blendSit();
    this.root.updateMatrixWorld(true);
    if (this.posture.groom > 0.05) this.lickPaw();
    this.poseTail(pose, dt);
    const blink = Math.sin(this.time * 1.7) + Math.sin(this.time * 0.61) > 1.93 ? 1 : 0;
    this.eyelids.close(Math.max(blink, this.posture.eyes), dt);
  }

  scan(): void {
    this.surface?.scan();
  }

  topAt(x: number, z: number): number {
    return this.surface?.topAt(x, z) ?? -Infinity;
  }

  gapAt(x: number, y: number, z: number): number {
    return this.surface?.gapAt(x, y, z) ?? Infinity;
  }

  hold(slot: CatSlot, thing: THREE.Object3D | null): void {
    if (slot === 'mouth') this.holder.set(slot, thing, this.bone('Head'), [0, -0.022, 0.099]);
    else this.holder.set(slot, thing, this.bone('Neck1'), [0, 0.0, 0.002]);
    if (slot === 'neck' && thing) {
      thing.rotation.x = 0.75;
      thing.scale.setScalar(1.34); // over the fur
    }
  }

  setOpacity(opacity: number): void {
    this.root.visible = opacity > 0.03;
    this.fur?.setOpacity(opacity);
    this.eyelids.setVisible(opacity >= 1);
    this.holder.setVisible(opacity > 0.5);
    for (const { material, transparent } of this.materials) {
      const see = transparent || opacity < 1;
      if (material.transparent !== see) {
        material.transparent = see;
        material.needsUpdate = true;
      }
      material.opacity = opacity;
    }
  }

  wear(coat: Coat): void {
    this.paint?.wear(coat);
    this.eyelids.setColour(coat.lids);
  }

  setDistance(metres: number): void {
    this.fur?.setStep(metres < 9 ? 1 : metres < 22 ? 2 : 5);
  }

  dispose(): void {
    this.fur?.dispose();
    this.root.removeFromParent();
    this.root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    this.materials.forEach(({ material }) => material.dispose());
  }

  /** Eases between standing, sneaking, flying and sitting. */
  private updateMood(pose: CatPose, dt: number): void {
    const flying = pose.state === 'jump' || pose.state === 'fall';
    if (pose.state === 'land' && this.lastState !== 'land') this.squash = clamp(pose.landingSpeed / 9, 0.25, 0.8);
    this.lastState = pose.state;
    this.squash = damp(this.squash, 0, 9, dt);
    this.air = damp(this.air, flying ? 1 : 0, flying ? 16 : 26, dt);
    this.sneak = damp(this.sneak, pose.sneaking ? 1 : 0, 16, dt);
    this.speed = damp(this.speed, flying ? 0 : pose.speed, 16, dt);
    this.still = pose.state === 'idle' && !pose.action ? this.still + dt : 0;
    // A sleepy cat with nothing to do lets its eyes fall shut, and dozes off sitting.
    const dozing = clamp((this.still - DROWSY_AFTER) / 8, 0, 1) * pose.sleepy;
    const want = { ...REST, ...(pose.action ? POSTURES[pose.action] : { eyes: dozing * 0.9, neck: dozing * 0.12, head: dozing * 0.12 }) };
    for (const key of Object.keys(REST) as (keyof Posture)[]) {
      this.posture[key] = damp(this.posture[key], want[key], pose.action === 'sleep' ? 3 : 8, dt);
    }
    // Sit only with room behind for the lowered rump.
    const sitting = this.still > SIT_AFTER && pose.tailRoom > 0.3;
    const sit = pose.action ? want.sit : sitting ? 1 : 0;
    this.sit = damp(this.sit, sit, sit ? 4 : 14, dt);
    if (this.sit < 0.002) this.sit = 0;
  }

  private placeRoot(pose: CatPose, dt: number): void {
    const urgent = Math.abs(pose.bodyShift) > Math.abs(this.shift);
    this.shift = damp(this.shift, pose.bodyShift, urgent ? 60 : 14, dt);
    this.root.position.copy(pose.position);
    this.root.position.x += Math.sin(pose.heading) * this.shift;
    this.root.position.z += Math.cos(pose.heading) * this.shift;
    this.root.rotation.y = pose.heading;
  }

  private poseBody(pose: CatPose, dt: number): void {
    const gait = gaitAt(this.speed);
    const moving = clamp(this.speed / 0.3, 0, 1);
    this.stride += strideRate(gait, this.speed) * dt;
    const beat = this.stride * Math.PI * 2;
    const flex = Math.sin(beat + 0.6) * gait.flex * moving;
    const bounce = Math.sin(beat * (gait.flex > 0.15 ? 1 : 2)) * gait.bounce * moving;

    this.pitch = damp(this.pitch, clamp(-pose.verticalSpeed * 0.085, -0.6, 0.45) * this.air, 14, dt);
    this.lean = damp(this.lean, clamp(pose.turnSpeed * 0.02, -0.16, 0.16) * clamp(this.speed / 4, 0, 1), 8, dt);
    this.bend = damp(this.bend, clamp(pose.turnSpeed * 0.05, -0.35, 0.35), 9, dt);

    // Tip the whole body around its middle rather than around the paws.
    const root = this.bone('Root');
    const { posture: p } = this;
    root.rotation.set(this.pitch + p.tip - p.rear * 0.95, 0, -this.lean);
    const drop = p.drop - p.rear * 0.06 + this.sneak * 0.078 + this.squash * 0.075 * (1 - this.sneak);
    root.position.copy(PIVOT).applyEuler(root.rotation).multiplyScalar(-1).add(PIVOT).add(this.rootRest);
    root.position.y += bounce - drop;
    root.position.z += p.rear * 0.05;

    const breath = Math.sin(this.time * (p.curl > 0.5 ? 1.5 : 2.4)) * (0.006 + p.curl * 0.014) * (1 - moving);
    this.bone('Hips').rotation.set(-flex * 0.5, -p.curl * 0.45, 0);
    this.bone('Spine').rotation.set(flex, this.bend * 0.45 + p.curl * 0.5, 0);
    this.bone('Chest').rotation.set(-flex * 0.5 + breath + this.sneak * 0.1, this.bend * 0.45 + p.curl * 0.5, 0);

    // The head stays level and looks where the cat is going, or around when idle.
    if (this.still > 1 && Math.sin(this.time * 0.9) > 0.995) this.glance = Math.sin(this.time * 7.3) * 0.7;
    if (this.still === 0) this.glance = 0;
    const look = this.bend * 0.6 + this.glance + p.curl * 1.1 + p.aside * pose.company;
    const neck = this.bone('Neck1');
    const head = this.bone('Head');
    neck.rotation.y = damp(neck.rotation.y, look * 0.5, 5, dt);
    head.rotation.y = damp(head.rotation.y, look * 0.5, 5, dt);
    const busy = pose.action && pose.actionTime > 0.4 ? pose.action : null;
    const chew = busy === 'eat' ? Math.sin(this.time * 11) : busy === 'drink' ? Math.sin(this.time * 19) : 0;
    const lick = p.groom * (0.45 + Math.sin(this.time * 7) * 0.14);
    const call = pose.sinceMeow < 0.65 ? Math.sin((pose.sinceMeow / 0.65) * Math.PI) : 0;
    neck.rotation.x = p.neck + p.rear * 0.35 + lick * 0.4 - call * 0.15 + this.sneak * 0.35 - this.pitch * 0.35 + Math.sin(beat * 2) * 0.02 * moving;
    head.rotation.x = p.head + p.rear * 0.3 + lick + chew * 0.05 - call * 0.15 - this.sneak * 0.4 - this.pitch * 0.35 - Math.sin(beat * 2) * 0.02 * moving;
    this.bone('Jaw').rotation.x = Math.max(call * 0.45, Math.abs(chew) * 0.16, lick * 0.3);

    const run = clamp((this.speed - 2.5) / 2, 0, 1);
    const flat = Math.max(this.sneak, run * 0.5, this.air * 0.5);
    for (const [name, side] of [['Ear_L', 1], ['Ear_R', -1]] as const) {
      const twitch = Math.max(0, Math.sin(this.time * 1.3 + side * 2) - 0.985) * 25;
      this.bone(name).rotation.set(-flat * 0.95, side * twitch * 0.4, -side * flat * 0.35);
    }
  }

  private poseLegs(pose: CatPose, dt: number): void {
    const gait = gaitAt(this.speed);
    const moving = clamp(this.speed / 0.3, 0, 1);
    const rising = clamp(pose.verticalSpeed / 3, -1, 1);
    const sin = Math.sin(pose.heading);
    const cos = Math.cos(pose.heading);
    for (const limb of this.limbs) {
      const { leg, front } = limb;
      const step = pawAt(gait, this.stride + gait.phase[limb.corner]);
      let y = leg.restY + step.y * moving;
      let z = leg.restZ + step.z * moving + (front ? 0.02 : 0.015) * this.sneak;
      let pitch = step.pitch * moving;

      // In the air: stretch out going up, gather and reach for the ground coming down.
      const flyY = front ? lerp(0.05, 0.1, (rising + 1) / 2) : lerp(0.075, 0.015, (rising + 1) / 2);
      const flyZ = leg.restZ + (front ? lerp(0.05, 0.06, (rising + 1) / 2) : lerp(0.05, -0.08, (rising + 1) / 2));
      y = lerp(y, flyY - this.pitch * (front ? 0.1 : -0.12), this.air);
      z = lerp(z, flyZ, this.air);
      pitch = lerp(pitch, 0.7, this.air);

      const { rear } = this.posture;
      if (rear > 0.01) {
        // Up on the hind legs, front paws raking down the post in turn.
        const rake = Math.sin(this.time * 9 + (limb.corner === 'FL' ? 0 : Math.PI));
        y = lerp(y, front ? 0.4 + rake * 0.045 : y, rear);
        z = lerp(z, front ? 0.19 : leg.restZ + 0.1, rear);
        pitch = lerp(pitch, front ? -0.9 : 0, rear);
      }
      // Asleep, all four legs lie forward along the ground, heels down.
      z = lerp(z, front ? 0.2 : 0.0, this.posture.curl);
      if (!front) pitch = lerp(pitch, -1.25, this.posture.curl);
      const swat = clamp(pose.sinceSwat / 0.3, 0, 1);
      if (limb.corner === 'FR' && swat < 1) {
        y += Math.sin(swat * Math.PI) * 0.12;
        z += Math.sin(swat * Math.PI) * 0.13;
        pitch -= Math.sin(swat * Math.PI) * 0.5;
      }

      // Stand on whatever is really under this paw: a kerb, a step, a stone.
      const x = this.root.position.x + cos * leg.x + sin * z;
      const at = this.root.position.z - sin * leg.x + cos * z;
      const lifted = rear > 0.3 && front;
      const ground = lifted || pose.state === 'jump' || pose.state === 'fall' ? 0 : pose.groundOffset(x, at);
      limb.ground = damp(limb.ground, ground, ground > limb.ground ? 60 : 25, dt);
      limb.y = y + limb.ground;
      limb.z = z;
      limb.pitch = pitch;
      leg.solve(limb);
    }
  }

  private poseTail(pose: CatPose, dt: number): void {
    const moving = clamp(this.speed / 0.6, 0, 1);
    const run = clamp((this.speed - 2.5) / 2, 0, 1);
    const cramped = clamp((0.5 - pose.tailRoom) / 0.08, 0, 1);
    const sway = Math.sin(this.time * (1.1 + moving * 2.2));
    const wanted = this.tailNow.map((_, i) => {
      const along = i / (this.tail.count - 1);
      const idle = -1.0 + along * 1.5;
      const walk = -0.25 + along * 1.0;
      let lift = lerp(idle, walk, moving);
      lift = lerp(lift, -0.05 + along * 0.15, Math.max(run, this.air));
      lift = lerp(lift, -0.45 + along * 0.6, this.sneak);
      let swing = sway * (0.1 + along * 0.35) * (1 - run * 0.6) - this.bend * 0.6 * along;
      const { curl, tailUp } = this.posture;
      if (cramped > 0 && this.sit < 0.5 && curl < 0.5) {
        // Something is close behind: stand the tail up, or tuck it sideways when low.
        lift = lerp(lift, this.sneak > 0.5 ? 0 : 1.45, cramped);
        swing = lerp(swing, this.sneak > 0.5 ? 1.3 : 0, cramped);
      }
      // Sitting: the tail lies on the floor and curls around the body.
      lift = lerp(lift, i === 0 ? -0.25 : 0, this.sit);
      swing = lerp(swing, 0.35 + along * 2.1 + sway * along * 0.2, this.sit);
      lift = lerp(lift, i < 2 ? -0.75 : 0, curl);
      swing = lerp(swing, -0.3 - along * 2.3, curl);
      lift = lerp(lift, 0.9 - along * 0.5, tailUp);
      swing = lerp(swing, 0, tailUp);
      return { lift, swing };
    });
    const dodging = this.tail.steer(wanted, pose.blocked);
    const rate = cramped || dodging ? 60 : 9;
    this.tailNow.forEach((now, i) => {
      now.lift = damp(now.lift, wanted[i]!.lift, rate, dt);
      now.swing = damp(now.swing, wanted[i]!.swing, rate, dt);
    });
    this.tail.pose((i) => this.tailNow[i]!);
  }

  /** The model's own sitting pose, taken from its first frame. */
  private readSitPose(clips: THREE.AnimationClip[]): void {
    const clip = clips.find((c) => c.name === 'Sit');
    for (const track of clip?.tracks ?? []) {
      const [name, property] = track.name.split('.');
      const bone = this.bones.get(name!);
      if (!bone || name!.startsWith('Tail')) continue;
      if (property === 'quaternion') this.sitPose.set(bone, new THREE.Quaternion().fromArray(track.values, 0));
      if (property === 'position' && name === 'Root') this.sitRoot.fromArray(track.values, 0);
    }
  }

  /** Sitting with one front paw raised to the mouth. */
  private lickPaw(): void {
    const limb = this.limbs.find((l) => l.corner === 'FR')!;
    const t = this.posture.groom;
    limb.leg.solve({
      y: lerp(limb.leg.restY, 0.2 + Math.sin(this.time * 7) * 0.012, t),
      z: lerp(limb.leg.restZ, 0.19, t),
      pitch: -0.8 * t,
    });
  }

  private blendSit(): void {
    if (!this.sit || !this.sitPose.size) return;
    const t = this.sit * this.sit * (3 - 2 * this.sit);
    const head = this.bone('Head');
    const [turn, tilt] = [head.rotation.y, head.rotation.x];
    this.sitPose.forEach((pose, bone) => bone.quaternion.slerp(pose, t));
    this.bone('Root').position.lerp(this.sitRoot, t);
    head.rotation.y += turn * t; // still able to look around
    head.rotation.x += tilt * t;
  }

  private bone(name: string): THREE.Object3D {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`The cat model has no bone "${name}"`);
    return bone;
  }
}
