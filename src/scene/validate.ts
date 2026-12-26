import { SCENE_VERSION, type Area, type SceneFile } from './schema';
import { wallLength } from './structures/wall';

interface Lookup {
  has(id: string): boolean;
}

const isNumbers = (v: unknown, n: number): boolean =>
  Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x));

/** Returns readable problems; an empty list means the scene is safe to load. */
export function validateScene(data: unknown, prefabs: Lookup, materials: Lookup): string[] {
  const errors: string[] = [];
  if (typeof data !== 'object' || data === null) return ['Scene is not an object'];
  const scene = data as SceneFile;
  if (scene.version !== SCENE_VERSION) {
    return [`Scene version ${String(scene.version)} is not supported (expected ${SCENE_VERSION})`];
  }
  for (const key of ['structures', 'objects', 'zones', 'markers'] as const) {
    if (!Array.isArray(scene[key])) errors.push(`"${key}" must be a list`);
  }
  if (!Number.isFinite(scene.environment?.startHour)) errors.push('environment.startHour is missing');
  if (errors.length) return errors;

  const ids = new Set<string>();
  const checkId = (id: unknown, where: string) => {
    if (typeof id !== 'string' || !id) errors.push(`${where}: missing id`);
    else if (ids.has(id)) errors.push(`${where}: id "${id}" is used twice`);
    else ids.add(id);
  };
  const checkArea = (area: Area, where: string) => {
    if (!isNumbers(area, 4)) errors.push(`${where}: area needs four numbers`);
    else if (area[0] >= area[2] || area[1] >= area[3]) errors.push(`${where}: area is empty`);
  };

  const parts = [{ name: '', structures: scene.structures, objects: scene.objects }];
  for (const [i, area] of (scene.areas ?? []).entries()) {
    if (Array.isArray(area.structures) && Array.isArray(area.objects)) parts.push({ name: `${area.id}: `, structures: area.structures, objects: area.objects });
    else errors.push(`areas[${i}] "${area.id}": needs lists of structures and objects`);
  }
  for (const part of parts) part.structures.forEach((s, i) => {
    const where = `${part.name}structures[${i}]`;
    checkId(s.id, where);
    const used = s.type === 'grass' || s.type === 'hedge' ? [] : [
      s.material, s.type === 'wall' ? s.leftMaterial : undefined, s.type === 'roof' ? s.gableMaterial : undefined,
    ];
    for (const m of used) {
      if (m !== undefined && !materials.has(m)) errors.push(`${where}: unknown material "${m}"`);
    }
    if (s.type === 'slab') {
      checkArea(s.area, where);
      if (!Number.isFinite(s.top)) errors.push(`${where}: top must be a number`);
    } else if (s.type === 'roof') {
      checkArea(s.area, where);
      if (!(s.height > 0) || !Number.isFinite(s.base)) errors.push(`${where}: roof needs a base and a positive height`);
    } else if (s.type === 'grass') {
      checkArea(s.area, where);
      s.holes?.forEach((hole) => checkArea(hole, `${where} hole`));
      if (!(s.density > 0 && s.density <= 400) || !(s.height > 0)) {
        errors.push(`${where}: grass needs a height and a density up to 400`);
      }
    } else if (s.type === 'hedge') {
      if (!isNumbers(s.from, 2) || !isNumbers(s.to, 2) || !(s.height > 0) || wallLength(s) < 0.05) {
        errors.push(`${where}: hedge needs from, to and a positive height`);
      }
    } else if (s.type === 'wall') {
      if (!isNumbers(s.from, 2) || !isNumbers(s.to, 2) || !(s.height > 0)) {
        errors.push(`${where}: wall needs from, to and a positive height`);
        return;
      }
      const length = wallLength(s);
      if (length < 0.05) errors.push(`${where}: wall has no length`);
      let end = 0;
      for (const o of [...(s.openings ?? [])].sort((a, b) => a.at - b.at)) {
        const sill = o.sill ?? 0;
        if (!(o.width > 0) || !(o.height > 0) || !Number.isFinite(o.at) || sill < 0) {
          errors.push(`${where}: ${o.type} has an invalid size or position`);
          continue;
        }
        if (o.at - o.width / 2 < end) errors.push(`${where}: ${o.type} overlaps another or the wall start`);
        if (o.at + o.width / 2 > length) errors.push(`${where}: ${o.type} runs past the wall end`);
        if (sill + o.height > s.height) errors.push(`${where}: ${o.type} is taller than the wall`);
        end = o.at + o.width / 2;
      }
    } else {
      errors.push(`${where}: unknown type "${String((s as { type: unknown }).type)}"`);
    }
  });
  for (const part of parts) part.objects.forEach((o, i) => {
    const where = `${part.name}objects[${i}]`;
    checkId(o.id, where);
    if (!prefabs.has(o.prefab)) errors.push(`${where}: unknown prefab "${o.prefab}"`);
    if (!isNumbers(o.position, 3)) errors.push(`${where}: position needs three numbers`);
  });
  scene.zones.forEach((z, i) => {
    checkId(z.id, `zones[${i}]`);
    checkArea(z.area, `zones[${i}]`);
    if (!['indoor', 'outdoor', 'tight'].includes(z.type)) errors.push(`zones[${i}]: unknown type "${z.type}"`);
  });
  scene.people?.forEach((p, i) => {
    checkId(p.id, `people[${i}]`);
    if (!isNumbers(p.position, 3)) errors.push(`people[${i}]: position needs three numbers`);
    if (!['stand', 'sit', 'table'].includes(p.pose)) errors.push(`people[${i}]: unknown pose "${p.pose}"`);
    if (p.route && (p.route.length < 2 || !p.route.every((point) => isNumbers(point, 2)))) {
      errors.push(`people[${i}]: a route needs at least two points`);
    }
  });
  scene.dogs?.forEach((d, i) => {
    const where = `dogs[${i}]`;
    checkId(d.id, where);
    if (!isNumbers(d.position, 3) || !isNumbers(d.stake, 3) || !(d.chain > 1)) errors.push(`${where}: needs a position, a stake and a chain longer than a metre`);
    else if (Math.hypot(d.position[0] - d.stake[0], d.position[2] - d.stake[2]) > d.chain - 0.4) errors.push(`${where}: the chain does not reach to where it rests`);
    d.around?.forEach((area) => checkArea(area, where));
  });
  if (scene.traffic) {
    const { ground, cars, routes, crossings } = scene.traffic;
    if (!Number.isFinite(ground)) errors.push('traffic: needs the height of the road');
    cars.forEach((c, i) => {
      checkId(c.id, `traffic.cars[${i}]`);
      if (!c.look) errors.push(`traffic.cars[${i}]: needs a look`);
    });
    if (cars.length && !routes.length) errors.push('traffic: cars need a route');
    routes.forEach((r) => {
      if (r.points.length < 2 || !r.points.every((p) => isNumbers(p, 2))) errors.push(`traffic: route "${r.id}" needs at least two points`);
      if (r.joins && !isNumbers(r.joins, 2)) errors.push(`traffic: route "${r.id}" joins at a wrong place`);
    });
    crossings.forEach((area) => checkArea(area, 'traffic.crossings'));
  }
  const spots = new Set((scene.spots ?? []).map((s) => s.id));
  const points = new Set(Object.keys(scene.ways?.points ?? {}));
  scene.spots?.forEach((s, i) => {
    const where = `spots[${i}]`;
    if (!s.id || (scene.spots ?? []).findIndex((o) => o.id === s.id) !== i) errors.push(`${where}: missing or repeated id "${s.id}"`);
    if (s.stroll) {
      if (s.stroll.length < 2 || !s.stroll.every((p) => points.has(p))) errors.push(`${where}: a stroll needs at least two known points`);
    } else if (!isNumbers(s.position, 3) || !isNumbers(s.enter, 2) || !s.from || !points.has(s.from)) {
      errors.push(`${where}: needs a position, a place to enter and a known point to come from`);
    }
  });
  scene.ways?.links.forEach(([a, b]) => {
    if (!points.has(a) || !points.has(b)) errors.push(`ways: "${a}" to "${b}" joins an unknown point`);
  });
  scene.people?.forEach((p, i) => {
    let before = -1;
    for (const { at, spots: list } of p.plan ?? []) {
      if (!(at > before && at < 24)) errors.push(`people[${i}]: the hours of a plan must go up`);
      if (!list.length || !list.every((id) => spots.has(id))) errors.push(`people[${i}]: the plan names an unknown spot`);
      before = at;
    }
  });
  scene.doors?.forEach((d, i) => {
    const where = `doors[${i}]`;
    checkId(d.id, where);
    checkArea(d.area, where);
    if (!d.name || !d.to || !d.door) errors.push(`${where}: needs a name, a scene to lead to and a door there`);
    if (!isNumbers(d.position, 3)) errors.push(`${where}: position needs three numbers`);
    else if (d.position[0] > d.area[0] && d.position[0] < d.area[2] && d.position[2] > d.area[1] && d.position[2] < d.area[3]) {
      errors.push(`${where}: whoever comes out would go straight back in`);
    }
  });
  scene.markers.forEach((m, i) => {
    if (typeof m.type !== 'string') errors.push(`markers[${i}]: missing type`);
    if (!isNumbers(m.position, 3)) errors.push(`markers[${i}]: position needs three numbers`);
  });
  return errors;
}
