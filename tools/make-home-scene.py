"""Writes src/content/scenes/home/: the house, the yard and the neighbourhood.
Run from the project folder: python3 tools/make-home-scene.py
Edit positions here (or the JSON itself, but then do not run this again)."""
import json,math,types
import bakery, homes, kit, people, traffic
r=json.load(open('src/content/scenes/test-room.json'))
S=[]; O=[]
def slab(id,area,top,mat,t=0.2): S.append(dict(id=id,type='slab',area=area,top=top,thickness=t,material=mat))
def hedge(id,a,b,h=2.6,t=.7): S.append(dict(id=id,type='hedge',**{'from':a},to=b,height=h,thickness=t))
def wall(id,a,b,h,mat,left=None,op=None,t=None,base=None):
    w=dict(id=id,type='wall',**{'from':a},to=b,height=h,material=mat)
    if left:w['leftMaterial']=left
    if t:w['thickness']=t
    if base is not None:w['base']=base
    if op:w['openings']=op
    S.append(w)
def obj(id,p,x,y,z,rot=0):
    o=dict(id=id,prefab=p,position=[round(x,2),round(y,2),round(z,2)])
    if rot:o['rotation']=rot
    O.append(o)
# ground
slab('land',[-170,-80,140,110],-0.16,'grass')
slab('lawn',[-8,-2,15,18],0,'grass',0.16)
slab('patio',[4.6,8.05,11.2,11],0.03,'paving',0.1)
slab('path',[7.9,11,9.1,18.06],0.03,'paving',0.1)
slab('road-main',[-170,20,140,27],-0.12,'asphalt',0.1); slab('road-lane-n',[28,-80,34,20],-0.12,'asphalt',0.1); slab('road-lane-s',[28,27,34,110],-0.12,'asphalt',0.1)
for n,a in dict(near=[-44,18,28,20],near2=[34,18,71,20],far=[-44,27,28,29],far2=[34,27,71,29],ln=[26,-24,28,18],le=[34,-24,36,18],ls=[26,29,28,46],les=[34,29,36.2,46]).items(): slab('pavement-'+n,a,0,'stone',.3)
slab('back-lane-cobbles',[-27,-8,26,-4],0,'cobbles',.16); slab('west-lane-cobbles',[-31,-8,-27,18],0,'cobbles',.16)
for n,a in dict(west=[-44,-4,-31,18],west2=[-44,-24,-31,-8],plots=[-27,-4,-8,18],strip=[-8,-4,15,-2],north=[-31,-24,26,-8],park=[36,-24,71,18],south=[-44,29,26,46]).items(): slab('lawn-'+n,a,0,'grass',.16)
slab('forecourt',[36.2,29,71,46],0,'paving',.16); slab('cafe-yard',[15,-4,26,3.5],0,'cobbles',.16); slab('alley-paving',[15,-2,17,18],.01,'paving',.1); slab('terrace-paving',[17,13,26,18],.03,'terrace',.1)
S.append(dict(id='grass-blades',type='grass',area=[-7.9,-1.9,14.9,17.9],top=0,density=170,height=0.06,holes=[[-4.5,-0.1,10.1,8.1],[4.55,8,11.25,11.05],[7.85,11,9.15,18],[11.4,13.5,13.4,14.9],[11.7,13.2,13.1,15.2]]))
def blades(id,a,d=70,h=.05,holes=[]): S.append(dict(id=id,type='grass',area=a,top=0,density=d,height=h,holes=holes))
blades('grass-park',[36.6,-13.8,70.4,17.6],70,.055,[[36,1.9,48.1,4.1],[47.9,-2.1,58.1,8.1],[51.9,8,54.1,18],[51.9,-7.2,54.1,-2],[50.4,-12.2,55.6,-7],[62.5,8.5,65.5,11.5],[42.4,10.4,43.6,11.6],[36.5,-13.9,48,-11.4],[38.7,-11.6,40.1,2.1]])
blades('grass-plots',[-26.9,-3.9,-8.1,17.7],60,.055,[[-26.4,5,-17.2,12.2],[-16.6,5,-8.4,12.2],[-22.4,12,-21.2,18],[-14.6,12,-13.4,18]])
blades('grass-cottage',[-43,12.2,-31.2,17.7],60,.05,[[-38.5,12,-37.3,18]]); blades('grass-north',[-31,-11.9,26,-8.1],55,.05); blades('grass-south',[-43,29.1,1.9,33.4],60,.05); blades('grass-backs',[-36.6,41,19,45.6],50,.07)
# house
slab('floor',[0,0,10,8],0.02,'floor.oak')
slab('floor-bedroom',[-4.4,0,0,4.6],0.02,'floor.oak')
slab('floor-bathroom',[-4.4,4.6,0,8],0.02,'tiles.floor')
slab('ceiling',[-4.5,-0.1,10.1,8.1],2.8,'plaster.white',0.1)
W='plaster.white'
def door(at,w=0.95): return dict(type='doorway',at=at,width=w,height=2.1)
def win(at,w,h,sill): return dict(type='window',at=at,width=w,height=h,sill=sill)
wall('wall-north',[0,0],[10,0],2.7,'plaster.sage','brick',[win(2.3,1.1,0.95,1.25)])
wall('wall-east',[10,0],[10,8],2.7,W,'brick',[win(6.4,1.4,1.3,0.9)])
wall('wall-south',[0,8],[10,8],2.7,'brick',W,[win(2.2,2,1.7,0.6),win(5.2,2,1.7,0.6),door(8.5,1)])
wall('wall-west',[0,0.06],[0,7.94],2.7,W,W,[door(1.9),door(6.2)])
wall('bed-north',[-4.4,0],[0,0],2.7,W,'brick')
wall('bed-west',[-4.4,0],[-4.4,4.6],2.7,'brick',W,[win(2.9,1.5,1.3,0.8)])
wall('bath-west',[-4.4,4.6],[-4.4,8],2.7,'brick','tiles.wall')
wall('bath-south',[-4.4,8],[0,8],2.7,'brick','tiles.wall',[win(2.3,1.1,0.9,1.3)])
wall('bed-bath',[-4.34,4.6],[-0.06,4.6],2.7,'tiles.wall',W)
SK={'wall-north':'right','wall-east':'right','wall-south':'left','wall-west':'both','bed-north':'right','bed-west':'left','bed-bath':'left'}
for w in S:
    if w['id'] in SK: w['skirting']=SK[w['id']]
for s in r['structures']:
    if s['id'].startswith('partition'):
        s=dict(s); s['to']=[min(s['to'][0],9.92),min(s['to'][1],7.92)]; s['skirting']='both'; S.append(s) # stop short of the brick
S.append(dict(id='roof',type='roof',area=[-4.9,-0.5,10.5,8.5],base=2.78,height=2,ridge='x',material='roof.tiles',gableMaterial='brick'))
# fences
F='wood.fence'
wall('fence-west',[-8,-2],[-8,18],1.5,F,t=.08,op=[dict(type='catflap',at=5.2,width=.36,height=.4)]); wall('fence-east',[15,-2],[15,18],1.5,F,t=.08); wall('fence-north',[-8,-2],[15,-2],1.5,F,t=.08,op=[dict(type='catflap',at=14,width=.36,height=.4)])
wall('fence-south',[-8,18],[15,18],1.5,F,t=.08,op=[dict(type='doorway',at=16.5,width=1.2,height=1.5)])
# house
f=.02
obj('fridge','fridge.modern',.95,f,.4); obj('counter','counter.sink',2.33,f,.37); obj('stove','stove',3.61,f,.37); obj('counter-2','counter.small',4.17,f,.37)
obj('cupboard-1','cupboard.wall',4.0,1.5,.23); obj('microwave','microwave',4.17,.92,.33); obj('kettle','kettle',1.65,.92,.3); obj('pot','pot',3.72,.89,.3)
obj('cup-3','cup',2.15,.93,.45); obj('aloe-counter','plant.aloe',1.95,.92,.2)
obj('food','bowl.food',5.1,f,.42); obj('water','bowl.water',5.45,f,.42)
obj('table','table.wood',6.3,f,2.4); obj('chair-1','chair.leather',6.05,f,1.75); obj('chair-2','chair.leather',6.55,f,3.05,180); obj('chair-3','chair.leather',7.2,f,2.4,-90)
obj('pendant','lamp.pendant',6.3,1.53,2.4); obj('aloe-table','plant.aloe',6.3,.82,2.4); obj('cup-1','cup',6.0,.83,2.3); obj('cup-2','cup',6.65,.83,2.55)
obj('clock','clock.wall',5.3,1.75,.06); obj('picture-1','picture.house',7.8,1.6,.06)
obj('sideboard','sideboard',7.9,f,.36); obj('vase-1','vase.slim',7.1,.71,.36); obj('vase-2','vase.round',8.7,.71,.36); obj('button','button',8.1,.71,.42)
obj('shelf-1','shelf.wall',9.78,.7,3.2,90); obj('shelf-2','shelf.wall',9.78,1.2,2.2,90); obj('shelf-3','shelf.wall',9.78,1.7,1.2,90); obj('collar-blue','collar.blue',9.78,1.72,1.2)
obj('shelves','shelves.cube',7.62,f,4.32,90)
obj('sofa','sofa.linen',.53,f,4.05,90); obj('cushions','cushions',.42,.52,3.45,100); obj('rug','rug.teddy',1.95,f,4.05,90); obj('coffee','table.coffee',1.95,.03,4.05); obj('vase-3','vase.round',1.95,.43,3.75); obj('cup-4','cup',2.05,.43,4.3)
obj('picture-2','picture.landscape',.06,1.55,3.75,90); obj('picture-3','picture.house',.06,1.6,4.6,90)
obj('tv-stand','nightstand',6.62,f,7.0,-90); obj('tv','television',6.62,.57,7.0,-90)
obj('lounge','chair.lounge',4.6,f,6.6,205); obj('cat-tree','cat-tree',3.7,f,7.45); obj('post','scratching-post',3.6,f,3.3)
obj('yarn','ball.yarn',3.2,f,5.2); obj('mouse-1','toy-mouse',2.6,f,5.6,40); obj('house-plant-1','plant.potted',.36,f,7.4)
obj('house-plant-2','plant.potted',9.7,f,4.9,60); obj('box-1','box.cardboard',9.5,f,7.4); obj('box-2','box.cardboard',9.5,.26,7.4); obj('treat-1','treat',9.2,f,6.6)
# bedroom
obj('bed','bed.double',-2.3,f,1.14); obj('night-1','nightstand',-3.5,f,.36); obj('night-2','nightstand',-1.1,f,.36); obj('desk-lamp','lamp.desk',-3.5,.57,.33); obj('alarm','alarm-clock',-1.1,.57,.36)
obj('drawers','drawers.tall',-3.5,f,4.28,180); obj('mirror','mirror',-1.5,1.3,4.54,180); obj('den','den',-.62,f,4.02,180); obj('basket','basket',-2.4,f,4.25)
obj('sock-1','sock',-2.45,.16,4.25,30); obj('sock-2','sock',-1.4,f,2.9,110); obj('rug-bed','bath-mat',-2.3,f,2.75); obj('picture-4','picture.landscape',-2.3,1.65,.06)
obj('collar-red','collar.red',-3.3,1.88,4.28); obj('mouse-2','toy-mouse',-2.3,f,1.2,75)
# bathroom
obj('tub','bathtub',-3.92,f,6.9,90); obj('duck','duck',-3.92,.14,7.2,30); obj('toilet','toilet',-2.3,f,5.02); obj('basin','basin',-1.2,f,4.9); obj('bath-mirror','mirror',-1.2,1.65,4.66)
obj('litter','litter-box',-.42,f,7.6); obj('towels','towel-rail',-3.0,1.35,4.66); obj('mat','bath-mat',-2.7,f,6.6,90)
# yard
obj('tree','tree.jacaranda',1.2,0,14.2); obj('stump','stump',3.1,-.02,13.1,40)
obj('pond','pond',12.4,0,14.2)
n=13
for i in range(n):
    a=2*math.pi*i/n; obj(f'pond-rock-{i+1}','rock.pond',12.4+1.2*math.cos(a),-0.02,14.2+1.2*math.sin(a),round(90-math.degrees(a)+(i*37%40)-20))
obj('rock','rock.large',13.6,-.03,11.6,35)
obj('picnic','table.picnic',5.6,0,14.6,90); obj('bistro','table.bistro',5.8,.03,9.5,25)
obj('planter-1','planter.box',7.2,.03,8.4); obj('planter-2','planter.box',10.4,.03,8.4)
for i,x in enumerate((6.95,7.4,10.15,10.6)): obj(f'planter-flowers-{i+1}','flowers.tall' if i%2 else 'leafy.large',x,.38,8.4,i*70)
obj('patio-plant','plant.potted',10.8,.03,10.5,120); obj('gnome','gnome',7.5,0,12.2,160); obj('can','watering-can',9.9,.04,9.2,50)
obj('dirt','dirt-patch',-4.5,0,10.6,20); obj('feather','feather',-6.4,.02,14.5,30); obj('catnip-1','catnip',13.2,.02,10.2,20); obj('catnip-2','catnip',-6.9,.02,3.2,80); obj('treat-2','treat',5.6,.77,14.6); obj('mouse-3','toy-mouse',11.6,.02,18.4,10)
obj('yarn-2','ball.yarn',9.4,.04,10.2)
obj('yard-crate-1','crate.small',14.2,0,9.2); obj('yard-crate-2','crate.large',14.45,0,8.4)
k=0
for x,z,rot,p in [(-7.4,1.6,0,'fern.large'),(-7.5,6.6,50,'leafy.large'),(-7.4,12.6,20,'fern.large'),(-7.4,16.9,120,'leafy.large'),(-5.2,17.4,0,'flowers.tall'),(-3.6,17.5,70,'fern.small'),(-3.2,8.6,0,'fern.large'),(-2.4,10.2,80,'fern.large'),(-2.5,11.9,200,'leafy.large'),(-2.5,16.6,30,'fern.large'),(-1,17.4,140,'fern.large'),(1.1,17.5,10,'flowers.tall'),(1.9,17.4,60,'flowers.low'),(2.7,17.5,190,'flowers.tall'),(3.6,17.4,90,'fern.small'),(4.6,17.5,0,'flowers.low'),(5.6,17.4,45,'leafy.large'),(6.6,17.5,75,'flowers.tall'),(10,17.4,20,'flowers.low'),(10.8,17.5,130,'fern.small'),(11.8,17.4,220,'flowers.tall'),(13,17.4,0,'fern.large'),(14.3,16.7,90,'leafy.large'),(14.4,13.4,150,'fern.large'),(14.4,10.6,10,'fern.small'),(11,15.6,0,'leafy.large'),(13.9,15.3,60,'fern.small'),(7.6,13.2,0,'flowers.low'),(9.4,12.6,50,'flowers.tall'),(9.4,14.4,100,'flowers.low'),(7.6,15.8,30,'flowers.tall'),(-0.5,8.7,20,'fern.small'),(3.7,8.5,0,'fern.small'),(.5,13.4,0,'flowers.low'),(2,15,110,'flowers.low')]:
    k+=1; obj(f'plant-{k}',p,x,-.01,z,rot)
# street furniture
obj('bin-1','bin.metal',4.6,0,19.6,90); obj('bin-2','bin.metal',10.4,0,19.6,80); obj('hydrant','hydrant',13.2,0,19.6,180)
for i,(x,z) in enumerate([(2.2,19.6),(17,19.6),(9.5,27.4),(-16,27.4),(-29.5,19.6),(38.5,19.6),(52,27.4),(66,19.6),(27.6,8),(27.6,-10),(34.5,-3),(27.6,38),(-26.7,-2),(-6,-8.3),(12,-8.3)]): obj(f'lamp-{i+1}','lamp.street',x,0,z)
for i,(x,z,r) in enumerate([(-1.5,20.95,90),(14,26.05,-90),(-24,26.05,-90),(48,20.95,90)]): obj(f'car-{i+1}','car.covered',x,-.12,z,r)
for i,(x,z,r) in enumerate([(-36,19.45,20),(-21.5,19.45,140),(-9.5,19.45,260),(5.6,19.45,80),(-25.5,27.6,200),(-9,27.6,310),(45,19.45,60),(58,19.45,170)]): obj(f'street-tree-{i+1}','tree.street',x,0,z,r); obj(f'tree-pit-{i+1}','tree.pit',x,0,z)
obj('postbox','postbox',19.6,0,19.55,180); obj('street-sign','sign.street',26.4,0,19.7); obj('lane-sign','sign.lane',27.75,0,17.3,90); obj('cabinet','cabinet.electric',34.35,0,17,-90)
obj('crossing-1','crossing',24.6,-.12,23.5); obj('crossing-2','crossing',31,-.12,15.5,90); obj('crossing-3','crossing',37.5,-.12,23.5)
for i,x in enumerate(range(-36,68,16)):
    if not 20<x<40: obj(f'dashes-{i+1}','road.dashes',x,-.12,23.5)
for i,z in enumerate((-14,2,38)): obj(f'lane-dashes-{i+1}','road.dashes',31,-.12,z,90)
for i,(x,z) in enumerate([(27.6,18.15),(27.6,19.6),(34.4,18.15),(34.4,28.4),(27.6,28.4)]): obj(f'bollard-{i+1}','bollard',x,0,z)
# buildings
TOP={'shop.oven':6.4,'house.cream':5.8,'house.rose':5.8,'house.blue':5.8,'house.red':5.8,'house.brown':5.8,'house.pale':5.8,'cottage':3,'flats':12,'shop.bakery':6.4,'shop.books':9.2,'shop.flowers':6.4,'shop.clinic':6.4,'library':5.8}
SIZE={'shop.oven':(8.4,7),'house.cream':(8,7),'house.rose':(8,7),'house.blue':(8,7),'house.red':(9,7),'house.brown':(9,7),'house.pale':(9,7),'cottage':(8,6),'flats':(15,9),'shop.bakery':(8,8),'shop.books':(8,8),'shop.flowers':(8,8),'shop.clinic':(8,7),'library':(15,9)}
WALL={'shop.oven':'brick.red','house.cream':'plaster.cream','house.rose':'plaster.rose','house.blue':'plaster.blue','house.red':'brick.red','house.brown':'brick.brown','house.pale':'brick.pale','cottage':'sandstone','flats':'brick.brown','shop.bakery':'brick.pale','shop.books':'brick.red','shop.flowers':'plaster.ochre','shop.clinic':'plaster.rose','library':'sandstone'}
def house(id,p,x,z,rot=0,roof='roof.clay',rise=2.4,chimney=True):
    obj(id,p,x,0,z,rot); w,d=SIZE[p]; side=rot%180==90
    if side: w,d=d,w
    o=.38; S.append(dict(id=id+'-roof',type='roof',area=[x-w/2-(o if side else .02),z-d/2-(.02 if side else o),x+w/2+(o if side else .02),z+d/2+(.02 if side else o)],base=TOP[p],height=rise,ridge='z' if side else 'x',material=roof,gableMaterial=WALL[p]))
    if chimney:
        obj(id+'-chimney','chimney',x+(0 if side else w*.3),TOP[p]+rise-1.1,z+(d*.3 if side else 0),90 if side else 0)
SL,TL,CL='roof.slate','roof.tiles','roof.clay'
house('bakery','shop.bakery',22,33.1,0,SL); house('books','shop.books',14,33.1,0,CL); house('flowers','shop.flowers',6,33.1,0,SL)
house('south-1','house.cream',-4,37,0,CL); house('south-2','house.red',-13,37,0,SL); house('south-3','house.blue',-22.5,37,0,TL); house('south-4','house.pale',-32.5,37,0,CL); house('clinic','shop.clinic',22.5,41.5,-90,SL)
house('west-1','house.rose',-12.5,8.5,180,SL); house('west-2','house.brown',-21.8,8.5,180,CL); house('cottage-1','cottage',-37,9,180,SL,2.6)
house('north-1','house.pale',-24,-15.5,180,TL); house('north-2','house.cream',-14,-15.5,180,SL); house('north-3','house.red',-4,-15.5,180,CL); house('north-4','house.blue',6,-15.5,180,SL); house('north-5','house.brown',16,-15.5,180,CL)
house('flats-1','flats',44.5,33.6,0,SL,2.8); house('library-1','library',62,35.5,0,SL,3.2,False)
for i,(p,x,r) in enumerate([('house.red',52.5,SL),('house.pale',63.5,CL)]): house(f'park-house-{i+2}',p,x,-20,180,r)
# far rows, only for the view
for i,(p,x,z,rot) in enumerate([('house.blue',79,8,180),('house.brown',80,37,0),('house.pale',23,-32,-90),('house.rose',39.5,-32,90),('house.brown',22.5,55,-90),('house.cream',40,54,90),('house.rose',-20,55,0),('house.pale',-6,55,0),('house.blue',8,55,0),('house.red',-33,55,0)]): house(f'far-{i+1}',p,x,z,rot,[CL,SL,TL][i%3],2.4,False)
# edges of the world
H=[([-31.2,-12.6],[-31.2,-8.3]),([-31.2,-4],[-31.2,5]),([-31.2,-12.6],[-28.5,-12.6]),([-19.5,-13],[-18,-13]),([-10,-13],[-8.5,-13]),([.5,-13],[2,-13]),([10,-13],[11.5,-13]),([20.5,-13],[25.7,-13]),([25.7,-23.4],[25.7,-13]),([25.4,-23.4],[28,-23.4]),([34,-23.4],[36.6,-23.4]),([36.4,-23.4],[36.4,-14]),([48,-14.2],[71,-14.2]),([70.8,-14.2],[70.8,20]),([70.8,27],[70.8,33]),([52,33],[54.6,33]),([69.4,33],[70.8,33]),([36.6,31],[36.6,46]),([34,45.8],[36.6,45.8]),([25.8,45.8],[28,45.8]),([-37,45.9],[19,45.9]),([-37,37],[-37,46]),([-43.6,33],[-37,33]),([-43.6,29.3],[-43.6,33]),([-43.6,-4],[-43.6,17.7]),([-43.6,9],[-41,9]),([-33,9],[-31,9]),([-31.2,5],[-31.2,9])]
for i,(a,b) in enumerate(H): hedge(f'edge-{i+1}',a,b)
traffic.ends(obj)
for side,z in (('s',45.6),):
    for i in range(3): obj(f'barrier-{side}{i+1}','barrier.roadworks',29.1+i*1.95,-.12,z+(.07*i))
# gardens: low walls to the street, paths to the doors, fences between, with gaps for cats
for i,(x0,x1,z,gap) in enumerate([(-26.8,-17.3,17.85,-21.8),(-16.9,-8.2,17.85,-13.8),(-43.2,-31.3,17.85,-38.1),(-7.8,-.2,29.2,-5.4),(-17.4,-8.6,29.2,-14.6),(-26.6,-18.6,29.2,-23.9),(-36.9,-28,29.2,-34)]):
    for k,(a,b) in enumerate(((x0,gap-.6),(gap+.6,x1))): wall(f'garden-wall-{i+1}{"ab"[k]}',[a,z],[b,z],.62,'brick.pale',t=.24)
    obj(f'gate-{i+1}','garden.gate',gap-.58,0,z,(-100 if z>20 else 100))
    slab(f'garden-path-{i+1}',[gap-.55,12.3 if z<20 else 29.1,gap+.55,18 if z<20 else 33],.02,'paving',.1)
FL=lambda at:[dict(type='catflap',at=at,width=.36,height=.4)]
wall('plot-fence-1',[-17.1,-4],[-17.1,5],1.5,F,t=.08,op=FL(6)); wall('plot-fence-2',[-26.9,-4],[-26.9,5],1.5,F,t=.08,op=FL(3)); wall('plot-back-1',[-26.9,-4],[-17.1,-4],1.5,F,t=.08,op=FL(7)); wall('plot-back-2',[-17.1,-4],[-8,-4],1.5,F,t=.08,op=FL(2)); wall('plot-side',[-17.1,12.2],[-17.1,17.7],.9,F,t=.08)
for i,x in enumerate((-8.25,-18,-27.3)): wall(f'south-fence-{i+1}',[x,40.6],[x,45.5],1.5,F,t=.08,op=FL(2.4)); wall(f'south-front-{i+1}',[x,29.3],[x,33.4],.9,F,t=.08)
wall('south-fence-4',[2,37.2],[2,45.5],1.5,F,t=.08,op=FL(5))
obj('shed-1','shed',-24.8,0,-2.4,180); obj('shed-2','shed',-34.6,0,44.4,0); obj('shed-3','shed',10,0,44.6,0)
obj('sandpit-back','dirt-patch',-14,0,1.2,30); obj('picnic-2','table.picnic',-21,0,1.4,20); obj('crate-g1','crate.wooden',-9.0,0,-3.2,90); obj('crate-g2','crate.wooden',14.55,0,-3.4,90); obj('gnome-2','gnome',-10.4,0,13.6,200); obj('gnome-3','gnome',-5.6,0,43.4,150)
P=[(-25.8,17.2,'periwinkle'),(-24.2,17,'flowers.tall'),(-19.6,17.1,'fern.large'),(-18.2,16.9,'flowers.low'),(-16.2,17,'leafy.large'),(-11.8,17.1,'periwinkle'),(-9.4,17,'flowers.tall'),(-10.8,13,'fern.small'),(-26,12.9,'shrub.wild'),(-42.4,16.8,'fern.large'),(-40.4,16.9,'flowers.tall'),(-35.4,17,'periwinkle'),(-33,16.6,'shrub.wild'),(-40.6,12.8,'flowers.low'),(-33.8,12.7,'flowers.tall'),(-7,30,'flowers.tall'),(-3.4,30,'periwinkle'),(-1,30.1,'fern.large'),(-1.2,32.8,'leafy.large'),(-16.4,30,'fern.large'),(-12.4,30,'flowers.low'),(-9.8,30,'flowers.tall'),(-10,32.9,'shrub.wild'),(-25.6,30,'periwinkle'),(-21.4,30,'flowers.tall'),(-19.4,30.1,'fern.large'),(-35.8,30,'shrub.wild'),(-31.6,30,'flowers.tall'),(-29.2,30,'fern.large'),(-39,31.6,'shrub.wild'),(-41.6,30.4,'fern.large'),(-26.4,-9,'flowers.tall'),(-20,-9.4,'fern.large'),(-16.6,-9,'periwinkle'),(-11,-9.2,'shrub.wild'),(-7.2,-9,'flowers.low'),(-1.4,-9.4,'fern.large'),(3,-9,'flowers.tall'),(8.6,-9.2,'leafy.large'),(13,-9,'periwinkle'),(18.4,-9.4,'fern.large'),(22.6,-9.6,'shrub.wild'),(24.6,-11.4,'fern.large'),(-25,-.4,'fern.large'),(-18.2,-3,'shrub.wild'),(-16,-3,'flowers.tall'),(-9.4,3.6,'fern.large'),(-12,-2.8,'periwinkle'),(-35,41.6,'shrub.wild'),(-29,45,'fern.large'),(-24,42,'flowers.tall'),(-20,44.8,'leafy.large'),(-15,44.8,'periwinkle'),(-10,42,'fern.large'),(-3,44.9,'flowers.tall'),(0,42.6,'shrub.wild'),(5,44.8,'fern.large'),(14,44.6,'shrub.wild'),(17.6,40,'fern.large')]
for i,(x,z,p) in enumerate(P): obj(f'town-plant-{i+1}',p,x,-.01,z,(i*67)%360)
# shops
obj('flower-stand-1','flower-stand',4.0,0,28.62,180); obj('flower-stand-2','flower-stand',8.4,0,28.62,180); obj('fruit-1','fruit-stand',40.2,0,28.66,180); obj('fruit-2','fruit-stand',42.0,0,28.66,180); obj('fruit-3','fruit-stand',47.4,0,28.66,180)
def bench(id,cx,cz,rot,y=0): a=math.radians(rot); obj(id,'bench.park',cx+1.16*math.cos(a),y,cz-1.16*math.sin(a),rot)
bench('bench-books',11.6,28.72,180); bench('bench-library-1',57,30.3,180); bench('bench-library-2',67,30.3,180)
obj('lib-planter-1','planter.long',59,0,30.4); obj('lib-planter-2','planter.long',64.6,0,30.4); obj('lib-plant-1','shrub.wild',59,.36,30.4); obj('lib-plant-2','shrub.wild',64.6,.36,30.4,120)
obj('crates-green-1','crate.wooden',49.2,0,28.7,10); obj('crates-green-2','crate.wooden',49.2,.36,28.7,16)
# park, with the old bakery in its corner
bakery.yard(types.SimpleNamespace(**globals()))
slab('park-square',[48,-2,58,8],.02,'gravel',.1); slab('park-path-w',[36,2,48,4],.02,'gravel',.1); slab('park-path-s',[52,8,54,18],.02,'gravel',.1); slab('park-path-n',[52,-7.2,54,-2],.02,'gravel',.1)
hedge('park-hedge-1',[36.6,-13.8],[36.6,1.8],.9,.6); hedge('park-hedge-2',[36.6,4.2],[36.6,17.6],.9,.6); hedge('park-hedge-3',[36.6,17.5],[51.8,17.5],.9,.6); hedge('park-hedge-4',[54.2,17.5],[70.6,17.5],.9,.6)
obj('fountain','fountain',53,.02,3); obj('bandstand','gazebo',53,0,-9.6); obj('sandpit','sandpit',64,0,10,12); obj('plinth','plinth',43,0,11,150); obj('statue','statue.cat',43,.9,11,150)
bench('bench-1',50,7.3,180,.02); bench('bench-2',56,7.3,180,.02); bench('bench-3',50,-1.3,0,.02); bench('bench-4',56,-1.3,0,.02)
for i,(x,z,r) in enumerate([(41,-7,10),(46,13.6,100),(60.5,14,200),(66,3,300),(62.5,-9.5,60),(44.5,-2,170)]): obj(f'park-tree-{i+1}','tree.park',x,-.02,z,r)
for i in range(26):
    a=i*2.4; r=6.9+(i%5)*.35; x,z=53+r*math.cos(a)*1.08,3+r*math.sin(a)*1.04
    if (47.4<x<58.6 and -2.6<z<8.6) or 51.5<x<54.5 or (x<49 and 1.5<z<10): continue
    obj(f'park-flower-{i+1}',['flowers.tall','periwinkle','flowers.low','fern.small'][i%4],x,-.01,z,i*50)
for i,(x,z,p) in enumerate([(37.6,-9.6,'shrub.wild'),(49.2,-12.8,'fern.large'),(59,-12.8,'shrub.wild'),(69,-11,'fern.large'),(69.4,6,'shrub.wild'),(68.6,16,'fern.large'),(38.4,16,'shrub.wild'),(41.8,11.9,'flowers.tall'),(44.2,11.8,'flowers.tall'),(42,10,'flowers.low'),(44.1,10,'periwinkle'),(63,-3,'leafy.large')]): obj(f'park-plant-{i+1}',p,x,-.01,z,i*77)
obj('park-picnic','table.picnic',63,0,3.4,70); obj('park-can','watering-can',46.4,.02,11.6,40); obj('park-bin','bin.metal',48.6,.02,8.7)
# back lane and alley
for i,(x,z,r) in enumerate([(-22,-4.4,0),(-12.6,-4.4,20),(3,-2.5,60),(16.4,-3.4,0),(17.2,-3.5,40)]): obj(f'lane-bin-{i+1}','bin.metal',x,0,z,r)
obj('alley-crate-1','crate.wooden',16.6,.01,2.4,90); obj('alley-crate-2','crate.small',15.35,.01,6.2); obj('alley-crate-3','crate.large',15.55,.01,7.0); obj('alley-lamp','lamp.wall',16.86,2.6,10,-90)
obj('yard-crates-1','crate.wooden',24.6,0,2.9); obj('yard-crates-2','crate.wooden',24.5,.36,2.9,8); obj('yard-crates-3','crate.wooden',23.6,0,2.8,14); obj('yard-table','table.picnic',20.6,0,-.6,90)
# cafe
B='brick.red'; CI='plaster.cream'
slab('cafe-floor',[17,3.5,26,13],.02,'floor.herringbone'); slab('cafe-ceiling',[16.9,3.4,26.1,13.1],3.42,'plaster.white',.12)
wall('cafe-north',[17,3.5],[26,3.5],3.3,CI,B,[dict(type='catflap',at=2.3,width=.36,height=.42)],.24)
wall('cafe-south',[17,13],[26,13],3.3,'boards.teal',CI,[win(2.1,2.6,2.2,.45),win(5.1,2.6,2.2,.45),dict(type='doorway',at=7.6,width=1.1,height=2.35)],.24)
wall('cafe-west',[17,3.62],[17,12.88],3.3,B,CI,None,.24); wall('cafe-east',[26,3.62],[26,12.88],3.3,CI,B,[win(5.9,2.4,1.7,.85)],.24)
obj('cafe-up','cafe.upstairs',21.5,3.42,8.25,180); S.append(dict(id='cafe-roof',type='roof',area=[16.8,3,26.2,13.5],base=6.2,height=2.6,ridge='x',material='roof.slate',gableMaterial=B)); obj('cafe-chimney','chimney',24.2,7.7,8.25)
obj('cafe-sign','cafe.fascia',21.5,2.74,13.12); obj('cafe-awning','cafe.awning',20.6,2.74,13.14); obj('cafe-door','cafe.door',24.0,.03,13.16,-90); obj('cafe-lamp','lamp.wall',25.6,2.0,13.12)
for i in range(9): obj(f'panel-w{i}','cafe.panel',17.12,.02,4.12+i*1.0,90)
for i in (0,1,2,7,8): obj(f'panel-e{i}','cafe.panel',25.88,.02,4.12+i*1.0,-90) if i!=2 else obj('panel-e2','cafe.panel',25.88,.02,6.12,-90)
obj('counter-cafe','cafe.counter',22.9,f,6.3); ct=1.09
obj('display','cafe.display',21.5,ct,6.33); obj('till','till',24.55,ct,6.28,180); obj('stand-1','cake.stand',22.75,ct,6.35); obj('cake-1','cake.carrot',22.75,ct+.12,6.35); obj('stand-2','cake.stand',23.35,ct,6.3); obj('cake-2','cake.strawberry',23.35,ct+.12,6.3,40); obj('cup-c1','cup',23.85,ct,6.45)
for i,x in enumerate((20.95,21.56,22.17,22.78,23.39,24.0,24.61)): obj(f'bar-{i+1}','counter.small',x,f,3.95)
obj('coffee-machine','cafe.machine',22.7,.92,3.95); obj('microwave-c','microwave',21.2,.92,3.93); obj('kettle-c','kettle',24.5,.92,3.95); obj('cafe-fridge','fridge.modern',25.4,f,4.0)
obj('jars-1','cafe.shelf',21.55,1.55,3.62); obj('jars-2','cafe.shelf',24.0,1.55,3.62); obj('menu','cafe.menu',22.8,2.5,3.62)
for i,x in enumerate((22.1,23.0,23.9)): obj(f'stool-{i+1}','stool.bar',x,f,7.36,i*40)
for i,(x,z) in enumerate([(21.6,6.4),(22.9,6.4),(24.2,6.4),(19.2,11.4),(21.9,10.3),(18.9,7.1)]): obj(f'cafe-lamp-{i+1}','lamp.industrial.main' if i in (1,4) else 'lamp.industrial',x,3.3,z,i*50); obj(f'cafe-bulb-{i+1}','bulb',x,2.06,z)
obj('cafe-sofa','sofa.leather',17.62,f,7.1,90); obj('cafe-rug','rug.teddy',18.9,f,7.1,90); obj('marble-table','table.marble',19.25,.03,7.1); obj('croissant-1','plate.croissant',19.15,.43,6.85,30); obj('cup-c2','cup',19.05,.43,7.3); obj('cafe-lounge','chair.lounge',19.4,f,8.85,195)
obj('bookcase-1','bookcase',17.3,f,9.5,90); obj('cafe-pot','plant.pot',17.36,f,3.86); obj('cafe-plant','plant.tall',17.36,f+.28,3.86,40); obj('cafe-pot-2','plant.pot',25.5,f,12.4); obj('cafe-plant-2','plant.tall',25.5,f+.28,12.4,190)
obj('table-1','table.cafe',19.3,f,11.7); obj('seat-1','chair.white',18.42,f,11.7,90); obj('seat-2','chair.white',20.1,f,11.7,-90); obj('cup-c3','cup',19.1,.77,11.5); obj('laptop','laptop',19.45,.77,11.75,-90)
obj('table-2','table.cafe',21.9,f,10.2); obj('seat-3','chair.white',21.2,f,10.2,90); obj('seat-4','chair.white',22.6,f,10.2,-90); obj('cup-c4','cup',21.72,.77,10.4); obj('cup-c5','cup',22.1,.77,10.02); obj('croissant-2','plate.croissant',21.98,.77,10.35,70); obj('aloe-cafe','plant.aloe',21.85,.77,9.95)
obj('cafe-cushion','cat.cushion',21.9,f,12.45); obj('cafe-water','bowl.water',20.35,f,6.15); obj('cafe-food','bowl.food',20.35,f,6.5)
obj('picture-c1','picture.landscape',25.87,1.8,7.4,-90); obj('picture-c2','picture.landscape',25.87,1.75,11.6,-90); obj('picture-c4','picture.landscape',17.13,1.85,7.1,90); obj('clock-c','clock.wall',17.13,2.0,11.4,90)
# terrace
t=.03; obj('terrace-table-1','table.bistro',18.8,t,15.4,90); obj('terrace-table-2','table.bistro',21.5,t,15.9,70); obj('parasol-1','parasol',18.6,t,16.5); obj('parasol-2','parasol',21.2,t,14.8); obj('cup-t1','cup',18.95,.77,15.35); obj('croissant-t','plate.croissant',18.85,.76,15.6)
bench('terrace-bench',22.3,13.56,0,t); obj('board','chalkboard',23.3,t,17.4)
for i,x in enumerate((17.7,19.0,20.3,21.6)): obj(f'terrace-planter-{i+1}','planter.long',x,t,17.72)
for i in range(12): obj(f'terrace-flower-{i+1}',['flowers.tall','periwinkle','flowers.low'][i%3],17.4+i*.38,.38,17.72,i*61)
# things to find
for i,(p,x,y,z) in enumerate([('flower',45.2,.02,7.6),('flower',59.6,.02,-3.6),('flower',-12.2,.02,43),('bookmark',12.4,.02,28.2),('button',55.2,.52,30.2),('feather',53,.4,-9.4),('feather',-22,.02,-6.6),('toy-mouse',16.2,.03,9.2),('toy-mouse',-35.6,.02,14.4),('catnip',-20,.02,3.4),('catnip',68,.02,12.6),('sardine',18.6,.02,1.6),('treat',63,.8,3.4),('treat',-30,.02,31.4),('ball.yarn',66.4,.02,31.4),('sock',7.4,.02,42.6),('duck',50.6,.6,3.1)]): obj(f'find-{i+1}',p,x,y,z,(i*53)%360)
Z=[bakery.ZONE,dict(id='town',type='outdoor',area=[-170,-80,140,110]),dict(id='street',type='outdoor',area=[-118,18,71,29]),dict(id='tabby-lane',type='outdoor',area=[26,-24,36,46]),dict(id='back-lane',type='outdoor',area=[-82,-12,26,-4]),dict(id='park',type='outdoor',area=[36,-14,71,18]),dict(id='library',type='outdoor',area=[54,29,71,31]),dict(id='south-gardens',type='outdoor',area=[-37,29,19,46]),dict(id='west-gardens',type='outdoor',area=[-27,-4,-8,18]),dict(id='yard',name='Brick house garden',type='outdoor',area=[-8,-2,15,18]),dict(id='alley',type='outdoor',area=[15,-4,17,18]),dict(id='terrace',type='outdoor',area=[17,13,26,18]),dict(id='cafe',type='indoor',area=[17,3.5,26,13]),dict(id='main',name='Brick house',type='indoor',area=[0,0,10,8]),dict(id='bedroom',name='Brick house',type='indoor',area=[-4.4,0,0,4.6]),dict(id='bathroom',name='Brick house',type='indoor',area=[-4.4,4.6,0,8]),dict(id='nook',name='Brick house',type='tight',area=[7,4.6,10,8])]
STARTS=[('Garden',4.5,11.5,0),('Café',21,7.6,90),('Street',10,20.2,90),('Park',47,6,90)]
M=[dict(type='catSpawn',position=[4.4,.02,5.4],rotation=180)]+[dict(type='start',name=n,position=[x,.05,z],rotation=r) for n,x,z,r in STARTS]
# homes: one for each player. The order counts: the first is the usual one.
obj('library-flap-1','flap.door',60.75,.22,30.92)
obj('clinic-flap-1','flap.door',26.1,.03,41.5,-90); obj('clinic-sign','sign.clinic',26.05,3.75,43.9,-90)
obj('plate-brick','home.plate',7.2,0,18.12)
M.append(dict(type='home',name='Brick house',position=[4.4,.05,5.4],rotation=180,sign='plate-brick'))
homes.build_west(types.SimpleNamespace(**globals()))
# --- One file for each place. The first rectangle that holds something decides; the rest is `index`, which is always there. ---
PLACES=[bakery.AREA,('brick-house',[-8.3,-2.3,15,18.1]),('cafe',[15,-4.1,26.4,18.1]),('park',[36,-24,71.5,18.1]),('gardens-west',[-31.4,-4.2,-8.3,18.1]),('cottage',[-44,-24,-31.4,18.1]),('back-row',[-31.4,-32,34.9,-4.2]),
 ('shops',[2.1,28.2,27,46.2]),('gardens-south',[-44,28.2,2.1,46.2]),('flats',[34.9,28.2,53.5,46.2]),('library-front',[53.5,28.2,71.5,46.2]),
 ('rose-cottage',[-62.0,-8,-44,18.1]),('blue-house',[-80.5,-8,-62.0,18.1]),('green',[-120,-24,-89.8,18.1]),('stone-house',[-62,28.2,-44,50.2]),('mitten-south',[-90.5,28.2,-62,50.2]),('green-south',[-120,28.2,-90.5,50.2]),
 ('street-west',[-120,18.1,-44,28.2]),('street-middle',[-44,18.1,15,28.2]),('street-east',[15,18.1,71.5,28.2]),
 ('tabby-lane',[26.4,-24,36,18.1]),('back-row-west',[-82,-24,-31.4,-4.2]),('mitten-lane',[-90.5,-24,-80,18.1]),('far-north-west',[-130,-60,-44,-24]),('far-north',[-44,-60,71.5,-24]),('far-south-west',[-130,46.2,-44,80]),('far-south',[-44,46.2,71.5,80]),('far-west',[-140,-24,-120,46.2]),('far-east',[71.5,-60,100,80])]
DOORS=[bakery.WAY_IN,dict(id='library-flap',name='the library',area=[60.35,29.95,61.15,31],to='library',door='flap',position=[60.75,.05,29.2],rotation=180),
 dict(id='clinic-flap',name='the pet clinic',area=[25.9,41.15,26.55,41.85],to='clinic',door='flap',position=[27.2,.05,41.5],rotation=90)]
kit.write('home',dict(name='Home',startHour=10.5),S,O,PLACES,zones=Z,markers=M,people=people.PEOPLE,spots=people.SPOTS,ways=people.WAYS,doors=DOORS,dogs=[bakery.DOG],traffic=traffic.TRAFFIC)
