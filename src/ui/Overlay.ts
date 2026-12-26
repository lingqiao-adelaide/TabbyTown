export interface SceneLink {
  id: string;
  name: string;
  current: boolean;
}

export interface Settings {
  relaxed: boolean;
  sound: boolean;
  onChange: (settings: { relaxed: boolean; sound: boolean }) => void;
  onReset: () => void;
}

const KEYS: [string, string][] = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look around'],
  ['Shift', 'Run'],
  ['C', 'Sneak'],
  ['Space', 'Jump, hold for higher'],
  ['E', 'Use, eat, sleep, say hello'],
  ['Click', 'Swat with a paw'],
  ['F', 'Pick up or drop'],
  ['R', 'Put in pouch (1-8 takes out)'],
  ['Q', 'Meow'],
  ['Tab', 'Status and inventory'],
  ['V', 'Close or wide view'],
  ['Esc', 'Pause'],
];

const TOUCHES: [string, string][] = [
  ['Left thumb', 'Move; push to the edge to run'],
  ['Right thumb', 'Drag to look around'],
  ['Arrow', 'Jump, hold for higher'],
  ['Hand', 'Use, eat, sleep, say hello'],
  ['Down arrow', 'Pick up or drop'],
  ['Paw', 'Swat'],
  ['Loudspeaker', 'Meow'],
  ['Low arch', 'Sneak, tap again to stop'],
  ['Bag', 'Status and inventory'],
];

/** Start and pause screen. */
export class Overlay {
  private readonly root = document.createElement('div');
  private readonly button = document.createElement('button');

  constructor(parent: HTMLElement, links: SceneLink[], onPlay: () => void, settings: Settings, sections: HTMLElement[] = []) {
    this.root.className = 'overlay';
    const panel = document.createElement('div');
    panel.className = 'panel';
    const title = document.createElement('h1');
    title.textContent = 'House Cat';
    const list = (rows: [string, string][], kind: string) => {
      const keys = document.createElement('dl');
      keys.className = kind;
      for (const [key, action] of rows) {
        const dt = document.createElement('dt');
        dt.textContent = key;
        const dd = document.createElement('dd');
        dd.textContent = action;
        keys.append(dt, dd);
      }
      return keys;
    };
    const help = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Controls';
    help.append(summary, list(KEYS, 'by-key'), list(TOUCHES, 'by-touch'));
    this.button.textContent = 'Play';
    this.button.addEventListener('click', onPlay);
    const nav = document.createElement('nav');
    for (const link of links) {
      const a = document.createElement('a');
      a.href = `?scene=${encodeURIComponent(link.id)}`;
      a.textContent = link.name;
      if (link.current) a.setAttribute('aria-current', 'page');
      nav.append(a);
    }
    const credit = document.createElement('small');
    const link = (text: string, href: string) => {
      const a = document.createElement('a');
      Object.assign(a, { textContent: text, href, target: '_blank', rel: 'noopener' });
      return a;
    };
    credit.append(
      'Cat: \u201cOrange Tabby\u201d by ', link('vinish.dev', 'https://vinish.dev/free-3d-models/'), ', ',
      link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
      ', modified. Scenery: ', link('Poly Haven', 'https://polyhaven.com'), '. People: ',
      link('Microsoft Rocketbox', 'https://github.com/microsoft/Microsoft-Rocketbox'), ' (MIT). Cars: ', link('Mint', 'https://mint.gg/free-realistic-3d-car-models'), '.',
    );
    const options = document.createElement('div');
    options.className = 'options';
    const check = (text: string, checked: boolean) => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = checked;
      box.addEventListener('change', () => settings.onChange({ relaxed: relaxed.checked, sound: sound.checked }));
      label.append(box, text);
      options.append(label);
      return box;
    };
    const relaxed = check('Relaxed: needs never drop', settings.relaxed);
    const sound = check('Sound', settings.sound);
    const reset = document.createElement('button');
    reset.className = 'quiet';
    reset.textContent = 'Start over';
    reset.addEventListener('click', () => {
      // Asks once more, because this deletes the saved game.
      if (reset.dataset.sure) return settings.onReset();
      reset.dataset.sure = 'yes';
      reset.textContent = 'Delete saved game and start over?';
    });
    reset.addEventListener('blur', () => {
      delete reset.dataset.sure;
      reset.textContent = 'Start over';
    });
    options.append(reset);
    panel.append(title, ...sections.slice(0, 1), this.button, ...sections.slice(1), help, options, nav, credit);
    this.root.append(panel);
    parent.append(this.root);
    if (!localStorage.getItem('played')) help.open = true;
    this.button.focus();
  }

  show(): void {
    this.root.hidden = false;
    this.button.textContent = 'Resume';
    this.button.focus();
  }

  hide(): void {
    this.root.hidden = true;
    localStorage.setItem('played', 'yes');
    this.button.blur();
  }
}
