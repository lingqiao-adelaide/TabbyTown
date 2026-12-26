"""The old bakery: its yard with the guard dog, which make-home-scene.py puts in the neighbourhood,
and the shop itself, src/content/scenes/bakery/. Run from the project folder: python3 tools/bakery.py"""
import kit
from kit import doorway, window

# --- The yard, at the north-west corner of the park. The shop front is at z = -20.5 and faces south. ---
X0, X1, Z0, Z1 = 36.8, 47.9, -20.5, -11.5
DOOR = 42.2
GATE = 39.4
STAKE = (42.2, -16.2)
CHAIN = 4.2
REST = (45.2, -17.5)
AREA = ('bakery-yard', [36.7, -28, 48, -11.2])
ZONE = dict(id='bakery-yard', name='Old bakery yard', type='outdoor', area=[X0, Z0, X1, Z1])
WAY_IN = dict(id='old-bakery-flap', name='the old bakery', area=[DOOR - .35, -20.6, DOOR + .35, -19.98], to='bakery', door='bakery-flap', position=[DOOR, .05, -19.35], rotation=0)
# The corners of the yard and the gate are out of the dog's reach; the door is not.
DOG = dict(id='dog-rex', position=[REST[0], .03, REST[1]], rotation=-90, stake=[STAKE[0], .03, STAKE[1]], chain=CHAIN,
           around=[[46.2, -18.25, 47.7, -16.75], [38.95, -19.3, 40.2, -18.1], [44.5, -13.7, 45.6, -12.9]])


def yard(g):
    """Builds it with the short words of make-home-scene.py."""
    F = 'wood.fence'
    g.house('old-bakery', 'shop.oven', DOOR, -24, 180, 'roof.clay')
    g.hedge('bakery-side-1', [36.4, -20.95], [38.05, -20.95]); g.hedge('bakery-side-2', [46.35, -20.95], [48.0, -20.95])
    g.slab('bakery-cobbles', [X0, Z0 - .1, X1, Z1], .03, 'cobbles', .15); g.slab('bakery-path', [GATE - .6, Z1, GATE + .6, 2], .015, 'gravel', .1)
    g.wall('bakery-fence-1', [36.75, Z1], [GATE - .55, Z1], 1.0, F, t=.08); g.wall('bakery-fence-2', [GATE + .55, Z1], [X1, Z1], 1.0, F, t=.08); g.wall('bakery-fence-3', [X1, Z1], [X1, -16.55], 1.0, F, t=.08)
    g.obj('bakery-gate', 'garden.gate', GATE - .55, .03, Z1, 100)
    g.obj('bakery-warning', 'sign.dog', GATE + 1.15, .62, Z1 + .045)
    g.obj('old-bakery-flap-1', 'flap.door', DOOR, .03, -20.4, 180)
    g.obj('bakery-kennel', 'kennel', 46.95, .03, REST[1], 90); g.obj('bakery-anchor', 'chain.anchor', STAKE[0], .03, STAKE[1], 40)
    g.obj('bakery-barrel-1', 'barrel', 39.3, .03, -18.9); g.obj('bakery-barrel-2', 'barrel', 39.85, .03, -18.45, 40)
    g.obj('bakery-crate-1', 'crate.wooden', 45.05, .03, -13.4, 12); g.obj('bakery-crate-2', 'crate.wooden', 45.05, .39, -13.4, 6)
    g.obj('bakery-sacks', 'sacks', 44.7, .03, -20.05, 180); g.obj('bakery-trough', 'trough', 37.3, .03, -15.4, 90)
    g.obj('bakery-lamp', 'lamp.street', 47.3, 0, -12.1)
    g.obj('bakery-pot-1', 'pot.clay', 37.4, .03, -19.8); g.obj('bakery-pot-plant', 'flowers.tall', 37.4, .2, -19.8)


# --- The shop ---
def shop():
    k = kit.Kit()
    slab, wall, obj = k.slab, k.wall, k.obj
    W, D, H = 8.4, 6.8, 3.0
    f = .02
    # What is seen through the windows
    slab('land', [-60, -60, 70, 70], -.16, 'grass'); slab('front', [-3, -9, 12, -.1], 0, 'cobbles', .16)
    wall('front-fence', [-3, -9], [12, -9], 1.0, 'wood.fence', thickness=.08)
    for i, (x, z) in enumerate(((-1, -16), (6, -19), (12, -14))): obj(f'out-tree-{i + 1}', 'tree.park', x, -.1, z, i * 80)
    for i, x in enumerate((-4, 5, 14)): obj(f'behind-{i + 1}', ('house.pale', 'house.cream', 'house.rose')[i], x, 0, 20, 0)
    # Walls
    slab('floor', [0, 0, W, D], f, 'tiles.check'); slab('ceiling', [-.1, -.1, W + .1, D + .1], H + .12, 'plaster.white', .12)
    I, X = 'plaster.cream', 'brick.red'
    wall('north', [0, 0], [W, 0], H, I, X, [window(1.5, 1.9, 1.7, .75), window(6.7, 1.9, 1.7, .75)], thickness=.24, skirting='right')
    wall('south', [0, D], [W, D], H, X, I, [window(6.4, 1.2, 1.1, 1.3)], thickness=.24, skirting='left')
    wall('west', [0, .12], [0, D - .12], H, X, I, thickness=.24, skirting='left'); wall('east', [W, .12], [W, D - .12], H, I, X, thickness=.24, skirting='right')
    # In front of the counter
    obj('bakery-door-flap', 'flap.door', 4.1, f + .02, .13, 180); obj('bakery-mat', 'bath-mat', 4.1, f, .75)
    obj('bread-counter', 'counter.bread', 4.7, f, 3.1, 180); obj('bread-till', 'till', 5.6, f + .95, 3.1, 180)
    obj('rolls-1', 'tray.buns', 4.2, f + .95, 3.1); obj('bread-basket-1', 'basket.bread', 1.0, f, 1.0); obj('bread-basket-2', 'basket.bread', 6.95, f, .62)
    obj('baguettes-1', 'stand.baguettes', 7.85, f, .55); obj('baguettes-2', 'stand.baguettes', .5, f, .5)
    obj('rack-1', 'rack.bread', W - .37, f, 2.2, -90); obj('rack-2', 'rack.bread', .37, f, 2.4, 90)
    obj('prices', 'sign.prices', W - .13, 1.75, 4.1, -90)
    # Behind it
    obj('oven', 'oven.bread', 1.95, f, D - .98, 180); obj('baker-table', 'table.baker', 5.6, f, 4.75)
    obj('water-bucket', 'bucket.water', 7.75, f, 4.3); obj('flour-1', 'sacks', 7.7, f, 6.25, 180); obj('peel-1', 'peel', 3.75, f, D - .16, 180); obj('peel-2', 'peel', 4.15, f, D - .16, 180)
    obj('shelf-jars', 'cafe.shelf', .13, 1.75, 4.2, 90)
    for i, (x, z) in enumerate(((2.2, 2), (6.2, 2), (5.6, 4.9))): obj(f'bakery-panel-{i + 1}', 'lamp.panel', x, H, z)
    # To carry off; names must differ from those in other scenes
    obj('bun-1', 'bun', 6.25, f + .88, 4.6); obj('bun-2', 'bun', 6.42, f + .88, 4.78, 50); obj('bun-3', 'bun', 3.6, f + .96, 3.15, 20); obj('bun-4', 'bun', 1.35, f + .01, .75, 80)
    obj('baguette-1', 'baguette', 7.35, f + .01, 1.2, 25)
    people = [dict(id='person-bruno', person='bruno', position=[5.6, f, 5.6], rotation=180, pose='stand')]
    kit.write('bakery', dict(name='Old bakery', startHour=10.5), k.S, k.O,
              zones=[dict(id='outside', type='outdoor', area=[-60, -60, 70, 70]), dict(id='bakery-shop', name='The Old Oven', type='indoor', area=[0, 0, W, D])],
              markers=[dict(type='catSpawn', position=[4.1, .05, 1.4], rotation=0)], people=people,
              doors=[dict(id='bakery-flap', name='the yard, and the dog', area=[3.75, 0, 4.45, .5], to='home', door='old-bakery-flap', position=[4.1, .05, 1.2], rotation=0)])


if __name__ == '__main__': shop()
