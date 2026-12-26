"""Where people walk, where they spend time and how their days go.
Used by make-home-scene.py. `npm test` checks that every path is free and that everyone gets everywhere."""

f = .02

# --- Paths: named points, joined in chains ---
P, L = {}, []


def chain(*items):
    """Points in a row; each is a name already known, or (name, x, z)."""
    names = []
    for i in items:
        if isinstance(i, tuple): P[i[0]] = [i[1], i[2]]; i = i[0]
        names.append(i)
    L.extend([a, b] for a, b in zip(names, names[1:]))


# Whisker Street, north side from west to east, and the south side
chain(('n-west', -112, 18.6), ('n-green', -104, 18.6), ('n-w3', -91.4, 18.6), ('n-mitten-w', -89.2, 18.6), ('n-mitten-e', -80.8, 18.6), ('n-w1', -78.6, 18.6), ('n-blue', -67.7, 18.6),
      ('n-rose', -53.1, 18.6), ('n-cottage', -38.1, 18.6), ('n-lane', -29, 18.6), ('n-west-2', -21.8, 18.6), ('n-west-1', -13.8, 18.6), ('n-brick', 8.5, 18.6), ('n-postbox', 19.6, 18.6),
      ('n-cafe', 24.6, 18.6), ('n-tabby-w', 27.1, 18.6), ('n-tabby-e', 35, 18.6), ('n-e3', 37.5, 18.6), ('n-park', 53, 18.6), ('n-east', 69, 18.6))
chain(('s-west', -115, 28.4), ('s-green-2', -108.5, 28.4), ('s-green-1', -97.3, 28.4), ('s-w3', -91.4, 28.1), ('s-mitten-w', -89, 28.1), ('s-mitten-e', -81, 28.1), ('s-w1', -78.6, 28.1), ('s-mitten-1', -72.3, 28.4),
      ('s-stone', -52.95, 28.4), ('s-4', -34, 28.4), ('s-3', -23.9, 28.4), ('s-2', -14.6, 28.4), ('s-1', -5.4, 28.4), ('s-shops', 2, 27.9), ('s-flowers', 6, 27.9), ('s-books', 14, 27.9), ('s-bakery', 22, 27.9),
      ('s-cross', 24.6, 27.9), ('s-tabby-w', 27.1, 27.9), ('s-tabby-e', 35, 27.9), ('s-e3', 37.5, 27.9), ('s-fruit', 44.4, 27.8), ('s-flats', 45.7, 27.8), ('s-library', 62, 27.9), ('s-east', 69, 27.9))
for a, b in (('n-w3', 's-w3'), ('n-w1', 's-w1'), ('n-cafe', 's-cross'), ('n-e3', 's-e3')): chain(a, b)
# Lanes
chain('n-lane', ('b-lane', -29, -6)); chain('n-mitten-e', ('b-mitten', -80.8, -6), 'b-lane', ('b-tabby', 27.1, -6), 'n-tabby-w')
chain('n-mitten-w', ('green-gate', -89.2, 2.4)); chain('n-tabby-e', ('park-gate', 35, 3)); chain('s-tabby-w', ('tabby-south', 26.9, 41.5))
# Village green
chain('green-gate', ('green-1', -97.4, 2.4), ('green-2', -102.5, 2.4), ('green-3', -106, 2.4), ('green-4', -106.1, 8.9), ('green-5', -104, 9.6), 'n-green')
chain('green-2', ('green-pond', -102.5, 0)); chain('green-3', ('green-west', -107.4, .2))
# Park
chain('park-gate', ('park-w', 48.2, 3), ('park-nw', 49.2, -.2), ('park-n', 53, -.4), ('park-ne', 56.9, -.2), ('park-e', 57.2, 3), ('park-se', 56.6, 6.1), ('park-s', 53, 6.3), ('park-sw', 49.4, 6.1), 'park-w')
chain('park-s', ('park-path', 53, 9), 'n-park'); chain('park-n', ('park-north', 53, -5.6)); chain('park-w', ('park-statue', 47.5, 9.2))
# Café: door, aisles, behind the counter, terrace
chain('n-cafe', ('cafe-out', 24.65, 14.6), ('cafe-in', 24.6, 12.2), ('cafe-1', 24.2, 11.5), ('cafe-2', 20.85, 11.1), ('cafe-3', 20.2, 10.45), ('cafe-4', 18.3, 10.5))
chain('cafe-1', ('cafe-5', 24.6, 8.6), ('cafe-6', 20.4, 8.4), ('cafe-7', 20.2, 6.95), ('cafe-8', 20, 6.05), ('cafe-9', 18.6, 6.05)); chain('cafe-5', ('cafe-10', 25.45, 8.2), ('cafe-11', 25.45, 5.3), ('cafe-12', 24.2, 5.2))
chain('cafe-out', ('terrace-1', 22.8, 14.55), ('terrace-2', 20.2, 14.2))

# --- Spots ---
SPOTS = []


def spot(id, name, x, y, z, rot, pose, start, enter): SPOTS.append(dict(id=id, name=name, position=[x, y, z], rotation=rot, pose=pose, **{'from': start}, enter=list(enter)))
def stand(id, name, x, z, rot, start, y=0): spot(id, name, x, y, z, rot, 'stand', start, (x, z))
def stroll(id, name, *stops): SPOTS.append(dict(id=id, name=name, stroll=list(stops)))
def door(id, x, z, start, enter): spot(id, 'at home', x, 0, z, 0, 'inside', start, enter)


t = .03
stand('cafe-counter', 'behind the café counter', 22.7, 5.3, 0, 'cafe-12', f)
spot('cafe-window', 'by the café window', 18.45, f, 11.7, 90, 'sit', 'cafe-4', (18.0, 10.9))
spot('cafe-sofa', 'on the café sofa', 17.72, -.02, 7.35, 90, 'sit', 'cafe-9', (18.45, 6.4))
spot('cafe-table-w', 'at a café table', 21.22, f, 10.2, 90, 'table', 'cafe-3', (20.55, 10.35))
spot('cafe-table-e', 'at a café table', 22.58, f, 10.2, -90, 'table', 'cafe-1', (23.3, 10.5))
spot('terrace-bench', 'on the café terrace', 22.75, t, 13.6, 0, 'sit', 'terrace-1', (22.75, 14.4))
spot('terrace-table', 'on the café terrace', 19.4, t, 15.37, -90, 'table', 'terrace-2', (20.05, 15.1))
stand('terrace-door', 'at the café door', 25.5, 14.9, 200, 'cafe-out', t)
stand('bakery-stall', 'in front of the bakery', 24.6, 28.7, 180, 's-cross')
stand('bakery-queue', 'buying bread', 22.4, 28.0, 60, 's-bakery')
stand('fruit-stall', 'at the fruit stall', 44.4, 28.6, 180, 's-fruit')
stand('fruit-queue', 'buying fruit', 43.6, 27.8, 40, 's-fruit')
stand('flower-shop', 'at the flower shop', 8.4, 27.85, 0, 's-flowers')
stand('book-window', 'at the bookshop window', 15.8, 28.4, 0, 's-books')
stand('postbox', 'posting a letter', 19.6, 18.8, 0, 'n-postbox')
spot('book-bench', 'on the bench by the bookshop', 11.2, 0, 28.68, 180, 'sit', 's-books', (11.2, 27.95))
spot('library-bench-1', 'in front of the library', 57.4, 0, 30.26, 180, 'sit', 's-library', (57.4, 29.5))
spot('library-bench-2', 'in front of the library', 66.6, 0, 30.26, 180, 'sit', 's-library', (66.6, 29.5))
spot('park-bench-1', 'on a park bench', 50.4, .02, 7.26, 180, 'sit', 'park-sw', (50.4, 6.5))
spot('park-bench-2', 'on a park bench', 56.4, .02, 7.26, 180, 'sit', 'park-se', (56.4, 6.5))
spot('park-bench-3', 'on a park bench', 50.4, .02, -1.26, 0, 'sit', 'park-nw', (50.4, -.5))
spot('park-bench-4', 'on a park bench', 55.6, .02, -1.26, 0, 'sit', 'park-ne', (55.6, -.5))
stand('fountain', 'at the fountain', 50.5, 3.6, 95, 'park-w', .02)
stand('statue', 'in the park, by the stone cat', 45.6, 11.4, -80, 'park-statue')
stand('bandstand', 'by the bandstand', 53, -6.2, 180, 'park-north')
spot('green-bench-1', 'on the village green', -104.6, 0, .76, 180, 'sit', 'green-pond', (-104.6, 0))
spot('green-bench-2', 'on the village green', -100.4, 0, .76, 180, 'sit', 'green-pond', (-100.4, 0))
stand('duck-pond', 'by the duck pond', -108.6, -2.0, 125, 'green-west')
stroll('walk-lanes', 'out for a walk', 'n-mitten-e', 'n-tabby-w', 'b-tabby', 'b-mitten')
stroll('walk-park', 'walking in the park', 'n-tabby-e', 'park-gate', 'park-w', 'park-n', 'park-e', 'park-s', 'n-park')
stroll('walk-shops', 'looking at the shops', 's-shops', 's-east')
stroll('walk-green', 'walking on the green', 'n-green', 'green-4', 'green-gate', 'n-mitten-w')
stroll('walk-street', 'walking down Whisker Street', 'n-rose', 'n-brick', 's-cross', 's-1', 's-stone', 's-w1')

# Front doors
for id, house, gate, start in (('south-1', -4, -5.4, 's-1'), ('south-2', -13, -14.6, 's-2'), ('south-3', -22.5, -23.9, 's-3'), ('mitten-s1', -71, -72.3, 's-mitten-1'), ('green-s1', -96, -97.3, 's-green-1'), ('green-s2', -107, -108.5, 's-green-2')):
    chain(start, (f'path-{id}', gate, 32.2)); door(f'home-{id}', house, 33.1, f'path-{id}', (house, 32.3))
door('home-bakery', 22, 28.95, 's-bakery', (22, 28.6)); door('home-books', 14, 28.95, 's-books', (14, 28.6)); door('home-flowers', 6, 28.95, 's-flowers', (6, 28.6)); door('home-flats', 45.7, 28.95, 's-flats', (45.7, 28.55))
# What people do in there is in library.py.
chain('s-library', ('library-steps', 60.75, 29.6)); spot('in-library', 'in the library', 60.75, .2, 30.7, 0, 'inside', 'library-steps', (60.75, 29.8))
WAYS = dict(points=P, links=L)

# --- Days ---
PEOPLE = []


def who(id, *plan):
    """From each hour on, one of the spots named (by turns, different from day to day)."""
    days = [dict(at=at, spots=s.split()) for at, s in plan]
    first = next(s for s in SPOTS if s['id'] == [d for d in days if d['at'] <= 10.5][-1]['spots'][0])
    PEOPLE.append(dict(id='person-' + id, person=id, position=first.get('position') or [P[first['stroll'][0]][0], 0, P[first['stroll'][0]][1]], rotation=first.get('rotation', 0),
                       pose=first.get('pose', 'stand') if first.get('pose') != 'inside' else 'stand', plan=days))


who('theo', (6.3, 'cafe-counter'), (14, 'terrace-door'), (14.7, 'cafe-counter'), (21.5, 'home-flats'))
who('ines', (8.5, 'cafe-window'), (12, 'in-library'), (15, 'cafe-window'), (18.3, 'walk-shops walk-park'), (20.5, 'home-flowers'))
who('walter', (7.8, 'cafe-sofa'), (12, 'park-bench-3 park-bench-1'), (15.5, 'cafe-sofa'), (19, 'home-south-1'))
who('claire', (8.8, 'cafe-table-w'), (11.3, 'flower-shop book-window'), (12.7, 'park-bench-1 park-bench-3 library-bench-2'), (16.5, 'cafe-table-w'), (19.7, 'home-south-2'))
who('marcus', (9, 'cafe-table-e'), (11.5, 'walk-shops walk-park'), (13.5, 'book-window fruit-queue'), (16.6, 'cafe-table-e'), (19.8, 'walk-street'), (21.6, 'home-flats'))
who('nadia', (8, 'terrace-bench'), (12.2, 'walk-green walk-street'), (14.5, 'terrace-bench'), (18.6, 'park-bench-4 fountain'), (20.6, 'home-books'))
who('edgar', (7.3, 'terrace-table'), (11.2, 'postbox book-bench'), (12.6, 'library-bench-2 library-bench-1 park-bench-4'), (15, 'terrace-table'), (18.8, 'home-flats'))
who('rosa', (5.6, 'bakery-stall'), (13, 'terrace-door fountain'), (14, 'bakery-stall'), (18, 'park-bench-1 park-bench-3'), (20.2, 'home-bakery'))
who('sam', (7, 'fruit-stall'), (12.8, 'fountain bandstand'), (13.8, 'fruit-stall'), (19, 'terrace-table terrace-bench'), (21.8, 'home-flats'))
who('joe', (6, 'duck-pond'), (9.5, 'statue'), (15, 'duck-pond'), (18.4, 'green-bench-2'), (20.3, 'home-green-s2'))
who('lena', (7, 'walk-lanes'), (12.4, 'green-bench-1 green-bench-2'), (14.5, 'walk-lanes'), (19.5, 'walk-green'), (21.8, 'home-mitten-s1'))
who('milo', (.8, 'home-green-s1'), (7.5, 'walk-park'), (12, 'bakery-queue fruit-queue'), (13, 'walk-street'), (17, 'walk-park'), (22, 'walk-lanes'))
who('greta', (9, 'park-bench-2'), (12.8, 'bakery-queue flower-shop postbox'), (14.2, 'in-library'), (17.8, 'home-south-3'))
