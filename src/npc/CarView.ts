import * as THREE from 'three';
import type { CarLook } from '../config/traffic';
import type { Car } from './Car';

const { damp, clamp } = THREE.MathUtils;

/** A soft round spot of light, drawn once for all cars. */
let spot: THREE.Texture | null = null;
function glow(): THREE.Texture | null {
  if (spot || typeof document === 'undefined') return spot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const shade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, '#fff');
  shade.addColorStop(0.25, 'rgba(255,255,255,.55)');
  shade.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = shade;
  c.fillRect(0, 0, 64, 64);
  return (spot = new THREE.CanvasTexture(canvas));
}

/** How a car looks: its body leans a little, its wheels turn, and its lights come on. */
export class CarView {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly wheels: { turn: THREE.Object3D; steers: boolean }[] = [];
  private readonly head: THREE.SpriteMaterial;
  private readonly tail: THREE.SpriteMaterial;
  private readonly beam: THREE.MeshBasicMaterial;
  private angle = 0;
  private steer = 0;
  private lean = 0;
  private dip = 0;

  constructor(model: THREE.Object3D, private readonly look: CarLook) {
    this.root.add(this.body);
    for (const part of [...model.children]) {
      part.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = o.receiveShadow = true;
      });
      if (!part.name.startsWith('Wheel')) this.body.add(part);
      else {
        part.rotation.order = 'YXZ';
        this.root.add(part);
        this.wheels.push({ turn: part, steers: part.name.includes('_F') });
      }
    }
    const light = (color: string) => new THREE.SpriteMaterial({ map: glow(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
    [this.head, this.tail] = [light('#fff1d0'), light('#ff2a16')];
    for (const [material, [x, y, z], size, out] of [[this.head, look.front, 0.62, 0.06], [this.tail, look.rear, 0.4, -0.06]] as const) {
      for (const side of [1, -1]) {
        const sprite = new THREE.Sprite(material);
        sprite.position.set(x * side, y, z + out);
        sprite.scale.setScalar(size);
        this.body.add(sprite);
      }
    }
    // What the headlights throw on the road.
    this.beam = new THREE.MeshBasicMaterial({ map: glow(), color: '#ffe3ae', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 9), this.beam);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.02, look.half[1] + 4);
    this.root.add(pool);
  }

  update(dt: number, car: Car, bend: number, night: number): void {
    const { root } = car.entity;
    this.root.position.copy(root.position);
    this.root.quaternion.copy(root.quaternion);
    this.angle = (this.angle + (car.speed * dt) / this.look.wheel) % (Math.PI * 2);
    this.steer = damp(this.steer, clamp(Math.atan(bend * 2.5), -0.6, 0.6), 8, dt);
    for (const { turn, steers } of this.wheels) turn.rotation.set(this.angle, steers ? this.steer : 0, 0);
    this.dip = damp(this.dip, clamp(-car.push * 0.0045, -0.012, 0.035), 6, dt);
    this.lean = damp(this.lean, clamp(bend * car.speed ** 2 * 0.008, -0.03, 0.03), 5, dt);
    this.body.rotation.set(this.dip, 0, this.lean);
    this.head.opacity = night;
    this.beam.opacity = night * 0.42;
    this.tail.opacity = Math.max(night * 0.45, car.push < -0.8 || car.speed < 0.05 ? 0.85 : 0);
  }
}
