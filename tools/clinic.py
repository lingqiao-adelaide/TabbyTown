"""Writes src/content/scenes/clinic/: the pet clinic, where a cat wakes up after fainting.
Run from the project folder: python3 tools/clinic.py
The `patient` markers are where such a cat wakes: one for each player."""
import kit
from kit import doorway, window

k = kit.Kit()
slab, wall, hedge, obj = k.slab, k.wall, k.hedge, k.obj
W, D, H = 10.6, 7.6, 2.9
M = 4.6  # the wall between the waiting room and the ward
f = .02

# --- Outside, only seen through the windows ---
slab('land', [-60, -60, 72, 70], -.16, 'grass')
slab('street', [-60, -8, 72, -2], -.12, 'asphalt', .1); slab('pavement', [-60, -2, 72, -.1], 0, 'stone', .16); slab('pavement-far', [-60, -10, 72, -8], 0, 'stone', .16)
for i, (p, x) in enumerate((('house.pale', -6), ('house.rose', 4.5), ('house.brown', 15))): obj(f'across-{i + 1}', p, x, 0, -16, 180)
hedge('garden-hedge', [-14, 22], [26, 22]); obj('garden-tree-1', 'tree.park', 1, -.02, 17); obj('garden-tree-2', 'tree.park', 12, -.02, 18, 120)

# --- Walls ---
slab('floor', [0, 0, W, D], f, 'tiles.floor'); slab('ceiling', [-.1, -.1, W + .1, D + .1], H + .12, 'plaster.white', .12)
I, X = 'plaster.white', 'plaster.rose'
wall('north', [0, 0], [W, 0], H, I, X, [window(1.0, 1.1, 1.5, .8), window(6.4, 1.8, 1.4, .9), window(9, 1.8, 1.4, .9)], thickness=.24, skirting='right')
wall('south', [0, D], [W, D], H, X, I, [window(2.2, 1.6, 1.3, 1), window(6.2, 1.8, 1.3, 1), window(9, 1.8, 1.3, 1)], thickness=.24, skirting='left')
wall('west', [0, .12], [0, D - .12], H, X, I, thickness=.24, skirting='left'); wall('east', [W, .12], [W, D - .12], H, I, X, thickness=.24, skirting='right')
wall('middle', [M, .12], [M, D - .12], H, 'plaster.sage', I, [doorway(3.6, 1.3, 2.2)], thickness=.14, skirting='both')

# --- Waiting room, with the way out ---
obj('door-flap', 'flap.door', 2.9, f + .02, .13, 180); obj('mat', 'bath-mat', 2.9, f, .75)
obj('desk', 'desk.reception', 2.3, f, 5.4, 180); obj('desk-chair', 'chair.white', 2.3, f, 6.35, 180); obj('clinic-laptop', 'laptop', 2.75, .8, 5.5)
obj('records', 'bookcase', 1.1, f, 7.25, 180); obj('wait-1', 'chair.white', .5, f, 1.7, 90); obj('wait-2', 'chair.white', .5, f, 2.4, 90); obj('wait-3', 'chair.white', .5, f, 3.1, 90)
obj('carrier-1', 'carrier', .55, f, 3.9, 90); obj('pot-1', 'plant.pot', .45, f, .55); obj('plant-1', 'plant.tall', .45, f + .28, .55); obj('scale', 'scale.pet', 4.05, f, 1.5, -90)
obj('poster-1', 'poster.care', .13, 1.6, 4.6, 90); obj('poster-2', 'poster.paws', 4.52, 1.65, 6.3, -90); obj('clock', 'clock.wall', 2.9, 2.2, .13)

# --- The ward ---
for i in range(4): obj(f'bed-{i + 1}', 'bed.patient', 5.5 + i * 1.15, f, 6.95, 180)
obj('drip-1', 'stand.drip', 6.08, f, 7.25); obj('drip-2', 'stand.drip', 8.38, f, 7.25)
obj('exam', 'table.exam', 7.6, f, 2.6); obj('exam-lamp', 'lamp.exam', 7.6, H, 2.6)
for i in range(2): obj(f'medicine-{i + 1}', 'cabinet.medicine', W - .32, f, 1.2 + i * 1.05, -90)
obj('sink', 'counter.sink', 6.6, f, .45); obj('carrier-2', 'carrier', 9.9, f, 5.2, -70)
obj('clinic-food', 'bowl.food', 9.9, f, 4.35); obj('clinic-water', 'bowl.water', 9.9, f, 3.95); obj('clinic-litter', 'litter-box', 5.0, f, 1.2, 90)
obj('poster-3', 'poster.paws', W - .13, 1.7, 4.4, -90); obj('picture', 'picture.house', 7.6, 1.8, D - .13, 180)
for i, (x, z) in enumerate(((2.3, 3.2), (7.7, 5.3))): obj(f'panel-{i + 1}', 'lamp.panel', x, H, z)

# things to find; names must differ from those in other scenes, as the cat can carry them there
obj('clinic-mouse', 'toy-mouse', 1.6, f, 3.9); obj('clinic-treat', 'treat', 2.0, 1.06, 5.13); obj('clinic-collar', 'collar.blue', 8.9, f, .5)

# --- People ---
people = [dict(id='person-vera', person='vera', position=[7.6, f, 4.55], rotation=0, pose='stand'), dict(id='person-finn', person='finn', position=[2.3, f, 6.35], rotation=180, pose='table')]

kit.write('clinic', dict(name='Pet clinic', startHour=10.5), k.S, k.O,
          zones=[dict(id='outside', type='outdoor', area=[-60, -60, 72, 70]), dict(id='waiting-room', type='indoor', area=[0, 0, M, D]), dict(id='ward', type='indoor', area=[M, 0, W, D])],
          markers=[dict(type='catSpawn', position=[2.9, .05, 1.4], rotation=0)] + [dict(type='patient', position=[5.5 + i * 1.15, .12, 6.93], rotation=180) for i in range(4)],
          people=people,
          doors=[dict(id='flap', name='the street', area=[2.55, 0, 3.25, .5], to='home', door='clinic-flap', position=[2.9, .05, 1.2], rotation=0)])
