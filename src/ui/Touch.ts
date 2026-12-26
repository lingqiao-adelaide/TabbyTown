import type { Input } from '../engine/Input';
import type { PlayAction } from '../modes/PlayMode';

const NS = 'http://www.w3.org/2000/svg';
const icon = (path: string): SVGSVGElement => {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(NS, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
};
const PAW = 'M12 12.5c-2.8 0-5 2.6-5 4.8 0 1.6 1.2 2.4 2.6 2.4 1 0 1.6-.4 2.4-.4s1.4.4 2.4.4c1.4 0 2.6-.8 2.6-2.4 0-2.2-2.2-4.8-5-4.8zM5.2 9.4v2M9.3 5.6v2.4M14.7 5.6v2.4M18.8 9.4v2';
const BUTTONS: { action: PlayAction; name: string; path: string; hold?: boolean }[] = [
  { action: 'jump', name: 'Jump', path: 'M12 19V6M6 11.5 12 5.5l6 6', hold: true },
  { action: 'use', name: 'Use', path: 'M8 12.5V6.2a1.6 1.6 0 0 1 3.2 0V11m0-1.2V4.8a1.6 1.6 0 0 1 3.2 0V11m0-3.6a1.6 1.6 0 0 1 3.2 0V15c0 3.3-2.2 5.5-5.4 5.5-2.6 0-3.9-1-5.1-3L4.9 14a1.5 1.5 0 0 1 2.5-1.6L8 13.200' },
  { action: 'pick', name: 'Pick up or drop', path: 'M12 4v9M8 9.500l4 4 4-4M5 14.500V19h14v-4.500' },
  { action: 'swat', name: 'Swat', path: PAW },
  { action: 'meow', name: 'Meow', path: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11' },
];
/** How far the thumb moves the stick, and from which share of that the cat runs. */
const REACH = 56;
const RUNS_FROM = 0.92;
/** Turning by touch is done with short strokes. */
const TURN = 2.1;

export interface TouchActions {
  onPause(): void;
  onPanel(): void;
}

/** Playing without a keyboard: a stick under the left thumb, looking about with the right one, and buttons. */
export class Touch {
  /** Whether the last thing used was the screen. */
  active = matchMedia('(pointer: coarse)').matches;
  onChange: (() => void) | null = null;
  private readonly root = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly knob = document.createElement('i');
  private readonly sneak: HTMLButtonElement;
  private walking: { id: number; x: number; y: number } | null = null;
  private looking: { id: number; x: number; y: number } | null = null;
  private visible = false;

  constructor(parent: HTMLElement, private readonly input: Input<PlayAction>, actions: TouchActions) {
    this.root.className = 'touch';
    this.stick.className = 'stick';
    this.stick.append(this.knob);
    this.root.append(this.stick);
    const pad = document.createElement('div');
    pad.className = 'pad';
    for (const { action, name, path, hold } of BUTTONS) {
      const button = this.button(name, path, action);
      button.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        input.tap(action, true);
        if (!hold) input.tap(action, false);
      });
      const up = () => hold && input.tap(action, false);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => button.addEventListener(type, up));
      pad.append(button);
    }
    this.sneak = this.button('Sneak', 'M3 16.500c3-5 6-6 9-6s6 1 9 6M7 19.500h10', 'sneak');
    this.sneak.setAttribute('aria-pressed', 'false');
    this.sneak.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const on = this.sneak.getAttribute('aria-pressed') !== 'true';
      this.sneak.setAttribute('aria-pressed', String(on));
      input.tap('sneak', on);
    });
    pad.append(this.sneak);
    const top = document.createElement('div');
    top.className = 'top';
    const view = this.button('Close or wide view', 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9.500 12h5', 'view');
    view.addEventListener('click', () => {
      input.tap('view', true);
      input.tap('view', false);
    });
    const bag = this.button('Status and inventory', 'M6 8.500h12l1 11H5zM9 8.500V7a3 3 0 0 1 6 0v1.500', 'panel');
    bag.addEventListener('click', () => actions.onPanel());
    const pause = this.button('Pause', 'M9 6v12M15 6v12', 'pause');
    pause.addEventListener('click', () => actions.onPause());
    top.append(view, bag, pause);
    [view, bag, pause].forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));
    this.root.append(pad, top);
    parent.append(this.root);

    this.root.addEventListener('pointerdown', (e) => this.down(e));
    this.root.addEventListener('pointermove', (e) => this.move(e));
    (['pointerup', 'pointercancel'] as const).forEach((type) => this.root.addEventListener(type, (e) => this.up(e)));
    // No zooming, selecting or menus while playing.
    ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'dblclick'].forEach((type) => this.root.addEventListener(type, (e) => {
      if (type !== 'touchstart' || !(e.target as Element).closest('button')) e.preventDefault();
    }, { passive: false }));

    window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.use(true), { capture: true });
    window.addEventListener('mousemove', (e) => (Math.abs(e.movementX) + Math.abs(e.movementY) > 3 && !matchMedia('(pointer: coarse)').matches) && this.use(false));
    window.addEventListener('keydown', (e) => !(e.target instanceof HTMLInputElement) && this.use(false));
    this.refresh();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.release();
    this.refresh();
  }

  private use(touch: boolean): void {
    if (this.active === touch) return;
    this.active = touch;
    if (!touch) this.release();
    this.refresh();
    this.onChange?.();
  }

  private refresh(): void {
    this.root.hidden = !this.visible || !this.active;
    document.documentElement.classList.toggle('touching', this.active);
  }

  private release(): void {
    this.walking = this.looking = null;
    this.input.stick.x = this.input.stick.y = 0;
    this.stick.classList.remove('on');
    this.sneak.setAttribute('aria-pressed', 'false');
    this.input.tap('run', false);
    this.input.tap('sneak', false);
    this.input.tap('jump', false);
  }

  private down(e: PointerEvent): void {
    const { width, height } = this.root.getBoundingClientRect();
    const { clientX: x, clientY: y, pointerId: id } = e;
    if (!this.walking && x < width * 0.45 && y > height * 0.25) {
      this.walking = { id, x, y };
      this.stick.style.left = `${x}px`;
      this.stick.style.top = `${y}px`;
      this.stick.classList.add('on');
      this.push(0, 0);
    } else if (!this.looking) this.looking = { id, x, y };
    else return;
    // A tap may be over before it can be held on to.
    try {
      this.root.setPointerCapture(id);
    } catch { /* over already */ }
  }

  private move(e: PointerEvent): void {
    const { walking, looking } = this;
    if (walking?.id === e.pointerId) this.push(e.clientX - walking.x, e.clientY - walking.y);
    if (looking?.id === e.pointerId) {
      this.input.look((e.clientX - looking.x) * TURN, (e.clientY - looking.y) * TURN);
      [looking.x, looking.y] = [e.clientX, e.clientY];
    }
  }

  private up(e: PointerEvent): void {
    if (this.looking?.id === e.pointerId) this.looking = null;
    if (this.walking?.id !== e.pointerId) return;
    this.walking = null;
    this.stick.classList.remove('on');
    this.push(0, 0);
  }

  private push(dx: number, dy: number): void {
    const far = Math.hypot(dx, dy);
    const share = Math.min(1, far / REACH);
    const [x, y] = far ? [dx / far, dy / far] : [0, 0];
    this.knob.style.transform = `translate(${x * share * REACH}px, ${y * share * REACH}px)`;
    // A small dead middle, then slowly up to a full walk; right at the edge the cat runs.
    const speed = share < 0.12 ? 0 : Math.min(1, 0.25 + share * 0.9);
    this.input.stick.x = x * speed;
    this.input.stick.y = -y * speed;
    this.input.tap('run', share >= RUNS_FROM);
    this.stick.classList.toggle('run', share >= RUNS_FROM);
  }

  private button(name: string, path: string, kind: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = kind;
    button.setAttribute('aria-label', name);
    button.append(icon(path));
    return button;
  }
}
