import type * as THREE from 'three';
import type { Coat } from '../config/coats';
import type { CatState } from './CatController';

/** Everything a cat model needs to pose itself for one frame. */
export interface CatPose {
  position: THREE.Vector3;
  heading: number;
  state: CatState;
  speed: number;
  verticalSpeed: number;
  turnSpeed: number;
  sneaking: boolean;
  /** Slide along the heading that keeps head and rump out of walls. */
  bodyShift: number;
  /** Free distance behind the body for the tail. */
  tailRoom: number;
  landingSpeed: number;
  /** Height of the ground at a world position, relative to `position`. */
  groundOffset: (x: number, z: number) => number;
  /** Whether a ball at a world position would touch something solid. */
  blocked: (x: number, y: number, z: number, radius: number) => boolean;
  /** What the cat is busy with, and for how long. */
  action: CatAction | null;
  actionTime: number;
  /** Which side the person stroking the cat is on: 1 is the cat's left, -1 its right. */
  company: number;
  /** Seconds since the last paw swat and meow. */
  sinceSwat: number;
  sinceMeow: number;
  /** From 0, wide awake, to 1, nodding off. */
  sleepy: number;
}

export type CatAction = 'eat' | 'drink' | 'toilet' | 'sleep' | 'scratch' | 'groom' | 'pet';
export type CatSlot = 'mouth' | 'neck';

/** The visible cat. */
export interface CatView {
  readonly root: THREE.Object3D;
  update(pose: CatPose, dt: number): void;
  setOpacity(opacity: number): void;
  /** Changes the colour of fur, eyes and nose. */
  wear(coat: Coat): void;
  /** How far away the cat is seen from, so it can be drawn more simply. */
  setDistance(metres: number): void;
  /** Shows something in the mouth or round the neck, or nothing. */
  hold(slot: CatSlot, thing: THREE.Object3D | null): void;
  /**
   * Height of the cat's upper surface at a world position, or -Infinity beside it.
   * Reads the pose last shown; call `scan` first.
   */
  topAt(x: number, z: number): number;
  /** Distance from a point down to the fur: negative inside, Infinity beside the cat. */
  gapAt(x: number, y: number, z: number): number;
  scan(): void;
  dispose(): void;
}
