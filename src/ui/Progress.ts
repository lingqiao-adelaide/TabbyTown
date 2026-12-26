import { showCode, type CloudState } from '../net/CloudSave';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** Copies a text, and says so on the button for a moment. */
export function copyButton(text: () => string, label: string): HTMLButtonElement {
  const button = el('button', label, 'quiet');
  button.type = 'button';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text());
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select and copy it';
    }
    setTimeout(() => (button.textContent = label), 1800);
  });
  return button;
}

/** The part of the menu about saved games. */
export class Progress {
  readonly root = el('section', '', 'progress');
  private readonly told = el('p');
  private readonly problem = el('p', '', 'problem');

  /** `onLoad` goes on with the game that has this code; false if there is none, null if the server is away. */
  constructor(onLoad: (code: string) => Promise<boolean | null>) {
    const other = el('details');
    const form = el('form', '', 'join');
    const label = el('label', 'Save code ');
    const code = el('input', '', 'save-code');
    Object.assign(code, { type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 20 });
    label.append(code);
    const go = el('button', 'Load', 'second');
    form.append(label, go);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.problem.textContent = '';
      go.disabled = true;
      const done = await onLoad(code.value);
      go.disabled = false;
      if (!done) this.problem.textContent = done === null ? 'The server cannot be reached just now. Try again in a moment.' : 'There is no game with that code. Check the letters.';
    });
    this.problem.setAttribute('role', 'alert');
    other.append(el('summary', 'Load a game from another device'), el('p', 'It takes the place of the game on this device.'), form, this.problem);
    this.root.append(el('h2', 'Your progress'), this.told, other);
  }

  update(code: string | null, state: CloudState): void {
    if (!code) {
      this.told.textContent = 'The game saves itself on this device. Once you have played a little you get a save code here, to go on elsewhere.';
      return;
    }
    this.told.replaceChildren(
      state === 'waiting' ? 'Saved on this device; the copy online follows when the server can be reached. ' : 'The game saves itself. ',
      'To go on with it on another device, use this save code there. Keep it to yourself: ', el('strong', showCode(code), 'save'), ' ', copyButton(() => showCode(code), 'Copy'),
    );
  }

  /** Another device went on with this game. */
  overtaken(): void {
    const button = el('button', 'Continue that game', 'second');
    button.addEventListener('click', () => location.reload());
    this.told.replaceChildren('You have played this game on another device in the meantime. What you do here now is not saved. ', button);
  }
}
