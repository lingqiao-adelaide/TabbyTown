import * as THREE from 'three';
import type { PartDef } from './schema';

const PIXELS_PER_METRE = 420;

/** Paints words onto a see-through sheet, for shop signs and menu boards. */
export function signMaterial({ size: [w, h], text = '', ink = '#ffffff', font = 'Georgia, serif' }: PartDef): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 });
  if (typeof document === 'undefined') return material; // tests have no canvas
  const canvas = document.createElement('canvas');
  const scale = Math.min(PIXELS_PER_METRE, 2048 / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext('2d')!;
  const lines = text.split('\n');
  const row = canvas.height / lines.length;
  let height = row * 0.78;
  const fit = () => {
    c.font = `${height}px ${font}`;
    return Math.max(...lines.map((line) => c.measureText(line).width)) <= canvas.width * 0.96;
  };
  while (!fit() && height > 8) height *= 0.94;
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((line, i) => c.fillText(line, canvas.width / 2, row * (i + 0.52)));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  material.map = map;
  return material;
}
