import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Pace } from './Pace';
import { Sky, type SkyPhoto } from './Sky';

/** Light from the sky at one moment. */
export interface Daylight {
  /** Height of the sun in degrees above the horizon, and its angle as in atan2(z, x). */
  height: number;
  angle: number;
}

const MOON = new THREE.Vector3(-0.45, 0.75, 0.48).normalize();
const NOON = new THREE.Color('#fff1dc');
const DAY_BOUNCE = new THREE.Color('#fff3e2');
const { lerp, smoothstep, degToRad } = THREE.MathUtils;

/** Owns the WebGL renderer, the 3D scene, sun and ambient light. */
export class Renderer {
  readonly scene = new THREE.Scene();
  readonly webgl: THREE.WebGLRenderer;
  readonly sky: Sky;
  private readonly sun = new THREE.DirectionalLight('#fff1dc', 4);
  /** Light bounced off walls and floor, which the sky light alone does not give. */
  private readonly bounce = new THREE.HemisphereLight('#fff3e2', '#cbbca9', 0);
  private day = 1;
  private readonly sunDirection = new THREE.Vector3(0, 1, 0);

  private readonly pace: Pace;

  /** `lite` is for tablets and phones, which have less memory and get warm. */
  constructor(container: HTMLElement, skies: SkyPhoto[], lite = false) {
    this.webgl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.pace = new Pace(Math.min(window.devicePixelRatio, lite ? 1.3 : 1.5));
    this.webgl.setPixelRatio(this.pace.ratio);
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.webgl.domElement);

    const pmrem = new THREE.PMREMGenerator(this.webgl);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.sky = new Sky(this.webgl, skies);
    this.scene.background = new THREE.Color('#a9cbe6');

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(lite ? 2048 : 4096);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.02;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -20;
    cam.right = cam.top = 20;
    cam.near = 1;
    cam.far = 75;
    this.scene.add(this.sun, this.sun.target, this.bounce, this.sky.dome);
  }

  get canvas(): HTMLCanvasElement {
    return this.webgl.domElement;
  }

  /** Puts the sun, or the moon, in its place and colours the light. */
  setDaylight({ height, angle }: Daylight): void {
    this.day = smoothstep(height, -5, 16);
    const night = height < -3;
    if (night) {
      this.sunDirection.copy(MOON);
      this.sun.color.set('#9db8ff');
      this.sun.intensity = 1 * smoothstep(-height, 3, 9);
    } else {
      const up = degToRad(Math.max(height, 4)); // lower would throw endless shadows
      this.sunDirection.set(Math.cos(angle) * Math.cos(up), Math.sin(up), Math.sin(angle) * Math.cos(up));
      this.sun.color.set('#ff9348').lerp(NOON, smoothstep(height, 0, 24));
      this.sun.intensity = 4 * smoothstep(height, -2, 16);
    }
    this.bounce.color.set('#8ea6d8').lerp(DAY_BOUNCE, this.day);
    if (this.sky.update(height, angle)) this.scene.environment = this.sky.light;
  }

  /** Eyes adjust: rooms get less sky light and more exposure than the open yard, and nights more than days. */
  adapt(indoors: boolean, dt: number): void {
    const { day } = this;
    const ease = (from: number, to: number) => THREE.MathUtils.damp(from, to, 3, dt);
    this.scene.environmentIntensity = ease(this.scene.environmentIntensity, indoors ? 0.55 : 1.25);
    this.bounce.intensity = ease(this.bounce.intensity, indoors ? lerp(0.32, 2.1, day) : lerp(0.35, 0.7, day));
    this.webgl.toneMappingExposure = ease(this.webgl.toneMappingExposure, indoors ? 1.0 : lerp(1.15, 0.78, day));
  }

  /** Call once for every frame of play. */
  keepPace(dt: number): void {
    if (this.pace.frame(dt)) this.webgl.setPixelRatio(this.pace.ratio);
  }

  render(camera: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    const size = this.webgl.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) {
      this.webgl.setSize(w, h);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    }
    // Shadows cover the area around the cat; whole-metre moves avoid shimmer.
    this.sun.target.position.copy(focus).round();
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDirection, 38);
    this.webgl.render(this.scene, camera);
  }
}
