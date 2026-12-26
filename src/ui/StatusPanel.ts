import { ITEMS } from '../config/items';
import { CONDITIONS, NEEDS, partOf } from '../config/life';
import type { People } from '../npc/People';
import type { CatLife } from '../systems/CatLife';
import type { Item } from '../systems/Inventory';
import { NEED_NAMES, heartIcon, needIcon } from './icons';

const MOODS = { happy: 'Happy', content: 'Content', grumpy: 'Grumpy' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** Tab: needs, mood and conditions on the left, belongings on the right. */
export class StatusPanel {
  private readonly root = el('div', '', 'overlay');
  private readonly status = el('section');
  private readonly things = el('section');

  constructor(parent: HTMLElement, private readonly life: CatLife, private readonly people: People, onClose: () => void) {
    const panel = el('div', '', 'panel wide');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Status and inventory');
    const close = el('button', 'Back to being a cat');
    close.addEventListener('click', onClose);
    const columns = el('div', '', 'columns');
    columns.append(this.status, this.things);
    panel.append(columns, close);
    this.root.append(panel);
    this.root.hidden = true;
    parent.append(this.root);
  }

  show(): void {
    this.draw();
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  private draw(): void {
    const { status, inventory, atDen } = this.life;
    const needs = el('ul', '', 'levels');
    for (const need of ['health', ...NEEDS] as const) {
      const health = need === 'health';
      const value = Math.round(health ? status.health : status.needs[need]);
      const row = el('li', '', (health ? status.weak : status.isLow(need)) ? 'low' : '');
      const bar = el('span', '', 'bar');
      bar.style.setProperty('--level', `${value}%`);
      row.append(health ? heartIcon() : needIcon(need), el('span', health ? 'Health' : NEED_NAMES[need]), bar, el('span', String(value), 'number'));
      needs.append(row);
    }
    const conditions = el('ul', '', 'conditions');
    for (const name of status.conditions.keys()) {
      const row = el('li');
      row.append(el('strong', CONDITIONS[name].name), ` ${CONDITIONS[name].note}`);
      conditions.append(row);
    }
    const part = partOf(this.life.hour());
    this.status.replaceChildren(el('h2', `Mood: ${MOODS[status.mood]}`), el('p', `${part.name}. ${part.feeling}`), needs, conditions, ...this.friends());

    const mouth = el('div', '', 'item-row');
    this.fill(mouth, inventory.mouth, 'Nothing in your mouth', [
      ['Use', () => this.life.useItem(), !!(inventory.mouth && ITEMS[inventory.mouth.prefab]?.use)],
      ['To pouch', () => inventory.stash(), !!(inventory.mouth && ITEMS[inventory.mouth.prefab]?.size === 'small')],
      ['To den', () => inventory.storeInDen(), atDen && !!inventory.mouth],
    ]);
    const parts: HTMLElement[] = [el('h2', 'Mouth'), mouth];
    if (inventory.worn) {
      const worn = el('div', '', 'item-row');
      this.fill(worn, inventory.worn, '', [['Take off', () => inventory.takeOff(), !inventory.mouth]]);
      parts.push(el('h2', 'Wearing'), worn);
    }
    const pouch = el('div', '', 'slots');
    inventory.pouch.forEach((item, i) => pouch.append(this.slot(item, String(i + 1), () => inventory.take(i))));
    parts.push(el('h2', 'Collar pouch'), pouch);
    if (atDen) {
      const den = el('div', '', 'slots');
      inventory.den.forEach((item, i) => den.append(this.slot(item, '', () => inventory.takeFromDen(i))));
      parts.push(el('h2', 'Den'), inventory.den.length ? den : el('p', 'Empty. Bring something here in your mouth to keep it.'));
    }
    this.things.replaceChildren(...parts);
  }

  /** People the cat has met, fondest first. */
  private friends(): HTMLElement[] {
    const met = this.people.list.filter((p) => p.met).sort((a, b) => b.friendship - a.friendship);
    if (!met.length) return [];
    const list = el('ul', '', 'friends');
    for (const person of met) {
      const row = el('li');
      row.append(el('strong', person.who.name), el('span', person.bond), el('small', [person.who.about, this.people.whereabouts(person)].filter(Boolean).join('. Now: ')));
      list.append(row);
    }
    return [el('h2', 'People you know'), list];
  }

  private fill(row: HTMLElement, item: Item | null, empty: string, actions: [string, () => void, boolean][]): void {
    if (!item) {
      row.append(el('p', empty));
      return;
    }
    const text = el('p');
    text.append(el('strong', ITEMS[item.prefab]?.name ?? item.prefab), ` ${ITEMS[item.prefab]?.description ?? ''}`);
    row.append(text);
    for (const [label, run, shown] of actions) if (shown) row.append(this.button(label, run));
  }

  private slot(item: Item | null, number: string, run: () => void): HTMLElement {
    const def = item && ITEMS[item.prefab];
    const button = this.button(def?.name ?? '', run, 'slot');
    button.disabled = !item;
    if (def) button.title = def.description;
    if (number) button.prepend(el('small', number));
    return button;
  }

  private button(label: string, run: () => void, className = 'quiet'): HTMLButtonElement {
    const button = el('button', label, className);
    button.addEventListener('click', () => {
      run();
      this.draw();
    });
    return button;
  }
}
