import * as THREE from 'three';
import type { Person } from '../npc/Person';

const HEARD_WITHIN = 9;

/** What people say, shown above their heads. */
export class Speech {
  private readonly root = document.createElement('div');
  private readonly bubbles = new Map<Person, HTMLElement>();
  private readonly at = new THREE.Vector3();

  constructor(parent: HTMLElement) {
    this.root.className = 'speech';
    this.root.setAttribute('aria-live', 'polite');
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(people: readonly Person[], camera: THREE.PerspectiveCamera): void {
    const { clientWidth: w, clientHeight: h } = this.root;
    for (const person of people) {
      let bubble = this.bubbles.get(person);
      const root = person.entity.root;
      const near = person.saying && camera.position.distanceTo(root.position) < HEARD_WITHIN;
      if (near) {
        this.at.copy(root.position);
        this.at.y += person.stance === 'crouch' ? 1.5 : person.seated ? 1.62 : 1.98;
        this.at.project(camera);
      }
      if (!near || this.at.z > 1) {
        bubble?.remove();
        this.bubbles.delete(person);
        continue;
      }
      if (!bubble) {
        bubble = document.createElement('p');
        this.root.append(bubble);
        this.bubbles.set(person, bubble);
      }
      if (bubble.dataset.text !== person.saying) {
        bubble.dataset.text = person.saying;
        const name = document.createElement('strong');
        name.textContent = person.who.name;
        bubble.replaceChildren(name, person.saying);
      }
      // Kept on screen even when a tall person stands right in front of the cat.
      const half = bubble.offsetWidth / 2 + 8;
      const x = THREE.MathUtils.clamp((this.at.x * 0.5 + 0.5) * w, half, Math.max(half, w - half));
      const y = THREE.MathUtils.clamp((0.5 - this.at.y * 0.5) * h, bubble.offsetHeight + 12, h - 190);
      bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
