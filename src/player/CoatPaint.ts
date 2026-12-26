import * as THREE from 'three';
import type { Coat, Marking } from '../config/coats';

const { clamp, smoothstep, lerp } = THREE.MathUtils;

/** Smooth random blotches between 0 and 1. */
function blotch(x: number, y: number, z: number): number {
  const hash = (i: number, j: number, k: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const row = (b: number, c: number) => lerp(hash(i, b, c), hash(i + 1, b, c), u);
  return lerp(lerp(row(j, k), row(j + 1, k), v), lerp(row(j, k + 1), row(j + 1, k + 1), v), w);
}

/** Recolours one cat: its fur per point, its eyes, nose and pads. */
export class CoatPaint {
  private readonly original: THREE.BufferAttribute;
  private readonly iris = { value: new THREE.Color('#e0a92a') };
  private readonly nose?: THREE.MeshStandardMaterial;
  private readonly noseWas = new THREE.Color();

  constructor(private readonly skin: THREE.SkinnedMesh, materials: THREE.MeshStandardMaterial[]) {
    this.original = skin.geometry.getAttribute('color').clone() as THREE.BufferAttribute;
    this.nose = materials.find((m) => m.name === 'Nose_Pink');
    if (this.nose) this.noseWas.copy(this.nose.color);
    const eye = materials.find((m) => m.name === 'Eye_Gold');
    if (eye) this.tintEye(eye);
  }

  wear(coat: Coat): void {
    this.iris.value.set(coat.eyes);
    if (coat.fur) this.nose?.color.set(coat.nose);
    else this.nose?.color.copy(this.noseWas);
    this.paintFur(coat);
  }

  private paintFur({ fur, marking, marks }: Coat): void {
    const { geometry } = this.skin;
    const from = this.original;
    if (!fur) return void geometry.setAttribute('color', from.clone());
    const stops = fur.map((c) => new THREE.Color(c));
    const inks = (marks ?? []).map((c) => new THREE.Color(c));
    const position = geometry.getAttribute('position');
    const colours = new Float32Array(from.count * from.itemSize).fill(1);
    const paint = new THREE.Color();
    for (let i = 0; i < from.count; i++) {
      const [r, g, b] = [from.getX(i), from.getY(i), from.getZ(i)];
      const light = r * 0.35 + g * 0.5 + b * 0.15;
      if (light > 0.02) {
        // How pale the model's own fur is here: stripes are near 0, the belly near 1.
        const pale = clamp((light - 0.2) / 0.42, 0, 1);
        if (pale < 0.4) paint.lerpColors(stops[0]!, stops[1]!, pale / 0.4);
        else paint.lerpColors(stops[1]!, stops[2]!, (pale - 0.4) / 0.6);
        if (marking) this.mark(paint, marking, inks, i, position.getX(i), position.getY(i), position.getZ(i));
      } else paint.setRGB(r, g, b); // rims of the eyes and mouth stay dark
      colours.set([paint.r, paint.g, paint.b], i * from.itemSize);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, from.itemSize));
  }

  private mark(paint: THREE.Color, marking: Marking, inks: THREE.Color[], i: number, x: number, y: number, z: number): void {
    const wobble = (blotch(x * 60 + 9, y * 60, z * 60) - 0.5) * 0.03;
    if (marking === 'bib') {
      const socks = 1 - smoothstep(y + wobble, 0.045, 0.058);
      const chest = smoothstep(z + wobble, 0.075, 0.095) * (1 - smoothstep(y + Math.abs(x) * 1.6 + wobble, 0.225, 0.245));
      const belly = 1 - smoothstep(y + Math.abs(x) * 0.8 + wobble, 0.135, 0.15);
      const muzzle = this.share(i, /^(Head|Jaw)/) * smoothstep(z - Math.abs(x) * 0.5 + wobble * 0.3, 0.203, 0.212) * (1 - smoothstep(y, 0.262, 0.272));
      const tail = 1 - this.share(i, /^Tail/);
      paint.lerp(inks[0]!, clamp(Math.max(socks, chest, belly, muzzle) * tail, 0, 1));
    } else if (marking === 'points') {
      const limbs = this.share(i, /^(Tail|Ear)|Paw|Pastern/) + this.share(i, /Lower/) * 0.55;
      const mask = this.share(i, /^(Head|Jaw)/) * smoothstep(z, 0.17, 0.225);
      paint.lerp(inks[0]!, clamp(Math.max(limbs, mask) * 0.96, 0, 1));
    } else {
      const above = smoothstep(y + wobble * 2, 0.13, 0.155);
      const first = blotch(x * 11 + 3.2, y * 11 + 1.7, z * 11 + 5.1);
      const second = blotch(x * 13 + 21.4, y * 13 + 8.3, z * 13 + 2.6);
      paint.lerp(inks[0]!, smoothstep(first, 0.52, 0.56) * above);
      paint.lerp(inks[1]!, smoothstep(second, 0.58, 0.62) * above);
    }
  }

  /** How much a point belongs to the bones whose names match. */
  private share(i: number, bones: RegExp): number {
    const index = this.skin.geometry.getAttribute('skinIndex');
    const weight = this.skin.geometry.getAttribute('skinWeight');
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      if (bones.test(this.skin.skeleton.bones[index.getComponent(i, k)]!.name)) sum += weight.getComponent(i, k);
    }
    return sum;
  }

  /** Gives the golden part of the eye picture another colour, leaving pupil and glint alone. */
  private tintEye(material: THREE.MeshStandardMaterial): void {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uIris = this.iris;
      shader.fragmentShader = `uniform vec3 uIris;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
        float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float golden = smoothstep(0.35, 0.7, 1.0 - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / max(most, 0.001));
        diffuseColor.rgb = mix(diffuseColor.rgb, uIris * most * 1.35, golden);`);
    };
    material.customProgramCacheKey = () => 'cat-eye';
  }
}
