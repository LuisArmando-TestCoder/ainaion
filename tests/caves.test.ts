import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCavePlay } from '../src/app/caves/cave-play.ts';
import { caveAirOf, caveEchoOf, NO_ECHO } from '../src/app/audio/cave-voice.ts';
import { type EchoMix } from '../src/app/audio/enclosed-echo.ts';
import { GALLERY_PIECES } from '../src/app/gallery/pieces.ts';
import { dot, hurried, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { MOST_WORKS } from '../src/engine/gpu/index.ts';
import { caveGrowths, GROWTH_FLOATS } from '../src/engine/mesh/index.ts';
import { CAVERN, createCaverns, createHighland, createSimulation, createWalker, type Ground, PACES, stepWalker, withHighland } from '../src/engine/physics/index.ts';
import { PURE } from '../src/engine/world/ground-kind.ts';
import { bookHome, CAVE_SPACE, CAVE_WILD, caveFloorAt, caveRoofAt, caveShelter, caveSiteNear, cavePools, caveSpace, chamberNamed, CHAMBERS, climateAt, type ClimateName, createCaveView, crossingOf, FIRST_HOME, metresToAxis, metresToWay, GALLERY, GALLERY_DEEP, GALLERY_METRES, GALLERY_ROWS, galleryClearance, growCaveLife, isCaveAir, isGalleryCell, layCaveFloorPatiently, PLANT_KINDS, planCave, planGallery, PLANET, POOL_SHORE, rootSpace, shapeCave, spotIn, STORY_DOME, stirredAfter, toOklab, linearOf, wayPoints, writeStory } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const plan = planCave();
const shape = shapeCave(plan);
const floor = hurried(layCaveFloorPatiently(shape));
const life = growCaveLife(shape, floor);
const gallery = planGallery();
const up = normalize(FIRST_HOME);
const site = caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true });
const space = caveSpace(site, shape.bounds);
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const caverns = createCaverns(space, shape, gallery);
caverns.open(floor);
const ground = caverns.withCaves(land);
const way = wayPoints(plan);

type Flat = readonly [x: number, z: number];

function walk(start: Vec3, points: readonly Flat[], localOf: (world: Vec3) => readonly [number, number, number], most: number) {
  caverns.attend(start);
  let walker = createWalker(start, space.inward, ground);
  let next = 0;
  let mostDrop = 0;
  let seconds = 0;
  for (; seconds < most && next < points.length; seconds += TICK) {
    caverns.attend(walker.position);
    const [x, , z] = localOf(walker.position);
    while (next < points.length && Math.hypot(points[next]![0] - x, points[next]![1] - z) < 0.9) next += 1;
    if (next >= points.length) break;
    const ahead = normalize([points[next]![0] - x, 0, points[next]![1] - z]);
    const here = normalize(walker.position);
    const forward = normalize(tangentPart([0, 1, 2].map((axis) => space.across[axis]! * ahead[0] + space.inward[axis]! * ahead[2]) as unknown as Vec3, here));
    const before = length(walker.position);
    walker = stepWalker({ ...walker, forward }, { forward: 1.6, turn: 0 }, TICK, ground).state;
    mostDrop = Math.max(mostDrop, before - length(walker.position));
  }
  return { hasArrived: next >= points.length, at: localOf(walker.position), next, mostDrop, seconds };
}

test('one unbroken way leads on foot from the first step through every chamber to the white rooms', () => {
  const points = way.slice(1).map(([x, , z]): Flat => [x, z]);
  const { hasArrived, at, next, mostDrop, seconds } = walk(space.worldOf([0, 0, 0.8]), points, space.localOf, 900);
  assert.ok(hasArrived, `stopped at ${at.map((metres) => metres.toFixed(2)).join(', ')} before ${points[next]}`);
  assert.ok(mostDrop < 0.35, `fell ${mostDrop.toFixed(2)} m in one step`);
  assert.ok(seconds > 60 && seconds < 900, `it took ${seconds.toFixed(0)} s`);
});

test('the floor of the way is never steep and has headroom everywhere', () => {
  for (let index = 1; index < way.length; index++) {
    const [a, b] = [way[index - 1]!, way[index]!];
    if (b[2] > plan.gallery[2] - 1 || a[2] < 1) continue;
    const [before, low] = [caveFloorAt(floor, a[0], a[2]), caveFloorAt(floor, b[0], b[2])];
    const metres = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (metres > 0.5) assert.ok(Math.abs(low! - before!) / metres < 0.75, `slope at ${b}`);
    assert.ok(low !== undefined && caveRoofAt(floor, b[0], b[2])! - low > 1.9, `no room at ${b}`);
  }
});

test('moss always leads on: from any step of the way the next light is near', () => {
  let farthest = 0;
  for (const [x, , z] of way.filter(([, , z]) => z > 4 && z < plan.gallery[2] - 6)) farthest = Math.max(farthest, Math.min(...life.moss.map(({ at }) => Math.hypot(at[0] - x, at[2] - z))));
  assert.ok(farthest < 15, `${farthest.toFixed(1)} m to the nearest moss`);
});

const caveOf = (climate: ClimateName) => {
  const chamber = chamberNamed(climate);
  const place = plan.places.find((each) => each.chamber === chamber)!;
  const own = <Thing extends { readonly depth: number }>(things: readonly Thing[]): readonly Thing[] => things.filter(({ depth }) => depth === chamber);
  return { place, look: CHAMBERS[chamber]!, plants: own(life.plants), moss: own(life.moss), creatures: own(life.creatures) };
};
const flatly = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);

test('the walls of the violet cave are full of shining moss, and no other cave has nearly as much', () => {
  const covered = CHAMBERS.map(({ climate, long, radius }) => caveOf(climate).moss.reduce((sum, { reach }) => sum + Math.PI * reach * reach, 0) / (4 * long + 2 * Math.PI * radius));
  const violet = covered[chamberNamed('thorns')]!;
  assert.ok(violet > 12, `${violet.toFixed(1)} m of moss up the wall`);
  covered.forEach((share, chamber) => assert.ok(chamber === chamberNamed('thorns') || share < violet / 3, `${CHAMBERS[chamber]!.name} has ${share.toFixed(1)}`));
});

test('a path leads through the stalactites of the violet cave, clear of every one of them', () => {
  const { plants, place, look } = caveOf('thorns');
  const hanging = plants.filter(({ kind, on }) => kind === 'spire' && on === 'roof');
  assert.ok(hanging.length > 70, `${hanging.length} stalactites`);
  for (const { at, size, on } of plants.filter(({ kind }) => kind === 'spire')) {
    const nearest = metresToWay(way, at[0], at[2]);
    const tip = on === 'roof' ? at[1] - size - place.at[1] : 0;
    assert.ok(tip > 2.4 || nearest > look.clear, `a stalactite ${nearest.toFixed(1)} m from the way hangs down to ${tip.toFixed(1)} m`);
  }
  assert.ok(hanging.filter(({ at, size }) => at[1] - size - place.at[1] < 2.3).length > 8, 'none comes down beside the path');
});

test('the orange cave is a hallway for a giant, with cushions as far as one sees and the air full of spores', () => {
  const { plants, place, look } = caveOf('spores');
  assert.ok(look.height > 15 && 2 * place.long >= 100);
  const cushions = plants.filter(({ kind }) => kind === 'cushion');
  const tenths = Array.from({ length: 10 }, () => 0);
  for (const { at } of cushions) {
    const forth = (at[0] - place.at[0]) * place.along[0] + (at[2] - place.at[2]) * place.along[1];
    tenths[Math.max(0, Math.min(9, Math.floor(((forth + place.long) / (2 * place.long)) * 10)))]! += 1;
  }
  assert.ok(Math.min(...tenths) > 50, `cushions along the hallway: ${tenths.join(' ')}`);
  assert.ok(cushions.every(({ size }) => size > 0.35 && size < 1.35));
  const densest = [...CHAMBERS].map(({ climate }) => climateAt(chamberNamed(climate)).density).sort((a, b) => b - a);
  assert.ok(climateAt(chamberNamed('spores')).density === densest[0] && densest[0]! > 4 * densest[1]!);
});

test('the green cave is round and dark, and lizards walk its walls and its roof', () => {
  const { look, creatures, place } = caveOf('mossy');
  assert.ok(look.shape === 'bore' && look.bright === 0 && Math.max(...linearOf(look.stone)) < 0.5);
  const climbers = creatures.filter(({ kind, out }) => kind === 'newt' && out[1] < 0.5);
  assert.ok(climbers.filter(({ out }) => Math.abs(out[1]) < 0.7).length >= 5, 'none on the walls');
  assert.ok(climbers.filter(({ out }) => out[1] < -0.7).length >= 5, 'none on the roof');
  for (const { home } of climbers) assert.ok(home[1] - place.at[1] > 1 && Math.abs(shape.rock(shape.column(home[0], home[2])!, home[1])) < 0.1);
});

test('in the yellow dome a film of water lies over the whole floor, and no liana reaches a head', () => {
  const { place, look, plants } = caveOf('dripping');
  assert.ok(look.shape === 'dome' && look.radius > 20);
  for (let turn = 0; turn < 40; turn++) {
    for (const share of [0, 0.3, 0.6, 0.85]) {
      const under = caveFloorAt(floor, place.at[0] + Math.cos(turn) * look.radius * share, place.at[2] + Math.sin(turn) * look.radius * share)!;
      const deep = place.at[1] + look.film - under;
      assert.ok(deep > 0.005 && deep < 0.12, `the water is ${(deep * 100).toFixed(1)} cm deep`);
    }
  }
  const lianas = plants.filter(({ kind }) => kind === 'liana');
  assert.ok(lianas.length > 150, `${lianas.length} lianas`);
  for (const { at, size } of lianas) assert.ok(at[1] - 1.02 * size - place.at[1] > 2.6, `a liana hangs ${(at[1] - size - place.at[1]).toFixed(2)} m over the water`);
});

test('a step stands in both doors of the yellow dome, and the water ends inside it', () => {
  const { place, look } = caveOf('dripping');
  const pool = cavePools(plan).find(({ isFilm }) => isFilm)!;
  const shore = pool.radius * POOL_SHORE;
  const floorOut = (turn: number, metres: number): number => shape.column(place.at[0] + Math.cos(turn) * metres, place.at[2] + Math.sin(turn) * metres)!.floor - pool.at[1];
  const isDoor = (turn: number): boolean => [0.5, 1.5, 2.5].every((beyond) => isCaveAir(floor, place.at[0] + Math.cos(turn) * (look.radius + beyond), place.at[1] + 1.2, place.at[2] + Math.sin(turn) * (look.radius + beyond)));
  const doors = Array.from({ length: 360 }, (_, index) => (index * Math.PI) / 180).filter(isDoor);
  const sides = new Set(doors.map((turn) => Math.sign(Math.sin(turn))));
  assert.equal(sides.size, 2);
  for (const turn of doors) {
    const top = Math.max(...Array.from({ length: 12 }, (_, index) => floorOut(turn, look.radius - 0.4 + index * 0.1)));
    assert.ok(top > 0.2 && top < 0.75, `the step stands ${(top * 100).toFixed(0)} cm over the water`);
    assert.ok(floorOut(turn, shore) > 0.12, 'the water runs past the step');
    assert.ok(floorOut(turn, look.radius - 0.9) < 0, 'the step does not go down into the water');
  }
});

test('the pink cave is a dome twice as wide as the Pantheon, clear of every other cave, with its lights over and before the writing', () => {
  const { place, plants, moss } = caveOf('painted');
  const { radius, height } = CHAMBERS[place.chamber!]!;
  assert.ok(radius > 40 && height > 40);
  for (const other of plan.places.filter((each) => each !== place)) assert.ok(metresToAxis(other, place.at[0], place.at[2]) > radius + other.radius + 4);
  assert.deepEqual(plants.filter(({ on }) => on === 'wall'), []);
  const story = writeStory(shape);
  for (const { at } of moss.filter(({ reach }) => reach > 0)) assert.ok(story.every((sign) => Math.hypot(...sign.at.map((value, axis) => value - at[axis]!)) > 2), 'moss grows over the story');
});

test('whoever left the caves when they had another shape is set down on the way, never inside the rock', () => {
  const dome = plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === STORY_DOME)!;
  const outsideDome = spotIn(dome, 0, dome.radius + 3);
  const buried = space.worldOf([outsideDome[0], dome.at[1], outsideDome[2]]);
  caverns.attend(buried);
  const rescued = caverns.kept!(createWalker(buried, space.inward, ground)).position;
  const [x, , z] = space.localOf(rescued);
  assert.ok(way.some((spot) => flatly(spot, [x, 0, z]) < 0.01));
  for (const step of way.filter(([, , z]) => z > 0)) {
    const standing = createWalker(space.worldOf(step), space.inward, ground);
    assert.equal(caverns.kept!(standing), standing);
  }
});

test('the blue cave gives something that flies a straight line at the being, and the being room to step aside', () => {
  const { place, plants } = caveOf('lagoon');
  assert.ok(2 * place.long >= 34);
  for (let forth = -place.long; forth <= place.long; forth += 0.5) {
    for (const aside of [-1.4, -0.7, 0, 0.7, 1.4]) {
      const [x, , z] = spotIn(place, forth, aside);
      const low = caveFloorAt(floor, x, z)!;
      assert.ok(Math.abs(low - place.at[1]) < 0.5 && caveRoofAt(floor, x, z)! - low > 5, `no clear air at ${forth}, ${aside}`);
    }
  }
  assert.ok(plants.every(({ at, size, on }) => on !== 'roof' || at[1] - size - place.at[1] > 2.5));
  assert.equal(plan.clefts.length, 2);
});

test('round the middle of the last white cave there is room for the book', () => {
  const { place, plants } = caveOf('frost');
  assert.ok(plants.filter(({ on }) => on === 'floor').every(({ at }) => flatly(at, place.at) >= 3.4));
  assert.ok(metresToWay(way, place.at[0], place.at[2]) > 2, 'the way runs through the book');
  for (let turn = 0; turn < 24; turn++) {
    const [x, z] = [place.at[0] + Math.cos(turn) * 3, place.at[2] + Math.sin(turn) * 3];
    assert.ok(Math.abs(caveFloorAt(floor, x, z)! - place.at[1]) < 0.35 && caveRoofAt(floor, x, z)! - place.at[1] > 4);
  }
});

test('between every two caves lies one broad place to rest, with a light and somewhere to sit beside the way', () => {
  const nooks = plan.places.filter(({ nook }) => nook !== undefined);
  assert.equal(nooks.length, CHAMBERS.length - 1);
  for (const { heart, radius, walk } of nooks) {
    assert.ok(radius > 9 && Math.hypot(heart[0] - walk[0]![0], heart[2] - walk[0]![2]) > 4);
    const inside = (spot: readonly [number, number, number]): boolean => Math.hypot(spot[0] - heart[0], spot[2] - heart[2]) < 3.5;
    assert.ok(life.plants.filter((plant) => plant.kind === 'seat' && inside(plant.at)).length >= 4);
    assert.ok(life.moss.some((moss) => inside(moss.at)));
  }
});

test('from the edge of one cave to the next is a short walk', () => {
  const chambers = plan.places.filter(({ chamber }) => chamber !== undefined);
  chambers.slice(1).forEach((to, index) => {
    const from = chambers[index]!;
    const between = way.filter(([x, , z], step) => step > way.indexOf(way.find((spot) => flatly(spot, from.walk.at(-1)!) < 0.01)!) && metresToAxis(from, x, z) > from.radius && metresToAxis(to, x, z) > to.radius && z < to.at[2]);
    const metres = between.slice(1).reduce((sum, spot, step) => sum + flatly(spot, between[step]!), 0);
    assert.ok(metres > 10 && metres < 45, `${metres.toFixed(0)} m from ${CHAMBERS[from.chamber!]!.name} to ${CHAMBERS[to.chamber!]!.name}`);
  });
});

test('no two chambers share a colour or a shape', () => {
  assert.equal(new Set(CHAMBERS.map(({ shape: form }) => form)).size, CHAMBERS.length);
  const labs = CHAMBERS.map(({ inks }) => toOklab(linearOf(inks[1])));
  labs.forEach((lab, index) => labs.slice(index + 1).forEach((other) => assert.ok(length(sub(lab, other)) > 0.05)));
});

test('the white rooms are one connected square maze with one opening and works in reach of the eye', () => {
  const half = GALLERY_METRES / 2;
  const step = 0.4;
  const open: [column: number, row: number][] = [[0, 2]];
  const seen = new Map<string, readonly [number, number]>();
  while (open.length > 0) {
    const [column, row] = open.pop()!;
    const [x, z] = [column * step, row * step];
    const key = `${column},${row}`;
    if (seen.has(key) || Math.abs(x) > half || z < 0.3 || z > GALLERY_DEEP || galleryClearance(gallery, x, z) < 0.3) continue;
    seen.set(key, [x, z]);
    open.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
  }
  const reached = new Set([...seen.values()].map(([x, z]) => `${Math.floor((x + half) / GALLERY.cell)},${Math.floor(z / GALLERY.cell)}`));
  for (let row = 0; row < GALLERY_ROWS; row++) {
    for (let column = 0; column < GALLERY.side; column++) {
      if (!isGalleryCell(column, row)) continue;
      assert.ok(reached.has(`${column},${row}`), `room ${column}, ${row} is shut`);
    }
  }
  assert.ok(gallery.slots.length >= 200 && gallery.slots.length <= MOST_WORKS);
  assert.ok(GALLERY_PIECES.every(({ width, height }) => width < GALLERY.cell - 0.6 && height < GALLERY.height - 0.8));
});

test('no wind blows in the caves, from their first step on, and none is held off the land beneath', () => {
  const { shutAt } = caveShelter(space, shape);
  for (const at of [[0, 1, 0.3], [way[40]![0], way[40]![1] + 1, way[40]![2]]] as const) assert.equal(shutAt(space.worldOf(at)), 1);
  assert.equal(shutAt(space.foot), 0);
});

test('the caves hang clear of the land, and their one door is far above it', () => {
  assert.ok(CAVE_SPACE.radius > PLANET.radius * 4);
  assert.ok(length(space.door.origin) > PLANET.radius * 4 && space.holds(space.door.origin));
  assert.ok(length(sub(space.localOf(space.worldOf([31, -20, 90])), [31, -20, 90])) < 1e-6);
  assert.equal(space.holds(scale(up, PLANET.radius)), false);
});

test('nothing is left of the old way in: the land where it opened is the land that is there', () => {
  const land = { under: () => ({ radius: PLANET.radius }), waterRadius: 0, mixAt: () => PURE.snow };
  const now = createCaverns(space, shape, gallery);
  now.open(floor);
  const met = now.withCaves(land, () => space.foot);
  for (let x = -8; x <= 8; x += 0.5) for (let z = -8; z <= 8; z += 0.5) {
    const direction = normalize([0, 1, 2].map((axis) => space.foot[axis]! + space.across[axis]! * x + space.inward[axis]! * z) as unknown as Vec3);
    assert.equal(met.under(direction).radius, PLANET.radius);
    assert.equal(met.mixAt!(direction), PURE.snow);
  }
});

test('the caves sound of their climate, and the white rooms are almost silent', () => {
  const view = createCaveView(space, shape);
  const hall = view.seenFrom(space.worldOf([plan.gallery[0], plan.gallery[1] + 1, plan.gallery[2] + 8]), space.up)!;
  const cave = view.seenFrom(space.worldOf([way[40]![0], way[40]![1] + 1, way[40]![2]]), space.up)!;
  assert.ok(caveAirOf(cave, climateAt)!.hush > 4 * caveAirOf(hall, climateAt)!.hush);
  assert.equal(caveAirOf(undefined, climateAt), null);
});

test('the caves open in the foot of the best cliff, never on open sand, and face away from it', () => {
  const mountain = normalize([up[0] + 0.3, up[1], up[2]]);
  const metresFrom = (direction: Vec3): number => Math.acos(Math.min(1, dot(mountain, normalize(direction)))) * PLANET.radius;
  const cliff = { up: mountain, reach: 12, top: 30 };
  const found = caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [{ ...cliff, reach: 3 }, cliff], rockAt: (direction) => (metresFrom(direction) < 11 ? PLANET.radius + 30 : 0), isFree: (direction, metres) => metresFrom(direction) > 11 + metres });
  assert.ok(Math.abs(metresFrom(found.foot) - 11) < 1, `${metresFrom(found.foot).toFixed(1)} m from the middle`);
  assert.ok(dot(found.inward, normalize(sub(mountain, normalize(found.foot)))) > 0.98);
});

test('what grows on the walls touches the rock', () => {
  const grown = life.plants.filter(({ kind }) => kind !== 'seat' && kind !== 'lantern');
  const onWalls = grown.filter(({ on }) => on === 'wall');
  const chambersWith = [1, 4, 6];
  for (const chamber of chambersWith) assert.ok(onWalls.filter(({ depth }) => depth === chamber).length > 40, `chamber ${chamber} has bare walls`);
  for (const { at, along } of onWalls) {
    const rockAt = (metres: number): number => shape.rock(shape.column(at[0] + along[0] * metres, at[2] + along[2] * metres)!, at[1] + along[1] * metres);
    assert.ok(rockAt(0) > -0.05, `a plant floats at ${at}`);
    assert.ok(Math.abs(Math.hypot(...along) - 1) < 1e-9);
  }
});

test('every kind of plant has several bodies, astray but not beyond recognition', () => {
  const { vertices, plants } = caveGrowths();
  assert.equal(plants.length, PLANT_KINDS.length * CAVE_WILD.bodies);
  PLANT_KINDS.forEach((kind, index) => {
    if (kind === 'crystal') return;
    const bodies = plants.slice(index * CAVE_WILD.bodies, (index + 1) * CAVE_WILD.bodies).filter((body) => body !== undefined).map(({ first, count }) => vertices.slice(first * GROWTH_FLOATS, (first + count) * GROWTH_FLOATS));
    if (kind !== 'seat' && kind !== 'lantern' && kind !== 'cushion') assert.equal(new Set(bodies.map((body) => body.join())).size, CAVE_WILD.bodies, kind);
    const reach = bodies.map((body) => body.reduce((most, _, at) => (at % GROWTH_FLOATS === 0 ? Math.max(most, Math.hypot(body[at]!, body[at + 1]!, body[at + 2]!)) : most), 0));
    assert.ok(Math.max(...reach) < 1.6 && Math.max(...reach) < 1.6 * Math.min(...reach), `${kind} reaches ${reach.map((each) => each.toFixed(2))}`);
  });
  assert.ok(CAVE_WILD.amount * (CAVE_WILD.lean + CAVE_WILD.uneven + CAVE_WILD.warp) < 0.7);
});

test('every sound rings in the caves, and the ringing dies away by degrees into the white rooms', () => {
  const view = createCaveView(space, shape);
  const mixAt = (spot: Vec3): EchoMix => caveEchoOf(view.seenFrom(space.worldOf(spot), space.up), view.gallery);
  assert.deepEqual(caveEchoOf(undefined, view.gallery), NO_ECHO);
  assert.ok(mixAt([0, 1.6, 0.01]).wet < 0.001);
  const [x, y, z] = view.gallery;
  const deep = mixAt([x, y + 1.6, z - 20]);
  const white = mixAt([x, y + 1.6, z + 20]);
  assert.ok(deep.wet > 0.45 && deep.dry < 0.5, `${deep.wet} wet, ${deep.dry} dry`);
  assert.ok(white.wet > 0 && white.wet < 0.15 * deep.wet, `${white.wet} left in the white rooms`);
  const steps = [...way.filter((_, index) => index > 0 && way[index]![2] < z - 20).map(([a, b, c]): Vec3 => [a, b + 1.6, c]), ...Array.from({ length: 200 }, (_, index): Vec3 => [x, y + 1.6, z - 20 + index * 0.2])];
  steps.slice(1).forEach((spot, index) => {
    const [before, here] = [mixAt(steps[index]!), mixAt(spot)];
    const metres = Math.max(0.2, length(sub(spot, steps[index]!)));
    assert.ok(Math.abs(here.wet - before.wet) < 0.12 * metres && Math.abs(here.dry - before.dry) < 0.12 * metres, `the echo jumps at ${spot}`);
    if (index >= steps.length - 200) assert.ok(here.wet <= before.wet + 1e-9, `the echo swells again at ${spot}`);
  });
});

test('nothing in the air is swept along by a step into another climate, however long the world has run', () => {
  let air = stirredAfter(undefined, 3, 0);
  for (let tick = 0; tick < 60 * 600; tick++) air = stirredAfter(air, 3, TICK);
  for (let depth = 0; depth < CHAMBERS.length - 1; depth += 0.1) {
    const next = stirredAfter(air, depth, TICK);
    assert.ok(Math.abs(next.fallen - air.fallen) <= Math.abs(climateAt(depth).fall) * TICK + 1e-9);
    assert.ok(Math.abs(next.drift - air.drift) < 0.02);
    air = next;
  }
  const still = stirredAfter(undefined, 0, 0);
  assert.ok(Math.abs(stirredAfter(still, 0, 3600).fallen) < 2, 'a leap of the clock is no fall');
  assert.equal(stirredAfter(still, 0, -10).fallen, 0);
  for (const { climate, fall } of CHAMBERS.map(({ climate }, depth) => ({ climate, fall: climateAt(depth).fall }))) if (climate !== 'frost') assert.ok(Math.abs(fall) <= 0.12, `${climate} rushes`);
});

test('the floating book is walked around, and once it is taken its place is open floor', () => {
  let isFloating = true;
  const halls = createCaverns(space, shape, gallery, () => isFloating);
  halls.open(floor);
  const home = bookHome(shape);
  const heightAt = (x: number): number => space.localOf(halls.placeAt([home[0] + x, home[2]])!)[1] - plan.gallery[1];
  assert.ok(heightAt(0) > 5, 'nobody walks through the book');
  assert.ok(Math.abs(heightAt(1)) < 0.01, 'the floor beside it is free');
  isFloating = false;
  for (let x = -1.5; x <= 1.5; x += 0.1) assert.ok(Math.abs(heightAt(x)) < 0.01, `something unseen stands ${x.toFixed(1)} m from its place`);
});

test('the menu sets one down in the first cave, on its floor and looking along it, as soon as the caves are open', () => {
  assert.equal(createCavePlay(shape, createCaverns(space, shape, gallery)).firstCave(space), undefined);
  const { at, facing } = createCavePlay(shape, caverns).firstCave(space)!;
  const [first] = plan.places;
  const [x, y, z] = space.localOf(at);
  assert.ok(caverns.holds(at) && Math.abs(y - first!.at[1]) < 1, `${[x, y, z]}`);
  assert.ok(Math.hypot(x - first!.at[0], z - first!.at[2]) <= first!.long + first!.radius);
  assert.ok(isCaveAir(floor, x, y + 1.7, z));
  assert.ok(dot(facing, sub(space.worldOf(first!.at), at)) > 0);
});

test('nobody can stand outside the rock of the caves: the mouth holds the being that walks out of it, and one that was already outside is brought back into it', () => {
  const outward = scale(space.inward, -1);
  for (const z of [6, -18]) {
    const start = space.worldOf([0, 0, z]);
    const walked = createSimulation({ under: () => ({ radius: PLANET.radius }), sea: 0 }, start, tangentPart(outward, normalize(start)), undefined, undefined, undefined, undefined, caverns);
    for (let tick = 0; tick < 60 * 8; tick++) walked.step({ forward: PACES.jog, turn: 0 }, 1 / 60);
    const [x, y, deep] = space.localOf(walked.walker().position);
    assert.ok(deep > -CAVERN.mouth.behind - 0.01 && deep < 0 && Math.abs(x) < 2 && Math.abs(y) < 1, `from ${z} he ends at ${[x, y, deep].map((metres) => metres.toFixed(1))}`);
  }
});

test('the hold at the mouth lies behind the door, so whoever walks out while it is open is still carried through', () => {
  const start = space.worldOf([0, 0, 6]);
  const walked = createSimulation({ under: () => ({ radius: PLANET.radius }), sea: 0 }, start, tangentPart(scale(space.inward, -1), normalize(start)), undefined, undefined, undefined, undefined, caverns);
  const pass = { ...space.door, origin: scale(space.door.origin, 2) };
  const isCarried = Array.from({ length: 60 * 8 }).some(() => {
    const before = walked.walker().position;
    walked.step({ forward: PACES.sprint, turn: 0 }, 1 / 60);
    return crossingOf({ near: pass, far: space.door }, before, walked.walker().position) !== null;
  });
  assert.ok(isCarried);
});

test('the rift that stands on the land above never raises the floor of the caves, wherever the being lands in them', () => {
  const highland = createHighland(rootSpace(site));
  highland.raise();
  const joined = withHighland(caverns, highland);
  for (const [x, z] of way) {
    const at = caverns.placeAt([x, z])!;
    joined.attend(at);
    for (const standing of [undefined, () => at]) {
      assert.equal(joined.withCaves(land, standing).under(at).radius, caverns.withCaves(land, standing).under(at).radius, `the floor is raised at ${[x, z].map((metres) => metres.toFixed(1))}`);
    }
  }
});
