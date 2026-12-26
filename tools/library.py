"""Writes src/content/scenes/library/: the reading room behind the flap in the library's door.
Run from the project folder: python3 tools/library.py
A good start for a new scene: copy it, change the name, and add a door to it in another scene."""
import kit
from kit import window

k = kit.Kit()
slab, wall, hedge, obj = k.slab, k.wall, k.hedge, k.obj
W, D, H = 12, 8.6, 3.3  # width, depth and height of the room
f = .02

# --- Outside, only seen through the windows ---
slab('land', [-60, -60, 72, 70], -.16, 'grass')
slab('street', [-60, -9, 72, -2], -.12, 'asphalt', .1); slab('pavement', [-60, -2, 72, -.1], 0, 'stone', .16); slab('pavement-far', [-60, -11, 72, -9], 0, 'stone', .16)
for i, (p, x) in enumerate((('house.cream', -7), ('house.red', 4), ('house.blue', 15))): obj(f'across-{i + 1}', p, x, 0, -18, 180)
hedge('garden-hedge', [-14, 25], [26, 25])
for i, x in enumerate((-4, 6.4, 16)): obj(f'garden-tree-{i + 1}', 'tree.park', x, -.02, 19, i * 100)

# --- The room ---
slab('floor', [0, 0, W, D], f, 'floor.oak'); slab('ceiling', [-.1, -.1, W + .1, D + .1], H + .12, 'plaster.white', .12)
C, B = 'plaster.cream', 'sandstone'
wall('north', [0, 0], [W, 0], H, C, B, [window(2.6, 1.3, 1.6, .9), window(9.4, 1.3, 1.6, .9)], thickness=.24, skirting='right')
wall('south', [0, D], [W, D], H, B, C, [window(3, 1.8, 1.8, .6), window(6.4, 1.8, 1.8, .6), window(9.8, 1.8, 1.8, .6)], thickness=.24, skirting='left')
wall('west', [0, .12], [0, D - .12], H, B, C, thickness=.24, skirting='left'); wall('east', [W, .12], [W, D - .12], H, C, B, thickness=.24, skirting='right')
obj('door-flap', 'flap.door', 6, f + .02, .13, 180); obj('mat', 'bath-mat', 6, f, .75)

# books along the walls and in two rows
for i in range(5): obj(f'case-w{i + 1}', 'bookcase', .3, f, 1.35 + i * 1.22, 90)
for i in range(4): obj(f'case-e{i + 1}', 'bookcase', W - .3, f, 2.6 + i * 1.22, -90)
for i in range(2):
    obj(f'case-a{i + 1}', 'bookcase', 2.3, f, 3.0 + i * 1.22, 90); obj(f'case-b{i + 1}', 'bookcase', 1.96, f, 3.0 + i * 1.22, -90)

# reading tables
for n, x in ((1, 4.9), (2, 7.8)):
    obj(f'table-{n}', 'table.cafe', x, f, 4.2); obj(f'seat-{n}w', 'chair.white', x - .7, f, 4.2, 90); obj(f'seat-{n}e', 'chair.white', x + .7, f, 4.2, -90)
    obj(f'lib-cup-{n}', 'cup', x - .15, .77, 4.42)
obj('lib-laptop', 'laptop', 7.95, .77, 4.2, -90)

# a corner to curl up in
obj('sofa', 'sofa.leather', 8.6, f, 7.9, 180); obj('rug', 'rug.teddy', 8.6, f, 6.6); obj('low-table', 'table.marble', 8.6, .03, 6.5); obj('lounge', 'chair.lounge', 10.6, f, 7.5, 215)
obj('cushion', 'cat.cushion', 5.4, f, 7.9); obj('water', 'bowl.water', 4.6, f, 8.1); obj('post', 'scratching-post', 3.6, f, 7.9)
obj('desk', 'sideboard', 9.6, f, 1.0); obj('desk-lamp', 'lamp.desk', 8.75, .71, 1.0); obj('lib-alarm', 'alarm-clock', 10.4, .71, 1.0)
for i, (x, z) in enumerate(((.55, .55), (11.4, .55), (11.3, 8.0), (.55, 8.0))): obj(f'pot-{i + 1}', 'plant.pot', x, f, z); obj(f'plant-{i + 1}', 'plant.tall', x, f + .28, z, i * 80)
obj('clock', 'clock.wall', 6, 2.3, .13); obj('picture-1', 'picture.landscape', 4.3, 1.7, .13); obj('picture-2', 'picture.house', 7.7, 1.7, .13)
for i, (x, z) in enumerate(((3.4, 4.3), (8.4, 4.3), (6, 1.6), (6, 7))): obj(f'lamp-{i + 1}', 'lamp.industrial.main' if i < 2 else 'lamp.industrial', x, H, z, i * 50); obj(f'bulb-{i + 1}', 'bulb', x, H - 1.32, z)

# things to find; names must differ from those in other scenes, as the cat can carry them there
obj('lib-bookmark', 'bookmark', 1.2, f, 5.9); obj('lib-button', 'button', 11.1, f, 1.6); obj('lib-feather', 'feather', 2.6, f, 7.6); obj('lib-yarn', 'ball.yarn', 9.7, f, 5.2)

# --- People: the same who visit it in the town, at the same hours ---
points = {'in': [6, 1.5], 'middle': [6.35, 2.9], 'aisle': [6.35, 5.6], 'west': [3.4, 5.6], 'sofa-side': [7.0, 6.9]}
links = [['in', 'middle'], ['middle', 'aisle'], ['aisle', 'west'], ['aisle', 'sofa-side']]
spots = [
    dict(id='out', name='out and about', position=[6, 0, .3], rotation=0, pose='inside', **{'from': 'in'}, enter=[6, 1.2]),
    dict(id='reading', name='at a table in the library', position=[7.12, f, 4.2], rotation=90, pose='table', **{'from': 'middle'}, enter=[6.45, 4.35]),
    dict(id='browsing', name='looking at the books', position=[3.1, f, 4.2], rotation=-90, pose='stand', **{'from': 'west'}, enter=[3.1, 4.2]),
    dict(id='couch', name='on the library sofa', position=[8.35, -.02, 7.8], rotation=180, pose='sit', **{'from': 'sofa-side'}, enter=[7.4, 7.0]),
]
links.append(['west', 'case']); points['case'] = [3.1, 4.7]; spots[2]['from'] = 'case'


def visitor(id, *plan): return dict(id='person-' + id, person=id, position=[6, 0, .3], rotation=0, pose='stand', plan=[dict(at=at, spots=s.split()) for at, s in plan])


people = [visitor('ines', (.5, 'out'), (12.7, 'browsing'), (13.3, 'reading'), (15, 'out')), visitor('greta', (.5, 'out'), (14.9, 'browsing'), (15.5, 'couch'), (17.8, 'out'))]

kit.write('library', dict(name='Library', startHour=10.5), k.S, k.O,
          zones=[dict(id='outside', type='outdoor', area=[-60, -60, 72, 70]), dict(id='library', name='Library', type='indoor', area=[0, 0, W, D])],
          markers=[dict(type='catSpawn', position=[6, .05, 1.4], rotation=0)],
          people=people, spots=spots, ways=dict(points=points, links=links),
          doors=[dict(id='flap', name='the street', area=[5.65, 0, 6.35, .5], to='home', door='library-flap', position=[6, .05, 1.2], rotation=0)])
