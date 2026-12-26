# Cat3DGame: Design

Status: milestones 1 to 4 are built, plus the neighbourhood with its people (section 6). Still open from milestones 5 to 7: birds, butterflies, tree climbing, traffic, the neighbour cat, the owner and coats.

## 1. Concept

You are a house cat. Explore a cosy home, look after your needs, cause small trouble, and slip out through the cat flap to the yard and the street.

- **Genre:** third-person sandbox / light life sim
- **Platform:** desktop browser first (keyboard + mouse, gamepad later)
- **Tone:** warm, funny, low pressure. The cat never dies and there is no game over.
- **Look:** as realistic as a browser allows: real-world scale, scanned materials, natural light, a furry cat (section 11)
- **Later:** players build their own environments by dragging and placing 3D objects (section 13)

**Design pillars**

1. **Moving feels like a cat.** Quick, light and precise. Jumping onto things is fun by itself.
2. **Everything invites a paw.** If it looks touchable, it reacts.
3. **No to-do list.** The game never tells the player what to do next. Status and found items give reasons to explore.
4. **Inside is safe, outside is exciting.** Risk and novelty rise from house to yard to street.

## 2. Core loop

```
need or curiosity -> explore -> interact -> reaction, item or status change -> new curiosity
```

- **Moment:** run, jump, swat, meow
- **Minutes:** satisfy a need, find an item, try it on something
- **Session:** live one cat day (30 real minutes), then sleep to start the next

## 3. Controls

| Input | Action |
|---|---|
| W A S D | Move, relative to the camera |
| Mouse | Orbit the camera (click the game to capture the pointer) |
| Shift (hold) | Run |
| C (hold) | Sneak: slower, quieter, fits under low furniture |
| Space | Jump. Tap for a small hop, hold for full height |
| E | Use the highlighted object (eat, drink, toilet, sleep, scratch, open) |
| Left click | Paw swat: touch, push, knock things over |
| F | Pick up in mouth / drop |
| R | Stash the mouth item in the collar pouch |
| 1-8 | Take that pouch item into the mouth (swaps if the mouth is full) |
| Tab | Open status and inventory |
| Q | Meow |
| V | Switch between the close and the wide view |
| Esc | Pause, release pointer |

On a touch screen (`src/ui/Touch.ts`) a stick under the left thumb, dragging with the right one and buttons press the same named actions through `Input`, so nothing else knows about them.

Only one E prompt shows at a time: the best target by distance and by how directly the cat faces it.

## 4. Movement

Units are metres and seconds. The cat is about 0.25 m at the shoulder and 0.5 m long, without the tail.

| Parameter | Start value |
|---|---|
| Sneak / walk / run speed | 0.7 / 1.8 / 5.0 m/s |
| Full jump height | 1.15 m |
| Tap jump height | about 0.5 m |
| Gravity | 17.7 m/s² |
| Launch speed | 6.4 m/s |
| Coyote time / jump buffer | 0.10 s / 0.12 s |
| Auto step height (a small hop) | 0.12 m |
| Edge assist: a jump this far short still makes it | 0.20 m |

These values define the level design: a counter (0.9 m) takes one jump, while a fridge top (1.8 m) or fence top (1.5 m) needs a stepping stone.

**Movement states:** idle, walk, run, sneak, jump, fall, land, interact, sleep, carried back.
Carrying an object is a separate flag, so the cat can still walk and jump with it.

## 5. Follow camera

- **Two views, switched with V and remembered:**
  - *Close* (default): low behind the cat's back, 0.8 m indoors and 0.95 m outside. It returns behind the cat 0.6 s after the last mouse movement, even when the cat stands still.
  - *Wide*: 1.75 m indoors, 2.5 m outside, 1.25 m in tight spaces. It returns after 1.2 s, only while the cat moves.
- **Walking toward the camera:** auto-follow is suppressed when the cat faces the camera. Otherwise holding S would make the camera and cat chase each other in circles.
- **Collision:** a sphere cast from cat to camera pulls the camera in quickly when a wall is hit, then eases it back out.
- Furniture between camera and cat fades. If the camera gets closer than 0.5 m, the cat fades too.
- **Back to a wall:** when there is no room behind the cat, the camera rises and looks down instead of squeezing in.
- Pitch is limited to -10° to 60° by mouse. Sensitivity and invert-Y are settings.

## 6. World

This is the default world. It is stored as a scene file, not written in code, so it uses the same format as player-built worlds later (section 12). It is one continuous scene with no loading screens after start-up. +X is east, +Z is south, and the origin is the house's north-west corner.

```
            NORTH
 z=-9  +--------------------------------------+
       |  BACK YARD  tree, pond, shed, flowers|
 z=0   |      +---------+------+--------+     |
       |      | BEDROOM | BATH |KITCHEN |     |   cat flap: kitchen north wall
       | side |  5x4    |2.5x4 | 4.5x4  | side|
 z=4   | path +---------+------+--------+ path|
       |      | LIVING ROOM    | DINING |     |
       |      |   7.5x5        | 4.5x5  |     |   front door: dining south wall
 z=9   |      +----------------+--------+     |
       |  FRONT YARD  path, hedge, mailbox    |
 z=17  +----------------[gate]----------------+
       ============ sidewalk 2 m =============
 z=19  ------------- road 7 m ----------------
 z=26  ============ sidewalk 2 m =============
      x=-6    x=0                x=12        x=18
```

| Area | Main things to do |
|---|---|
| Living room | Sofa, TV, bookshelf climb, scratching post, cat tree, yarn ball, vases to knock over |
| Kitchen | Food bowl, water bowl, counter, fridge top, tap |
| Dining | Table and chairs, cups, plates, front door |
| Bathroom | Litter box, sink, toilet paper to unroll |
| Bedroom | Bed for sleeping, wardrobe top, box to sit in, window perch |
| Back yard | Tree climb, pond to drink from, butterflies, birds, dirt patch (outdoor toilet) |
| Front yard | Hedge, mailbox perch, fence walk, gate |
| Street | Cars, parked van, bins, bench, neighbour cat |

### Neighbourhood (built)

The plan above is the original sketch; the real positions are in `src/content/scenes/home/`, written by `tools/make-home-scene.py`.

| Place | What is there |
|---|---|
| Whisker Street | Shops opposite the house: Petal & Stem, The Dusty Page, Rosa's Bakery, the greengrocer under the flats, the library; houses with front gardens to the west |
| Café Minou | East of the yard. Can be entered by the front door or a cat flap at the back; guests, sofa, counter, terrace |
| Tabby Lane | The cross street, with a crossing to the park |
| Park | Fountain, bandstand, benches, sandpit, cat statue |
| Back lane | Cobbled lane behind the gardens; cat holes in the fences connect it to the yards |

Only the house and the café can be entered. The other buildings are fronts.

**Getting out:** the cat flap works from the start. The street gate stands open for now, and the cat can also hop crate -> fence. Yard sides and street ends are blocked by tall hedges, houses and roadworks rather than invisible walls.

### Day and night (built)

- `Clock` counts the hours; `Sky` blends four sky photos by the height of the sun and lights the scene with the result. A few lights move between the lamps nearest to the cat, and do not exist by day.
- `spots` in the scene are places to be, `ways` are the paths between them, and each person has a `plan`: from which hour on, at which spot. The plan depends only on the time, so games that play together agree without extra messages. `inside` is a front door, behind which a person is not seen.
- People walk to the next spot, wait if a cat has taken the seat, and do not get up while a cat enjoys them. While time runs fast, nobody walks: they are simply there.
- The cat's day has parts (dawn, morning, midday, afternoon, evening, night) that change how fast its needs fall and how sleepy it looks.

### Areas and doors (built)

- A scene is a folder: `index.json` holds what is always there (streets, people, paths, doors), and one file for each area holds its walls and things. Scenes are fetched when they are needed.
- `Areas` builds and clears away areas by their distance from the cat. Within 170 m, what is big enough to be seen from afar is drawn; within 45 m, everything; within 20 m, everything is solid too. This is done nearest first, for about 2 ms per step. What the cat could touch is always finished first.
- Things that can change (loose objects and bowls) exist all the time, and stand still while their area is not solid. So saving and playing together need not know about areas.
- A door is a rectangle that leads to a door in another scene. The cat keeps its needs, belongings and friends, the time goes on, and each scene is remembered as it was left. There is one saved game for all scenes; older ones still work.
- The same person can be in several scenes: their plans there say when they are in and when they are `inside`, that is, away.
- Playing together, everyone can be in a different scene. The server only knows which scene each cat is in and who came first. The first one there tells newcomers how the scene is, and looks after what nobody is near. Words about a scene count only for those in it.
- When a cat leaves a scene, and every 10 seconds while someone is elsewhere, all games are told how it looks, so nothing is lost when the last one goes or its connection breaks. The saved game of whoever opened the room holds all scenes.

### Health and the clinic (built)

- Health stays at 100 until food or water is empty, or something hurts. At 0 the cat faints: `CatLife` says so, and `main.ts` takes it to the scene `clinic`, onto a `patient` marker (one for each player). Alone, three hours pass; together, the common time goes on.
- Fainting costs time, not belongings, in keeping with free exploration.

### The bakery and its guard dog (built)

- A dog is data: `dogs` in a scene file gives its stake, the length of its chain, its resting place and the boxes the chain lies round. `Dog` is its behaviour, `Dogs` looks after all of a scene, `DogView` poses the skeleton, `Chain` is the chain.
- Moods: sleep, rest, alert, chase, bite, home. It goes for the nearest cat, with a little loyalty to the one it is after, and runs to where that cat will be in half a second: a cat that turns late gets past it.
- Tests hold the balance: a straight run to the door is bitten, a cat that steps aside mostly gets in, sneaking works only while the dog sleeps.
- Together, the game of the player whose cat is chased moves the dog and judges the bite, so that lag never bites anyone. The dog changes hands with its target.
- A bitten cat has five seconds of fright in which it can run although it is hurt.

### Traffic (built)

- Cars are data: `traffic` in a scene file gives the routes, the cars, the zebra crossings and the narrow places where only one car turns at a time. `Route` is a way, `Car` one car, `Traffic` drives them all, `CarView` paints them.
- Drivers stop for people, other cars, cats on a zebra crossing and any cat close to a slow car. People stop for moving cars. Cats elsewhere are seen late.
- Only the front of a moving car harms. The cat is flung aside, faints and wakes up in the clinic.
- Together, one game drives and tells the others; each player's own game judges whether its cat is hit.

### Deep water (built)

- A prefab with a `deep` part is water to fall into; `drinkable` with `round` lets the cat drink along its edge. `Water` finds what the paws are in, `CatLife` lets the cat paddle and then faint, `CatController.swimsTo` holds it in the water.
- The surface moves in a shader: rings run out from where the water falls. `jet` in `parts.ts` makes springs.

### Good and bad manners (built)

- `Rubbish` leaves things beside bins, only near enough for the ground to be there and too far for the cat to see it. Together, one game does it for everyone.
- `CatLife` tells what the cat did (`item:binned`, `cat:peed`); `People` finds who saw it, without walls between, and `Person.witness` holds what they make of it. A litter box offends nobody.
- `sharing` in `config/people.ts` turns fondness into the chance and the pause between two gifts of food.

## 7. Status

### Needs

All needs run 0-100, where 100 is good.

| Need | Full to empty | Restored by | When low (below 25) |
|---|---|---|---|
| Food | 10 min | Food bowl, treats | Slower running, sad meow |
| Water | 7 min | Water bowl, tap, pond | Slower energy recovery |
| Toilet | 8 min, and -20 per drink or meal | Litter box, dirt patch | Wiggly walk; at 0, a puddle and embarrassment |
| Energy | 12 min, faster when running | Sleep, naps | No running, yawns |
| Fun | 9 min | Playing, mischief, exploring | Droopy tail |

- Consequences are mild and always recoverable.
- A full sleep brings the morning: bowls are filled, broken things replaced and mess tidied. Meowing beside an empty bowl also gets it refilled. The owner is not visible until milestone 7.
- **Relaxed mode** turns needs off for pure play.

### Mood and conditions

- **Mood** is worked out from the needs and recent events: happy, content, grumpy or scared. It changes the cat's posture, tail, ears and sounds.
- **Conditions** are temporary and come from the world:

| Condition | Cause | Effect | Ends by |
|---|---|---|---|
| Wet | Ponds, fountain | Drips, paw prints, grumpy mood | Time, or lying in the sun |
| Dirty | Dirt patch, bins, road | Paw prints indoors, owner reacts | Grooming (E when idle) |
| Cosy | Nap in sun, being petted | Fun falls more slowly | Time |
| Zoomies | High energy and fun | Runs 20% faster | Time |
| Startled | Car, loud crash | Puffed tail, brief speed burst | Time |

## 8. Interactions

| Action | How it plays |
|---|---|
| Eat / drink | Cat aligns to the bowl, head-down loop, bowl level drops |
| Toilet | Step in, squat, then tap E to scratch and bury |
| Sleep | Curl up, screen dims, time speeds up; any move key wakes |
| Swat | Short forward hit that pushes light objects; fragile ones break when they fall |
| Scratch | Hold E on the post or sofa. The sofa is worth more fun and annoys the owner |
| Carry | Hold one item in the mouth, or stash small ones (section 9) |
| Climb | Hold jump against the tree or cat tree to climb marked surfaces |
| Meow | Owner, neighbour cat and birds react |

**People (built)**

- Thirteen people live in the scene file as data: who, where, and their plan for the day. Their characters are in `src/config/people.ts`.
- E next to someone says hello: they crouch or lean over and stroke the cat. E with something in the mouth gives it to them. Laps of people on sofas, benches and by the window can be slept in.
- They look at the cat, answer a meow, stop walking when it is in the way, and mind claws, breakages and cats on the counter.
- Each has a friendship from 0 to 100, which is saved. Friends share food now and then. The Tab panel lists the people the cat knows, in words and not as a score to fill.

**Characters still to come**

- **Owner:** moves between a few spots on a day schedule, pets the cat, refills bowls, tidies mess.
- **Birds and butterflies:** flee when the cat approaches fast; sneaking gets closer.
- **Neighbour cat:** patrols the street; can be befriended by meowing and gifts.
- **Cars:** drive in lanes, brake and honk when they can. On contact there is a cartoon "poof" and the cat reappears in the front yard with lower energy. No injury is shown.

## 9. Inventory

The cat has one **mouth slot** (visible in the world) and a **collar pouch** with 8 slots for small items. Large things, such as a sock or yarn ball, fit only in the mouth.

| Item | Found | What it can do |
|---|---|---|
| Treat | Kitchen, from the owner | Eat for food, or give to the neighbour cat |
| Fish | Pond | Eat, or gift |
| Catnip | Back yard | Use for zoomies |
| Toy mouse | Hidden everywhere | Bat around for fun, or gift |
| Yarn ball | Living room | Roll and chase; mouth only |
| Sock | Bedroom | Gift, or line the box for a better nap; mouth only |
| Feather, leaf, shiny button | Yard, street | Keep, or gift |
| Collar | Rare spots | Wear to change the cat's look |

- **Using items:** with an item in the mouth, E uses it on the highlighted target, such as an owner to gift it to. With no target, E uses the item itself.
- **Gifts:** the owner and neighbour cat each like different things. They respond with petting, treats or friendship.
- **The box in the bedroom is the cat's den:** unlimited storage, and items left there appear in it.
- **No lost items:** anything dropped stays where it fell and is saved. Items that leave the world return to the den.
- **No checklists:** there are no quests, completion counters or markers. Discovery comes from sight, sound and the cat's own reactions, such as ears turning toward something interesting nearby.

## 10. Interface and sound

- Five small need icons at bottom left, which grow and pulse only when low
- One context prompt near the target, for example "E  Drink"
- Tab opens one panel: needs, mood and conditions on the left; mouth slot, pouch and item descriptions on the right. The game pauses while it is open
- Pause menu with settings and coat choice (all coats available from the start)
- Sound: meows, purr, paw steps per surface, crashes, birds, street ambience; quiet music that changes by area
- Accessibility: remappable keys, reduced camera motion, text size, icons that never rely on colour alone

## 11. Technology

| Concern | Choice | Reason |
|---|---|---|
| Rendering | Three.js | Mature, lightweight, full control |
| Language / build | TypeScript + Vite | Fast reload, type safety, static output |
| Physics | Rapier (WASM) | Built-in character controller, rigid bodies for knocked objects, shape casts for the camera |
| Interface | Plain HTML/CSS over the canvas | No framework needed at this size |
| Audio | Three.js positional audio | Already included |
| Saves | localStorage, versioned JSON; a copy on the server under a secret code | Works without a server, moves between devices without accounts |
| Tests | Vitest for logic | Status, inventory, interactions, saves and the clock run without a browser |

### Realistic style

| Part | Approach |
|---|---|
| Cat | Rigged, animated glTF model with a realistic body. Fur uses layered shells close up and a plain fur texture at distance |
| Cat motion | Blended animation clips, plus code-driven foot placement, head look, ears and tail |
| Materials | Physically based (PBR) textures: colour, normal, roughness, ambient occlusion |
| Indoor light | Sun through windows, image-based light, warm lamps, light probes per room |
| Outdoor light | HDR sky, one sun with cascaded shadows, light haze |
| Final image | Filmic tone mapping, ambient occlusion, subtle bloom, anti-aliasing |

- **Assets are required.** Realism comes from good models and textures, not code. Use only free files (CC0 or CC BY), or ones we make or edit in Blender. Record source and licence for each in `assets/CREDITS.md`.
- **The cat model is the key asset.** First candidate: the [vinish.dev cats](https://vinish.dev/free-3d-models/cats), 12 real-size models in GLB under CC BY 4.0 (credit required, edits allowed).
  - The site lists a full skeleton, about 58k triangles for short-haired cats, and looping Idle, Walk, Trot, Run, Sit and Meow clips.
  - Still to make in Blender or in code: jump, fall, land, sneak, eat/drink, toilet, sleep, swat, scratch, climb and groom.
  - Result: the orange tabby passed the look test. Its own walk is too slow for the game, so walking, running, jumping and sneaking are animated in code (`gait.ts`, `RiggedCat.ts`); fur is 16 layers (`Fur.ts`).
  - The simple stand-in cat remains only as a fallback if the model cannot load.
- **People:** [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars and recorded movements (MIT). Looking, blinking and stroking the cat are added in code.
- **Rooms:** [Poly Haven](https://polyhaven.com/license) for textures, skies and furniture (CC0). Anything missing is modelled in Blender by script.
- **No baked lighting that depends on layout,** because players will move walls and furniture later. Lighting is real time, with probes recaptured when a scene changes.
- **Consistency beats detail.** Every asset is checked in one reference room for scale, brightness and texture density.

**Quality levels**

| | Low | Medium | High |
|---|---|---|---|
| Target | Integrated graphics, 30-60 fps | Recent laptop, 60 fps | Dedicated graphics, 60 fps |
| Fur | Texture only | 12 shells | 24 shells |
| Shadows | 1024 | 2048 | 2048, cascaded |
| Ambient occlusion | Off | Half resolution | Full |
| Triangles in view | 300k | 800k | 1.5M |

Start-up picks a level from a short measurement, and the player can change it. Models use simplified versions at distance, Meshopt geometry and KTX2 textures. Aim for a first download under 40 MB, with the yard and street loading in the background.

## 12. Modular architecture

**Central idea: the world is data.** A scene file lists objects and where they are. The game loads and plays it. The future builder edits the same file, so it needs no changes to gameplay code.

```
prefab catalogue + scene file -> SceneLoader -> running world -> game (now) / builder (later)
```

### Prefabs: reusable objects

A prefab describes one kind of object once: its looks, physics and behaviour.

```ts
const waterBowl: Prefab = {
  id: "bowl.water",
  name: "Water bowl",
  category: "cat",
  model: "models/bowl.glb",
  size: [0.18, 0.06, 0.18],              // metres
  collider: { shape: "cylinder", body: "fixed" },
  placement: { surface: "floor", snap: 0.05 }, // used by the builder
  components: [
    { type: "container", capacity: 100, start: 100 },
    { type: "drinkable", from: "container", restores: { water: 60 } },
  ],
};
```

Behaviours are small shared **components**: `edible`, `drinkable`, `toilet`, `sleepable`, `scratchable`, `climbable`, `breakable`, `carryable`, `container`, `openable`, `light`. A new object normally needs only a model and a prefab entry.

### Scene file

```json
{
  "version": 1,
  "name": "Default house",
  "environment": { "sky": "clear", "startHour": 8 },
  "structures": [
    { "id": "w1", "type": "wall", "from": [0, 0], "to": [12, 0], "height": 2.7,
      "material": "plaster.white",
      "openings": [{ "type": "catflap", "at": 9, "width": 0.3, "height": 0.35 }] }
  ],
  "objects": [
    { "id": "o1", "prefab": "bowl.water", "position": [8.2, 0, 0.4], "rotation": 90 }
  ],
  "zones": [{ "id": "kitchen", "type": "indoor", "area": [7.5, 0, 12, 4] }],
  "markers": [{ "type": "catSpawn", "position": [3, 0, 6] }]
}
```

- **Structures** (walls, floors, roofs, fences, roads) are generated from measurements, so they can be resized freely.
- **Markers** set spawn points, owner spots, bird perches and car lanes.
- **Scene and save are separate.** The scene is the layout. The save holds the cat, inventory and changes made during play.

### Code layout

```
src/
  engine/    Loop, Input, EventBus, Assets, Physics, Renderer, Quality
  scene/     schema, SceneLoader, PrefabRegistry, structures/, validate
  components/  drinkable, edible, breakable, carryable, ...
  player/    CatController, CatState, CatView, CatAnimator, Fur
  camera/    CameraRig, FollowCamera      (BuilderCamera later)
  systems/   Interaction, Status, Inventory, DayNight, Traffic, Save
  net/       protocol, Connection, OtherCat, Together
  npc/       People, Person, PersonView   (Owner, Bird, Butterfly, NeighbourCat later)
  ui/        Hud, Prompt, StatusPanel, PauseMenu
  modes/     PlayMode                     (BuildMode later)
  config/    tuning.ts, items.ts
  content/   prefabs/, materials/, scenes/default-house.json
```

### Rules that keep it reusable

1. `engine` and `scene` never import from `player`, `systems`, `npc` or `modes`.
2. No gameplay code names a specific object or fixed position. It looks for components, zones and markers.
3. Everything placed can be created, moved and removed while running, and frees its memory and physics on removal.
4. Systems talk through typed events such as `need:low` and `item:broken`.
5. A scene that lacks something still runs: no street means no cars, no litter box means no toilet prompt.
6. Scene files are validated on load and carry a version so old ones can be upgraded.
7. Physics and logic run at a fixed 60 Hz, rendering interpolates, and the camera updates last.

### Nothing passes through anything (built)

- **Objects:** simple shapes carry the cat; `npm run shapes` adds small boxes over every visible part that sticks out of them (`src/content/shapes.json`).
- **Cat:** it does not turn where its body has no room, and its tail bends round things. It only offers actions where it fits.
- **Hands:** the cat stands beside a person's knees, never facing them. Hands feel the posed cat's surface (`Surface.ts`) and rest on it.
- **Checks:** `clipping*.test.ts` plays at random, `actions.test.ts` does every action at every place.

### Playing together (built)

- **Rooms:** `server/` runs inside the game's own web server and only passes messages on. It knows nothing about cats.
- **Cats:** each game runs its own cat and sends 20 moments a second; `OtherCat` shows the others 0.1 s late, so movement stays smooth.
- **Loose objects and people:** run by the game of the nearest cat and shown by the rest. One player, the keeper, looks after whatever nobody is near and decides whom each person pays attention to. The keeper changes when that player's window is hidden or closed.
- **World:** newcomers get the current state from the keeper. Friendship, needs and belongings stay with each player.
- **Homes:** four `home` markers in the scene, one per player. The server only hands out numbers, so no two cats get the same one; the game turns a number into a house, a starting point and a name plate (`World.write`). A cat that gets lost returns to its home.
- **Broken connections:** the server gives each player a secret key and keeps the place for 45 seconds. The game stands still, opens a new line, shows the key and takes over the present state from another player, keeping its own belongings.
- **Internet:** `server/main.ts` serves files, rooms and saves in one program. `limits.ts` holds back floods and guessing. Others are shown 0.1 to 0.35 s late, depending on the line.
- **Saves:** `server/saves.ts` keeps one packed file per code, named by the hash of the code. Each version has a number; a device that goes on from an old one is told so and never overwrites the newer (`src/net/CloudSave.ts`).
- **Code:** `src/net/` (`protocol`, `Connection`, `OtherCat`, `Together`). `Together` attaches to hooks in `World`, `CatLife` and `People`; alone, none of it runs.

## 13. Future: environment builder

Not part of the current build. This records what it needs so today's code supports it.

- **Catalogue:** browse prefabs by category and drag one into the 3D view
- **Placement:** follows the pointer, snaps to floor, wall or tabletop, and turns red where it does not fit
- **Editing:** move, rotate, duplicate, delete, undo and redo
- **Building:** draw walls, add doors and windows, change materials
- **Try it:** switch instantly between building and playing as the cat
- **Sharing:** export and import scene files; online sharing would need a server

**Prepared now:** scene format, prefab `placement` data, validation, add and remove at runtime, swappable camera and mode. **Left for later:** all builder interface, dragging, snapping and undo code.

## 14. Milestones

Each milestone ends with something playable.

1. **Foundation and feel:** scene loader, prefab registry, movement, jump, follow camera, and a test room loaded from a scene file. Uses a stand-in cat. *Done when moving is fun and a second room needs only a new scene file.*
2. **Look test:** the real cat model with fur, and one fully finished room. *Done when the room looks right at 60 fps on Medium. This sets the standard for every later asset.*
3. **House:** all rooms, furniture, collisions, camera behaviour indoors. *Done when the cat can reach every intended surface and the camera never shows through walls.*
4. **Cat life:** eat, drink, toilet, sleep, swat, carry, status, inventory, HUD, saving. *Done when a full cat day works.*
5. **Yard:** cat flap, tree, fence, pond, birds, butterflies, day/night.
6. **Street:** traffic, neighbour cat, respawn.
7. **Personality:** owner, gifts, collars, coats, sound, menus.
8. **Environment builder:** later, as its own project phase.

**Minimum lovable version:** milestones 1-5.

## 15. Main risks

| Risk | Response |
|---|---|
| Camera is frustrating in small rooms | Solve it in milestones 1 and 3; wide doorways (1 m), 2.7 m ceilings, few tight corners |
| No suitable realistic cat model is found | Candidate found; if it fails the look test, edit it in Blender or try another free one. `CatView` keeps the model separate from gameplay |
| Realistic cat looks uncanny | Put effort into motion, eyes and ears before more fur detail |
| Realism is too slow on weak laptops | Quality levels, distance models, measure in milestone 2 before making more rooms |
| Assets look mismatched | One reference room, shared material library |
| Jumping onto furniture feels fiddly | Forgiving ledges: a near miss pulls the cat up |
| Scope grows | Finish each milestone before adding ideas from the next |

## 16. Decisions to confirm

1. **Needs pressure:** gentle by default, with a relaxed mode. (Alternative: no needs at all.)
2. **Cat model:** decided. Free models only, or edited and made by us.
3. **Platform:** desktop first. (Alternative: include touch controls from the start.)
