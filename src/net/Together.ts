import * as THREE from 'three';
import { EventBus } from '../engine/EventBus';
import { Layer, type Physics, type Vec3 } from '../engine/Physics';
import type { PlayMode } from '../modes/PlayMode';
import type { Person, PersonState } from '../npc/Person';
import type { Dog, Prey } from '../npc/Dog';
import type { CatPose, CatView } from '../player/CatView';
import type { Entity } from '../scene/Entity';
import type { ObjectDef } from '../scene/schema';
import type { World } from '../scene/World';
import type { WorldSave } from '../systems/CatLife';
import type { SaveFile } from '../systems/Save';
import type { Target } from '../systems/Interaction';
import type { Line } from './Connection';
import { OtherCat } from './OtherCat';
import { COME_BACK } from './protocol';
import type { CatMoment, FromServer, Looks, Player, PropMoment, RoomError, Word } from './protocol';

/** Seconds between messages of each kind. */
const EVERY = { cat: 1 / 20, dogs: 1 / 20, cars: 1 / 8, props: 1 / 20, people: 1 / 10, slow: 1 / 4, time: 3, left: 10 };
/** How near a cat must be to take over a loose object, or a person. */
const TOUCH = 0.5;
const CHAT = 3.5;
/** Another cat must be this much nearer before a person turns to it. */
const LOYAL = 0.6;
/** Cats are kept this far apart, measured between lines down their backs. */
const APART = 0.17;
const HALF_BACK = 0.15;
const WAIT_FOR_WORLD = 8000;
/** What this game put down so recently that the others may not have heard of it, in milliseconds. */
const RECENT = 20_000;
/** Words that matter wherever one is; all others are about the speaker's scene. */
const EVERYWHERE: ReadonlySet<Word['k']> = new Set(['bag', 'time', 'left', 'worlds?', 'worlds'] as const);

export interface TogetherEvents {
  /** Someone came, left or changed, or the room itself opened or closed. */
  changed: undefined;
  news: { text: string };
  meow: { sad: boolean; at: Vec3 };
  crash: { at: Vec3 };
}
export type JoinProblem = RoomError | 'no-world' | 'lost';
export interface Room {
  code: string;
  you: number;
  addresses: string[];
}

const finite = (list: unknown, length: number): list is number[] =>
  Array.isArray(list) && list.length === length && list.every((n) => Number.isFinite(n));
const cap = (n: number, most = 99) => (Number.isFinite(n) ? Math.round(Math.min(n, most) * 1000) / 1000 : most);

/**
 * Playing in one world with others. Every player's game runs its own cat. Loose objects
 * and people are run by the game of whoever is nearest, and shown by all the others.
 * Players can be in different scenes: each scene is shared by those who are in it, and
 * everyone remembers how the others were left.
 */
export class Together {
  readonly events = new EventBus<TogetherEvents>();
  readonly others = new Map<number, OtherCat>();
  private readonly bags = new Map<number, { id: string; prefab: string }[]>();
  room: Room | null = null;
  players: Player[] = [];
  /** The scene this player shares; empty while on the way. */
  scene = '';
  /** The player whose clock and saved game count. */
  private keeper = 0;
  private line: Line | null = null;
  /** The connection broke, and this game is trying to get it back. The world stands still meanwhile. */
  lost = false;
  /** Shows the server that this is still the same player. */
  private key = '';
  /** Opens another line after a break; without it, a lost connection ends the game together. */
  again: (() => Promise<Line>) | null = null;
  /** Back in the room, but not yet told how the scene is now. */
  private catchingUp = false;
  private hidden = false;
  private recent: { def: ObjectDef; time: number }[] = [];
  /** Whether this game has joined the room for good. */
  private joined = false;
  /** Whether the scene is shared by now, not only loaded. */
  private ready = false;
  /** Set while doing what someone else's game already did. */
  private echo = false;
  private early: { from: number; word: Word }[] = [];
  private entered: ((problem?: JoinProblem) => void) | null = null;
  private arrived: (() => void) | null = null;
  /** Where to go first in a new room. */
  private wish = '';
  /** My own last arrival, to tell old news about it from new. */
  private lastSince = 0;
  /** Who was asked how this scene is, or how all of them are. */
  private asked = 0;
  /** How the scenes are in the room that is being joined. */
  private inherited: Record<string, WorldSave> | null = null;
  /** How this scene was left while this player was on the way in. */
  private news: WorldSave | null = null;
  private sentLeft = '';
  private readonly models = new Map<number, Promise<void>>();
  /** The last scene each player was in. */
  private readonly whereabouts = new Map<number, string>();
  /** Whose game moves each object that is on the move. */
  private readonly owners = new Map<string, number>();
  private readonly sentProps = new Map<string, number[]>();
  private readonly sentPeople = new Map<string, string>();
  private readonly knownFills = new Map<string, number>();
  private drivers: Record<string, number> = {};
  private readonly sentDogs = new Map<string, string>();
  private sentBag = '';
  private readonly wait = { cat: 0, dogs: 0, cars: 0, props: 0, people: 0, slow: 0, time: 0, left: 0 };

  constructor(
    private readonly mode: PlayMode, private readonly world: World, private readonly physics: Physics,
    private readonly makeCat: () => Promise<CatView>,
    /** How each scene was when it was last left. */
    private readonly worlds: Map<string, WorldSave> = new Map(),
    private readonly now: () => number = () => performance.now(),
    /** What a scene is called in a sentence. */
    private readonly nameOf: (scene: string) => string = (scene) => scene,
  ) {}

  /** This player as the room knows them. */
  get me(): Player | undefined {
    return this.players.find((p) => p.id === this.room?.you);
  }

  get online(): boolean {
    return this.room !== null && this.joined;
  }

  /**
   * Opens a room (`code` null) or joins one, with `scene` loaded.
   * Resolves once that is shared, or with what went wrong.
   */
  enter(line: Line, scene: string, code: string | null, looks: Looks): Promise<JoinProblem | undefined> {
    this.line = line;
    this.wish = scene;
    line.onMessage = (message) => this.hear(message);
    line.onClose = () => this.drop();
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.close('no-world'), WAIT_FOR_WORLD);
      this.entered = (problem) => {
        clearTimeout(timer);
        this.entered = null;
        resolve(problem);
      };
      line.send(code === null ? { t: 'create', ...looks } : { t: 'join', room: code, ...looks });
    });
  }

  /** The cat goes out of the scene, which looks like this now. Call before another one is loaded. */
  leave(left: WorldSave): void {
    if (!this.room) return;
    if (this.ready) this.say({ k: 'left', scene: this.scene, world: left });
    this.part();
    this.line?.send({ t: 'place', scene: '' });
  }

  /** The cat has come into a scene that was just loaded. Resolves once it is shared with those who are there. */
  arrive(scene: string): Promise<void> {
    if (!this.room) return Promise.resolve();
    return new Promise((resolve) => {
      // Without an answer, what was last heard of the scene has to do.
      const timer = setTimeout(() => this.begin(), WAIT_FOR_WORLD);
      this.arrived = () => {
        clearTimeout(timer);
        this.arrived = null;
        resolve();
      };
      this.settleIn(scene);
    });
  }

  setLooks(looks: Looks): void {
    this.line?.send({ t: 'looks', ...looks });
  }

  setAway(on: boolean): void {
    this.hidden = on;
    if (this.lost) return;
    this.line?.send({ t: 'away', on });
  }

  /** Run before the game's own step. */
  before(): void {
    if (this.ready && !this.mode.life.action) this.makeRoom();
  }

  /** Run after the game's own step: tells the others what changed. */
  after(dt: number): void {
    if (!this.ready || this.lost) return;
    if (this.due('cat', dt)) this.say({ k: 'cat', cat: this.moment() });
    if (this.due('props', dt)) this.shareProps();
    if (this.due('people', dt)) this.sharePeople();
    if (this.due('dogs', dt)) this.shareDogs();
    if (this.due('cars', dt) && this.lead === this.room!.you && this.mode.traffic.list.length) this.say({ k: 'cars', cars: this.mode.traffic.states() });
    if (this.due('time', dt) && this.keeper === this.room!.you) this.say({ k: 'time', hours: this.mode.clock.total });
    if (this.due('slow', dt)) {
      this.shareFills();
      this.shareBag();
      if (this.lead === this.room!.you) this.assignPeople();
    }
    if (this.due('left', dt)) this.shareScene();
  }

  render(dt: number, eye: THREE.Vector3): void {
    const now = this.now();
    for (const other of this.others.values()) other.render(now, dt, eye);
  }

  /** What the others carry goes to the den in the saved game, so it is not lost when they leave. */
  withBags(save: Omit<SaveFile, 'version'>): Omit<SaveFile, 'version'> {
    const carried = [...this.bags.values()].flat();
    if (!carried.length) return save;
    const ids = new Set(carried.map((i) => i.id));
    const { life } = save;
    return {
      ...save,
      life: {
        ...life,
        usedUp: life.usedUp.filter((id) => !ids.has(id)),
        inventory: { ...life.inventory, den: [...life.inventory.den, ...carried] },
      },
    };
  }

  /** A free place near a point, away from the other cats. */
  freePlace([x, y, z]: readonly number[]): [number, number, number] {
    for (let ring = 0; ring < 4; ring++) {
      for (let i = 0; i < (ring ? 8 : 1); i++) {
        const angle = (i / 8) * Math.PI * 2;
        const at = { x: x! + Math.sin(angle) * ring * 0.6, y: y!, z: z! + Math.cos(angle) * ring * 0.6 };
        const near = [...this.others.values()].some(({ latest }) => latest && Math.hypot(latest.feet[0] - at.x, latest.feet[2] - at.z) < 0.55);
        const box = { x: 0.45, y: 0.26, z: 0.45 };
        const solid = Layer.structure | Layer.furniture | Layer.prop;
        if (!near && !this.physics.touchesBox({ ...at, y: at.y + 0.2 }, box, 0, solid)) return [at.x, at.y, at.z];
      }
    }
    return [x!, y!, z!];
  }

  // --- Losing the connection and getting it back ---

  private drop(): void {
    if (!this.joined || !this.again) return this.close('lost');
    if (this.line) this.line.onMessage = this.line.onClose = null;
    this.lost = true;
    this.catchingUp = false;
    this.events.emit('changed', undefined);
    void this.comeBack(this.room!, this.now() + COME_BACK * 1000);
  }

  private async comeBack(room: Room, until: number): Promise<void> {
    for (let pause = 400; ; pause = Math.min(4000, pause * 1.7)) {
      await new Promise((resolve) => setTimeout(resolve, pause));
      const line = await this.again!().catch(() => null);
      if (this.room !== room || !this.lost) return line?.close(); // left by themselves meanwhile
      if (line) {
        this.line = line;
        line.onMessage = (message) => this.hear(message);
        line.onClose = () => this.drop();
        return line.send({ t: 'back', room: room.code, key: this.key });
      }
      if (this.now() > until) return this.close('lost');
    }
  }

  /** The server knows this player again. What was missed has to be caught up with. */
  private resume(): void {
    const { me } = this;
    if (!this.ready) {
      // It broke on the way from one scene to another.
      this.catchUp();
      if (this.scene) this.settleIn(this.scene);
      else this.line!.send({ t: 'place', scene: '' });
      return;
    }
    const [other] = this.inScene(this.scene).filter((p) => p !== me && !p.away);
    if (!other) return this.catchUp();
    this.catchingUp = true;
    this.ask(other.id, { k: 'world?' });
    const { line } = this;
    setTimeout(() => this.catchingUp && this.line === line && this.catchUp(), WAIT_FOR_WORLD / 2);
  }

  /** `now` is how the scene has become. Without it, nobody else was there to change anything. */
  private catchUp(now?: Extract<Word, { k: 'world' }>): void {
    this.catchingUp = this.lost = false;
    if (now) {
      const { inventory } = this.mode.life;
      const mine = this.recent.filter(({ def, time }) => this.now() - time < RECENT && this.world.get(def.id));
      this.begin(now);
      this.echo = false; // from here on the others should hear of it
      // Picked up or put down just before the break, so that nobody was told.
      inventory.all().forEach(({ id }) => this.world.get(id) && this.world.remove(id));
      const gone = new Set([...now.world.usedUp, ...now.world.known]);
      mine.forEach(({ def }) => !this.world.get(def.id) && !gone.has(def.id) && this.world.addObject(def));
    }
    [this.sentPeople, this.sentDogs, this.sentProps, this.knownFills].forEach((m) => m.clear());
    this.sentBag = this.sentLeft = '';
    this.line!.send({ t: 'away', on: this.hidden });
    this.events.emit('changed', undefined);
  }

  // --- Coming and going ---

  private hear(message: FromServer): void {
    switch (message.t) {
      case 'error':
        return this.close(message.why);
      case 'joined': {
        this.key = message.key;
        this.room = { code: message.room, you: message.you, addresses: message.addresses };
        this.keeper = message.keeper;
        this.players = message.players;
        this.meet(message.players);
        if (message.source === null) return this.settleIn(this.wish);
        this.inherited = {};
        return this.ask(message.source, { k: 'worlds?' });
      }
      case 'back':
        this.keeper = message.keeper;
        this.greet(message.players);
        return this.resume();
      case 'pulse':
        return;
      case 'players':
        this.keeper = message.keeper;
        this.greet(message.players);
        this.findHost();
        return this.events.emit('changed', undefined);
      case 'said':
        return this.listen(message.from, message.scene, message.word);
    }
  }

  private settleIn(scene: string): void {
    this.scene = scene;
    this.asked = 0;
    this.lastSince = this.me?.since ?? 0;
    this.line!.send({ t: 'place', scene });
  }

  private ask(to: number, word: Word): void {
    this.asked = to;
    this.line!.send({ t: 'say', to, scene: this.scene, word });
  }

  /** Whoever was in the scene first tells the others how it is. The first one simply begins. */
  private findHost(): void {
    if (this.ready || !this.room) return;
    if (!this.scene) {
      // Whoever was asked about all scenes left before answering.
      if (this.inherited && this.asked && !this.players.some((p) => p.id === this.asked)) this.ask(this.keeper, { k: 'worlds?' });
      return;
    }
    const { me } = this;
    if (me?.scene !== this.scene || me.since <= this.lastSince) return; // the server has not heard yet
    const first = this.inScene(this.scene)[0]!;
    if (first.id === me.id) this.begin();
    else if (first.id !== this.asked) this.ask(first.id, { k: 'world?' });
  }

  /** Players in a scene, in the order they came. */
  private inScene(scene: string): Player[] {
    return this.players.filter((p) => p.scene === scene).sort((a, b) => a.since - b.since);
  }

  /** The player whose game looks after everything in this scene that nobody is near. */
  private get lead(): number {
    const here = this.inScene(this.scene);
    return (here.find((p) => !p.away) ?? here[0])?.id ?? this.room!.you;
  }

  /** From here on, what happens here is shared. `now` is how the scene is, if someone was there to tell. */
  private begin(now?: Extract<Word, { k: 'world' }>): void {
    const { life, people } = this.mode;
    const guest = this.inherited;
    const world = now?.world ?? this.news ?? (guest && (guest[this.scene] ?? life.saveWorld()));
    if (world) {
      this.echo = true;
      life.visit(world, guest !== null);
      this.echo = false;
      if (now) this.mode.clock.set(now.hours);
      people.settle();
    }
    if (now) {
      this.drivers = now.drivers;
      this.leadPeople(now.people, () => true);
      this.mode.dogs.hear(now.dogs ?? {}, 0, true);
      this.mode.traffic.hear(now.cars ?? [], true);
    }
    if (guest) {
      this.worlds.clear();
      Object.entries(guest).forEach(([id, how]) => this.worlds.set(id, how));
    }
    this.inherited = this.news = null;
    this.ready = this.joined = true;
    life.tag = `${this.room!.you}-`;
    life.decides = (entity) => this.decides(entity);
    life.taken = (target) => this.taken(target);
    people.leads = (person) => this.driver(person) === this.room!.you;
    people.company = (person) => {
      const other = this.others.get(this.driver(person));
      return other?.latest ? other : null;
    };
    Object.assign(this.mode.dogs, {
      me: this.room!.you, present: (id: number) => this.present(id), lead: () => this.lead,
      others: () => this.prey(), onHandover: (dog: Dog) => this.say({ k: 'dogs', dogs: { [dog.def.id]: dog.state() } }),
    });
    this.mode.rubbish.leads = () => this.lead === this.room!.you;
    Object.assign(this.mode.traffic, { me: this.room!.you, others: () => this.prey(), leads: () => this.lead === this.room!.you });
    life.fills.forEach((level, id) => this.knownFills.set(id, level));
    this.world.onAdded = (def) => {
      if (this.echo) return;
      this.owners.set(def.id, this.room!.you);
      this.recent = [...this.recent.filter((r) => this.now() - r.time < RECENT), { def, time: this.now() }];
      this.say({ k: 'added', def });
    };
    this.world.onRemoved = (entity) => {
      this.owners.delete(entity.id);
      this.sentProps.delete(entity.id);
      if (!this.echo) this.say({ k: 'gone', id: entity.id, broken: life.isBroken(entity.id) });
    };
    const { early } = this;
    this.early = [];
    early.forEach(({ from, word }) => this.listen(from, this.scene, word));
    this.entered?.();
    this.arrived?.();
    this.events.emit('changed', undefined);
  }

  /** Stops sharing the scene. */
  private part(): void {
    this.ready = false;
    this.scene = '';
    this.early = [];
    this.drivers = {};
    this.news = null;
    this.sentLeft = '';
    [this.owners, this.sentProps, this.sentPeople, this.sentDogs, this.knownFills].forEach((m) => m.clear());
    this.world.onAdded = this.world.onRemoved = null;
    this.others.forEach((other) => other.hide());
  }

  /** Ends playing together. The game carries on alone. */
  close(why: JoinProblem = 'lost'): void {
    const { line } = this;
    if (!line) return;
    this.line = line.onMessage = line.onClose = null;
    line.close();
    const wasOnline = this.online;
    this.room = null;
    this.part();
    this.joined = this.echo = this.lost = this.catchingUp = false;
    this.recent = [];
    this.key = '';
    this.players = [];
    this.inherited = null;
    this.sentBag = '';
    [...this.others.keys()].forEach((id) => this.forgetCat(id));
    this.bags.clear();
    const { life, people } = this.mode;
    life.decides = people.leads = () => true;
    life.taken = () => false;
    people.company = () => null;
    const { dogs } = this.mode;
    Object.assign(dogs, { me: 0, present: (id: number) => id === 0, lead: () => 0, others: () => [], onHandover: null });
    dogs.list.forEach((dog) => dog.settle());
    Object.assign(this.mode.traffic, { me: 0, others: () => [], leads: () => true });
    this.mode.rubbish.leads = () => true;
    this.entered?.(why);
    this.arrived?.();
    if (wasOnline) this.events.emit('news', { text: 'The room is closed. You are on your own now.' });
    this.events.emit('changed', undefined);
  }

  private greet(players: Player[]): void {
    const before = new Map(this.players.map((p) => [p.id, p]));
    this.players = players;
    for (const { id, name, scene } of before.values()) {
      if (players.some((p) => p.id === id)) continue;
      this.events.emit('news', { text: `${name} went home.` });
      this.keepBag(id, scene);
      this.forgetCat(id);
    }
    const fresh = players.filter((p) => !before.has(p.id));
    fresh.forEach((p) => this.events.emit('news', { text: `${p.name} is here.` }));
    for (const p of players) {
      const was = before.get(p.id);
      // On the way: say goodbye now, or say where they went once they are there.
      if (!was || p.id === this.room?.you || was.scene === p.scene || !p.scene) continue;
      if (this.whereabouts.get(p.id) && this.whereabouts.get(p.id) !== p.scene) this.events.emit('news', { text: p.scene === this.scene ? `${p.name} is here.` : `${p.name} went to ${this.nameOf(p.scene)}.` });
    }
    players.forEach((p) => p.scene && this.whereabouts.set(p.id, p.scene));
    this.meet(players);
    // Newcomers have not heard any of this yet.
    if (fresh.length) this.sentBag = this.sentLeft = '';
    if (players.some((p) => p.scene === this.scene && p.since !== before.get(p.id)?.since)) [this.sentPeople, this.sentDogs].forEach((m) => m.clear());
    for (const [id, owner] of this.owners) if (!this.present(owner)) this.owners.delete(id);
  }

  private meet(players: Player[]): void {
    for (const player of players) {
      if (player.id === this.room?.you) continue;
      const known = this.others.get(player.id);
      if (known) known.update(player);
      else if (!this.models.has(player.id)) this.models.set(player.id, this.bring(player.id));
    }
  }

  private async bring(id: number): Promise<void> {
    const { room } = this;
    const view = await this.makeCat();
    const player = this.players.find((p) => p.id === id);
    if (!player || this.room !== room) return view.dispose(); // gone again meanwhile
    this.others.set(id, new OtherCat(player, view, this.physics, (prefab) => (this.world.hasPrefab(prefab) ? this.world.visual(prefab) : null)));
  }

  private forgetCat(id: number): void {
    this.others.get(id)?.dispose();
    this.others.delete(id);
    this.models.delete(id);
    this.bags.delete(id);
    this.whereabouts.delete(id);
  }

  /** Someone left with things in their mouth or pouch: put those down where they were, or keep them in the den. */
  private keepBag(id: number, scene: string): void {
    const items = this.bags.get(id);
    if (!items || !this.joined) return;
    const other = this.others.get(id);
    if (!other?.latest || !this.ready || scene !== this.scene) {
      if (this.keeper === this.room?.you && !this.inScene(scene).length) this.mode.life.inventory.den.push(...items);
      return;
    }
    if (this.lead !== this.room?.you) return;
    const [x, y, z] = other.latest.feet;
    items.forEach((item, i) => {
      if (this.world.get(item.id) || !this.world.hasPrefab(item.prefab)) return;
      this.mode.life.noteAdded(item.id);
      this.world.addObject({ id: item.id, prefab: item.prefab, position: [x + Math.sin(i * 2) * 0.12, y + 0.1 + i * 0.05, z + Math.cos(i * 2) * 0.12] });
    });
  }

  // --- Listening ---

  private listen(from: number, scene: string, word: Word): void {
    const always = EVERYWHERE.has(word.k);
    if (!always && scene !== this.scene) return;
    if (!this.ready && !always && word.k !== 'world' && word.k !== 'cat') {
      this.early.push({ from, word });
      return;
    }
    this.echo = true;
    try {
      this.understand(from, word);
    } finally {
      this.echo = false;
    }
  }

  private understand(from: number, word: Word): void {
    const { life, people } = this.mode;
    switch (word.k) {
      case 'cat': {
        const { cat } = word;
        const numbers = [cat.at, cat.heading, cat.speed, cat.rise, cat.landing, cat.shift, cat.tailRoom, cat.actionTime, cat.company, cat.sinceSwat, cat.sinceMeow, cat.sleepy];
        if (finite(cat.feet, 3) && finite(numbers, 12)) this.others.get(from)?.receive(cat, this.now());
        return;
      }
      case 'bag': {
        if (Array.isArray(word.items)) this.bags.set(from, word.items.filter((i) => typeof i?.id === 'string' && this.world.hasPrefab(i.prefab)).slice(0, 60));
        return;
      }
      case 'props':
        return word.props.forEach((prop) => this.moveProp(from, prop));
      case 'added':
        return this.add(from, word.def);
      case 'gone': {
        // Two cats took the same thing at the same moment: the first in the room keeps it.
        if (life.inventory.mouth?.id === word.id && from < this.room!.you) life.inventory.release();
        const entity = this.world.get(word.id);
        if (!entity?.prefabId || !loose(entity)) return;
        const at = { ...entity.body.translation() };
        life.noteRemoved(entity, word.broken);
        this.world.remove(word.id);
        if (word.broken) this.events.emit('crash', { at });
        return;
      }
      case 'levels':
        for (const [id, level] of Object.entries(word.levels)) {
          if (!Number.isFinite(level)) continue;
          life.fill(id, level);
          this.knownFills.set(id, life.fills.get(id) ?? level);
        }
        return;
      case 'people':
        return this.leadPeople(word.people, (person) => this.driver(person) === from);
      case 'dogs':
        return this.mode.dogs.hear(word.dogs, from);
      case 'cars':
        if (from === this.lead) this.mode.traffic.hear(word.cars);
        return;
      case 'drivers':
        if (from === this.lead) this.drivers = word.drivers;
        return;
      case 'time':
        // Small differences do not matter, and correcting them would make the sun jump.
        if (from === this.keeper && Math.abs(word.hours - this.mode.clock.total) > 0.02) this.mode.clock.set(word.hours);
        return;
      case 'meow': {
        const feet = this.others.get(from)?.latest?.feet;
        if (feet) this.events.emit('meow', { sad: !!word.sad, at: { x: feet[0], y: feet[1], z: feet[2] } });
        return;
      }
      case 'world?':
        return this.line!.send({
          t: 'say', to: from, scene: this.scene,
          word: { k: 'world', world: life.saveWorld(true), hours: this.mode.clock.total, drivers: this.drivers, people: Object.fromEntries(people.list.map((p) => [p.def.id, p.state()])), dogs: this.mode.dogs.states(), cars: this.mode.traffic.states() },
        });
      case 'world':
        if (this.catchingUp) this.catchUp(word);
        else if (!this.ready) this.begin(word);
        return;
      case 'left':
        this.worlds.set(word.scene, word.world);
        if (!this.ready && word.scene === this.scene) this.news = word.world;
        return;
      case 'worlds?':
        return this.line!.send({
          t: 'say', to: from, scene: this.scene,
          word: { k: 'worlds', worlds: { ...Object.fromEntries(this.worlds), ...(this.ready && { [this.scene]: life.saveWorld() }) }, hours: this.mode.clock.total },
        });
      case 'worlds':
        if (this.joined || !this.inherited || this.scene) return;
        this.inherited = word.worlds;
        this.mode.clock.set(word.hours);
        return this.settleIn(this.wish);
    }
  }

  private add(from: number, def: ObjectDef): void {
    const { life } = this.mode;
    if (typeof def?.id !== 'string' || !this.world.hasPrefab(def.prefab) || !finite(def.position, 3) || this.world.get(def.id)) return;
    life.noteAdded(def.id);
    this.world.addObject({ id: def.id, prefab: def.prefab, position: def.position, rotation: Number(def.rotation) || 0 });
    this.owners.set(def.id, from);
  }

  private moveProp(from: number, [id, ...n]: PropMoment): void {
    const entity = this.world.get(id);
    if (!entity?.prefabId || !entity.body.isDynamic() || !finite(n, 11)) return;
    if (this.owners.get(id) === this.room!.you && this.closest(entity) === this.room!.you) return;
    const { body } = entity;
    body.setTranslation({ x: n[0]!, y: n[1]!, z: n[2]! }, true);
    body.setRotation({ x: n[3]!, y: n[4]!, z: n[5]!, w: n[6]! }, true);
    body.setLinvel({ x: n[7]!, y: n[8]!, z: n[9]! }, true);
    if (n[10]) {
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      body.sleep();
      this.owners.delete(id);
    } else this.owners.set(id, from);
    this.sentProps.set(id, n.slice(0, 7));
  }

  private leadPeople(states: Record<string, PersonState>, believe: (person: Person) => boolean): void {
    for (const person of this.mode.people.list) {
      const state = states[person.def.id];
      if (state && believe(person)) person.lead(state);
    }
  }

  // --- Telling ---

  private say(word: Word): void {
    if (this.players.length > 1) this.line?.send({ t: 'say', scene: this.scene, word });
  }

  /** Lets the others hear this player's cat. */
  meow(sad: boolean): void {
    if (this.ready) this.say({ k: 'meow', sad });
  }

  private due(kind: keyof typeof EVERY, dt: number): boolean {
    if ((this.wait[kind] -= dt) > 0) return false;
    this.wait[kind] += EVERY[kind];
    return true;
  }

  private moment(): CatMoment {
    const { cat, life } = this.mode;
    const pose: CatPose = this.mode.pose;
    const { action, inventory } = life;
    const { x, y, z } = cat.feet;
    return {
      at: Math.round(this.now()), feet: [cap(x, 1e4), cap(y, 1e4), cap(z, 1e4)], heading: cap(cat.heading, 1e4), state: cat.state,
      speed: cap(cat.speed), rise: cap(cat.verticalSpeed), landing: cap(cat.landingSpeed), sneaking: cat.sneaking,
      shift: action?.kind === 'scratch' ? 0 : cap(cat.bodyShift), tailRoom: cap(cat.tailRoom), action: life.showing,
      target: action?.target?.entity.id ?? null, actionTime: cap(action?.time ?? 0, 1e6), company: pose.company,
      sinceSwat: cap(life.sinceSwat), sinceMeow: cap(life.sinceMeow), sleepy: cap(life.sleepy),
      mouth: inventory.mouth?.prefab ?? null, worn: inventory.worn?.prefab ?? null, fainted: life.faint !== null,
    };
  }

  private shareProps(): void {
    const { you } = this.room!;
    const props: PropMoment[] = [];
    for (const entity of this.world.all()) {
      const { id, body } = entity;
      if (!entity.prefabId || !body.isDynamic() || !body.isEnabled()) continue;
      const still = body.isSleeping();
      const mine = this.owners.get(id) === you;
      if (still && !mine) continue;
      if (!mine && !this.claims(entity)) continue;
      const p = body.translation();
      const q = body.rotation();
      const v = body.linvel();
      const place = [p.x, p.y, p.z, q.x, q.y, q.z, q.w];
      const last = this.sentProps.get(id);
      const moved = !last || place.some((n, i) => Math.abs(n - last[i]!) > 0.002);
      if (!moved && !(still && mine)) continue;
      this.sentProps.set(id, place);
      if (still) this.owners.delete(id);
      else this.owners.set(id, you);
      props.push([id, ...[...place, v.x, v.y, v.z].map((n) => Math.round(n * 1e4) / 1e4), still ? 1 : 0]);
    }
    if (props.length) this.say({ k: 'props', props });
  }

  /** An object moves and nobody here looks after it, or this cat is right at it. */
  private claims(entity: Entity): boolean {
    const owner = this.owners.get(entity.id);
    if (this.closest(entity) !== this.room!.you) return false;
    if (owner === undefined) return true;
    const at = entity.body.translation();
    const { feet } = this.mode.cat;
    return Math.hypot(at.x - feet.x, at.z - feet.z) < TOUCH;
  }

  private decides(entity: Entity): boolean {
    return (this.owners.get(entity.id) ?? this.closest(entity)) === this.room!.you;
  }

  private sharePeople(): void {
    const people: Record<string, PersonState> = {};
    for (const person of this.mode.people.list) {
      if (this.driver(person) !== this.room!.you) {
        this.sentPeople.delete(person.def.id);
        continue;
      }
      const state = person.state();
      for (const key of ['x', 'z', 'heading', 'speed'] as const) state[key] = Math.round(state[key] * 1000) / 1000;
      const text = JSON.stringify(state);
      if (this.sentPeople.get(person.def.id) === text) continue;
      this.sentPeople.set(person.def.id, text);
      people[person.def.id] = state;
    }
    if (Object.keys(people).length) this.say({ k: 'people', people });
  }

  private shareDogs(): void {
    const { list } = this.mode.dogs;
    const mine = list.filter((dog) => dog.driver === this.room!.you && this.sentDogs.get(dog.def.id) !== this.gist(dog));
    if (!mine.length) return;
    mine.forEach((dog) => this.sentDogs.set(dog.def.id, this.gist(dog)));
    this.say({ k: 'dogs', dogs: Object.fromEntries(mine.map((dog) => [dog.def.id, dog.state()])) });
  }

  /** What matters about a dog: while this stays the same there is nothing to tell. */
  private gist(dog: Dog): string {
    const { time: _, ...rest } = dog.state();
    return JSON.stringify(rest);
  }

  /** The other cats here, as a dog sees them. */
  private prey(): Prey[] {
    const list: Prey[] = [];
    for (const [id, { latest }] of this.others) {
      if (!latest || !this.present(id)) continue;
      const [x, y, z] = latest.feet;
      list.push({ id, x, y, z, speed: latest.speed, sneaking: latest.sneaking, still: latest.fainted === true });
    }
    return list;
  }

  private shareFills(): void {
    const levels: Record<string, number> = {};
    for (const [id, level] of this.mode.life.fills) {
      const known = this.knownFills.get(id);
      if (known !== undefined && Math.abs(known - level) < 0.5 && (level > 0) === (known > 0)) continue;
      this.knownFills.set(id, level);
      levels[id] = level;
    }
    if (Object.keys(levels).length) this.say({ k: 'levels', levels });
  }

  /** Tells those elsewhere how this scene is, so it is not lost if this game suddenly ends. */
  private shareScene(): void {
    if (this.lead !== this.room!.you || this.players.every((p) => p.scene === this.scene)) return;
    const world = this.mode.life.saveWorld();
    const text = JSON.stringify(world);
    if (text === this.sentLeft) return;
    this.sentLeft = text;
    this.say({ k: 'left', scene: this.scene, world });
  }

  private shareBag(): void {
    const items = this.mode.life.inventory.all();
    const text = JSON.stringify(items);
    if (text === this.sentBag) return;
    this.sentBag = text;
    this.say({ k: 'bag', items });
  }

  // --- Who looks after what ---

  /** In this scene, with the game running. */
  private present(id: number): boolean {
    return this.players.some((p) => p.id === id && !p.away && p.scene === this.scene);
  }

  /** Every cat that is really there, with its place. */
  private cats(): { id: number; x: number; y: number; z: number; busyWith: string | null }[] {
    const { cat, life } = this.mode;
    const kind = life.action?.kind;
    const list = [{ id: this.room!.you, ...cat.feet, busyWith: kind === 'pet' || kind === 'sleep' ? life.action!.target?.entity.id ?? null : null }];
    for (const [id, { latest }] of this.others) {
      if (!latest || !this.present(id)) continue;
      const [x, y, z] = latest.feet;
      list.push({ id, x, y, z, busyWith: latest.action === 'pet' || latest.action === 'sleep' ? latest.target : null });
    }
    return list;
  }

  private closest(entity: Entity): number {
    const at = entity.body.translation();
    let best = this.room!.you;
    let nearest = Infinity;
    for (const cat of this.cats()) {
      const far = Math.hypot(cat.x - at.x, cat.y - at.y, cat.z - at.z);
      if (far < nearest) [best, nearest] = [cat.id, far];
    }
    return best;
  }

  private driver(person: Person): number {
    const id = this.drivers[person.def.id];
    return id !== undefined && this.present(id) ? id : this.lead;
  }

  /** The first one here decides whom each person pays attention to. */
  private assignPeople(): void {
    const cats = this.cats();
    const next: Record<string, number> = {};
    for (const person of this.mode.people.list) {
      const { id } = person.def;
      const now = this.driver(person);
      const stroked = cats.filter((c) => c.busyWith === id);
      const near = (cat: (typeof cats)[number]) => Math.hypot(cat.x - person.position.x, cat.z - person.position.z) - (cat.id === now ? LOYAL : 0);
      const [first] = stroked.length ? stroked : cats.filter((c) => near(c) < CHAT).sort((a, b) => near(a) - near(b));
      const chosen = stroked.some((c) => c.id === now) ? now : first?.id;
      if (chosen !== undefined && chosen !== this.lead) next[id] = chosen;
    }
    if (JSON.stringify(next) === JSON.stringify(this.drivers)) return;
    this.drivers = next;
    this.say({ k: 'drivers', drivers: next });
  }

  /** One lap, one bed place, one pair of hands: for one cat at a time. */
  private taken({ action, entity, component, spot }: Target): boolean {
    for (const { latest, player } of this.others.values()) {
      if (!latest?.action || !this.present(player.id)) continue;
      const together = (action === 'pet' || (action === 'sleep' && component.name !== undefined));
      if (together && latest.target === entity.id) return true;
      const [x, y, z] = latest.feet;
      if ((action === 'sleep' || action === 'toilet') && Math.hypot(x - spot.x, z - spot.z) < 0.45 && Math.abs(y - spot.y) < 0.3) return true;
    }
    return false;
  }

  /** Moves this cat aside where it would stand inside another one. */
  private makeRoom(): void {
    const { cat } = this.mode;
    let [px, pz] = [0, 0];
    for (const other of this.others.values()) {
      if (!other.latest || Math.abs(other.position.y - cat.feet.y) > 0.24) continue;
      const [ox, oz] = [Math.sin(other.heading), Math.cos(other.heading)];
      let deepest = 0;
      let away = { x: 0, z: 0 };
      for (const along of [-1, -0.5, 0, 0.5, 1]) {
        const x = cat.feet.x + Math.sin(cat.heading) * along * HALF_BACK - other.position.x;
        const z = cat.feet.z + Math.cos(cat.heading) * along * HALF_BACK - other.position.z;
        const t = THREE.MathUtils.clamp(x * ox + z * oz, -HALF_BACK, HALF_BACK);
        const [dx, dz] = [x - ox * t, z - oz * t];
        const far = Math.hypot(dx, dz);
        if (APART - far <= deepest) continue;
        deepest = APART - far;
        // Exactly on top of each other: the cats step to opposite sides.
        const side = this.room!.you < other.player.id ? 1 : -1;
        away = far > 0.001 ? { x: dx / far, z: dz / far } : { x: oz * side, z: -ox * side };
      }
      px += away.x * deepest;
      pz += away.z * deepest;
    }
    const long = Math.hypot(px, pz);
    const scale = long > 0.09 ? 0.09 / long : 1;
    cat.giveWay.x = px * scale;
    cat.giveWay.z = pz * scale;
  }
}

const loose = (entity: Entity) => entity.body.isDynamic() || /^puddle-/.test(entity.id);
