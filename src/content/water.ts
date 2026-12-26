import * as THREE from 'three';
import { wind } from '../scene/structures/grass';

/** Soft random waves, shared by both kinds of water. */
const NOISE = /* glsl */ `
  uniform float uTime;
  varying vec3 vPlace;
  varying vec2 vPath;
  float wHash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float wNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
  }`;

function moving(make: () => THREE.MeshStandardMaterial, key: string, uniforms: Record<string, number>, change: (shader: { fragmentShader: string }) => void): THREE.MeshStandardMaterial {
  const material = make();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind;
    for (const [name, value] of Object.entries(uniforms)) shader.uniforms[name] = { value };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nvarying vec2 vPath;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;\nvPath = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${NOISE}`);
    change(shader);
  };
  material.customProgramCacheKey = () => key;
  // See-through copies have to move as well.
  material.clone = (() => moving(make, key, uniforms, change)) as typeof material.clone;
  return material;
}

/**
 * Open water with something falling into its middle: rings run outwards, over waves that drift.
 * `radius` is where the water ends, `fall` how far from the middle the drops come down.
 */
export function openWater(radius: number, fall: number): THREE.MeshStandardMaterial {
  return moving(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, metalness: 0.05, transparent: true }),
    'open-water', { uRadius: radius, uFall: fall },
    (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <clipping_planes_pars_fragment>', /* glsl */ `#include <clipping_planes_pars_fragment>
          uniform float uRadius, uFall;
          float wHeight(vec2 p) {
            float r = length(p);
            float t = uTime;
            float h = wNoise(p * 3.1 + vec2(t * 0.45, t * 0.2)) * 0.03 + wNoise(p * 7.3 + vec2(-t * 0.7, t * 0.55)) * 0.012;
            float ring = sin(r * 27.0 - t * 6.5 + wNoise(p * 2.0) * 2.5);
            h += ring * 0.0045 * exp(-max(0.0, r - uFall) * 1.3) * smoothstep(0.0, uFall, r);
            return h + (wNoise(p * 26.0 + t * 3.0) - 0.5) * 0.012 * exp(-abs(r - uFall) * 7.0);
          }`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          float away = length(vPlace.xz);
          float deep = 1.0 - smoothstep(uRadius * 0.55, uRadius * 0.98, away);
          vec3 bed = mix(vec3(0.10, 0.125, 0.075), vec3(0.012, 0.045, 0.05), deep);
          float foam = smoothstep(0.62, 0.9, wNoise(vPlace.xz * 17.0 + vec2(uTime * 1.3, -uTime)) + 0.35 * exp(-abs(away - uFall) * 9.0) - 0.05) * exp(-abs(away - uFall) * 5.0);
          diffuseColor = vec4(mix(bed, vec3(0.75, 0.84, 0.86), foam * 0.8), mix(0.62, 0.95, deep));`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          {
            vec2 p = vPlace.xz;
            float e = 0.012, h = wHeight(p);
            vec3 up = normalize(vec3(h - wHeight(p + vec2(e, 0.0)), e, h - wHeight(p + vec2(0.0, e))));
            normal = normalize((viewMatrix * vec4(up, 0.0)).xyz);
          }`);
    },
  );
}

/** Falling water. It runs along the outline of a turned shape, from its first point to its last. */
export function fallingWater(): THREE.MeshStandardMaterial {
  return moving(
    () => new THREE.MeshStandardMaterial({ color: '#d5e6ea', roughness: 0.08, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    'falling-water', {},
    (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float turn = atan(vPlace.z, vPlace.x) * 9.0;
        float streaks = wNoise(vec2(turn * 2.0, vPath.y * 5.0 - uTime * 7.0)) * 0.6 + wNoise(vec2(turn * 5.0, vPath.y * 13.0 - uTime * 15.0)) * 0.5;
        diffuseColor.a = 0.08 + 0.72 * smoothstep(0.42, 0.85, streaks);`);
    },
  );
}
