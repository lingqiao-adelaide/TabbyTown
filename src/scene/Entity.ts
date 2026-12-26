import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ComponentDef, ObjectDef } from './schema';

/** Anything loaded into the world: its visuals, its physics body and its cleanup. */
export class Entity {
  private readonly prevPos = new THREE.Vector3();
  private readonly prevRot = new THREE.Quaternion();
  private readonly nextRot = new THREE.Quaternion();
  private originals: Map<THREE.Mesh, THREE.Material> | null = null;
  private opacity = 1;
  /** Whether it can be touched. Things far from the cat are only there to be seen. */
  solid = true;
  /** False for walls and furniture, which never need their position blended. */
  readonly moves: boolean;

  constructor(
    readonly id: string,
    readonly prefabId: string | null,
    readonly root: THREE.Object3D,
    readonly body: RAPIER.RigidBody,
    readonly components: readonly ComponentDef[] = [],
    /** Where the object was first placed. */
    readonly home: ObjectDef | null = null,
  ) {
    this.moves = !body.isFixed();
    this.savePrevious();
  }

  /** Call before each physics step so rendering can blend between steps. */
  savePrevious(): void {
    this.prevPos.copy(this.body.translation());
    this.prevRot.copy(this.body.rotation() as THREE.Quaternion);
  }

  interpolate(alpha: number): void {
    this.root.position.lerpVectors(this.prevPos, this.body.translation() as THREE.Vector3, alpha);
    this.nextRot.copy(this.body.rotation() as THREE.Quaternion);
    this.root.quaternion.slerpQuaternions(this.prevRot, this.nextRot, alpha);
  }

  /** Eases see-through state; materials are only copied while faded. */
  fadeToward(target: number, dt: number): void {
    const next = THREE.MathUtils.damp(this.opacity, target, 10, dt);
    this.opacity = Math.abs(next - target) < 0.01 ? target : next;
    if (this.opacity >= 1) {
      this.restoreMaterials();
      return;
    }
    if (!this.originals) {
      this.originals = new Map();
      this.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const original = o.material as THREE.Material;
        this.originals!.set(o, original);
        o.material = original.clone();
        o.material.transparent = true;
        o.material.depthWrite = false;
      });
    }
    for (const [mesh, original] of this.originals) {
      (mesh.material as THREE.Material).opacity = original.opacity * this.opacity;
    }
  }

  component(type: string): ComponentDef | undefined {
    return this.components.find((c) => c.type === type);
  }

  /** Shows how full a container is, from 0 to 1. */
  setFill(level: number): void {
    this.root.traverse((o) => {
      const height = o.userData.fill as number | undefined;
      if (!height) return;
      o.userData.base ??= o.position.y - height / 2;
      o.visible = level > 0.01;
      o.scale.y = Math.max(level, 0.05);
      o.position.y = (o.userData.base as number) + (height * o.scale.y) / 2;
      o.updateMatrix();
    });
  }

  get isFaded(): boolean {
    return this.originals !== null;
  }

  dispose(): void {
    this.restoreMaterials();
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.shared) return; // model files stay cached
      o.geometry.dispose(); // materials are shared
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }

  private restoreMaterials(): void {
    this.originals?.forEach((original, mesh) => {
      (mesh.material as THREE.Material).dispose();
      mesh.material = original;
    });
    this.originals = null;
  }
}
