import type * as THREE from 'three';

/** A way of using the world: playing now, building later. */
export interface Mode {
  readonly camera: THREE.PerspectiveCamera;
  /** Centre of attention, used to place shadows. */
  readonly focus: THREE.Vector3;
  simulate(dt: number): void;
  render(dt: number, alpha: number): void;
  dispose(): void;
}
