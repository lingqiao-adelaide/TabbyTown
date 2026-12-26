import * as THREE from 'three';

export interface FurOptions {
  /** Number of layers. More layers look smoother and cost more to draw. */
  shells: number;
  /** Longest hair in metres. */
  length: number;
  /** Hairs per metre along the skin. */
  density?: number;
  /** Hair thins out between these two distances along the body, toward the eyes and nose. */
  bare?: readonly [from: number, to: number];
}

/** Hair length on each part of the body, as a share of the longest. */
const LENGTH_BY_BONE: [pattern: RegExp, share: number][] = [
  [/^Ear/, 0.12], [/^Jaw/, 0.3], [/^Head/, 0.42], [/Paw/, 0.12], [/Pastern/, 0.22], [/Lower/, 0.42],
  [/Upper/, 0.8], [/^Tail/, 1], [/^Neck/, 1], [/./, 0.9],
];
const shareOf = (bone: string) => LENGTH_BY_BONE.find(([pattern]) => pattern.test(bone))![1];

/** Stores hair length per vertex: short on face, ears and paws, long on the body. */
function addFurLength(mesh: THREE.SkinnedMesh, [from, to]: readonly [number, number]): void {
  const { geometry, skeleton } = mesh;
  const index = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const position = geometry.getAttribute('position');
  const shares = skeleton.bones.map((b) => shareOf(b.name));
  const length = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += weight.getComponent(i, k) * shares[index.getComponent(i, k)]!;
    // Hair thins out toward the eyes and nose.
    const toNose = THREE.MathUtils.smoothstep(position.getZ(i), from, to);
    length[i] = sum * (1 - toNose * 0.8);
  }
  geometry.setAttribute('furLength', new THREE.BufferAttribute(length, 1));
}

/**
 * Fur made of thin see-through layers, each a little further out than the last.
 * Every layer shows dots where hairs pass through it, which reads as real hair.
 */
export class Fur {
  readonly layers: THREE.SkinnedMesh[] = [];
  private readonly opacity = { value: 1 };

  constructor(skin: THREE.SkinnedMesh, options: FurOptions) {
    addFurLength(skin, options.bare ?? [0.19, 0.235]);
    const base = skin.material as THREE.MeshStandardMaterial;
    for (let i = 1; i <= options.shells; i++) {
      const layer = new THREE.SkinnedMesh(skin.geometry, this.material(base, i / options.shells, options.length, options.density ?? 720));
      layer.bind(skin.skeleton, skin.bindMatrix);
      layer.receiveShadow = true;
      layer.frustumCulled = false;
      layer.renderOrder = 2 + i;
      this.layers.push(layer);
    }
    skin.parent!.add(...this.layers);
  }

  setOpacity(value: number): void {
    this.opacity.value = value;
  }

  /** Draws only every so many layers, for cats seen from afar. */
  setStep(step: number): void {
    this.layers.forEach((layer, i) => (layer.visible = i % step === 0));
  }

  dispose(): void {
    for (const layer of this.layers) {
      layer.removeFromParent();
      (layer.material as THREE.Material).dispose();
    }
  }

  private material(base: THREE.MeshStandardMaterial, height: number, length: number, density: number): THREE.Material {
    const material = new THREE.MeshStandardMaterial({
      map: base.map, vertexColors: base.vertexColors, color: base.color,
      roughness: 0.85, envMapIntensity: 0.8, transparent: true, depthWrite: false,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uHeight: { value: height }, uLength: { value: length }, uFade: this.opacity, uDensity: { value: density },
      });
      shader.vertexShader = `attribute float furLength;
        uniform float uHeight, uLength;
        varying vec3 vRoot;
        varying float vFurLength;
        ${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        vRoot = position;
        vFurLength = furLength;
        // Hair grows outward, then lies back and down along the body.
        vec3 lie = vec3(0.0, -0.45, -1.0);
        lie -= normal * dot(lie, normal);
        transformed += (normal * uHeight * 0.8 + lie * uHeight * uHeight * 0.75) * uLength * furLength;`);
      shader.fragmentShader = `uniform float uHeight, uFade, uDensity;
        varying vec3 vRoot;
        varying float vFurLength;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        ${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 cell = vRoot * uDensity;
        vec3 id = floor(cell);
        float hair = 0.35 + 0.65 * hash(id);
        float thick = 1.0 - uHeight / hair;
        float across = length(fract(cell) - 0.5);
        float strand = thick > 0.0 ? 1.0 - smoothstep(0.55 * thick, 0.55 * thick + 0.25, across) : 0.0;
        // Far away single hairs are smaller than a pixel, so use the average cover.
        float average = clamp(1.15 - uHeight, 0.0, 1.0) * 0.5;
        float far = smoothstep(0.35, 1.1, max(length(dFdx(cell)), length(dFdy(cell))));
        float cover = mix(strand, average, far);
        diffuseColor.a = cover * uFade * smoothstep(0.0, 0.1, vFurLength);
        if (diffuseColor.a < 0.02) discard;
        // Roots sit in shade; tips catch the light, with small differences per hair.
        diffuseColor.rgb *= mix(0.6, 1.2, uHeight) * mix(0.82 + 0.36 * hash(id + 7.0), 1.0, far);`);
    };
    material.customProgramCacheKey = () => 'fur';
    return material;
  }
}
