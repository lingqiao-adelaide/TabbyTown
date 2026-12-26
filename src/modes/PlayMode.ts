import { Rubbish } from '../systems/Rubbish';
import * as THREE from 'three';
import { FollowCamera, angleBetween } from '../camera/FollowCamera';
import { DAY } from '../config/day';
import { isNight } from '../config/life';
import type { ViewName } from '../config/tuning';
import type { EventBus } from '../engine/EventBus';
import type { Input } from '../engine/Input';
import type { Physics } from '../engine/Physics';
import { CatController, NO_INTENT, type CatIntent } from '../player/CatController';
import type { CatPose, CatView } from '../player/CatView';
import { Dogs } from '../npc/Dogs';
import { People } from '../npc/People';
import { Traffic } from '../npc/Traffic';
import type { DoorDef, MarkerDef } from '../scene/schema';
import type { World } from '../scene/World';
import { CatLife, type LifeEvents, type WorldSave } from '../systems/CatLife';
import { Clock } from '../systems/Clock';
import type { SaveFile } from '../systems/Save';
import type { Mode } from './Mode';

export const PLAY_KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  sneak: ['KeyC'],
  jump: ['Space'],
  view: ['KeyV'],
  use: ['KeyE'],
  pick: ['KeyF'],
  stash: ['KeyR'],
  swat: ['Mouse0'],
  meow: ['KeyQ'],
  slot1: ['Digit1'],
  slot2: ['Digit2'],
  slot3: ['Digit3'],
  slot4: ['Digit4'],
  slot5: ['Digit5'],
  slot6: ['Digit6'],
  slot7: ['Digit7'],
  slot8: ['Digit8'],
};
const SLOTS = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'slot7', 'slot8'] as const;
export type PlayAction = keyof typeof PLAY_KEYS;

export interface PlayEvents extends LifeEvents {
  'cat:jump': undefined;
  'cat:land': { speed: number };
  'camera:view': { name: ViewName };
  'area:entered': { zone: string | null };
  /** The cat came near a door to another scene, or walked into it. */
  'door:near': { door: DoorDef };
  'door:entered': { door: DoorDef };
}

const FALL_LIMIT = -5;
/** Metres from which the cat notices a door that leads elsewhere. */
const DOOR_NEAR = 1.6;

export class PlayMode implements Mode {
  readonly cat: CatController;
  readonly rig: FollowCamera;
  readonly life: CatLife;
  readonly people: People;
  readonly dogs: Dogs;
  readonly traffic: Traffic;
  /** How dark it is, from 0 to 1, for the lights of cars. */
  night = 0;
  readonly clock: Clock;
  /** Whether time may run faster while the cat sleeps: only when nobody else is playing. */
  mayRush: () => boolean = () => true;
  readonly rubbish: Rubbish;
  readonly focus = new THREE.Vector3();
  zone: string | null = null;
  /** Where the cat lives, and returns to when it gets lost. */
  home: MarkerDef | undefined;
  private frame = 0;
  /** The door the cat is in, so that it goes through once. */
  private door: DoorDef | undefined;
  private near: DoorDef | undefined;
  private readonly follow = { position: this.focus, heading: 0, speed: 0 };
  readonly pose: CatPose = {
    position: this.focus, heading: 0, state: 'idle', speed: 0, verticalSpeed: 0,
    turnSpeed: 0, sneaking: false, bodyShift: 0, tailRoom: 1, landingSpeed: 0, groundOffset: () => 0, blocked: () => false, company: 1,
    action: null, actionTime: 0, sinceSwat: Infinity, sinceMeow: Infinity, sleepy: 0,
  };

  constructor(
    private readonly physics: Physics,
    private readonly world: World,
    private readonly input: Input<PlayAction>,
    private readonly view: CatView,
    private readonly events: EventBus<PlayEvents>,
    startView: ViewName = 'close',
  ) {
    this.clock = new Clock(world.environment.startHour);
    this.cat = new CatController(physics);
    this.pose.groundOffset = this.cat.groundOffset;
    this.pose.blocked = this.cat.blocked;
    this.rig = new FollowCamera(physics, world, this.follow, startView);
    this.life = new CatLife(physics, world, this.cat, view, events as unknown as EventBus<LifeEvents>);
    this.life.hour = () => this.clock.hour;
    this.people = new People(physics, world, this.cat, this.life, events as unknown as EventBus<LifeEvents>, this.clock);
    this.dogs = new Dogs(physics, world, this.cat, this.life, events as unknown as EventBus<LifeEvents>);
    this.traffic = new Traffic(physics, world, this.cat, this.life, this.people, events as unknown as EventBus<LifeEvents>, () => this.clock.hour);
    this.rubbish = new Rubbish(physics, world, this.cat);
    this.respawn();
    physics.step(); // lets queries see the freshly loaded world
  }

  get camera(): THREE.PerspectiveCamera {
    return this.rig.camera;
  }

  /** Puts the cat somewhere at once, with the camera behind it. */
  place(x: number, y: number, z: number, heading: number): void {
    this.life.stop();
    this.world.arrive(x, z);
    this.door = this.world.doorAt(x, y, z);
    this.near = this.doorNear(x, z);
    this.cat.teleport(x, y + 0.02, z, heading);
    this.focus.set(x, y, z);
    this.follow.heading = heading;
    this.rig.snap();
  }

  respawn(): void {
    const spawn = this.home ?? this.world.marker('catSpawn');
    const [x, y, z] = spawn?.position ?? [0, 1, 0];
    this.place(x, y, z, THREE.MathUtils.degToRad(spawn?.rotation ?? 0));
  }

  save(): Omit<SaveFile, 'version'> {
    const { x, y, z } = this.cat.feet;
    return { cat: { at: [x, y, z], heading: this.cat.heading }, life: this.life.save(), people: this.people.save(), time: Math.round(this.clock.total * 1000) / 1000 };
  }

  /** The cat comes into the scene that was just loaded; `left` is how that was when it was last there. */
  enter(left: WorldSave | null): void {
    this.life.enter(left);
    this.people.enter();
    this.dogs.enter();
    this.traffic.enter();
    this.rubbish.enter();
    this.zone = null;
    this.near = undefined;
  }

  /** Takes up a saved game, in the scene that is loaded. */
  load(data: SaveFile, left: WorldSave | null = data.life): void {
    this.life.loadSelf(data.life);
    this.life.enter(left);
    this.people.load(data.people);
    this.clock.set(data.time);
    const [x, y, z] = data.cat.at;
    this.place(x, y, z, data.cat.heading);
    this.people.settle();
    this.physics.step();
  }

  simulate(dt: number): void {
    const { feet } = this.cat;
    // The world is still being fetched here, which is rare: wait rather than fall through it.
    if (!this.world.attend(feet.x, feet.z)) return;
    this.world.tend(feet.x, feet.z);
    const wasGrounded = this.cat.grounded;
    const wasRising = this.cat.verticalSpeed > 0;
    this.world.beforeStep();
    const intent = this.readIntent();
    if (!this.life.faint) this.readActions(intent);
    const { action } = this.life;
    if (action) this.cat.settle(dt, action.stand, action.heading);
    else {
      this.dogs.makeRoom();
      this.traffic.makeRoom();
      this.cat.step(dt, this.life.faint ? NO_INTENT : intent);
    }
    this.physics.step();
    this.life.simulate(dt);
    const rush = this.life.asleep && this.mayRush();
    this.clock.advance(rush ? dt * (isNight(this.clock.hour) ? DAY.asleepAtNight : DAY.asleep) : dt);
    this.people.simulate(dt, rush);
    this.dogs.simulate(dt);
    this.traffic.simulate(dt);
    this.rubbish.simulate(dt);

    if (wasGrounded && this.cat.verticalSpeed > 0 && !wasRising && !this.cat.hopping) this.events.emit('cat:jump', undefined);
    if (!wasGrounded && this.cat.grounded) this.events.emit('cat:land', { speed: this.cat.landingSpeed });
    const zone = this.world.zoneAt(this.cat.feet.x, this.cat.feet.z)?.id ?? null;
    if (zone !== this.zone) this.events.emit('area:entered', { zone: (this.zone = zone) });
    if (this.cat.feet.y < FALL_LIMIT) this.respawn();
    if (!this.life.faint) this.watchDoors();
  }

  private doorNear(x: number, z: number): DoorDef | undefined {
    return this.world.doors.find(({ position: [px, , pz] }) => Math.hypot(px - x, pz - z) < DOOR_NEAR);
  }

  private watchDoors(): void {
    const { x, y, z } = this.cat.feet;
    const door = this.world.doorAt(x, y, z);
    const near = this.doorNear(x, z);
    if (near && near !== this.near) this.events.emit('door:near', { door: near });
    this.near = near;
    const entered = door && door !== this.door;
    this.door = door;
    if (entered) this.events.emit('door:entered', { door });
  }

  render(dt: number, alpha: number): void {
    const { cat, pose } = this;
    this.world.interpolate(alpha);
    this.focus.lerpVectors(cat.prevFeet as THREE.Vector3, cat.feet as THREE.Vector3, alpha);
    const heading = cat.prevHeading + angleBetween(cat.prevHeading, cat.heading) * alpha;
    if (dt > 0) pose.turnSpeed = angleBetween(pose.heading, heading) / dt;
    pose.heading = this.follow.heading = heading;
    pose.speed = this.follow.speed = cat.speed;
    pose.state = cat.state;
    pose.verticalSpeed = cat.verticalSpeed;
    pose.sleepy = this.life.sleepy;
    pose.sneaking = cat.sneaking;
    // Scratching means leaning right against something.
    pose.bodyShift = this.life.action?.kind === 'scratch' ? 0 : cat.bodyShift;
    pose.tailRoom = cat.tailRoom;
    pose.landingSpeed = cat.landingSpeed;
    pose.action = this.life.showing;
    pose.actionTime = this.life.faint?.time ?? this.life.action?.time ?? 0;
    const friend = this.life.action?.kind === 'pet' ? this.life.action.target?.entity.root.position : undefined;
    if (friend) pose.company = Math.sin(Math.atan2(friend.x - this.focus.x, friend.z - this.focus.z) - heading) > 0 ? 1 : -1;
    pose.sinceSwat = this.life.sinceSwat;
    pose.sinceMeow = this.life.sinceMeow;
    this.view.update(pose, dt);

    const mouse = this.input.consumeMouse();
    if (this.input.consumePress('view')) {
      this.rig.setView(this.rig.viewName === 'close' ? 'wide' : 'close');
      this.events.emit('camera:view', { name: this.rig.viewName });
    }
    this.rig.orbit(mouse.x, mouse.y);
    this.rig.update(dt);
    this.people.render(dt, this.camera, this.focus, heading, this.view);
    this.dogs.render(dt, this.camera.position);
    this.traffic.render(dt, this.camera.position, this.night);
    if (this.frame++ % 8 === 0) this.world.hideFar(this.camera.position);
    this.view.setOpacity(this.rig.targetOpacity);
  }

  dispose(): void {
    this.cat.dispose();
    this.view.dispose();
  }

  private readActions(intent: CatIntent): void {
    const { input, life } = this;
    if (input.consumePress('use')) life.use();
    if (input.consumePress('pick')) life.pickOrDrop();
    if (input.consumePress('stash')) life.stash();
    if (input.consumePress('swat')) life.swat();
    if (input.consumePress('meow')) life.meow();
    SLOTS.forEach((slot, i) => input.consumePress(slot) && life.take(i));
    // Moving or jumping always gets the cat out of whatever it is doing.
    if (life.action && (intent.moveX || intent.moveZ || intent.jumpPressed)) life.stop();
  }

  /** Turns keys into a world direction relative to where the camera looks. */
  private readIntent(): CatIntent {
    const { input } = this;
    const f = Number(input.isHeld('forward')) - Number(input.isHeld('back')) + input.stick.y;
    const r = Number(input.isHeld('right')) - Number(input.isHeld('left')) + input.stick.x;
    const scale = 1 / Math.max(1, Math.hypot(f, r));
    const sin = Math.sin(this.rig.yaw);
    const cos = Math.cos(this.rig.yaw);
    return {
      moveX: (sin * f - cos * r) * scale,
      moveZ: (cos * f + sin * r) * scale,
      run: input.isHeld('run'),
      sneak: input.isHeld('sneak'),
      jumpPressed: input.consumePress('jump'),
      jumpHeld: input.isHeld('jump'),
    };
  }
}
