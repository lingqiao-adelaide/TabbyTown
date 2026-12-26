import * as THREE from 'three';

/** One photographed sky and the height of the sun, in degrees, at which it is shown alone. */
export interface SkyPhoto {
  file: string;
  sun: number;
  /** Angle of the sun, or of its glow, in the picture. */
  angle: number;
  /** Photos are exposed to look alike; this makes the night darker than the day. */
  brightness: number;
  /** Colour laid over the photo. */
  tint?: string;
}

/** A sky that blends from one photo to the next as the sun moves, and lights the scene to match. */
export class Sky {
  readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  /** The sky as soft light from all around. */
  light: THREE.Texture | null = null;
  private readonly photos: { photo: SkyPhoto; texture: THREE.Texture | null }[];
  private readonly alone = new THREE.Scene();
  private readonly pmrem: THREE.PMREMGenerator;
  private target: THREE.WebGLRenderTarget | null = null;
  private lit = { height: Infinity, angle: 0, stale: true };

  /** `photos` run from the lowest sun to the highest. */
  constructor(webgl: THREE.WebGLRenderer, photos: SkyPhoto[]) {
    this.photos = photos.map((photo) => ({ photo, texture: null }));
    this.pmrem = new THREE.PMREMGenerator(webgl);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { a: { value: null }, b: { value: null }, turn: { value: new THREE.Vector2() }, strengthA: { value: new THREE.Color() }, strengthB: { value: new THREE.Color() } },
      vertexShader: `
        varying vec3 way;
        void main() { way = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        varying vec3 way; uniform sampler2D a; uniform sampler2D b; uniform vec2 turn; uniform vec3 strengthA; uniform vec3 strengthB;
        vec3 photo(sampler2D map, float by) {
          vec3 d = normalize(way);
          return texture2D(map, vec2(fract((atan(d.z, d.x) + by) / 6.2831853 + 0.5), asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5)).rgb;
        }
        void main() {
          gl_FragColor = vec4(photo(a, turn.x) * strengthA + photo(b, turn.y) * strengthB, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
  }

  /** Photos may arrive one by one; until then the nearest one that is here stands in. */
  add(file: string, texture: THREE.Texture | null): void {
    const slot = this.photos.find((p) => p.photo.file === file);
    if (!slot || !texture) return;
    slot.texture = texture;
    this.lit.stale = true;
  }

  /** The photos that are shown now or soon, given the height of the sun in degrees. */
  wanted(height: number, ahead = 7): string[] {
    const { photos } = this;
    return photos.filter((_, i) => (photos[i - 1]?.photo.sun ?? -Infinity) < height + ahead && (photos[i + 1]?.photo.sun ?? Infinity) > height - ahead).map((p) => p.photo.file);
  }

  /** `height` in degrees; `angle` as in atan2(z, x). Returns whether the light all around changed. */
  update(height: number, angle: number): boolean {
    let i = this.photos.findIndex(({ photo }) => photo.sun > height);
    if (i === -1) i = this.photos.length;
    const below = this.photos[Math.max(0, i - 1)]!;
    const above = this.photos[Math.min(this.photos.length - 1, i)]!;
    const span = above.photo.sun - below.photo.sun;
    const mix = span ? THREE.MathUtils.smoothstep(height, below.photo.sun, above.photo.sun) : 0;
    const { a, b, turn, strengthA, strengthB } = this.dome.material.uniforms as Record<'a' | 'b' | 'turn' | 'strengthA' | 'strengthB', THREE.IUniform>;
    const here = this.photos.filter((p) => p.texture);
    const nearest = (slot: typeof below) => (slot.texture ? slot : here.sort((p, q) => Math.abs(p.photo.sun - slot.photo.sun) - Math.abs(q.photo.sun - slot.photo.sun))[0]);
    const [first, second] = [nearest(below), nearest(above)];
    this.dome.visible = !!first && !!second;
    if (!first || !second) return false;
    a!.value = first.texture;
    b!.value = second.texture;
    turn!.value.set(first.photo.angle - angle, second.photo.angle - angle);
    strengthA!.value.set(below.photo.tint ?? '#fff').multiplyScalar(below.photo.brightness * (1 - mix));
    strengthB!.value.set(above.photo.tint ?? '#fff').multiplyScalar(above.photo.brightness * mix);

    const turned = Math.abs(Math.atan2(Math.sin(angle - this.lit.angle), Math.cos(angle - this.lit.angle)));
    if (!this.lit.stale && Math.abs(height - this.lit.height) < (height < 18 && height > -14 ? 1 : 6) && turned < 0.2) return false;
    this.lit = { height, angle, stale: false };
    const { parent } = this.dome;
    this.alone.add(this.dome);
    const next = this.pmrem.fromScene(this.alone, 0, 0.1, 100);
    parent?.add(this.dome);
    this.target?.dispose();
    this.target = next;
    this.light = next.texture;
    return true;
  }
}
