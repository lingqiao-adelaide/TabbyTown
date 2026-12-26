import * as THREE from 'three';
import type { OtherCat } from '../net/OtherCat';
import type { Player } from '../net/protocol';

const SEEN_WITHIN = 45;

/** Names above the other cats, and a short list of where everyone is. */
export class Company {
  private readonly names = document.createElement('div');
  private readonly list = document.createElement('ul');
  private readonly tags = new Map<number, HTMLElement>();
  private readonly at = new THREE.Vector3();
  private shown = '';

  constructor(parent: HTMLElement) {
    this.names.className = 'names';
    this.list.className = 'company';
    parent.append(this.names, this.list);
  }

  setVisible(visible: boolean): void {
    this.names.hidden = this.list.hidden = !visible;
  }

  /** `placeOf` names the part of the scene at a point; `elsewhere` says where someone is who is not in this one. */
  update(others: ReadonlyMap<number, OtherCat>, camera: THREE.PerspectiveCamera, me: THREE.Vector3, placeOf: (x: number, z: number) => string, elsewhere: (player: Player) => string | null): void {
    const { clientWidth: w, clientHeight: h } = this.names;
    for (const [id, tag] of this.tags) {
      if (others.has(id)) continue;
      tag.remove();
      this.tags.delete(id);
    }
    const lines: string[] = [];
    for (const [id, { player, position, latest }] of others) {
      let tag = this.tags.get(id);
      if (!tag) {
        tag = document.createElement('p');
        this.names.append(tag);
        this.tags.set(id, tag);
      }
      if (tag.textContent !== player.name) tag.textContent = player.name;
      const far = camera.position.distanceTo(position);
      this.at.copy(position);
      this.at.y += 0.5;
      this.at.project(camera);
      tag.hidden = !latest || this.at.z > 1 || far > SEEN_WITHIN;
      tag.style.transform = `translate(${((this.at.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((0.5 - this.at.y * 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`;
      const away = elsewhere(player);
      if (away !== null) lines.push(`${player.name}\n${player.away ? 'away' : away}`);
      if (away !== null || !latest) continue;
      const metres = Math.round(me.distanceTo(position) / 5) * 5;
      const where = player.away ? 'away' : `${placeOf(position.x, position.z)}${metres >= 10 ? `, ${metres} m` : ''}`;
      lines.push(`${player.name}\n${where}`);
    }
    const key = lines.join('\n');
    if (key === this.shown) return;
    this.shown = key;
    this.list.replaceChildren(...lines.map((line) => {
      const [name, where] = line.split('\n');
      const row = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = name!;
      row.append(strong, ` ${where}`);
      return row;
    }));
  }
}
