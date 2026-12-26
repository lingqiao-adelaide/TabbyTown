import { ITEMS } from '../config/items';
import { LIFE, NEEDS, type Need } from '../config/life';
import { ACTION_LABELS, type CatLife } from '../systems/CatLife';
import { sunAt, type Clock } from '../systems/Clock';
import { NEED_NAMES, heartIcon, needIcon } from './icons';

const SAY_SECONDS = 3.5;

/** What is on screen during play: needs, prompts, messages and the dark of sleep. */
export class Hud {
  private readonly root = document.createElement('div');
  private readonly needs = new Map<Need | 'health', HTMLElement>();
  private readonly prompts = document.createElement('div');
  private readonly message = document.createElement('p');
  private readonly dark = document.createElement('div');
  private readonly clock = document.createElement('div');
  private readonly time = document.createElement('span');
  private messageLeft = 0;
  private shown = '';

  /** A prompt was tapped; `key` is the one it stands for. */
  onTap: ((key: string) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root.className = 'hud';
    this.dark.className = 'dark';
    const list = document.createElement('div');
    list.className = 'needs';
    for (const need of ['health', ...NEEDS] as const) {
      const name = need === 'health' ? 'Health' : NEED_NAMES[need];
      const el = document.createElement('div');
      el.className = 'need';
      el.setAttribute('role', 'meter');
      el.setAttribute('aria-label', name);
      el.append(need === 'health' ? heartIcon() : needIcon(need));
      list.append(el);
      this.needs.set(need, el);
    }
    this.prompts.className = 'prompts';
    this.message.className = 'message';
    this.message.setAttribute('role', 'status');
    this.clock.className = 'clock';
    this.clock.append(document.createElement('i'), this.time);
    this.root.append(this.clock, list, this.prompts, this.message);
    parent.append(this.dark, this.root);
  }

  say(text: string): void {
    this.message.textContent = text;
    this.message.classList.add('on');
    this.messageLeft = SAY_SECONDS;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(life: CatLife, dt: number, clock: Clock): void {
    this.tell(clock);
    if (this.messageLeft > 0 && (this.messageLeft -= dt) <= 0) this.message.classList.remove('on');
    for (const [need, el] of this.needs) {
      const { status } = life;
      const health = need === 'health';
      const value = Math.round(health ? status.health : status.needs[need]);
      if (health) el.hidden = value >= 100; // only worth showing when something is wrong
      if (el.dataset.value === String(value)) continue;
      el.dataset.value = String(value);
      el.setAttribute('aria-valuenow', String(value));
      el.style.setProperty('--level', `${value}%`);
      el.classList.toggle('low', health ? status.weak : status.isLow(need));
    }
    this.dark.classList.toggle('on', life.asleep);
    this.dark.classList.toggle('weak', life.status.weak && !life.faint);
    this.dark.classList.toggle('out', life.faint !== null && life.faint.left > LIFE.faint.dizzy - 0.4);

    const lines = this.promptLines(life);
    const key = lines.flat().join('|');
    if (key === this.shown) return;
    this.shown = key;
    this.prompts.replaceChildren(...lines.map(([k, text]) => {
      const line = document.createElement('span');
      const cap = document.createElement('kbd');
      cap.textContent = k;
      line.append(cap, text);
      line.addEventListener('pointerdown', () => this.onTap?.(k));
      return line;
    }));
  }

  /** Day, time, and the sun or the moon. */
  private tell(clock: Clock): void {
    const text = `Day ${clock.day + 1}, ${clock.text}`;
    if (this.time.textContent === text) return;
    this.time.textContent = text;
    this.clock.classList.toggle('night', sunAt(clock.hour).height < 0);
  }

  private targetLine({ target }: CatLife, held?: string): string {
    const { action, component } = target!;
    const name = component.name as string | undefined; // set for people
    if (action === 'pet') return held ? `Give ${held.toLowerCase()} to ${name}` : `Say hello to ${name}`;
    if (action === 'bin' && held) return `Throw the ${held.toLowerCase()} in the bin`;
    if (action === 'sleep' && name) return `Curl up in ${name}'s lap`;
    return ACTION_LABELS[action];
  }

  private promptLines(life: CatLife): [string, string][] {
    if (life.faint) return [];
    if (life.action) return [['E', life.asleep ? 'Wake up' : 'Stop']];
    const lines: [string, string][] = [];
    const { mouth } = life.inventory;
    const held = mouth && ITEMS[mouth.prefab];
    if (life.target) lines.push(['E', this.targetLine(life, held?.name)]);
    else if (held?.use) lines.push(['E', `${held.use.label} ${held.name.toLowerCase()}`]);
    if (life.item) lines.push(['F', `Pick up ${ITEMS[life.item.prefabId!]?.name.toLowerCase() ?? 'this'}`]);
    if (life.atDen) lines.push(['Tab', 'Open den']);
    return lines;
  }
}
