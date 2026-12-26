import * as THREE from 'three';
import { CAMERA_VIEWS, TUNING, type CameraView, type ViewName } from '../config/tuning';
import { Layer, RAPIER, seeing, type Physics } from '../engine/Physics';
import type { Entity } from '../scene/Entity';
import type { World } from '../scene/World';
import type { CameraRig } from './CameraRig';

const T = TUNING.camera;
const { damp, clamp } = THREE.MathUtils;

export interface FollowTarget {
  position: THREE.Vector3;
  heading: number;
  speed: number;
}

export const angleBetween = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * How strongly the camera swings behind the cat: full when nearly behind it,
 * zero once the cat walks toward the camera, so the two never chase each other.
 */
export function followStrength(offBehind: number): number {
  return clamp((2.4 - Math.abs(offBehind)) / 0.8, 0, 1);
}

export class FollowCamera implements CameraRig {
  readonly camera = new THREE.PerspectiveCamera(60, 1, T.near, T.far);
  /** Direction the camera looks in, using the same convention as the cat's heading. */
  yaw = 0;
  pitch = 0;
  /** Current distance after walls have pulled the camera in. */
  distance = 1;

  private view: CameraView;
  private pivotHeight: number;
  private wanted = 1;
  /** Extra downward tilt used when there is no room behind the cat. */
  private raise = 0;
  private sinceMouse = Infinity;
  private readonly pivot = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly blocking = new Set<Entity>();

  constructor(
    private readonly physics: Physics,
    private readonly world: World,
    private readonly target: FollowTarget,
    private name: ViewName = 'close',
  ) {
    this.view = CAMERA_VIEWS[name];
    this.pivotHeight = this.view.pivotHeight;
  }

  /** On a phone held upright the view is taller, or there would be little to see on either side. */
  private fovNow(): number {
    const tall = 2 * Math.atan(0.5 / this.camera.aspect) * (180 / Math.PI);
    return Math.max(this.view.fov, Math.min(95, tall));
  }

  get viewName(): ViewName {
    return this.name;
  }

  /** Glides to another way of following the cat. */
  setView(name: ViewName): void {
    this.name = name;
    this.view = CAMERA_VIEWS[name];
    this.pitch = this.view.startPitch;
    this.sinceMouse = Infinity;
  }

  /** Jump straight behind the target, for spawning. */
  snap(): void {
    this.yaw = this.target.heading;
    this.pitch = this.view.startPitch;
    this.pivotHeight = this.view.pivotHeight;
    this.camera.fov = this.fovNow();
    this.camera.updateProjectionMatrix();
    this.raise = 0;
    this.pivot.copy(this.target.position).y += this.pivotHeight;
    this.ahead.set(0, 0, 0);
    this.wanted = this.distance = this.zoneDistance();
    this.sinceMouse = Infinity;
  }

  orbit(mouseX: number, mouseY: number): void {
    if (mouseX === 0 && mouseY === 0) return;
    this.yaw -= mouseX * T.mouseSensitivity;
    this.pitch = clamp(this.pitch + mouseY * T.mouseSensitivity, T.minPitch, T.maxPitch);
    this.sinceMouse = 0;
  }

  update(dt: number): void {
    const { position, heading, speed } = this.target;
    this.sinceMouse += dt;
    const { view } = this;
    const moving = speed > 0.2;
    if (this.sinceMouse > view.followDelay && (moving || view.followWhenIdle)) {
      const off = angleBetween(this.yaw, heading);
      // A standing cat keeps its heading, so there is nothing to chase.
      const rate = view.followRate * (moving ? followStrength(off) * Math.min(1, speed / 1.5) : 0.6);
      const max = view.maxFollowSpeed * dt;
      this.yaw += clamp(off * (1 - Math.exp(-rate * dt)), -max, max);
    }

    this.pivotHeight = damp(this.pivotHeight, view.pivotHeight, 6, dt);
    const fov = this.fovNow();
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, fov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    // Height is smoothed so steps and hops do not jolt the view.
    this.pivot.set(position.x, damp(this.pivot.y, position.y + this.pivotHeight, 12, dt), position.z);

    this.wanted = damp(this.wanted, this.zoneDistance(), T.distanceBlend, dt);
    this.raise = damp(this.raise, this.findRaise(), 7, dt);
    const limit = this.roomAt(this.pitch + this.raise);
    // Snap in when blocked, ease back out when clear.
    this.distance = Math.min(limit, damp(this.distance, limit, T.easeOut, dt));

    this.camera.position.copy(this.pivot).addScaledVector(this.toCamera, this.distance);
    this.ahead.set(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(speed * T.lookAhead);
    this.look.x = damp(this.look.x, this.ahead.x, 4, dt);
    this.look.z = damp(this.look.z, this.ahead.z, 4, dt);
    this.camera.lookAt(this.pivot.x + this.look.x, this.pivot.y, this.pivot.z + this.look.z);

    this.fadeBlockers(dt);
  }

  /** 1 normally, dropping to 0 as the camera is squeezed right up to the cat. */
  get targetOpacity(): number {
    return clamp((this.distance - 0.2) / (this.view.catFadeDistance - 0.2), 0, 1);
  }

  /** Aims `toCamera` at a pitch and returns how far the camera can go that way. */
  private roomAt(pitch: number): number {
    const flat = Math.cos(pitch);
    this.toCamera.set(-Math.sin(this.yaw) * flat, Math.sin(pitch), -Math.cos(this.yaw) * flat);
    return this.physics.castBall(this.pivot, this.toCamera, T.radius, this.wanted, Layer.structure) ?? this.wanted;
  }

  /** Smallest extra tilt that gives the camera enough room, or the roomiest one. */
  private findRaise(): number {
    let best = 0;
    let bestRoom = 0;
    for (let raise = 0; this.pitch + raise <= T.maxRaisedPitch + 1e-6; raise += 0.1) {
      const room = this.roomAt(this.pitch + raise);
      if (room >= this.view.minRoom) return raise;
      if (room > bestRoom) [best, bestRoom] = [raise, room];
    }
    return best;
  }

  private zoneDistance(): number {
    const zone = this.world.zoneAt(this.target.position.x, this.target.position.z);
    return this.view.distance[zone?.type ?? 'outdoor'];
  }

  /** Large furniture between the camera and the cat turns see-through. */
  private fadeBlockers(dt: number): void {
    this.blocking.clear();
    const note = (collider: RAPIER.Collider) => {
      const entity = this.world.entityOf(collider);
      if (entity) this.blocking.add(entity);
      return true;
    };
    const layers = seeing(Layer.furniture);
    this.physics.world.intersectionsWithRay(
      new RAPIER.Ray(this.pivot, this.toCamera), this.distance, true, (hit) => note(hit.collider), undefined, layers,
    );
    this.physics.world.intersectionsWithShape(
      this.camera.position, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(0.12), note, undefined, layers,
    );
    for (const entity of this.world.all()) {
      const blocked = this.blocking.has(entity);
      if (blocked || entity.isFaded) entity.fadeToward(blocked ? T.fadedOpacity : 1, dt);
    }
  }
}
