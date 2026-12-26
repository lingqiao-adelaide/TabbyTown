import * as THREE from 'three';
import { COATS } from '../config/coats';
import type { CatPose, CatView } from '../player/CatView';

const [WIDTH, HEIGHT] = [192, 144];
const PAUSE = () => new Promise((resolve) => setTimeout(resolve));

const STANDING: CatPose = {
  position: new THREE.Vector3(), heading: 0, state: 'idle', speed: 0, verticalSpeed: 0, turnSpeed: 0, sneaking: false, bodyShift: 0,
  tailRoom: 1, landingSpeed: 0, groundOffset: () => 0, blocked: () => false, action: null, actionTime: 0, company: 1, sinceSwat: Infinity, sinceMeow: Infinity, sleepy: 0,
};

/** Photographs a cat in every coat for the menu, one at a time so the page stays responsive. */
export async function drawCoats(webgl: THREE.WebGLRenderer, light: THREE.Texture | null, cat: CatView, show: (coat: string, url: string) => void): Promise<void> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d9c9ae');
  scene.environment = light;
  const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
  sun.position.set(1, 1.6, 1.4);
  scene.add(cat.root, sun);
  cat.root.rotation.y = 0;
  cat.update(STANDING, 0.1);
  const camera = new THREE.PerspectiveCamera(23, WIDTH / HEIGHT, 0.1, 10);
  camera.position.set(0.72, 0.4, 0.8);
  camera.lookAt(0, 0.175, 0.0);
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext('2d')!;
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  for (const [id, coat] of Object.entries(COATS)) {
    cat.wear(coat);
    const exposure = webgl.toneMappingExposure;
    webgl.toneMappingExposure = 1;
    webgl.setRenderTarget(target);
    webgl.render(scene, camera);
    webgl.setRenderTarget(null);
    webgl.toneMappingExposure = exposure;
    webgl.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
    const image = context.createImageData(WIDTH, HEIGHT);
    for (let y = 0; y < HEIGHT; y++) image.data.set(pixels.subarray((HEIGHT - 1 - y) * WIDTH * 4, (HEIGHT - y) * WIDTH * 4), y * WIDTH * 4);
    context.putImageData(image, 0, 0);
    show(id, canvas.toDataURL('image/webp', 0.9));
    await PAUSE();
  }
  target.dispose();
  cat.dispose();
}
