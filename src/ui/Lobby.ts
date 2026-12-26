import { COATS } from '../config/coats';
import { CODE_LENGTH, MAX_PLAYERS, NAME_LENGTH, type Looks, type Player } from '../net/protocol';
import { copyButton } from './Progress';
import type { JoinProblem, Room } from '../net/Together';

/** Choices for where to start, besides the places in the scene. */
export const AT_HOME = '';
export const LEFT_OFF = '*';

export interface LobbyActions {
  onLooks(looks: Looks): void;
  /** `code` is null to open a new room. Resolves with what went wrong, if anything. */
  onEnter(code: string | null): Promise<JoinProblem | 'no-server' | undefined>;
  onLeave(): void;
  /** AT_HOME, LEFT_OFF or the name of a place. */
  onStart(place: string): void;
}

const PROBLEMS: Record<JoinProblem | 'no-server', string> = {
  'no-room': 'There is no room with that ID. Check the letters, and that the other player still has the game open.',
  full: `That room is full. ${MAX_PLAYERS} cats can play together.`,
  'no-world': 'The other game did not answer. Try again.',
  'no-server': 'The room server cannot be reached just now. Try again in a moment.',
  lost: 'The connection was lost. Try again.',
  busy: 'Too many tries, or too many rooms just now. Wait a minute and try again.',
  bad: 'That did not work. Reload the page and try again.',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** The parts of the menu for choosing a cat and playing with others. */
export class Lobby {
  /** Name and coat. */
  readonly cat = el('section', '', 'your-cat');
  /** Opening, joining and leaving a room. */
  readonly rooms = el('section', '', 'rooms');
  private readonly name = el('input');
  private readonly pictures = new Map<string, HTMLElement>();
  private readonly out = el('div');
  private readonly inside = el('div');
  private readonly problem = el('p', '', 'problem');
  private readonly code = el('input');
  private readonly home = el('select');
  private readonly start = el('label', 'Start at ');
  private readonly buttons: HTMLButtonElement[] = [];
  private coat: string;

  constructor(looks: Looks, private readonly homes: string[], places: string[], resumable: boolean, invited: string | null, private readonly actions: LobbyActions) {
    this.coat = looks.coat;
    this.buildCat(looks, places, resumable);
    this.buildRooms(invited);
  }

  get looks(): Looks {
    return { name: this.name.value.trim(), coat: this.coat, home: Number(this.home.value) || 0 };
  }

  /** Once the game is on, the cat is where it is. */
  hideStart(): void {
    this.start.hidden = true;
  }

  /** Shows a real picture of a coat once it has been drawn. */
  setPicture(coat: string, url: string): void {
    const holder = this.pictures.get(coat);
    if (holder) holder.style.backgroundImage = `url(${url})`;
  }

  /** Switches between "not in a room" and the room itself. */
  update(room: Room | null, players: Player[]): void {
    this.homes.forEach((name, i) => {
      const owner = players.find((p) => p.home === i);
      const option = this.home.options[i]!;
      option.disabled = owner !== undefined && owner.id !== room?.you;
      option.textContent = option.disabled ? `${name} (${owner!.name} lives here)` : name;
      if (owner && !option.disabled) this.home.value = String(i);
    });
    this.out.hidden = room !== null;
    this.inside.hidden = room === null;
    if (!room) return;
    const head = el('h2', 'Room ID ');
    head.append(el('strong', room.code, 'code'));
    const share = el('p');
    if (room.addresses.length) {
      share.append('Others on this network open ');
      room.addresses.forEach((address, i) => share.append(i ? ' or ' : '', el('span', `${address}/?room=${room.code}`, 'address')));
    } else if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) share.append('Only this computer can join now. For others, stop the game and start it with ', el('code', 'npm run lan'), '.');
    else {
      const link = `${location.origin}/?room=${room.code}`;
      share.append('Send your friends this link: ', el('span', link, 'address'), ' ', copyButton(() => link, 'Copy'));
    }
    const list = el('ul', '', 'players');
    for (const p of players) {
      const row = el('li');
      const dot = el('span', '', 'dot');
      dot.style.background = COATS[p.coat]?.fur?.[1] ?? '#c9742f';
      row.append(dot, p.name, el('small', [this.homes[p.home], p.id === room.you ? 'you' : p.away ? 'away' : ''].filter(Boolean).join(', ')));
      list.append(row);
    }
    const leave = el('button', 'Leave the room', 'quiet');
    leave.addEventListener('click', () => this.actions.onLeave());
    this.inside.replaceChildren(head, share, list, leave);
  }

  private buildCat(looks: Looks, places: string[], resumable: boolean): void {
    const label = el('label', 'Name ');
    Object.assign(this.name, { type: 'text', maxLength: NAME_LENGTH, value: looks.name, autocomplete: 'off', placeholder: 'Your cat\u2019s name' });
    this.name.addEventListener('change', () => this.actions.onLooks(this.looks));
    label.append(this.name);
    const coats = el('div', '', 'coats');
    coats.setAttribute('role', 'radiogroup');
    coats.setAttribute('aria-label', 'Coat');
    for (const [id, coat] of Object.entries(COATS)) {
      const choice = el('label');
      const radio = el('input');
      Object.assign(radio, { type: 'radio', name: 'coat', value: id, checked: id === looks.coat });
      radio.addEventListener('change', () => {
        this.coat = id;
        this.actions.onLooks(this.looks);
      });
      const picture = el('span', '', 'picture');
      picture.style.backgroundColor = coat.fur?.[1] ?? '#c9742f';
      this.pictures.set(id, picture);
      choice.append(radio, picture, el('span', coat.name));
      coats.append(choice);
    }
    const row = el('div', '', 'row');
    row.append(label);
    if (this.homes.length) {
      const home = el('label', 'Home ');
      this.home.append(...this.homes.map((name, i) => new Option(name, String(i))));
      this.home.value = String(looks.home);
      this.home.addEventListener('change', () => this.actions.onLooks(this.looks));
      home.append(this.home);
      const start = el('select');
      start.append(new Option('My home', AT_HOME), ...(resumable ? [new Option('Where I left off', LEFT_OFF)] : []), ...places.map((p) => new Option(p, p)));
      start.addEventListener('change', () => this.actions.onStart(start.value));
      this.start.append(start);
      row.append(home, this.start);
    }
    this.cat.append(row, coats);
  }

  private buildRooms(invited: string | null): void {
    const create = el('button', 'Create a room', 'second');
    create.type = 'button';
    create.addEventListener('click', () => void this.enter(null));

    const join = el('form', '', 'join');
    const id = el('label', 'Room ID ');
    Object.assign(this.code, { type: 'text', maxLength: CODE_LENGTH, value: invited ?? '', autocomplete: 'off', spellcheck: false, className: 'code' });
    id.append(this.code);
    const go = el('button', 'Join', 'second');
    join.append(id, go);
    join.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = this.code.value.trim().toUpperCase();
      if (code.length === CODE_LENGTH) void this.enter(code);
      else this.fail(`A room ID has ${CODE_LENGTH} letters.`);
    });
    this.buttons.push(create, go);
    this.problem.setAttribute('role', 'alert');
    const row = el('div', '', 'row');
    row.append(create, join);
    this.out.append(el('h2', 'Play together'), row, this.problem);
    this.rooms.append(this.out, this.inside);
    this.inside.hidden = true;
  }

  private async enter(code: string | null): Promise<void> {
    this.fail('');
    this.buttons.forEach((b) => (b.disabled = true));
    const problem = await this.actions.onEnter(code);
    this.buttons.forEach((b) => (b.disabled = false));
    if (problem) this.fail(PROBLEMS[problem]);
  }

  private fail(text: string): void {
    this.problem.textContent = text;
  }
}
