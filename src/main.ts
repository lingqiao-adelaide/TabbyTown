import './ui/style.css';
import * as THREE from 'three';
import { ITEMS } from './config/items';
import { COATS, DEFAULT_COAT, coatOf } from './config/coats';
import { DAY } from './config/day';
import { LIFE, type Harm } from './config/life';
import { TUNING } from './config/tuning';
import { CLINIC, DEFAULT_SCENE, createMaterials, createPrefabs, loadScene, sceneIds, sceneName } from './content';
import { Assets } from './engine/Assets';
import { EventBus } from './engine/EventBus';
import { Input } from './engine/Input';
import { Loop } from './engine/Loop';
import { Physics } from './engine/Physics';
import { Renderer } from './engine/Renderer';
import type { SkyPhoto } from './engine/Sky';
import { Sound } from './engine/Sound';
import { PLAY_KEYS, PlayMode, type PlayAction, type PlayEvents } from './modes/PlayMode';
import { connect } from './net/Connection';
import type { Looks } from './net/protocol';
import { Together } from './net/Together';
import { ContactShadow } from './player/ContactShadow';
import type { CatView } from './player/CatView';
import type { DoorDef, MarkerDef, SceneFile } from './scene/schema';
import { RiggedCat } from './player/RiggedCat';
import { StandInCat } from './player/StandInCat';
import { Lamps } from './scene/Lamps';
import { World } from './scene/World';
import type { LifeEvents, WorldSave } from './systems/CatLife';
import { wind } from './scene/structures/grass';
import { CatSounds } from './systems/CatSounds';
import { sunAt } from './systems/Clock';
import { Save } from './systems/Save';
import { Company } from './ui/Company';
import { Curtain } from './ui/Curtain';
import { drawCoats } from './ui/coatPictures';
import { DebugPanel } from './ui/DebugPanel';
import { Hud } from './ui/Hud';
import { AT_HOME, LEFT_OFF, Lobby } from './ui/Lobby';
import { Overlay } from './ui/Overlay';
import { Splash } from './content/Splash';
import { Toss } from './content/Toss';
import { deepWater } from './systems/Water';
import { CloudSave } from './net/CloudSave';
import { Progress } from './ui/Progress';
import { Touch } from './ui/Touch';
import { Speech } from './ui/Speech';
import { StatusPanel } from './ui/StatusPanel';

/** "tabby-lane" becomes "Tabby lane". */
const readable = (id: string) => (id[0]!.toUpperCase() + id.slice(1)).replaceAll('-', ' ');
const { smoothstep } = THREE.MathUtils;
const SAVE_EVERY = 10_000;
const FAINTED: Record<Harm, string> = {
  food: 'You fainted from hunger.', water: 'You fainted from thirst.', injury: 'You were hurt too badly to go on.',
  car: 'You were hit by a car.', deep: 'You fell into deep water.',
};
const seconds = (n: number) => new Promise((resolve) => setTimeout(resolve, n * 1000));

/** From night to day. The brightness makes up for photos being exposed to look alike. */
const SKIES: SkyPhoto[] = [
  { file: 'qwantani_night_puresky', sun: -13, angle: 0.758, brightness: 0.1, tint: '#7f9dff' },
  { file: 'qwantani_dusk_2_puresky', sun: -5, angle: 0.638, brightness: 0.13 },
  { file: 'qwantani_sunset_puresky', sun: 3, angle: 0.624, brightness: 0.4 },
  { file: 'kloofendal_48d_partly_cloudy_puresky', sun: 17, angle: 0.597, brightness: 1 },
];

async function start(container: HTMLElement): Promise<void> {
  const query = new URLSearchParams(location.search);
  const requested = query.get('scene') ?? DEFAULT_SCENE;
  /** The scene the cat is in. */
  let sceneId = sceneIds.includes(requested) ? requested : DEFAULT_SCENE;

  const physics = await Physics.create(TUNING.cat.gravity, TUNING.step);
  const renderer = new Renderer(container, SKIES, matchMedia('(pointer: coarse)').matches);
  const loading = document.createElement('p');
  loading.className = 'loading';
  loading.textContent = 'Loading';
  container.append(loading);
  const assets = new Assets(`${import.meta.env.BASE_URL}assets/`, (share) => {
    loading.textContent = `Loading ${Math.round(share * 100)}%`;
  });
  const materials = createMaterials(assets.texture);
  const world = new World(physics, createPrefabs(), materials, assets);
  /** Things the cat may bring from elsewhere. */
  const items = Object.keys(ITEMS).filter((id) => world.hasPrefab(id));
  /** Fetches a scene and what is needed to see it from a place. */
  const fetchScene = async (id: string, from?: (scene: SceneFile) => readonly number[] | undefined) => {
    const scene = await loadScene(id);
    const [x = 0, , z = 0] = from?.(scene) ?? scene.markers.find((m) => m.type === 'catSpawn')?.position ?? [];
    await world.prepare(scene, x, z, items);
    return scene;
  };
  // The day sky stands in for the others, which are fetched when their hour comes near.
  const day = SKIES.at(-1)!.file;
  // The cats live in the first scene, wherever this one starts.
  const [sky, catModel, first, { markers }] = await Promise.all([
    assets.sky(day), assets.character('cats/orange-tabby.glb'), fetchScene(sceneId), loadScene(DEFAULT_SCENE), assets.texturesReady(),
  ]);
  world.load(first, false);
  loading.remove();
  renderer.scene.add(world.root);
  renderer.sky.add(day, sky);
  const skies = new Set([day]);
  const fetchSkies = (height: number) => {
    for (const file of renderer.sky.wanted(height)) {
      if (skies.has(file)) continue;
      skies.add(file);
      void assets.sky(file).then((photo) => {
        renderer.sky.add(file, photo);
        if (!photo) setTimeout(() => skies.delete(file), 20_000); // try again later
      });
    }
  };
  const glow = (id: string, strength: number) => ({ material: materials.get(id) as THREE.MeshStandardMaterial, strength });
  const [evening, late] = [glow('glass.evening', 0), glow('glass.late', 0)];
  const lamps = new Lamps(world, [evening, late, glow('glow.warm', 2.2)]);
  renderer.scene.add(lamps.root);

  const input = new Input<PlayAction>(renderer.canvas, PLAY_KEYS);
  const events = new EventBus<PlayEvents>();
  const makeCat = async (): Promise<CatView> => {
    const model = await assets.character('cats/orange-tabby.glb');
    return model ? new RiggedCat(model) : new StandInCat();
  };
  const cat = catModel ? new RiggedCat(catModel) : new StandInCat();
  const savedCoat = localStorage.getItem('coat') ?? DEFAULT_COAT;
  const homes = markers.filter((m) => m.type === 'home' && m.name);
  const savedHome = Number(localStorage.getItem('home'));
  const looks: Looks = {
    name: localStorage.getItem('name') ?? '', coat: Object.hasOwn(COATS, savedCoat) ? savedCoat : DEFAULT_COAT, home: homes[savedHome] ? savedHome : 0,
  };
  cat.wear(coatOf(looks.coat));
  renderer.scene.add(cat.root);
  const shadow = new ContactShadow(physics);
  renderer.scene.add(shadow.mesh);
  /** Sun, sky and lamps for the time of day. */
  const light = (dt: number) => {
    const { hour } = mode.clock;
    const sun = sunAt(hour);
    fetchSkies(sun.height);
    renderer.setDaylight(sun);
    // People go to bed, so fewer windows are lit as the night goes on.
    evening.strength = hour > 12 ? smoothstep(23 - hour, 0, 0.5) * 1.1 : smoothstep(hour, 5, 5.4) * 1.1;
    late.strength = hour > 12 || hour < 1.5 ? 1.1 : 0;
    mode.night = 1 - smoothstep(sun.height, DAY.lamps[1], DAY.lamps[0]);
    lamps.update(mode.focus, 1 - smoothstep(sun.height, DAY.lamps[1], DAY.lamps[0]), dt);
  };
  const mode = new PlayMode(physics, world, input, cat, events, localStorage.getItem('view') === 'wide' ? 'wide' : 'close');
  events.on('camera:view', ({ name }) => localStorage.setItem('view', name));

  /** How the cat left each scene it has been in, or, in a room, how anyone did. */
  const worlds = new Map<string, WorldSave>();
  const together = new Together(mode, world, physics, async () => {
    const other = await makeCat();
    await renderer.webgl.compileAsync(other.root, mode.camera, renderer.scene);
    const blob = new ContactShadow(physics);
    otherShadows.set(other, blob);
    renderer.scene.add(other.root, blob.mesh);
    return other;
  }, worlds, undefined, sceneName);
  /** Prepares the picture of things for day and for night, so that neither dusk nor a new place comes with a hitch. */
  const prepare = (what: THREE.Object3D) => {
    const now = lamps.root.visible;
    return Promise.all([!now, now].map((lit) => {
      lamps.root.visible = lit;
      return renderer.webgl.compileAsync(what, mode.camera, what === renderer.scene ? null : renderer.scene);
    }));
  };
  world.warm = (looks) => prepare(new THREE.Group().add(...looks));
  mode.mayRush = () => !together.online;
  const otherShadows = new Map<CatView, ContactShadow>();

  const splash = new Splash();
  const toss = new Toss(() => sound.clank());
  renderer.scene.add(mode.dogs.root, mode.traffic.root, splash.mesh, toss.root);
  // Everyone else arrives while the player reads the menu.
  void mode.people.loadViews(async (look, body) => {
    const [model, moves] = await Promise.all([assets.character(`people/${look}.glb`), assets.movements(`people/moves-${body}.glb`)]);
    return model && moves.length ? { scene: model.scene, moves } : null;
    // Prepares every look now, so nothing stutters the first time it is seen.
  }).then(() => prepare(renderer.scene));
  void mode.dogs.loadViews(() => assets.character('dogs/shepherd.glb')).then(() => prepare(renderer.scene));

  void mode.traffic.loadViews(async (look) => (await assets.character(`cars/${look}.glb`))?.scene ?? null).then(() => prepare(renderer.scene));

  const speech = new Speech(container);
  const hud = new Hud(container);
  events.on('say', ({ text }) => hud.say(text));
  const sound = new Sound();
  sound.enabled = localStorage.getItem('sound') !== 'off';
  const sounds = new CatSounds(sound, events as unknown as EventBus<LifeEvents>);

  const save = new Save(localStorage, DEFAULT_SCENE);
  const cloud = new CloudSave(localStorage);
  const newer = await cloud.look();
  if (newer) save.write(newer);
  const saved = save.read();
  if (saved) {
    const { status: _, inventory: __, ...left } = saved.life;
    Object.entries({ ...saved.elsewhere, [saved.scene ?? DEFAULT_SCENE]: left }).forEach(([id, how]) => worlds.set(id, how));
    const spawn = world.marker('catSpawn') ?? { position: [0, 1, 0] as const };
    // Where the cat was is only right in the scene it was in; the start puts it in place anyway.
    mode.load({ ...saved, cat: (saved.scene ?? DEFAULT_SCENE) === sceneId ? saved.cat : { at: [...spawn.position], heading: 0 } }, worlds.get(sceneId) ?? null);
  }
  let keepSaving = true;
  /** Until the game is on, the cat only waits at the start: where it really was is kept. */
  let started = false;
  /** In somebody else's world the own one waits, but people there remember the cat all the same. */
  let visiting = false;
  const store = () => {
    if (visiting) {
      const own = save.read();
      if (own) save.write({ ...own, people: { ...own.people, ...mode.people.save() } });
      return cloud.touch();
    }
    if (!keepSaving) return;
    if (!started && saved) {
      const { relaxed } = mode.life.status;
      save.write({ ...saved, life: { ...saved.life, status: { ...saved.life.status, relaxed } } });
      return;
    }
    const { [sceneId]: _, ...elsewhere } = Object.fromEntries(worlds);
    save.write({ ...together.withBags(mode.save()), scene: sceneId, elsewhere });
    cloud.touch();
  };
  /** A menu stops the world only when nobody else is in it. */
  const frozen = () => travelling || (paused && !together.online) || together.lost;
  setInterval(() => !frozen() && store(), SAVE_EVERY);
  window.addEventListener('pagehide', store);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    store(); // tablets often close a hidden page without a word
    void cloud.send();
  });

  let paused = true;
  let panelOpen = false;
  let travelling = false;
  const curtain = new Curtain(container);
  /** Takes the cat to another scene. It keeps its needs and belongings, and time goes on. */
  const go = async (to: string, name: string, arrive: (scene: SceneFile) => { position: readonly number[]; heading: number } | undefined, linger = 0) => {
    travelling = true;
    input.clear();
    try {
      await curtain.close(name);
      const shown = seconds(linger);
      const next = await fetchScene(to, (scene) => arrive(scene)?.position);
      const at = arrive(next);
      if (!at) throw new Error(`There is no way into "${to}"`);
      const left = mode.life.saveWorld();
      worlds.set(sceneId, left);
      together.leave(left);
      world.load(next, false);
      sceneId = to;
      mode.enter(worlds.get(to) ?? null);
      settleHomes();
      await together.arrive(to);
      const [x, y, z] = at.position;
      mode.place(x!, y!, z!, at.heading);
      if (!together.online) mode.people.settle(); // else the others know where everyone is
      if (started) store();
      await Promise.all([prepare(renderer.scene), shown]);
    } catch (error) {
      console.error(error);
      hud.say('The way is blocked.');
    } finally {
      travelling = false;
      curtain.open();
    }
  };
  /** The journey that is going on. Another one has to wait, or is not made. */
  let trip: Promise<void> | null = null;
  const travel: typeof go = async (...where) => {
    if (trip) return;
    trip = go(...where);
    await trip;
    trip = null;
  };
  const comeOut = (id: string) => (scene: SceneFile) => {
    const door = scene.doors?.find((d) => d.id === id);
    return door && { position: door.position, heading: THREE.MathUtils.degToRad(door.rotation ?? 0) };
  };
  const bare = ({ name }: DoorDef) => name.replace(/^the /, '');
  events.on('door:near', ({ door }) => hud.say(`This leads to ${door.name}.`));
  events.on('door:entered', ({ door }) => {
    void travel(door.to, bare(door).replace(/^./, (c) => c.toUpperCase()), comeOut(door.door));
  });
  events.on('cat:fainted', async ({ harm }) => {
    hud.say(FAINTED[harm]);
    await seconds(LIFE.faint.fade);
    while (trip) await trip;
    // Alone, the cat sleeps it off for a while; with others, everyone's time goes on as before.
    if (!together.online) mode.clock.advance((LIFE.faint.hours / 24) * DAY.minutes * 60);
    await travel(CLINIC, `${FAINTED[harm]} Someone carries you to the pet clinic.`, ({ markers: all }) => {
      const beds = all.filter((m) => m.type === 'patient');
      // Everyone in a room has a bed of their own.
      const bed = beds[Math.max(0, together.players.findIndex((p) => p === together.me)) % beds.length];
      return bed && { position: bed.position, heading: THREE.MathUtils.degToRad(bed.rotation ?? 0) };
    }, 2.5); // time to read what happened
    mode.life.comeRound(); // even if the clinic could not be reached
    store();
  });
  /** The cat's home is in the first scene, so some things have to wait until it is there. */
  const goHome = async () => {
    if (sceneId === DEFAULT_SCENE) return;
    const { position = [0, 0, 0], rotation = 0 } = homes[looks.home] ?? {};
    await travel(DEFAULT_SCENE, 'Home', () => ({ position, heading: THREE.MathUtils.degToRad(rotation) }));
  };
  const lockPointer = () => {
    if (touch.active || !renderer.canvas.requestPointerLock) return;
    // Can be refused (for example just after Esc); dragging still works then.
    Promise.resolve(renderer.canvas.requestPointerLock()).catch(() => {});
  };
  const pause = () => {
    paused = true;
    input.clear();
    input.enabled = false;
    if (frozen()) sound.suspend();
    store();
    overlay.show();
    hud.setVisible(false);
    touch.setVisible(false);
    speech.setVisible(false);
    company.setVisible(false);
    void cloud.send();
  };
  const begin = () => {
    started = true;
    lobby.hideStart();
  };
  const resume = () => {
    paused = panelOpen = false;
    begin();
    input.clear();
    input.enabled = true;
    overlay.hide();
    panel.hide();
    hud.setVisible(true);
    touch.setVisible(true);
    speech.setVisible(true);
    company.setVisible(true);
    sound.unlock();
    lockPointer();
  };
  const openPanel = () => {
    paused = panelOpen = true;
    input.clear();
    input.enabled = false;
    if (frozen()) sound.suspend();
    panel.show();
    hud.setVisible(false);
    touch.setVisible(false);
    speech.setVisible(false);
    document.exitPointerLock?.();
  };
  input.enabled = false;
  const touch = new Touch(container, input, { onPause: pause, onPanel: openPanel });
  hud.onTap = (key) => {
    if (!touch.active || paused) return;
    if (key === 'Tab') return openPanel();
    const action = key === 'E' ? 'use' : 'pick';
    input.tap(action, true);
    input.tap(action, false);
  };
  const company = new Company(container);
  company.setVisible(false);
  events.on('cat:meow', ({ sad }) => together.meow(sad));
  together.events.on('news', ({ text }) => hud.say(text));
  const loudness = (at: { x: number; y: number; z: number }, reach = 25) => Math.max(0, 1 - mode.focus.distanceTo(at as THREE.Vector3) / reach) ** 2;
  together.events.on('meow', ({ sad, at }) => loudness(at) > 0.01 && sound.meow(sad, loudness(at)));
  together.events.on('crash', ({ at }) => loudness(at) > 0.2 && sound.crash());
  events.on('dog:bark', ({ at }) => loudness(at) > 0.01 && sound.bark(loudness(at)));
  events.on('dog:growl', ({ at }) => loudness(at) > 0.05 && sound.growl(loudness(at)));
  events.on('car:hoot', ({ at }) => sound.hoot(loudness(at, 60)));
  events.on('car:hit', () => sound.skid());
  events.on('item:binned', ({ prefab, from, to }) => toss.start(world.visual(prefab), from, to));
  events.on('cat:splash', ({ at }) => {
    sound.splash();
    splash.start(at);
  });
  const starts = markers.filter((m) => m.type === 'start' && m.name);
  let startAt = AT_HOME;
  const goTo = (m: MarkerDef | undefined) => m && mode.place(...together.freePlace(m.position), THREE.MathUtils.degToRad(m.rotation ?? 0));
  /** Puts the cat where the player chose to start: at home, unless they said otherwise. */
  const goToStart = () => {
    if (startAt === LEFT_OFF && saved) {
      const there = saved.scene ?? DEFAULT_SCENE;
      if (there !== sceneId) return void travel(there, 'On the way', () => ({ position: saved.cat.at, heading: saved.cat.heading }));
      mode.place(...saved.cat.at, saved.cat.heading);
      mode.people.settle(); // someone may have sat down there
      return;
    }
    goTo(starts.find((m) => m.name === startAt) ?? mode.home);
  };
  /** Learns which home is whose, and writes it on the name plates. Returns whether this cat moved house. */
  const settleHomes = (): boolean => {
    if (sceneId !== DEFAULT_SCENE) {
      mode.home = undefined;
      return false;
    }
    const people = together.players.length ? together.players : [looks];
    homes.forEach(({ sign, name }, i) => {
      const owner = people.find((p) => p.home === i);
      if (sign) world.write(sign, owner ? `${owner.name || 'My home'}\n${name}` : name!);
    });
    const before = mode.home;
    mode.home = homes[together.me?.home ?? looks.home];
    return mode.home !== before;
  };
  const lobby = new Lobby(looks, homes.map((m) => m.name!), starts.map((m) => m.name!), saved !== null, query.get('room'), {
    onStart: (place) => {
      startAt = place;
      goToStart();
    },
    onLooks: (next) => {
      if (next.coat !== looks.coat) cat.wear(coatOf(next.coat));
      // The home a room gave a guest is not the one they chose for themselves.
      if (next.home !== (together.me?.home ?? looks.home)) localStorage.setItem('home', String(next.home));
      Object.assign(looks, next);
      // In a room the server has the last word, and "changed" follows.
      if (!together.online && settleHomes()) goTo(mode.home);
      localStorage.setItem('name', next.name);
      localStorage.setItem('coat', next.coat);
      together.setLooks(next);
    },
    onEnter: async (code) => {
      const line = await connect().catch(() => null);
      if (!line) return 'no-server';
      while (trip) await trip;
      if (code) await goHome(); // guests start there
      if (code) store(); // the guest's own game waits at home, untouched
      const saving = keepSaving;
      if (code) keepSaving = false;
      together.again = connect;
      const problem = await together.enter(line, sceneId, code, lobby.looks);
      if (problem) {
        // Still in the own world: nothing was taken over yet.
        keepSaving = saving;
        return problem;
      }
      visiting = code !== null;
      // Guests come from another world, so where they left off means nothing here.
      if (code && startAt === LEFT_OFF) startAt = AT_HOME;
      if (code || !started) goToStart();
      startAt = AT_HOME;
      begin();
      const url = new URL(location.href);
      url.searchParams.set('room', together.room!.code);
      history.replaceState(null, '', url);
      together.setAway(document.hidden);
      if (code) resume();
      return undefined;
    },
    onLeave: () => {
      store();
      const url = new URL(location.href);
      url.searchParams.delete('room');
      keepSaving = visiting = false;
      together.close();
      location.assign(url); // back to the own world
    },
  });
  const lostSign = document.createElement('p');
  lostSign.className = 'lost';
  lostSign.setAttribute('role', 'status');
  lostSign.textContent = 'Connection lost. Finding the way back to the others\u2026';
  lostSign.hidden = true;
  container.append(lostSign);
  together.events.on('changed', () => {
    lostSign.hidden = !together.lost;
    const settled = lived;
    lived = together.online;
    // Someone who picks another house in the menu moves there at once.
    if (settleHomes() && settled && lived) goTo(mode.home);
    lobby.update(together.room, together.players);
  });
  let lived = false;
  settleHomes();
  if (homes.length || !saved) goToStart();
  document.addEventListener('visibilitychange', () => together.setAway(document.hidden));
  const progress = new Progress(async (code) => {
    const game = await cloud.adopt(code);
    if (!game) return game;
    keepSaving = visiting = false;
    cloud.stop();
    save.write(game);
    const url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url);
    location.reload();
    return true;
  });
  cloud.onChange = () => progress.update(cloud.code, cloud.state);
  cloud.onChange();
  cloud.onNewer = (game) => {
    keepSaving = visiting = false;
    save.write(game);
    progress.overtaken();
    hud.say('This game went on on another device. Open the menu to continue it.');
  };
  cloud.begin(() => (started ? save.read() : null));
  const panel = new StatusPanel(container, mode.life, mode.people, resume);
  hud.setVisible(false);
  speech.setVisible(false);
  const overlay = new Overlay(
    container,
    sceneIds.map((id) => ({ id, name: readable(id), current: id === sceneId })),
    resume,
    {
      relaxed: mode.life.status.relaxed,
      sound: sound.enabled,
      onChange: (settings) => {
        mode.life.status.relaxed = settings.relaxed;
        sound.enabled = settings.sound;
        localStorage.setItem('sound', settings.sound ? 'on' : 'off');
        store();
      },
      onReset: async () => {
        keepSaving = visiting = false;
        await cloud.forget();
        save.clear();
        location.reload();
      },
    },
    [lobby.cat, lobby.rooms, progress.root],
  );
  void makeCat().then((model) => drawCoats(renderer.webgl, renderer.scene.environment, model, (coat, url) => lobby.setPicture(coat, url)));
  renderer.canvas.addEventListener('click', () => !paused && lockPointer());
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && !paused) pause();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && panelOpen) resume();
    else if (e.code === 'Escape' && !paused) pause();
    if (e.code !== 'Tab' || (paused && !panelOpen)) return; // Tab moves between buttons in the menu
    e.preventDefault();
    if (panelOpen) resume();
    else openPanel();
  });
  window.addEventListener('blur', () => !paused && pause());

  const zoneNow = () => world.zoneAt(mode.focus.x, mode.focus.z);
  const debug = new DebugPanel(container);
  const loop = new Loop(
    TUNING.step,
    (dt) => {
      if (travelling && together.online) mode.clock.advance(dt); // the others do not wait
      if (frozen()) return;
      together.before();
      mode.simulate(dt);
      together.after(dt);
    },
    (dt, alpha) => {
      together.render(dt, mode.camera.position);
      mode.render(frozen() ? 0 : dt, frozen() ? 1 : alpha);
      for (const [other, blob] of otherShadows) {
        if (other.root.parent) blob.update(other.root, other.root.visible ? 1 : 0);
        else {
          blob.dispose();
          otherShadows.delete(other);
        }
      }
      shadow.update(cat.root, mode.rig.targetOpacity);
      if (!frozen()) {
        wind.value += dt;
        sounds.update(mode.life, dt);
        const car = mode.traffic.nearest(mode.focus);
        const indoors = zoneNow()?.type !== 'outdoor';
        sound.motor(car ? Math.max(0, 1 - car.far / 32) ** 2 * (indoors ? 0.25 : 1) : 0, car?.speed ?? 0);
        let water = Infinity;
        for (const { x, z, radius } of deepWater(world)) water = Math.min(water, Math.max(0, Math.hypot(mode.focus.x - x, mode.focus.z - z) - radius));
        sound.brook(indoors ? 0 : Math.max(0, 1 - water / 11) ** 2);
        splash.update(dt);
        toss.update(dt);
        hud.update(mode.life, dt, mode.clock);
        speech.update(mode.people.list, mode.camera);
        company.update(together.others, mode.camera, mode.focus, (x, z) => {
          const zone = world.zoneAt(x, z);
          return zone ? zone.name ?? readable(zone.id) : 'Outside';
        }, ({ scene }) => (scene === together.scene ? null : scene ? `in ${sceneName(scene)}` : 'on the way'));
      }
      const zone = world.zoneAt(mode.focus.x, mode.focus.z);
      light(dt);
      renderer.adapt(zone !== undefined && zone.type !== 'outdoor', dt);
      if (!frozen()) renderer.keepPace(dt);
      renderer.render(mode.camera, mode.focus);
      debug.update(dt, () => ({
        state: mode.cat.state,
        speed: mode.cat.speed.toFixed(2),
        height: mode.cat.feet.y.toFixed(2),
        zone: mode.zone ?? '-',
        camera: mode.rig.distance.toFixed(2),
        calls: renderer.webgl.info.render.calls,
        triangles: renderer.webgl.info.render.triangles,
        areas: Object.values(world.levels).join(''),
      }));
    },
  );
  loop.start();

  if (import.meta.env.DEV) Object.assign(window, { game: { mode, world, renderer, physics, together, lobby, lamps, travel } });
}

const container = document.getElementById('game')!;
start(container).catch((error: unknown) => {
  console.error(error);
  const message = document.createElement('pre');
  message.className = 'error';
  message.textContent = `The game could not start.\n\n${error instanceof Error ? error.message : String(error)}`;
  container.append(message);
});
