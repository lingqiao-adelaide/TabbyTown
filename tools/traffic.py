"""The cars of the neighbourhood and the ways they take, for make-home-scene.py. Everyone drives on the left.
A car is a file in public/assets/cars; how it drives is in src/config/traffic.ts."""
E_, W_ = 21.75, 25.25  # the two sides of Whisker Street
# Round the cars that are parked there.
def past(x, side):
    """Swings out round a car parked at x and back again."""
    way, out = (1, 23.1) if side == E_ else (-1, 23.9)
    return [[x + way * d, z] for d, z in ((-8, side), (-3.7, out), (3.7, out), (8, side))]


EAST = past(-73, E_), past(-1.5, E_), past(48, E_)
WEST = past(14, W_), past(-24, W_), past(-59, W_), past(-105, W_)

ROUTES = [
    dict(id='street-east', points=[[-166, E_], *EAST[0], *EAST[1], *EAST[2], [136, E_]]),
    dict(id='street-west', points=[[136, W_], *WEST[0], *WEST[1], *WEST[2], *WEST[3], [-166, W_]]),
    # Only left turns: nobody has to cross the other lane.
    dict(id='to-tabby-north', turns=0, points=[[-166, E_], *EAST[0], *EAST[1], [21, E_], [25, 22.4], [30.3, 22.7], [30.2, 14], [29.5, 9], [29.5, -76]]),
    dict(id='from-tabby-north', turns=0, points=[[32.5, -76], [32.5, 9], [31.8, 14], [31.7, 22.7], [37, 22.6], [40, 22.4], *EAST[2][1:], [136, E_]], joins=[31.8, 20]),
    dict(id='to-mitten-south', turns=1, points=[[136, W_], *WEST[0], *WEST[1], *WEST[2], [-75, W_], [-79, 24.6], [-84.3, 24.3], [-84.2, 33], [-83.5, 38], [-83.5, 106]]),
    dict(id='from-mitten-south', turns=1, points=[[-86.5, 106], [-86.5, 38], [-85.8, 33], [-85.7, 24.3], [-91, 24.6], [-94, W_], *WEST[3], [-166, W_]], joins=[-85.8, 27]),
]
CARS = [dict(id=f'traffic-{look}', look=look) for look in ('red', 'taxi', 'van', 'wine', 'blue', 'delivery')]
CROSSINGS = [[23.2, 20, 26, 27], [28, 14.1, 34, 16.9], [36.1, 20, 38.9, 27], [-80, 20, -77.2, 27], [-88, 14.1, -82, 16.9], [-92.8, 20, -90, 27]]
TRAFFIC = dict(ground=-.12, cars=CARS, routes=ROUTES, crossings=CROSSINGS,
               # The mouths of the lanes, too narrow for one car to turn in while another comes out.
               narrows=[[24, 10.5, 36.5, 23.3], [-92, 24, -78, 37]])


def ends(obj):
    """Where the cars come in and go out, and the cat has to stay."""
    obj('road-end-e', 'road.grid', 70.6, -.12, 23.5, 90); obj('road-end-w', 'road.grid', -117.4, -.12, 23.5, 90)
    obj('road-end-tn', 'lane.grid', 31, -.12, -23.2); obj('road-end-ms', 'lane.grid', -85, -.12, 45.6)
