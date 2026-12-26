import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera, followStrength } from '../src/camera/FollowCamera';
import { CAMERA_VIEWS, TUNING, type ViewName } from '../src/config/tuning';
import { sceneWith, setup } from './helpers';

const views = Object.keys(CAMERA_VIEWS) as ViewName[];

async function rigAt(view: ViewName, z: number, walls = true) {
  const { physics, world } = await setup(sceneWith([], walls
    ? [{ id: 'w', type: 'wall', from: [-5, 0], to: [5, 0], height: 2.7, material: 'plaster.white' }]
    : []));
  world.zones = [{ id: 'room', type: 'indoor', area: [-9, -9, 9, 9] }];
  const target = { position: new THREE.Vector3(0, 0, z), heading: 0, speed: 0 };
  const rig = new FollowCamera(physics, world, target, view);
  rig.snap();
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) rig.update(1 / 60);
  };
  return { rig, target, run };
}

describe.each(views)('follow camera (%s view)', (view) => {
  const T = CAMERA_VIEWS[view];
  it('sits behind the cat at the indoor distance', async () => {
    const { rig, run } = await rigAt(view, 4);
    run(1);
    expect(rig.distance).toBeCloseTo(T.distance.indoor, 2);
    expect(rig.camera.position.z).toBeLessThan(4 - T.distance.indoor * 0.8);
  });

  it.each([0.2, 0.5, 1])('stays in the room and keeps the cat visible %d m from a wall', async (z) => {
    const { rig, run } = await rigAt(view, z);
    run(2);
    expect(rig.camera.position.z).toBeGreaterThan(0.06);
    expect(rig.distance).toBeGreaterThan(0.33);
    expect(rig.targetOpacity).toBeGreaterThan(0.8);
  });

  it('swings behind a cat that turns, at a calm speed', async () => {
    const { rig, target, run } = await rigAt(view, 4, false);
    target.heading = Math.PI / 2;
    target.speed = TUNING.cat.walkSpeed;
    run(0.5);
    expect(rig.yaw).toBeGreaterThan(0.2);
    expect(rig.yaw).toBeLessThanOrEqual(T.maxFollowSpeed * 0.55);
    run(5);
    expect(rig.yaw).toBeCloseTo(Math.PI / 2, 1);
  });

  it('leaves the view alone after mouse input, and when the cat walks toward it', async () => {
    const { rig, target, run } = await rigAt(view, 4, false);
    target.speed = TUNING.cat.walkSpeed;
    target.heading = 1;
    rig.orbit(1, 0);
    const yaw = rig.yaw;
    run(T.followDelay * 0.8);
    expect(rig.yaw).toBe(yaw);
    target.heading = rig.yaw + Math.PI;
    run(3);
    expect(rig.yaw).toBe(yaw);
    expect(followStrength(Math.PI)).toBe(0);
  });
});

it('close view returns to the back of a cat that stands still', async () => {
  const { rig, target, run } = await rigAt('close', 4, false);
  target.heading = 2.5;
  run(4);
  expect(rig.yaw).toBeCloseTo(2.5, 1);
});

it('switching views glides to the new distance', async () => {
  const { rig, run } = await rigAt('close', 4);
  rig.setView('wide');
  run(1 / 60);
  expect(rig.distance).toBeLessThan(1);
  run(3);
  expect(rig.distance).toBeCloseTo(CAMERA_VIEWS.wide.distance.indoor, 1);
});
