# House Cat

A 3D browser game about a cat. The full design is in [DESIGN.md](DESIGN.md).

```
npm install
npm run dev      # play at the address it prints
npm run lan      # play together: serves the game to other computers on your network
npm test         # movement, camera, scene, needs, items and saving
npm run build    # type-check and build to dist/
npm run build:online  # build everything for a server on the internet; `npm run online` runs it on port 8080
npm run assets   # fetch any missing free models and textures again
npm run shapes   # after adding or changing an object: make its visible parts solid
npm run people   # fetch and convert the people again (needs Blender)
```

## Day and night

A day lasts 30 minutes. The clock at the top left shows the time. People get up, work, have lunch, sit in the café or the park, and go home at night. The cat is lively at dawn and in the evening, and sleepy at midday and at night. Sleeping makes the time pass faster, and a cat that goes to bed at night sleeps until morning, unless others are playing too. Together, everyone has the same time.

## Health

A cat that has nothing left to eat or drink grows weak and faints after a minute and a half. Long falls, broken pieces and the hot stove hurt it too. After fainting it wakes up in the pet clinic, with everything it carried, and can walk out through the flap in the door. The clinic is on Tabby Lane, and can be visited at any time. Relaxed mode turns all of this off.

The old bakery at the north of the park has bread and water, and a guard dog on a chain in its yard. The dog hears a running cat and chases the nearest one, but only as far as its chain reaches. It turns badly at speed, so step aside when it is close; sneak past while it sleeps; or let one cat meow at the edge of its circle while the other goes in. A bite costs a quarter of the health and whatever the cat was carrying.

Cars drive through Whisker Street and the lanes, on the left. They stop for a cat on a zebra crossing, but elsewhere they see it too late: a cat that is run over wakes up in the clinic. Running into the side of a car does no harm, and a car that stands can be climbed.

Ponds and the fountain are safe to drink from at the edge. Further in there is no ground: the cat falls in and wakes up in the clinic. In relaxed mode neither cars nor water harm it.

## Friends

People remember how a cat treats them. Being stroked, presents and tidying up make them fonder; claws, broken things and a cat that relieves itself right beside them do the opposite. The fonder someone is, the more likely and the more often they share food. Now and then rubbish lies beside a bin: pick it up with F, carry it to a bin and press E. Everyone who sees it likes the cat more.

## Playing together

1. Stop `npm run dev` if it is running, then run `npm run lan` and open http://localhost:5173.
2. Pick a name and a coat, press **Create a room**. The menu shows a five-letter room ID and the address for others.
3. On another computer on the same network, open that address, pick a name and a coat, and press **Join**.

Every cat has a home of its own: the Brick house, Rose cottage, Blue house or Stone house. Pick yours under **Home** in the menu; if someone already lives there, you get a free one. The name plate at the gate shows who lives there. You always start at home, unless you choose something else under **Start at**.

Up to four cats fit in a room. Each can go where it likes: the list at the top right says who is where, and cats in the same place see each other. The world is that of the player who opened the room, and only their game is saved. Guests keep their own saved game at home; only what people think of their cat carries over into it.

If the connection breaks, the game waits and takes the player back for up to 45 seconds.

## Progress

The game saves itself in the browser. A copy goes to the server under a save code, which stands in the menu; typing it in on another device continues the game there. Whoever has the code can load the game. Saves nobody has used for a year are deleted.

## Touch screens

On a tablet or phone: the left thumb moves the cat (push to the edge to run), the right thumb looks around, and buttons do the rest. Tapping a prompt does what it says. In Safari, "Add to Home Screen" gives the game the whole screen.

## Putting it on the internet

One small server with a disk is enough. `render.yaml` describes it for [Render](https://render.com): sign in, choose **New > Blueprint**, pick this repository and confirm. Any other host that runs a `Dockerfile` works too:

- run exactly **one** instance: the rooms live in its memory. An update of the game ends the rooms that are open
- put a lasting disk at `/data`, for the saved games
- the host must provide https and pass WebSockets on
- set `ADDRESS_HEADER` to the header in which the host's proxy gives a visitor's address (`X-Forwarded-For`, or `Fly-Client-IP` on Fly.io). Without it all visitors share the limits meant for one

After adding models or textures, `python3 tools/slim.py FILES` makes them smaller to download.

## Tuning

Press the backquote key (`) in the game for a tuning readout.

- **Change how the cat feels:** `src/config/tuning.ts`
- **Change needs and actions:** `src/config/life.ts`; what items do: `src/config/items.ts`
- **Change the time of day:** length of a day, sunrise, sunset and lamps are in `src/config/day.ts`; the cat's mood through the day is `PARTS` in `src/config/life.ts`; sky photos are `SKIES` in `src/main.ts`
- **Add an object:** add a prefab in `src/content/prefabs/`. Components such as `drinkable` or `sleepable` make it usable
- **Change people:** names, looks, likes, gifts and lines are in `src/config/people.ts`; what they say at each hour is `greetings` there. Their days, the places they go to and the paths between them are in `tools/people.py`; run `python3 tools/make-home-scene.py` afterwards
- **Change the neighbourhood:** edit `tools/make-home-scene.py`, then run `python3 tools/make-home-scene.py`. It overwrites `src/content/scenes/home/`, so do not mix it with edits made in those files. `PLACES` in it says which part of the map goes into which file
- **Add a coat:** `src/config/coats.ts`; the menu draws its picture by itself
- **Change the homes:** floor plans, furniture and gardens are in `tools/homes.py`, one function per house; `make-home-scene.py` uses it. Players and homes go together: `MAX_PLAYERS` in `src/net/protocol.ts` must not be higher than the number of homes
- **Change the bakery or the dog:** the yard, the shop, the length of the chain and where the dog lies are in `tools/bakery.py`; how fast, watchful and strong a dog is stands in `src/config/dogs.ts`. Another dog is one more entry in a scene's `dogs`.
- **Change the traffic:** the ways, the cars and the zebra crossings are in `tools/traffic.py`; how fast and how careful drivers are stands in `src/config/traffic.ts`. Run `python3 tools/make-home-scene.py` afterwards.
- **Change friendship:** how much each deed counts and how often people share food is in `FRIENDSHIP` in `src/config/people.ts`; how often rubbish turns up is in `RUBBISH` in `src/config/life.ts`. New rubbish is an item with `rubbish: true` in `src/config/items.ts`; anything with a `bin` component is a bin.
- **Add water:** give a prefab `components: pool(width, deepWidth, level)` and a water material (`src/content/prefabs/parts.ts`, `src/content/water.ts`), as the ponds and the fountain have.
- **Add a starting place:** `STARTS` in `tools/make-home-scene.py`
- **Add a place behind a door:** copy `tools/library.py`, change the scene's name and what is in it, and run it. Then add a door to it: one entry in `DOORS` in `make-home-scene.py` and one in the new scene, which name each other. `npm test` checks that every door leads there and back, that the cat fits through, and that all paths are free
- **Add a place to the neighbourhood itself:** build it in `make-home-scene.py` and add its rectangle to `PLACES`
- **Something that hurts:** give its prefab a `hazard` component (see `shard` and `stove`). All numbers about health are in `src/config/life.ts`
- Names of things that can be carried must differ between scenes; `npm test` says so if not

The cat is "Orange Tabby" by vinish.dev (CC BY 4.0, modified); its credit in the start menu must stay. The cars are from mint.gg (CC0). The people and the guard dog are from Microsoft Rocketbox (MIT licence); the licence text in the credits file must stay. Other models, textures and the sky are free CC0 files from Poly Haven. Everything is listed in `public/assets/CREDITS.md`.
