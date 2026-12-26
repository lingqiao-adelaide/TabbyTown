"""What every scene script needs: short words for walls and things, and writing the files.

A scene is a folder in src/content/scenes/ with an `index.json` (people, paths, doors, and what is
always there) and one file for each place in it, which the game builds only while the cat is near.
See library.py for a small example."""
import glob, json, math, os

SCENES = 'src/content/scenes'


class Kit:
    """Collects the walls and things of a scene."""

    def __init__(self): self.S, self.O = [], []

    def slab(self, id, area, top, material, thickness=.2): self.S.append(dict(id=id, type='slab', area=area, top=top, thickness=thickness, material=material))

    def hedge(self, id, a, b, height=2.6, thickness=.7): self.S.append(dict(id=id, type='hedge', **{'from': a}, to=b, height=height, thickness=thickness))

    def wall(self, id, a, b, height, material, left=None, openings=None, **more):
        """`left` is the material on the left side, looking from a to b."""
        w = dict(id=id, type='wall', **{'from': a}, to=b, height=height, material=material, **more)
        if left: w['leftMaterial'] = left
        if openings: w['openings'] = openings
        self.S.append(w)

    def obj(self, id, prefab, x, y, z, rot=0):
        o = dict(id=id, prefab=prefab, position=[round(x, 2), round(y, 2), round(z, 2)])
        if rot: o['rotation'] = rot
        self.O.append(o)


def window(at, w, h, sill): return dict(type='window', at=at, width=w, height=h, sill=sill)
def doorway(at, w=.95, h=2.1): return dict(type='doorway', at=at, width=w, height=h)
def catflap(at, w=.36, h=.4): return dict(type='catflap', at=at, width=w, height=h)


def middle(d):
    """Where something is, for finding out which place it belongs to."""
    if 'position' in d: return d['position'][0], d['position'][2]
    x0, z0, x1, z1 = d['area'] if 'area' in d else [*d['from'], *d['to']]
    return (x0 + x1) / 2, (z0 + z1) / 2


def big(d):
    """Streets, lawns and other ground belong to the whole scene."""
    if d.get('type') != 'slab': return False
    x0, z0, x1, z1 = d['area']
    return (x1 - x0) * (z1 - z0) > 130


def lines(l): return '[\n' + ',\n'.join('    ' + json.dumps(x) for x in l) + '\n  ]'


def write(id, about, S, O, places=(), **more):
    """Writes a scene. `places` lists (name, [x0, z0, x1, z1]); `more` is zones, markers, people, spots, ways and doors."""
    folder = f'{SCENES}/{id}'
    os.makedirs(folder, exist_ok=True)
    files = {'index': ([], [])} | {name: ([], []) for name, _ in places}
    for which, things in enumerate((S, O)):
        for d in things:
            x, z = middle(d)
            name = 'index' if big(d) else next((n for n, (x0, z0, x1, z1) in places if x0 <= x < x1 and z0 <= z < z1), 'index')
            files[name][which].append(d)
    for old in glob.glob(f'{folder}/*.json'):
        if os.path.basename(old)[:-5] not in files: os.remove(old)
    for name, (s, o) in files.items():
        text = '{\n'
        if name == 'index':
            text += f'  "version": 1,\n  "name": {json.dumps(about["name"])},\n  "environment": {{ "sky": "clear", "startHour": {about["startHour"]} }},\n'
        text += f'  "structures": {lines(s)},\n  "objects": {lines(o)}'
        if name == 'index':
            for key in ('zones', 'markers'): more.setdefault(key, [])
            for key, value in more.items(): text += f',\n  "{key}": ' + (json.dumps(value) if isinstance(value, dict) else lines(value))
        open(f'{folder}/{name}.json', 'w').write(text + '\n}\n')
        print(f'{id}/{name}: {len(s)} structures, {len(o)} things')
