import * as THREE from 'three';
import type { Person, Stance } from './Person';

const { clamp, damp, lerp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);

export interface PersonModel {
  scene: THREE.Object3D;
  moves: THREE.AnimationClip[];
}

/** What a hand needs to know about the cat to rest on it. */
export interface Touchable {
  /** Height of the cat's upper surface at a world position, or -Infinity beside it. */
  topAt(x: number, z: number): number;
  /** Distance from a point down to the fur: negative inside, Infinity beside the cat. */
  gapAt(x: number, y: number, z: number): number;
}

interface Feeler { mesh: THREE.SkinnedMesh; vertices: number[] }
/** Finger joints from the thumb (0) to the little finger (4), knuckle first. */
const JOINTS = [0, 1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => `Finger${finger}${joint}`));

interface Hand {
  side: 'L' | 'R';
  /** Where the palm goes, and how far it floats above the fur on the way back. */
  palm: THREE.Vector3;
  lifted: number;
}

/** Movements for each stance: the first one mostly, the others now and then. */
const LOOPS: Record<Stance, string[]> = {
  stand: ['stand', 'standLook', 'wait', 'chat'], sit: ['sit', 'sitLook', 'sitThink'], table: ['table', 'tableLook'],
  walk: ['walk'], crouch: ['crouch'],
};
/** Ground covered by the walk movement in one second. */
const WALK_PACE = { f: 1.3, m: 1.4 };
const FADE = 0.45;
/** From the wrist to the middle of the palm. */
const PALM = 0.065;
const HIDE_BEYOND = 48;

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const d = new THREE.Vector3();
const spare = new THREE.Vector3();
const q = new THREE.Quaternion();
const parentTurn = new THREE.Quaternion();
const nothing = new THREE.Quaternion();

/** Shows a person: recorded movements, plus looking, blinking and stroking done in code. */
export class PersonView {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly bones = new Map<string, THREE.Object3D>();
  /** Bones changed on top of the recorded movement, with what the recording wanted. */
  private readonly touched: { bone: THREE.Object3D; pose: THREE.Quaternion }[];
  private readonly face: { bone: THREE.Object3D; rest: THREE.Vector3 }[];
  private readonly jawRest: THREE.Quaternion;
  /** Direction the face points in, in the head's own space. */
  private readonly facing = new THREE.Vector3();
  private playing: string | null = null;
  private stance: Stance | null = null;
  private left = 0;
  private time = Math.random() * 100;
  private look = 0;
  private hand = 0;
  private lean = 0;
  /** Correction to the height of the hand, so that it rests on the fur. */
  private readonly raise = { L: 0, R: 0 };
  /** Points on each palm and finger joint, to feel the cat with. */
  private readonly feelers = new Map<string, Feeler[]>();
  /** How far each finger joint is bent beyond the recorded movement. */
  private readonly curl = new Map<string, number>();
  private side: 'L' | 'R' = 'R';
  private readonly gaze = new THREE.Vector3(0, 0, 1);

  constructor(private readonly person: Person, model: PersonModel) {
    const { scene, moves } = model;
    person.entity.root.add(scene);
    scene.traverse((o) => {
      this.bones.set(o.name.replace('Bip01_', ''), o);
      if (!(o instanceof THREE.SkinnedMesh)) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false; // hidden as a whole instead, see update()
      o.userData.shared = true;
      const material = o.material as THREE.MeshStandardMaterial;
      if (material.transparent) {
        // Hair and lashes: cut out rather than blended, so they never flicker.
        Object.assign(material, { transparent: false, alphaTest: 0.38, side: THREE.DoubleSide, depthWrite: true });
      }
      material.envMapIntensity = 0.9;
    });
    scene.traverse((o) => o instanceof THREE.SkinnedMesh && this.findHands(o));
    // Everyone has their own leg length, so the recorded hip height is scaled to fit.
    const hips = this.bone('Bip01');
    const recorded = moves.find((m) => m.name === 'stand')!.tracks.find((t) => t.name === 'Bip01.position')!;
    const scale = hips.position.y / recorded.values[1]!;
    this.mixer = new THREE.AnimationMixer(scene);
    for (const move of moves) {
      const clip = move.clone();
      for (const track of clip.tracks) if (track.name === 'Bip01.position') track.values = track.values.map((v) => v * scale);
      this.actions.set(clip.name, this.mixer.clipAction(clip));
    }
    for (const name of ['crouchIn', 'crouchOut']) {
      const action = this.actions.get(name);
      if (action) Object.assign(action.setLoop(THREE.LoopOnce, 1), { clampWhenFinished: true });
    }
    this.touched = ['Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap((s) => [`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, ...JOINTS.map((j) => `${s}_${j}`)])]
      .map((name) => ({ bone: this.bone(name), pose: this.bone(name).quaternion.clone() }));
    this.face = ['REyeBlinkTop', 'LEyeBlinkTop', 'RMouthCorner', 'LMouthCorner'].map((name) => ({ bone: this.bone(name), rest: this.bone(name).position.clone() }));
    this.jawRest = this.bone('MJaw').quaternion.clone();
    scene.updateMatrixWorld(true);
    // Models stand facing +Z before any movement plays.
    const head = this.bone('Head').getWorldQuaternion(new THREE.Quaternion());
    const root = scene.getWorldQuaternion(new THREE.Quaternion());
    this.facing.set(0, 0, 1).applyQuaternion(root).applyQuaternion(head.invert());
  }

  update(dt: number, camera: THREE.Camera, catAt: THREE.Vector3, catHeading: number, touch: Touchable): void {
    const { root } = this.person.entity;
    const away = camera.position.distanceTo(root.position);
    camera.getWorldDirection(a);
    const behind = away > 7 && a.dot(b.copy(root.position).sub(camera.position)) < 0;
    root.visible = away < HIDE_BEYOND && !behind && !this.person.inside;
    if (!root.visible) return;

    this.time += dt;
    for (const { bone, pose } of this.touched) bone.quaternion.copy(pose); // undo last frame's additions
    this.choose(dt);
    this.mixer.update(dt);
    for (const { bone, pose } of this.touched) pose.copy(bone.quaternion);
    root.updateMatrixWorld(true);
    if (away > 22) return; // details nobody can see

    // The arms hang from the neck in these skeletons, so the head has to turn before a hand is placed.
    const hands = this.stroke(dt, catAt, catHeading);
    if (hands[0]) this.bendTo(hands[0], dt);
    this.watch(dt, catAt);
    hands.forEach((hand) => this.lay(hand, touch));
    if (hands.length === 1 && !this.person.seated && this.person.who.body === 'm') this.restOnKnee();
    this.expression();
  }

  private bone(name: string): THREE.Object3D {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`${this.person.who.look} has no bone ${name}`);
    return bone;
  }

  private findHands(mesh: THREE.SkinnedMesh): void {
    const index = mesh.geometry.getAttribute('skinIndex');
    const weight = mesh.geometry.getAttribute('skinWeight');
    const found = new Map<string, number[]>();
    for (let i = 0; i < index.count; i++) {
      let main = 0;
      for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, main)) main = k;
      const name = mesh.skeleton.bones[index.getComponent(i, main)]!.name.replace('Bip01_', '');
      if (/^[LR]_(Hand|Finger)/.test(name)) found.set(name, [...(found.get(name) ?? []), i]);
    }
    for (const [name, vertices] of found) {
      const step = Math.max(1, Math.ceil(vertices.length / (name.endsWith('Hand') ? 90 : 24)));
      this.feelers.set(name, [...(this.feelers.get(name) ?? []), { mesh, vertices: vertices.filter((_, i) => i % step === 0) }]);
    }
  }

  /** Picks the movement that fits what the person is doing. */
  private choose(dt: number): void {
    const { stance } = this.person;
    if (stance !== this.stance) {
      const before = this.stance;
      this.stance = stance;
      if (stance === 'crouch') this.play('crouchIn', 1.7);
      else if (before === 'crouch' && stance === 'stand') this.play('crouchOut', 1.7);
      else this.play(LOOPS[stance][0]!);
    }
    this.left -= dt;
    if (this.left <= 0) {
      const loops = LOOPS[stance];
      const other = loops.length > 1 && this.playing === loops[0] && !this.person.looking;
      this.play(other ? loops[1 + Math.floor(Math.random() * (loops.length - 1))]! : loops[0]!);
    }
    if (stance === 'walk') this.actions.get('walk')!.timeScale = this.person.speed / WALK_PACE[this.person.who.body];
  }

  private play(name: string, speed = 1): void {
    const action = this.actions.get(name);
    if (!action) return;
    const { duration } = action.getClip();
    // Long recordings change often enough by being cut short.
    this.left = Math.max(0.3, Math.min(duration / speed, 14) - FADE);
    if (this.playing === name) return;
    const before = this.playing ? this.actions.get(this.playing) : undefined;
    action.reset().play();
    action.timeScale = speed;
    if (before) {
      before.fadeOut(FADE);
      action.fadeIn(FADE);
    } else action.time = Math.random() * duration;
    this.playing = name;
  }

  /** Turns a bone by a rotation given in world space. */
  private twist(bone: THREE.Object3D, turn: THREE.Quaternion): void {
    bone.parent!.getWorldQuaternion(parentTurn);
    bone.quaternion.premultiply(spareTurn.copy(parentTurn).invert().multiply(turn).multiply(parentTurn));
    bone.updateMatrixWorld(true);
  }

  /** Swings `bone` so that something at `from` moves toward `to`. */
  private aim(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
    bone.getWorldPosition(spare);
    this.twist(bone, q.setFromUnitVectors(c.copy(from).sub(spare).normalize(), d.copy(to).sub(spare).normalize()));
  }

  /** Leans over and runs a hand along the cat's back. */
  private stroke(dt: number, cat: THREE.Vector3, heading: number): Hand[] {
    const { person } = this;
    const ready = person.stroking && (person.seated || (this.stance === 'crouch' && this.playing === 'crouch') || this.hand > 0.2);
    if (person.stroking && this.hand < 0.02) {
      a.copy(cat).sub(person.entity.root.position).applyAxisAngle(UP, -this.turnOf(person.entity.root));
      // Facing +Z, the left hand is at +X. Crouching men have the left foot in front, so they use the right.
      this.side = a.x > 0 && (person.seated || person.who.body === 'f') ? 'L' : 'R';
    }
    this.hand = damp(this.hand, ready ? 1 : 0, ready ? 2.6 : 4, dt);
    if (this.hand < 0.01) {
      this.lean = this.raise.L = this.raise.R = 0;
      return [];
    }
    // From the shoulders to the hips and back a little lighter.
    const inLap = cat.y - person.entity.root.position.y > 0.4;
    const other = this.side === 'L' ? 'R' : 'L';
    const beat = this.time * 1.9;
    const lifted = Math.max(0, -Math.sin(beat)) * (inLap ? 0.004 : 0.008);
    // In a lap each hand keeps to its own end of the cat, and the second one just rests there.
    const root = this.turnOf(person.entity.root);
    const toSide = Math.sin(heading - root) > 0 ? 1 : -1; // whether the cat's front is to their left
    const mine = inLap ? 0.075 * toSide * (this.side === 'L' ? 1 : -1) : 0;
    // A cat looking up at someone in a chair has its head in reach, not its back.
    const { position } = person.entity.root;
    const meets = person.seated && !inLap && Math.cos(Math.atan2(position.x - cat.x, position.z - cat.z) - heading) > 0.5;
    const middle = inLap ? 0 : meets ? 0.15 : -0.005;
    const along = mine + middle + lerp(1, -1, 0.5 - Math.cos(beat) * 0.5) * (inLap ? 0.04 : meets ? 0.035 : 0.07);
    const at = (side: 'L' | 'R', ahead: number, up: number): Hand =>
      ({ side, lifted: up, palm: new THREE.Vector3(cat.x + Math.sin(heading) * ahead, cat.y + (inLap ? 0.15 : 0.26), cat.z + Math.cos(heading) * ahead) });
    const main = at(this.side, along, lifted);
    return inLap ? [main, at(other, -mine * 1.4, 0)] : [main];
  }

  /** Bends forward only as far as the arm needs. */
  private bendTo({ side, palm }: Hand, dt: number): void {
    const spine = this.bone('Spine1');
    const pivot = spine.getWorldPosition(new THREE.Vector3());
    const [shoulder, elbow, wrist] = ['UpperArm', 'Forearm', 'Hand'].map((n) => this.bone(`${side}_${n}`).getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const arm = shoulder.distanceTo(elbow) + elbow.distanceTo(wrist);
    const axis = new THREE.Vector3().crossVectors(UP, a.set(palm.x - pivot.x, 0, palm.z - pivot.z).normalize());
    const target = new THREE.Vector3(shoulder.x - palm.x, 0, shoulder.z - palm.z).normalize().multiplyScalar(PALM).add(palm);
    target.y += 0.03;
    this.twist(spine, q.setFromAxisAngle(axis, this.lean * this.hand * 0.6));
    this.twist(this.bone('Spine2'), q.setFromAxisAngle(axis, this.lean * this.hand * 0.4));
    // See how far short the arm still is, and lean a little more or less next time.
    const short = this.bone(`${side}_UpperArm`).getWorldPosition(a).distanceTo(target) - arm * 0.9;
    this.lean = clamp(this.lean + clamp(short * 9, -1.2, 1.6) * dt, 0, 1.75);
  }

  /** Keeps a crouching man's left hand on his knee, clear of the cat's head. */
  private restOnKnee(): void {
    const knee = this.bone('L_Calf').getWorldPosition(new THREE.Vector3());
    const [shoulder, elbow, wrist] = ['UpperArm', 'Forearm', 'Hand'].map((n) => this.bone(`L_${n}`).getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const flat = new THREE.Vector3(knee.x - shoulder.x, 0, knee.z - shoulder.z).normalize();
    const goal = knee.clone().addScaledVector(flat, -0.07);
    goal.y += 0.1;
    this.reach('L', goal.lerpVectors(wrist, goal, this.hand), flat, new THREE.Vector3().crossVectors(UP, flat), shoulder.distanceTo(elbow), elbow.distanceTo(wrist));
  }

  /** Puts a hand on the cat's back. */
  private lay({ side, palm, lifted }: Hand, touch: Touchable): void {
    const back = touch.topAt(palm.x, palm.z);
    if (Number.isFinite(back)) palm.y = back;
    const wrist = this.bone(`${side}_Hand`);
    const shoulder = this.bone(`${side}_UpperArm`).getWorldPosition(new THREE.Vector3());
    const elbow = this.bone(`${side}_Forearm`).getWorldPosition(new THREE.Vector3());
    const [l1, l2] = [shoulder.distanceTo(elbow), elbow.distanceTo(wrist.getWorldPosition(new THREE.Vector3()))];
    // The wrist stays above and behind the palm.
    const flat = new THREE.Vector3(palm.x - shoulder.x, 0, palm.z - shoulder.z).normalize();
    const axis = new THREE.Vector3().crossVectors(UP, flat);
    const target = palm.clone().addScaledVector(flat, -PALM);
    // The hand comes over the top, never in from the side.
    target.y += 0.03 + Math.sin(Math.min(this.hand, 1) * Math.PI) * 0.12;

    // Reach, see how the whole hand lies on the fur, and correct until it just touches.
    const start = wrist.getWorldPosition(new THREE.Vector3());
    const aimed = new THREE.Vector3();
    for (let pass = 0; pass < 6; pass++) {
      aimed.copy(target);
      aimed.y += this.raise[side];
      this.reach(side, aimed.lerpVectors(start, aimed, this.hand), flat, axis, l1, l2);
      const gap = this.gap(`${side}_Hand`, touch) - lifted;
      if (!Number.isFinite(gap) || Math.abs(gap) < 0.002) break;
      // Out of the fur at once; down onto it only when the hand has arrived.
      if (gap < 0) this.raise[side] -= gap / Math.max(this.hand, 0.35);
      else if (this.hand > 0.85) this.raise[side] -= gap * 0.6;
      else break;
      this.raise[side] = clamp(this.raise[side], -0.2, 0.35);
    }
    this.wrap(side, flat, touch, this.gap(`${side}_Hand`, touch) < 0.03);
  }

  /** Bends shoulder and elbow to bring the wrist to `goal`, with the palm down. */
  private reach(side: 'L' | 'R', goal: THREE.Vector3, flat: THREE.Vector3, axis: THREE.Vector3, l1: number, l2: number): void {
    const upper = this.bone(`${side}_UpperArm`);
    const fore = this.bone(`${side}_Forearm`);
    const wrist = this.bone(`${side}_Hand`);
    const knuckle = this.bone(`${side}_Finger2`);
    const shoulder = upper.getWorldPosition(new THREE.Vector3());
    const elbow = fore.getWorldPosition(new THREE.Vector3());
    const hand = wrist.getWorldPosition(new THREE.Vector3());
    const reach = clamp(shoulder.distanceTo(goal), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
    const inner = Math.acos(clamp((l1 * l1 + l2 * l2 - reach * reach) / (2 * l1 * l2), -1, 1));
    a.copy(shoulder).sub(elbow).normalize();
    b.copy(hand).sub(elbow).normalize();
    const now = a.angleTo(b);
    const hinge = new THREE.Vector3().crossVectors(a, b);
    if (hinge.lengthSq() < 1e-4) hinge.copy(axis);
    this.twist(fore, q.setFromAxisAngle(hinge.normalize(), inner - now));
    wrist.getWorldPosition(hand);
    this.aim(upper, hand, goal);

    // Hand flat, palm down, fingers along the reach.
    wrist.getWorldPosition(hand);
    const fingers = flat.clone().multiplyScalar(0.92).add(new THREE.Vector3(0, -0.12, 0)).normalize();
    knuckle.getWorldPosition(a).sub(hand).normalize();
    this.twist(wrist, q.setFromUnitVectors(a, fingers).slerp(nothing, 1 - this.hand));
    const across = this.bone(`${side}_Finger4`).getWorldPosition(new THREE.Vector3()).sub(this.bone(`${side}_Finger1`).getWorldPosition(b));
    across.addScaledVector(fingers, -across.dot(fingers)).normalize();
    const wanted = new THREE.Vector3().crossVectors(UP, fingers).normalize().multiplyScalar(side === 'R' ? -1 : 1);
    const roll = Math.atan2(c.crossVectors(across, wanted).dot(fingers), across.dot(wanted));
    this.twist(wrist, q.setFromAxisAngle(fingers, roll * this.hand));
  }

  /** Bends every finger, joint by joint, until it lies on the fur. */
  private wrap(side: 'L' | 'R', flat: THREE.Vector3, touch: Touchable, landed: boolean): void {
    const down = new THREE.Vector3().crossVectors(UP, flat); // turning about this points fingers downward
    for (const joint of JOINTS) {
      const name = `${side}_${joint}`;
      const bone = this.bone(name);
      const thumb = joint.startsWith('Finger0');
      let bent = this.curl.get(name) ?? 0;
      this.twist(bone, q.setFromAxisAngle(down, bent * this.hand));
      // Closes gently, but gives way at once when it is in the fur.
      for (let pass = 0; this.hand > 0.5 && pass < 4; pass++) {
        const gap = this.gap(name, touch);
        if (pass > 0 && gap >= -0.001) break;
        // Past the cat's side there is nothing to rest on: hang relaxed.
        const more = !Number.isFinite(gap) ? 0.03 : gap < 0 ? Math.max(gap / 0.025, -0.5) : Math.min(gap / 0.06, 0.12);
        const most = !landed ? 0.2 : thumb ? 0.25 : Number.isFinite(gap) ? 0.95 : 0.35;
        const next = more > 0 && bent > most ? damp(bent, most, 0.2, 1) : clamp(bent + more, -0.8, Math.max(bent, most));
        this.twist(bone, q.setFromAxisAngle(down, (next - bent) * this.hand));
        bent = next;
      }
      this.curl.set(name, bent);
    }
  }

  /** Smallest distance of a palm or finger joint to the fur: negative when inside it. */
  private gap(name: string, touch: Touchable): number {
    let least = Infinity;
    for (const { mesh, vertices } of this.feelers.get(name) ?? []) {
      for (const i of vertices) {
        mesh.getVertexPosition(i, a).applyMatrix4(mesh.matrixWorld);
        least = Math.min(least, touch.gapAt(a.x, a.y, a.z));
      }
    }
    return least;
  }

  /** Eyes and head follow the cat, within what a neck can do. */
  private watch(dt: number, cat: THREE.Vector3): void {
    this.look = damp(this.look, this.person.looking ? 1 : 0, 3.5, dt);
    if (this.look < 0.01) return;
    const head = this.bone('Head');
    head.getWorldPosition(a);
    this.gaze.set(cat.x - a.x, cat.y + 0.2 - a.y, cat.z - a.z);
    const body = this.turnOf(this.person.entity.root);
    const flat = Math.hypot(this.gaze.x, this.gaze.z);
    const off = Math.atan2(this.gaze.x, this.gaze.z) - body;
    const yaw = clamp(Math.atan2(Math.sin(off), Math.cos(off)), -1.15, 1.15) + body;
    const pitch = clamp(Math.atan2(this.gaze.y, flat), -0.95, 0.5);
    this.gaze.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const current = () => b.copy(this.facing).applyQuaternion(head.getWorldQuaternion(spareTurn));
    q.setFromUnitVectors(current(), this.gaze);
    this.twist(this.bone('Neck'), partial.copy(nothing).slerp(q, 0.4 * this.look));
    q.setFromUnitVectors(current(), this.gaze);
    this.twist(head, partial.copy(nothing).slerp(q, 0.85 * this.look));
  }

  /** Blinks, smiles at the cat and moves the mouth while talking. */
  private expression(): void {
    const head = this.bone('Head');
    const blink = Math.max(0, 1 - Math.abs(((this.time * 0.29) % 1) - 0.5) * 48);
    const smile = Math.max(this.hand, this.look * 0.5);
    head.getWorldQuaternion(spareTurn);
    // Directions of the face, turned into the head bone's own space.
    const down = b.copy(UP).multiplyScalar(-1);
    down.addScaledVector(this.gazeNow(), -down.dot(this.gazeNow())).normalize().applyQuaternion(spareTurn.invert());
    const scale = head.getWorldScale(c).x || 1;
    this.face.forEach(({ bone, rest }, i) => {
      bone.position.copy(rest);
      if (i < 2) bone.position.addScaledVector(down, (blink * 0.0085) / scale);
      else bone.position.addScaledVector(down, (-smile * 0.0035) / scale);
    });
    const jaw = this.bone('MJaw');
    jaw.quaternion.copy(this.jawRest);
    if (!this.person.saying) return;
    const open = Math.max(0, Math.sin(this.time * 13) * 0.6 + Math.sin(this.time * 7.7) * 0.5) * 0.13;
    this.twist(jaw, q.setFromAxisAngle(a.crossVectors(UP, this.gazeNow()).normalize(), open));
  }

  private gazeNow(): THREE.Vector3 {
    return d.copy(this.facing).applyQuaternion(this.bone('Head').getWorldQuaternion(partial));
  }

  private turnOf(o: THREE.Object3D): number {
    spare.set(0, 0, 1).applyQuaternion(o.quaternion);
    return Math.atan2(spare.x, spare.z);
  }
}
const spareTurn = new THREE.Quaternion();
const partial = new THREE.Quaternion();
