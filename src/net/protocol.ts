import type { CatAction } from '../player/CatView';
import type { CatState } from '../player/CatController';
import type { ObjectDef } from '../scene/schema';
import type { PersonState } from '../npc/Person';
import type { CarState } from '../npc/Car';
import type { DogState } from '../npc/Dog';
import type { WorldSave } from '../systems/CatLife';

/** Where the room server listens, on the same address as the game. */
export const ROOMS_PATH = '/rooms';
/** Where games are kept, and how long the codes for them are. */
export const SAVES_PATH = '/saves';
export const SAVE_CODE = 12;
/** A game as the server keeps it. `rev` counts how often it was saved. */
export interface KeptSave {
  rev: number;
  save: unknown;
}
/** Milliseconds between signs of life from the server. */
export const PULSE = 5000;
/** Seconds a player who lost the connection has to come back before their cat goes home. */
export const COME_BACK = 45;
export const MAX_PLAYERS = 4;
export const CODE_LENGTH = 5;
export const NAME_LENGTH = 16;

/** What a player chooses about their cat. */
export interface Looks {
  name: string;
  coat: string;
  /** Which home it lives in, counted from 0. In a room no two cats share one, so this can be a wish. */
  home: number;
}
export interface Player extends Looks {
  id: number;
  /** The scene their cat is in; empty while it is on the way. */
  scene: string;
  /** Counts arrivals in the room: of two cats in a scene, the lower one was there first. */
  since: number;
  /** Their window is hidden, so their game stands still. */
  away: boolean;
}

/** What a player says to the server. */
export type ToServer =
  | ({ t: 'create' } & Looks)
  | ({ t: 'join'; room: string } & Looks)
  /** After a lost connection: this is still the same player. */
  | { t: 'back'; room: string; key: string }
  | ({ t: 'looks' } & Looks)
  | { t: 'away'; on: boolean }
  /** The cat came into a scene, or left one (empty). */
  | { t: 'place'; scene: string }
  /** Passed on to one player, or to everyone else. `scene` is where the speaker is. */
  | { t: 'say'; to?: number; scene: string; word: Word };

export type RoomError = 'no-room' | 'full' | 'bad' | 'busy';

/** What the server says to a player. */
export type FromServer =
  | {
    t: 'joined'; room: string; you: number; players: Player[]; keeper: number;
    /** Who can tell what the scenes look like; null for the first player. */
    source: number | null;
    /** Addresses other computers can use. */
    addresses: string[];
    /** For coming back after a lost connection. Nobody else gets to see it. */
    key: string;
  }
  | { t: 'back'; players: Player[]; keeper: number }
  /** Says only that the server is still there. */
  | { t: 'pulse' }
  | { t: 'players'; players: Player[]; keeper: number }
  | { t: 'error'; why: RoomError }
  | { t: 'said'; from: number; scene: string; word: Word };

/** One moment of somebody's cat. */
export interface CatMoment {
  /** The sender's clock, in milliseconds. */
  at: number;
  feet: [number, number, number];
  heading: number;
  state: CatState;
  speed: number;
  rise: number;
  landing: number;
  sneaking: boolean;
  shift: number;
  tailRoom: number;
  action: CatAction | null;
  /** The object or person the action is about. */
  target: string | null;
  actionTime: number;
  company: number;
  sinceSwat: number;
  sinceMeow: number;
  sleepy: number;
  mouth: string | null;
  worn: string | null;
  /** Lies in a faint, rather than asleep. */
  fainted?: boolean;
}

/** Place, turn and speed of a loose object; the last number is 1 once it lies still. */
export type PropMoment = [id: string, ...numbers: number[]];

/** What players tell each other. Most of it is about the scene they are in, and only for those who are there too. */
export type Word =
  | { k: 'cat'; cat: CatMoment }
  | { k: 'props'; props: PropMoment[] }
  | { k: 'added'; def: ObjectDef }
  | { k: 'gone'; id: string; broken: boolean }
  | { k: 'levels'; levels: Record<string, number> }
  | { k: 'people'; people: Record<string, PersonState> }
  /** Dogs moved by this player's game, or handed over by it. */
  | { k: 'dogs'; dogs: Record<string, DogState> }
  /** The traffic, from the game that drives it. */
  | { k: 'cars'; cars: CarState[] }
  /** Which player's game moves each person. */
  | { k: 'drivers'; drivers: Record<string, number> }
  /** Everything this player carries, so it is not lost when they leave. */
  | { k: 'bag'; items: { id: string; prefab: string }[] }
  | { k: 'meow'; sad: boolean }
  /** How a scene looks now, for those elsewhere: someone has to know once nobody is there. */
  | { k: 'left'; scene: string; world: WorldSave }
  /** For newcomers to the room: how all scenes were left. */
  | { k: 'worlds?' }
  | { k: 'worlds'; worlds: Record<string, WorldSave>; hours: number }
  /** The keeper's clock, which everyone follows. */
  | { k: 'time'; hours: number }
  /** For newcomers to a scene: how it is at this moment. */
  | { k: 'world?' }
  | { k: 'world'; world: WorldSave; hours: number; people: Record<string, PersonState>; drivers: Record<string, number>; dogs: Record<string, DogState>; cars: CarState[] };
