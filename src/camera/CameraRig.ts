import type * as THREE from 'three';

/** Anything that can drive the view. The builder will add a free-moving one. */
export interface CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  update(dt: number): void;
}
