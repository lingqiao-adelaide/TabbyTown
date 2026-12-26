"""The west of the neighbourhood: three homes for cats, Mitten Lane and the village green.
Used by make-home-scene.py, which passes its own helpers in as `g`."""
import math

F = 'wood.fence'
f = .02  # floor height indoors


class Plot:
    """Places things measured from the back left corner of a house, whose front faces +Z.
    `turn` is 0 for a house that faces south and 180 for one that faces north."""

    def __init__(self, g, key, ox, oz, turn=0):
        self.g, self.key, self.ox, self.oz, self.turn, self.n = g, key, ox, oz, turn, 0
        self.s = -1 if turn else 1

    def at(self, x, z): return self.ox + self.s * x, self.oz + self.s * z
    def id(self, name): return f'{self.key}-{name}'

    def area(self, a):
        (x0, z0), (x1, z1) = self.at(a[0], a[1]), self.at(a[2], a[3])
        return [round(v, 3) for v in (min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1))]

    def wall(self, name, a, b, *rest, skirting=None, **more):
        self.g.wall(self.id(name), [round(v, 3) for v in self.at(*a)], [round(v, 3) for v in self.at(*b)], *rest, **more)
        if skirting: self.g.S[-1]['skirting'] = skirting

    def slab(self, name, a, *rest): self.g.slab(self.id(name), self.area(a), *rest)
    def zone(self, name, title, kind, a): self.g.Z.append(dict(id=self.id(name) if name else self.key, name=title, type=kind, area=self.area(a)))

    def obj(self, prefab, x, y, z, rot=0, name=None):
        self.n += 1
        wx, wz = self.at(x, z)
        self.g.obj(self.id(name or f'{prefab.replace(".", "-")}-{self.n}'), prefab, wx, y, wz, (rot + self.turn) % 360)

    def many(self, things):
        for t in things: self.obj(*t)


def shell(p, w, d, outside, inside, roof, floor, front, back=(), left=(), right=()):
    """Floor, four walls with their openings, ceiling and roof."""
    p.slab('floor', [0, 0, w, d], f, floor)
    p.slab('ceiling', [-.1, -.1, w + .1, d + .1], 2.8, 'plaster.white', .1)
    p.wall('north', [0, 0], [w, 0], 2.7, inside, outside, list(back), skirting='right')
    p.wall('east', [w, 0], [w, d], 2.7, inside, outside, list(right), skirting='right')
    p.wall('south', [0, d], [w, d], 2.7, outside, inside, list(front), skirting='left')
    p.wall('west', [0, .06], [0, d - .06], 2.7, outside, inside, list(left), skirting='left')
    p.g.S.append(dict(id=p.id('roof'), type='roof', area=p.area([-.5, -.5, w + .5, d + .5]), base=2.78, height=2, ridge='x', material=roof, gableMaterial=outside))


def tiled(p, a):
    """Bathroom floor, laid just above the boards."""
    p.slab('tiles', a, f + .004, 'tiles.floor', .02)


def lot(p, title, x0, x1, back, front, door, start, sides, flaps_back):
    """Garden round a house: path, low front wall with a gate, fences with cat flaps, grass and the name plate."""
    g = p.g
    flap = lambda at: [dict(type='catflap', at=at, width=.36, height=.4)]
    for name, x, at in sides: p.wall(f'fence-{name}', [x, back + .04], [x, front - .2], 1.5, F, None, flap(at) if at else None, t=.08)
    p.wall('fence-back', [x0, back], [x1, back], 1.5, F, None, flap(flaps_back) if flaps_back else None, t=.08)
    for k, a, b in (('a', x0 + .1, door - .6), ('b', door + .6, x1 - .1)): p.wall(f'garden-wall-{k}', [a, front - .15], [b, front - .15], .62, 'brick.pale', t=.24)
    p.obj('garden.gate', door - .58, 0, front - .15, 100, 'gate')
    p.slab('path', [door - .55, p.depth + .06, door + .55, front], .02, 'paving', .1)
    # Turned to the street, just inside the wall.
    p.obj('home.plate', door + 1.35, 0, front - .5, 0, 'plate')
    p.zone('garden', f'{title} garden', 'outdoor', [x0, back, x1, front])
    p.zone(None, title, 'indoor', [0, 0, p.width, p.depth])
    x, z = p.at(start[0], start[1])
    g.M.append(dict(type='home', name=title, position=[round(x, 2), .05, round(z, 2)], rotation=(start[2] + p.turn) % 360, sign=p.id('plate')))


def grass(p, a, holes):
    p.g.S.append(dict(id=p.id('blades'), type='grass', area=p.area(a), top=0, density=55, height=.055, holes=[p.area(h) for h in holes]))


def door(at, width=.95): return dict(type='doorway', at=at, width=width, height=2.1)
def win(at, w, h, sill): return dict(type='window', at=at, width=w, height=h, sill=sill)
def flap(at): return dict(type='catflap', at=at, width=.36, height=.42)


def rose_cottage(g):
    p = Plot(g, 'rose-cottage', -58, 4); p.width, p.depth = 9, 7
    W = 'plaster.white'
    shell(p, 9, 7, 'plaster.rose', 'plaster.cream', 'roof.clay', 'floor.oak',
          front=[win(2.0, 2, 1.7, .6), door(4.9, 1), win(7.65, 1.3, 1.3, .9)], back=[win(1.9, 1.1, .95, 1.25), flap(5.6), win(7.3, .7, .7, 1.6)], left=[win(2.6, 1.4, 1.3, .9)])
    p.wall('rooms', [6.3, .08], [6.3, 6.92], 2.7, W, None, [door(1.82), door(3.92)], skirting='both')
    p.wall('bath', [6.38, 2.8], [8.92, 2.8], 2.7, W, 'tiles.wall', skirting='right')
    tiled(p, [6.36, .06, 8.94, 2.74])
    p.many([
        # kitchen
        ('fridge.modern', .5, f, .4), ('counter.sink', 1.9, f, .37), ('stove', 3.18, f, .37), ('counter.small', 3.75, f, .37), ('cupboard.wall', 3.75, 1.5, .23),
        ('kettle', 1.2, .92, .3), ('pot', 3.29, .89, .3), ('microwave', 3.75, .92, .33), ('plant.aloe', 1.5, .92, .2),
        ('bowl.food', 4.6, f, .42), ('bowl.water', 4.95, f, .42),
        ('table.wood', 2.2, f, 2.7), ('chair.leather', 1.95, f, 2.05), ('chair.leather', 2.45, f, 3.35, 180), ('chair.leather', 3.1, f, 2.7, -90), ('lamp.pendant', 2.2, 1.53, 2.7),
        ('vase.slim', 2.2, .82, 2.7), ('cup', 1.9, .83, 2.6),
        # living room
        ('sofa.linen', .53, f, 5.0, 90), ('cushions', .42, .52, 4.4, 100), ('rug.teddy', 1.95, f, 5.0, 90), ('table.coffee', 1.95, .03, 5.0), ('cup', 2.0, .43, 5.2), ('vase.round', 1.95, .43, 4.7),
        ('cat-tree', .5, f, 6.62), ('nightstand', 5.98, f, 5.95, -90), ('television', 5.98, .57, 5.95, -90), ('den', 5.8, f, 5.0, -90), ('scratching-post', 5.95, f, 2.75),
        ('plant.potted', .38, f, 3.6), ('picture.landscape', .06, 1.55, 5.5, 90), ('clock.wall', 4.4, 1.75, .06), ('ball.yarn', 3.2, f, 4.6), ('toy-mouse', 3.6, f, 5.6, 40),
        # bathroom
        ('bathtub', 8.5, f, 1.02, -90), ('duck', 8.5, .14, 1.3, 30), ('toilet', 7.4, f, .44), ('basin', 7.6, f, 2.46, 180), ('mirror', 7.6, 1.65, 2.74, 180), ('litter-box', 6.75, f, .4), ('bath-mat', 7.6, f, 1.4),
        # bedroom
        ('bed.double', 7.85, f, 5.9, -90), ('nightstand', 8.66, f, 4.7, -90), ('lamp.desk', 8.68, .57, 4.7, -90), ('drawers.tall', 8.2, f, 3.13), ('basket', 7.2, f, 3.1), ('sock', 7.0, f, 4.7, 30), ('picture.landscape', 8.94, 1.7, 5.9, -90),
    ])
    # garden: roses and a tea table in front, a small pond behind
    lot(p, 'Rose cottage', -4, 14, -8, 14, 4.9, (3.6, 4.3, 90), [('west', -3.98, 5)], 9)
    p.wall('fence-east', [14, -7.96], [14, -.2], 1.5, F, t=.08)
    p.many([('table.bistro', 1.2, 0, 10.3, 25), ('planter.box', 3.4, 0, 7.5), ('flowers.tall', 3.2, .37, 7.5), ('leafy.large', 3.65, .37, 7.5, 70), ('planter.box', 6.6, 0, 7.5), ('flowers.tall', 6.4, .37, 7.5, 90), ('flowers.tall', 6.85, .37, 7.5, 200),
            ('pond', 10, 0, -3.6), ('bin.metal', -.9, 0, 1.2, 90), ('stump', 2.2, -.02, -4.2, 40), ('dirt-patch', -2, 0, -5.8, 20), ('gnome', 6.4, 0, 12.2, 10), ('watering-can', 8.2, .02, 8.2, 50), ('catnip', 11.6, .02, 9.6, 20), ('feather', 4.4, .02, -5.6, 30)])
    g.bench(p.id('bench'), *p.at(7.6, -.62), 180)
    for i in range(12):
        a = 2 * math.pi * i / 12
        p.obj('rock.pond', 10 + 1.2 * math.cos(a), -.02, -3.6 + 1.2 * math.sin(a), round(90 - math.degrees(a) + i * 37 % 40 - 20))
    for i, (x, z) in enumerate([(-3.2, 13), (-1.8, 13.2), (-.2, 13.1), (1.4, 13.2), (3, 13.1), (8.4, 13.1), (10, 13.2), (11.6, 13), (13, 12.8), (12.8, 10.6), (10.6, 7.6), (-3.2, 8.4), (-3.3, 3), (-3, -2.6), (0, -7.2), (3.4, -7.2), (7, -7.2), (12.6, -7), (12.9, -1.2)]):
        p.obj(['flowers.tall', 'periwinkle', 'flowers.low', 'fern.large', 'flowers.tall', 'leafy.large'][i % 6], x, -.01, z, i * 67 % 360)
    grass(p, [-3.9, -7.9, 13, 13.8], [[-.1, -.1, 9.1, 7.1], [4.3, 7, 5.5, 14], [8.8, -4.8, 11.2, -2.4], [-2.9, -6.7, -1.1, -4.9]])


def blue_house(g):
    p = Plot(g, 'blue-house', -76, 4.5); p.width, p.depth = 10, 6.5
    W = 'plaster.white'
    shell(p, 10, 6.5, 'plaster.blue', W, 'roof.slate', 'floor.herringbone',
          front=[win(.9, 1.2, 1.3, .9), win(5.9, 2.4, 1.7, .6), door(8.3, 1)], back=[win(1.5, .7, .7, 1.6), flap(4.2), win(8.1, 1.1, .95, 1.25)], right=[win(3.5, 1.4, 1.3, .9)])
    p.wall('rooms', [3.2, .08], [3.2, 6.42], 2.7, W, None, [door(1.82), door(3.82)], skirting='both')
    p.wall('bath', [.08, 2.6], [3.12, 2.6], 2.7, W, 'tiles.wall', skirting='right')
    tiled(p, [.06, .06, 3.14, 2.54])
    p.many([
        # kitchen
        ('counter.small', 6.2, f, .37), ('stove', 6.8, f, .37), ('counter.sink', 8.1, f, .37), ('fridge.modern', 9.5, f, .4), ('cupboard.wall', 6.2, 1.5, .23), ('pot', 6.91, .89, .3), ('kettle', 7.4, .92, .3), ('laptop', 6.2, .92, .4),
        ('bowl.food', 5.2, f, .42), ('bowl.water', 5.55, f, .42),
        ('table.cafe', 8.6, f, 2.9), ('chair.white', 7.9, f, 2.9, 90), ('chair.white', 9.3, f, 2.9, -90), ('cup', 8.45, .77, 3.0), ('plate.croissant', 8.75, .77, 2.85, 40),
        # living room
        ('sofa.leather', 5.9, f, 5.93, 180), ('rug.teddy', 5.9, f, 4.6), ('table.coffee', 5.9, .03, 4.6, 90), ('cup', 5.6, .43, 4.65), ('vase.round', 6.2, .43, 4.6),
        ('lamp.pendant', 6.2, 1.53, 3.3), ('nightstand', 3.55, f, 5.1, 90), ('television', 3.55, .57, 5.1, 90), ('den', 3.72, f, 2.9, 90), ('scratching-post', 3.62, f, 6.05), ('chair.lounge', 9.2, f, 5.3, -115), ('cat-tree', 9.58, f, 4.0, -90),
        ('plant.potted', 9.68, f, 1.4), ('picture.landscape', 9.94, 1.6, 5.4, -90), ('clock.wall', 5.2, 1.75, .06), ('picture.landscape', 3.26, 1.6, 5.1, 90), ('ball.yarn', 7.4, f, 4.0), ('toy-mouse', 6.9, f, 2.0, 70),
        # bathroom
        ('bathtub', .98, f, .5), ('duck', .7, .14, .5, 30), ('toilet', .45, f, 1.6, 90), ('basin', 1.5, f, 2.26, 180), ('mirror', 1.5, 1.65, 2.54, 180), ('litter-box', 2.75, f, .36), ('bath-mat', 1.6, f, 1.4),
        # bedroom
        ('bed.double', 1.17, f, 4.55, 90), ('nightstand', .34, f, 5.76, 90), ('lamp.desk', .32, .57, 5.76, 90), ('drawers.tall', 2.2, f, 6.17, 180), ('basket', .4, f, 3.2, 90), ('sock', 2.6, f, 4.9, 110), ('picture.landscape', .06, 1.7, 4.55, 90),
    ])
    # garden: a picnic table in front, a sandpit and a shed behind
    lot(p, 'Blue house', -3.9, 14, -8.5, 13.5, 8.3, (6.6, 3.0, 180), [('west', -3.88, 5.5)], 6)
    p.many([('table.picnic', 3, 0, 10), ('parasol', .6, 0, 10), ('sandpit', 1, 0, -5.2, 8), ('shed', 11.8, 0, -6.6, 180), ('crate.wooden', 9.6, 0, -.6), ('crate.wooden', 9.6, .36, -.6, 9), ('bin.metal', 11.2, 0, 1.2, 90),
            ('dirt-patch', 6, 0, -5.4, 60), ('rock.large', 11.9, -.03, 9.6, 35), ('planter.long', 5.9, 0, 6.95), ('flowers.tall', 5.6, .35, 6.95), ('periwinkle', 6.1, .35, 6.95, 90), ('catnip', -2.4, .02, 2.6, 80), ('ball.yarn', 2.2, .03, -2.4)])
    for i, (x, z) in enumerate([(-3, 12.6), (-1, 12.7), (1, 12.6), (3.4, 12.7), (5.6, 12.6), (11, 12.6), (12.8, 12.5), (13, 7), (13, 3), (-3.1, 8), (-3, .4), (-3, -7.4), (3.6, -7.6), (8.6, -7.6), (13.1, -3)]):
        p.obj(['fern.large', 'shrub.wild', 'periwinkle', 'fern.small', 'leafy.large'][i % 5], x, -.01, z, i * 83 % 360)
    grass(p, [-3.8, -8.4, 13.9, 13.3], [[-.1, -.1, 10.1, 6.6], [7.7, 6.5, 8.9, 13.5], [-.6, -6.8, 2.6, -3.6], [5.1, -6.3, 6.9, -4.5], [10.6, -7.8, 13.1, -5.4]])


def stone_house(g):
    p = Plot(g, 'stone-house', -48.75, 42, 180); p.width, p.depth = 8.5, 8
    W = 'plaster.white'
    shell(p, 8.5, 8, 'sandstone', 'plaster.sage', 'roof.slate', 'floor.oak',
          front=[win(2.1, 1.7, 1.5, .8), door(4.2, 1), win(6.5, 1.7, 1.5, .8)], back=[win(1.6, 1.1, .8, 1.5), win(4.72, 1.1, .95, 1.25), win(7.5, .7, .7, 1.6)], left=[win(2.0, 1.2, 1.3, .9), flap(6.84)], right=[win(4.5, 1.4, 1.3, .9)])
    p.wall('bedroom-side', [3.6, .08], [3.6, 4.06], 2.7, W, skirting='both')
    p.wall('bedroom-front', [.08, 4], [3.54, 4], 2.7, W, None, [door(2.82)], skirting='both')
    p.wall('bath-side', [6, .08], [6, 2.66], 2.7, W, 'tiles.wall', skirting='right')
    p.wall('bath-front', [6.06, 2.6], [8.42, 2.6], 2.7, W, 'tiles.wall', [door(.64)], skirting='right')
    tiled(p, [6.06, .06, 8.44, 2.54])
    p.many([
        # kitchen
        ('counter.sink', 4.72, f, .37), ('stove', 3.99, f, 1.02, 90), ('fridge.modern', 4.0, f, 1.68, 90), ('kettle', 4.1, .92, .3), ('plant.aloe', 4.4, .92, .2), ('pot', 3.95, .89, 1.1),
        ('bowl.food', 5.72, f, 1.5), ('bowl.water', 5.72, f, 1.85),
        # living and dining room
        ('sofa.linen', 1.25, f, 4.53), ('cushions', .7, .52, 4.42, 10), ('rug.teddy', 1.25, f, 5.95), ('table.coffee', 1.25, .03, 5.95, 90), ('cup', 1.5, .43, 5.9), ('vase.round', .95, .43, 5.95),
        ('nightstand', .85, f, 7.66, 180), ('television', .85, .57, 7.66, 180), ('den', 4.07, f, 3.0, 90), ('scratching-post', 3.2, f, 7.62),
        ('table.wood', 6.6, f, 4.6), ('chair.leather', 6.35, f, 3.95), ('chair.leather', 6.85, f, 5.25, 180), ('chair.leather', 7.5, f, 4.6, -90), ('lamp.pendant', 6.6, 1.53, 4.6), ('cup', 6.3, .83, 4.5), ('vase.slim', 6.6, .82, 4.6),
        ('bookcase', 8.24, f, 6.35, -90), ('chair.lounge', 6.8, f, 7.05, 205), ('cat-tree', 8.08, f, 7.6), ('plant.potted', 3.95, f, 3.75), ('picture.landscape', 1.65, 1.6, 4.06), ('clock.wall', 7.8, 1.85, 2.66),
        ('ball.yarn', 4.9, f, 5.4), ('toy-mouse', 2.6, f, 6.6, 20),
        # bathroom
        ('bathtub', 7.5, f, .5), ('duck', 7.7, .14, .5, 60), ('toilet', 8.04, f, 1.5, -90), ('basin', 7.85, f, 2.26, 180), ('mirror', 7.85, 1.65, 2.54, 180), ('litter-box', 6.36, f, 1.35, 90), ('bath-mat', 7.2, f, 1.35),
        # bedroom
        ('bed.double', 1.6, f, 1.14), ('nightstand', .4, f, .36), ('nightstand', 2.8, f, .36), ('lamp.desk', .4, .57, .33), ('alarm-clock', 2.8, .57, .36), ('drawers.tall', .32, f, 3.25, 90), ('basket', 3.3, f, 1.5, 90), ('sock', 2.7, f, 2.5, 60),
    ])
    # garden: a tree and a stone cat behind, herbs in front
    lot(p, 'Stone house', -4.65, 13.2, -7.9, 13, 4.2, (4.9, 6.1, 180), [('west', -4.63, None), ('east', 13.2, 18.4)], None)
    p.many([('tree.jacaranda', 2, 0, -4.6), ('stump', 4.2, -.02, -5.4, 80), ('plinth', 9.6, 0, -4.4), ('statue.cat', 9.6, .9, -4.4), ('dirt-patch', -2.6, 0, -2, 20), ('bin.metal', 9.5, 0, 1.4, 90), ('table.bistro', 9.8, 0, 10, 60),
            ('planter.box', 2.1, 0, 8.45), ('leafy.large', 1.9, .37, 8.45), ('flowers.low', 2.3, .37, 8.45, 80), ('planter.box', 6.5, 0, 8.45), ('flowers.tall', 6.3, .37, 8.45), ('leafy.large', 6.7, .37, 8.45, 130), ('gnome', 2.6, 0, 11.6, 0), ('catnip', 11.6, .02, 4, 20), ('flower', -2.4, .02, 9.4, 50)])
    for i, (x, z) in enumerate([(-3.6, 12.1), (-1.6, 12.2), (.6, 12.1), (2.4, 12.2), (7.6, 12.1), (9.8, 12.2), (12, 12), (12.4, 7.6), (12.3, 1), (-3.8, 7), (-3.8, 2.4), (-3.7, -6.9), (-.6, -7), (6.6, -7), (12, -6.8), (8.6, -4.2), (10.6, -4.3)]):
        p.obj(['leafy.large', 'fern.small', 'flowers.low', 'shrub.wild', 'flowers.tall', 'fern.large'][i % 6], x, -.01, z, i * 71 % 360)
    grass(p, [-4.5, -7.8, 12.4, 12.7], [[-.1, -.1, 8.6, 8.1], [3.6, 8, 4.8, 13], [-3.5, -2.9, -1.7, -1.1], [9.1, -4.9, 10.1, -3.9]])


def streets(g):
    obj, slab, hedge, house = g.obj, g.slab, g.hedge, g.house
    # Mitten Lane, pavements, back lane
    slab('road-mitten-n', [-88, -80, -82, 20], -.12, 'asphalt', .1); slab('road-mitten-s', [-88, 27, -82, 110], -.12, 'asphalt', .1)
    for n, a in dict(near=[-82, 18, -44, 20], near2=[-118, 18, -88, 20], far=[-82, 27, -44, 29], far2=[-118, 27, -88, 29], en=[-82, -24, -80, 18], wn=[-90, -24, -88, 18], es=[-82, 29, -80, 46], ws=[-90, 29, -88, 46]).items(): slab('pavement-west-' + n, a, 0, 'stone', .3)
    slab('back-lane-west', [-80, -8, -31, -4], 0, 'cobbles', .16)
    for n, a in dict(homes=[-80, -4, -44, 18], north=[-80, -24, -44, -8], green=[-118, -24, -90, 18], south=[-80, 29, -44, 50], corner=[-118, 29, -90, 46]).items(): slab('lawn-west-' + n, a, 0, 'grass', .16)
    # neighbours' houses
    CL, SL, TL = 'roof.clay', 'roof.slate', 'roof.tiles'
    house('mitten-n1', 'house.pale', -52, -15.5, 180, CL); house('mitten-n2', 'house.cream', -62, -15.5, 180, SL); house('mitten-n3', 'house.red', -72.5, -15.5, 180, TL)
    house('mitten-s1', 'house.rose', -71, 37, 0, SL); house('green-s1', 'house.blue', -96, 37, 0, CL); house('green-s2', 'house.brown', -107, 37, 0, SL)
    house('green-n1', 'house.cream', -97, -20, 180, TL); house('green-n2', 'house.pale', -109, -20, 180, CL)
    for i, (k, x, z, rot) in enumerate([('house.brown', -126, 8, 180), ('house.cream', -126, 37, 0), ('house.blue', -93.5, -32, -90), ('house.brown', -76.5, -32, 90), ('house.red', -93.5, 55, -90), ('house.pale', -76, 55, 90), ('house.cream', -64, 57, 0), ('house.blue', -50, 57, 0)]):
        house(f'far-west-{i + 1}', k, x, z, rot, [CL, SL, TL][i % 3], 2.4, False)
    # edges
    H = [([-44, -4], [-31.2, -4]), ([-44, -8.35], [-31.2, -8.35]), ([-43.9, -13], [-43.9, -8.35]), ([-47.5, -13], [-43.9, -13]), ([-58, -13], [-56.5, -13]), ([-68, -13], [-66, -13]), ([-79.7, -13], [-77, -13]),
         ([-79.7, -23.4], [-79.7, -13]), ([-82, -23.4], [-79.7, -23.4]), ([-90.4, -23.4], [-88, -23.4]), ([-90.4, -23.4], [-90.4, -14.2]), ([-117.8, -14.2], [-90.4, -14.2]), ([-117.8, -14.2], [-117.8, 20]),
         ([-117.8, 27], [-117.8, 35]), ([-117.8, 35], [-111.4, 35]), ([-102.6, 35], [-99.9, 35]), ([-92.1, 35], [-90.3, 35]), ([-90.3, 35], [-90.3, 45.8]), ([-90.3, 45.8], [-88, 45.8]), ([-82, 45.8], [-79.7, 45.8]), ([-79.7, 35], [-79.7, 45.8]), ([-79.7, 35], [-74.9, 35]), ([-67.1, 35], [-62.3, 35])]
    for i, (a, b) in enumerate(H): hedge(f'edge-west-{i + 1}', a, b)
    for i in range(3):
        obj(f'barrier-mn{i + 1}', 'barrier.roadworks', -86.9 + i * 1.95, -.12, -23.2 + .07 * i)
    # low garden walls of the three houses you cannot enter
    for i, (x0, x1, gap) in enumerate([(-79.8, -62.3, -72.3), (-101.2, -90.2, -97.3), (-117.4, -101.5, -108.5)]):
        for k, (a, b) in enumerate(((x0, gap - .6), (gap + .6, x1))): g.wall(f'garden-wall-west-{i + 1}{"ab"[k]}', [a, 29.2], [b, 29.2], .62, 'brick.pale', t=.24)
        obj(f'gate-west-{i + 1}', 'garden.gate', gap - .58, 0, 29.2, -100); slab(f'garden-path-west-{i + 1}', [gap - .55, 29.1, gap + .55, 33], .02, 'paving', .1)
    g.wall('south-front-west', [-101.35, 29.3], [-101.35, 33.4], .9, F, t=.08)
    # street furniture
    for i, (x, z) in enumerate([(-46, 27.4), (-58, 19.6), (-70, 27.4), (-91, 19.6), (-104, 27.4), (-114, 19.6), (-88.4, 4), (-81.6, -8.8), (-88.4, -18), (-81.6, 38), (-60, -8.4)]): obj(f'lamp-west-{i + 1}', 'lamp.street', x, 0, z)
    for i, (x, z, r) in enumerate([(-50, 19.45, 60), (-63, 19.45, 200), (-76.5, 19.45, 320), (-58, 27.6, 100), (-66, 27.6, 20), (-97, 19.45, 250), (-98, 27.6, 160), (-112, 27.6, 70)]): obj(f'street-tree-west-{i + 1}', 'tree.street', x, 0, z, r); obj(f'tree-pit-west-{i + 1}', 'tree.pit', x, 0, z)
    for i, (x, z, r) in enumerate([(-59, 26.05, -90), (-73, 20.95, 90), (-105, 26.05, -90), (-83.1, 0, 0), (-86.9, -12, 180)]): obj(f'car-west-{i + 1}', 'car.covered', x, -.12, z, r)
    obj('crossing-w1', 'crossing', -78.6, -.12, 23.5); obj('crossing-w2', 'crossing', -85, -.12, 15.5, 90); obj('crossing-w3', 'crossing', -91.4, -.12, 23.5)
    for i, x in enumerate((-52, -68, -106)): obj(f'dashes-west-{i + 1}', 'road.dashes', x, -.12, 23.5)
    for i, z in enumerate((-14, 2, 38)): obj(f'lane-dashes-west-{i + 1}', 'road.dashes', -85, -.12, z, 90)
    for i, (x, z) in enumerate([(-88.4, 18.15), (-81.6, 18.15), (-81.6, 28.4), (-88.4, 28.4)]): obj(f'bollard-west-{i + 1}', 'bollard', x, 0, z)
    obj('sign-mitten', 'sign.mitten', -81.7, 0, 16.6, 90); obj('sign-street-west', 'sign.street', -80.3, 0, 19.7); obj('postbox-west', 'postbox', -90.2, 0, 27.5); obj('hydrant-west', 'hydrant', -47.6, 0, 27.5)
    for i, (x, z, r) in enumerate([(-55, -4.6, 0), (-66, -7.5, 20), (-76.6, -7.6, 0)]): obj(f'lane-bin-west-{i + 1}', 'bin.metal', x, 0, z, r)
    obj('lane-crate-west-1', 'crate.wooden', -48.4, 0, -4.6); obj('lane-crate-west-2', 'crate.wooden', -48.4, .36, -4.6, 8); obj('lane-crate-west-3', 'crate.large', -72, 0, -7.4)
    for i, (x, z, k) in enumerate([(-46, -9.4, 'fern.large'), (-55, -9.6, 'flowers.tall'), (-60.6, -10, 'shrub.wild'), (-67, -9.6, 'periwinkle'), (-75, -9.6, 'fern.large'), (-78.6, -11, 'shrub.wild'), (-78, 30.2, 'periwinkle'), (-75, 30.1, 'flowers.tall'), (-69, 30.2, 'fern.large'), (-65, 30.1, 'shrub.wild'), (-100, 30.2, 'flowers.tall'), (-94, 30.2, 'periwinkle'), (-91.6, 32.4, 'shrub.wild'), (-116, 30.4, 'fern.large'), (-112, 30.2, 'flowers.tall'), (-105, 30.2, 'fern.large'), (-103, 32.6, 'periwinkle')]): obj(f'west-plant-{i + 1}', k, x, -.01, z, i * 67 % 360)
    g.blades('grass-west-north', [-79.3, -11.9, -44.4, -8.8], 55, .05); g.blades('grass-west-south', [-79.2, 29.5, -62.4, 33.3], 55, .05); g.blades('grass-west-corner', [-117.3, 29.5, -90.3, 33.3], 55, .05)


def green(g):
    """Village green: duck pond, playground and an orchard."""
    obj, slab, hedge = g.obj, g.slab, g.hedge
    slab('green-path-e', [-97.5, 1.4, -90, 3.4], .02, 'gravel', .1); slab('green-path-s', [-105, 8.6, -103, 18], .02, 'gravel', .1); slab('green-square', [-111, 1.4, -97.5, 8.6], .02, 'gravel', .1)
    hedge('green-hedge-1', [-90.4, -13.8], [-90.4, 1.2], .9, .6); hedge('green-hedge-2', [-90.4, 3.6], [-90.4, 17.6], .9, .6); hedge('green-hedge-3', [-103, 17.5], [-90.4, 17.5], .9, .6); hedge('green-hedge-4', [-117.5, 17.5], [-105, 17.5], .9, .6)
    obj('duck-pond', 'pond.large', -104.5, 0, -5)
    for i in range(34):
        a = 2 * math.pi * i / 34
        if i % 9 != 4: obj(f'duck-pond-rock-{i + 1}', 'rock.pond', -104.5 + 3.58 * math.cos(a), -.02, -5 + 3.58 * math.sin(a), round(90 - math.degrees(a) + i * 37 % 40 - 20))
    obj('duck-1', 'duck', -103.4, .02, -4.2, 40); obj('duck-2', 'duck', -105.6, .02, -5.8, 200)
    obj('swings', 'swings', -108.4, .02, 5.6); obj('slide', 'slide', -100.6, .02, 5.4, 90); obj('green-sandpit', 'sandpit', -104.3, .02, 6.6, 0)
    obj('green-log', 'log', -98.6, 0, -8.6, 35); obj('green-picnic', 'table.picnic', -95, 0, -4, 80); obj('green-treat', 'treat', -95, .8, -4); obj('green-rock', 'rock.large', -112.6, -.03, -1.6, 70)
    g.bench('green-bench-1', -105, .8, 180); g.bench('green-bench-2', -100, .8, 180); g.bench('green-bench-3', -112.4, 5, 90)
    obj('green-bin', 'bin.metal', -96.4, 0, 4.4); obj('green-lamp-1', 'lamp.street', -97, 0, 4.4 + 5); obj('green-lamp-2', 'lamp.street', -110.2, 0, .7)
    for i, (x, z, r) in enumerate([(-114, -10, 20), (-95.5, -10.4, 130), (-114.4, 12, 260), (-94.4, 12.4, 70), (-99, 13.4, 190), (-109.6, 13, 330)]): obj(f'green-tree-{i + 1}', 'tree.park', x, -.02, z, r)
    for i, (x, z, k) in enumerate([(-108.8, -5, 'fern.large'), (-108.2, -7.6, 'leafy.large'), (-101, -8.4, 'fern.large'), (-100, -5.6, 'flowers.tall'), (-104.6, -9.6, 'shrub.wild'), (-107, -1.2, 'fern.small'), (-116.6, -12.8, 'shrub.wild'), (-116.6, 3, 'fern.large'), (-116.4, 16, 'shrub.wild'), (-92, 16, 'fern.large'), (-92, -12.6, 'shrub.wild'), (-106.6, 11, 'flowers.tall'), (-101.6, 11, 'periwinkle'), (-106.4, 15, 'flowers.low'), (-101.8, 15.4, 'flowers.tall'), (-93, 5.4, 'periwinkle'), (-93, -.4, 'flowers.tall')]): obj(f'green-plant-{i + 1}', k, x, -.01, z, i * 77 % 360)
    for i, (k, x, y, z) in enumerate([('sardine', -107.4, .02, -1.8), ('flower', -98.2, .02, -11), ('catnip', -112.6, .02, 14.6), ('feather', -99, .02, 10.2), ('button', -100.6, 1.4, 5.4), ('toy-mouse', -76.6, .02, -9.4), ('bookmark', -56, .02, 28.2)]): obj(f'find-west-{i + 1}', k, x, y, z, i * 53)
    g.blades('grass-green', [-117.3, -13.7, -90.8, 17.1], 55, .055, [[-111.1, 1.3, -90, 8.7], [-105.1, 8.5, -102.9, 17.2], [-108.2, -8.7, -100.8, -1.3]])
    g.Z += [dict(id='mitten-lane', type='outdoor', area=[-90, -24, -80, 46]), dict(id='village-green', type='outdoor', area=[-118, -14.2, -90, 18])]


def build_west(g):
    streets(g); green(g)
    rose_cottage(g); blue_house(g); stone_house(g)
