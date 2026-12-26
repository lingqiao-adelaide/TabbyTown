import * as THREE from 'three';
import { coatOf } from '../config/coats';
import { Layer, type Physics } from '../engine/Physics';
import { groundBelow } from '../player/CatController';
import type { CatPose, CatView } from '../player/CatView';
import type { CatMoment, Player } from './protocol';

/** Shown this far in the past, so there is always a next moment to move toward. Further on a shaky network. */
const DELAY = { least: 100, most: 350, spare: 60 };
const KEEP = 1500;
/** Farther than this between two moments is a jump to another place, not a movement. */
const LEAP = 2;
const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Another player's cat: moves smoothly between the moments that arrive. */
export class OtherCat {
  readonly position = new THREE.Vector3();
  heading = 0;
  /** The most recent moment, for deciding things. */
  latest: CatMoment | null = null;
  private moments: CatMoment[] = [];
  /** Difference between their clock and ours, using the fastest message so far. */
  private clock = Infinity;
  private delay: number = DELAY.least;
  private held: Record<'mouth' | 'neck', string | null> = { mouth: null, neck: null };
  private readonly pose: CatPose;

  constructor(
    public player: Player, readonly view: CatView, physics: Physics,
    private readonly thing: (prefab: string) => THREE.Object3D | null,
  ) {
    view.wear(coatOf(player.coat));
    view.root.visible = false;
    const { position } = this;
    this.pose = {
      position, heading: 0, state: 'idle', speed: 0, verticalSpeed: 0, turnSpeed: 0, sneaking: false, bodyShift: 0, tailRoom: 1,
      landingSpeed: 0, company: 1, action: null, actionTime: 0, sinceSwat: Infinity, sinceMeow: Infinity, sleepy: 0,
      groundOffset: (x, z) => groundBelow(physics, position.y, x, z),
      blocked: (x, y, z, radius) => physics.touchesBall({ x, y, z }, radius, Layer.structure | Layer.furniture | Layer.prop),
    };
  }

  update(player: Player): void {
    if (player.coat !== this.player.coat) this.view.wear(coatOf(player.coat));
    if (player.since !== this.player.since) this.hide(); // it went to another scene, or came from one
    this.player = player;
  }

  /** Not in this scene, until it is heard of again. */
  hide(): void {
    this.latest = null;
    this.moments = [];
    this.view.root.visible = false;
  }

  receive(moment: CatMoment, now: number): void {
    if (this.latest && moment.at <= this.latest.at) return;
    this.clock = Math.min(this.clock + 0.02, now - moment.at);
    // Goes up at once when messages come late, and slowly down again.
    const late = now - moment.at - this.clock + DELAY.spare;
    this.delay = Math.min(DELAY.most, Math.max(DELAY.least, late, this.delay - 0.4));
    const [x, y, z] = moment.feet;
    const was = this.latest?.feet;
    if (was && Math.hypot(x - was[0], y - was[1], z - was[2]) > LEAP) this.moments = [];
    this.latest = moment;
    this.moments.push(moment);
  }

  render(now: number, dt: number, eye: THREE.Vector3): void {
    if (!this.latest) return;
    const then = now - this.clock - this.delay;
    while (this.moments.length > 2 && (this.moments[1]!.at <= then || this.moments[0]!.at < then - KEEP)) this.moments.shift();
    const a = this.moments[0]!;
    const b = this.moments[1] ?? a;
    const t = b.at > a.at ? THREE.MathUtils.clamp((then - a.at) / (b.at - a.at), 0, 1) : 1;
    const { pose } = this;
    const mix = (from: number, to: number) => from + (to - from) * t;
    this.position.set(mix(a.feet[0], b.feet[0]), mix(a.feet[1], b.feet[1]), mix(a.feet[2], b.feet[2]));
    const heading = a.heading + turnBetween(a.heading, b.heading) * t;
    if (dt > 0) pose.turnSpeed = turnBetween(pose.heading, heading) / dt;
    pose.heading = this.heading = heading;
    pose.speed = mix(a.speed, b.speed);
    pose.verticalSpeed = mix(a.rise, b.rise);
    pose.bodyShift = mix(a.shift, b.shift);
    pose.tailRoom = mix(a.tailRoom, b.tailRoom);
    const near = t < 0.5 ? a : b;
    pose.state = near.state;
    pose.landingSpeed = near.landing;
    pose.sneaking = near.sneaking;
    pose.company = near.company;
    pose.action = near.action;
    const since = Math.max(0, (then - near.at) / 1000);
    pose.actionTime = near.actionTime + since;
    pose.sinceSwat = near.sinceSwat + since;
    pose.sinceMeow = near.sinceMeow + since;
    pose.sleepy = near.sleepy;
    this.hold('mouth', near.mouth);
    this.hold('neck', near.worn);
    this.view.root.visible = true;
    this.view.setDistance(eye.distanceTo(this.position));
    this.view.update(pose, dt);
  }

  dispose(): void {
    this.hold('mouth', null);
    this.hold('neck', null);
    this.view.dispose();
  }

  private hold(slot: 'mouth' | 'neck', prefab: string | null): void {
    if (this.held[slot] === prefab) return;
    this.held[slot] = prefab;
    this.view.hold(slot, prefab === null ? null : this.thing(prefab));
  }
}
