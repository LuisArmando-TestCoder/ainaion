/** @central The great temple on its mountain can be reached, entered and walked, and is worth it: the long stair leads up under its torii, the door lets one in, flights lead to the galleries and the balcony, walls hold, eyes and ears stop at the walls, the court under the tree is flat and empty, every bench can be reached, and what is drawn is sound. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createWalls, windThroughWalls } from '../src/app/audio/walls.ts';
import { steerIntent, STILL } from '../src/app/steering.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { courtMasses, courtTrim } from '../src/engine/mesh/temple-courts.ts';
import { parseGiant } from '../src/engine/life/index.ts';
import { gardenGiant, GIANT_STATUE } from '../src/engine/mesh/giant-statue.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { shellTrim, templeShell } from '../src/engine/mesh/temple-shell.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { createSimulation, createTimbers, drapeCloth, type Ground } from '../src/engine/physics/index.ts';
import { biomeAt, buildPlanet, cuts, fromShrine, inShrine, isOpening, mountOf, onTemple, revealingTreeOf, seatsOf, shareInHall, SHRINE, SHRINE_WINDOWS, sightInShrines, sightInTemple, smallShrinesOf, summitLevels, summitRadius, surfaceRadius, TEMPLE, templeOn, templePlace, templeTopAt, withGalleries } from '../src/engine/world/index.ts';

const SEED = 7;
const planet = buildPlanet(SEED);
const temple = templeOn(planet)!;
const { shrine } = temple;
const { hall, door, altar, gallery, flight } = SHRINE;
const EYE = 1.6;
const at = (front: number, height: number, side: number): Vec3 => fromShrine(shrine, [front, height, side]);
const radiusAt = (direction: Vec3): number => Math.max(surfaceRadius(planet, direction), templeTopAt(temple, direction));
const wayTo = (x: number, z: number): Vec3 => normalize(templePlace(temple, [x, 0, z]));
const spot = (x: number, z: number): Vec3 => scale(wayTo(x, z), radiusAt(wayTo(x, z)));
const land: Ground = { under: (direction) => ({ radius: radiusAt(direction) }) };
const work = withGalleries({ decks: [], pieces: [], sites: [], loose: [], feet: [], swaying: 0 }, temple);
const sight = sightInShrines(sightInTemple({ clearShare: () => 1, clear: () => true }, temple), [shrine]);

function led(stops: readonly Vec3[], seconds: number): { readonly end: Vec3; readonly reached: number } {
  const simulation = createSimulation(land, normalize(stops[0]!), undefined, undefined, undefined, createTimbers(work));
  simulation.teleport(normalize(stops[0]!), sub(stops[1]!, stops[0]!));
  let next = 1;
  for (let step = 0; step < seconds * 60 && next < stops.length; step++) {
    const { position } = simulation.walker();
    const up = normalize(position);
    const toward = sub(stops[next]!, position);
    const flat = sub(toward, scale(up, dot(toward, up)));
    if (length(flat) < 0.45) {
      next += 1;
      continue;
    }
    simulation.step(steerIntent({ ...STILL, ahead: 1 }, normalize(flat), simulation.walker(), (wanted) => wanted), 1 / 60);
  }
  return { end: simulation.walker().position, reached: next - 1 };
}

const giant = parseGiant(readFileSync('assets/giant.bin'));

test('the long stair leads from the meadow through the gates and over the court to the door, and into the hall', () => {
  const [bottom] = temple.treads;
  assert.ok(bottom!.from - temple.treads.at(-1)!.to > 100, 'the stair is long');
  const { end, reached } = led([spot(bottom!.from + 4, 0), spot(60, 0), spot(38, 1), spot(12, 2), spot(-6, 0), at(12.5, 0, 0), at(6, 0, 0), at(-2, 0, 0)], 160);
  assert.equal(reached, 7, `stopped at ${onTemple(temple, normalize(end)).map((metres) => metres.toFixed(1)).join(', ')}`);
  assert.ok(Math.abs(inShrine(shrine, end)[1]) < 0.1);
});

test('every step of the long stair can be taken with one stride', () => {
  temple.treads.slice(1).forEach(({ top, from, to }, index) => {
    const rises = top - temple.treads[index]!.top;
    assert.ok(rises >= -1e-6 && rises < 0.26, `${rises}`);
    assert.ok(from - to > 0.24);
  });
});

test('flights lead up to the galleries, and from there out to the balcony', () => {
  for (const sign of [1, -1]) {
    const middle = sign * (flight.inner + flight.outer) / 2;
    const { end, reached } = led([at(-9.05, 0, sign * 6.6), at(-9.05, 0, middle), at(flight.landing / 2, gallery.level, middle), at(0.9, gallery.level, sign * 10.9), at(7.9, gallery.level, sign * 10.9), at(7.9, gallery.level, 0), at(12, gallery.level, 0)], 45);
    const [front, height, side] = inShrine(shrine, end);
    assert.equal(reached, 6, `${sign}: stopped at ${front.toFixed(1)}, ${height.toFixed(1)}, ${side.toFixed(1)}`);
    assert.ok(Math.abs(height - gallery.level) < 0.15, `${height}`);
  }
});

test('every level is reached on foot: pagoda, dance stage, viewing stages and the landings beside the stair', () => {
  const { pagoda, dance, shelters } = TEMPLE;
  const heightOf = (end: Vec3): number => length(end) - summitRadius;
  const goes = (name: string, stops: readonly (readonly [number, number])[], top: number): void => {
    const { end, reached } = led(stops.map(([x, z]) => spot(x, z)), 40);
    assert.equal(reached, stops.length - 1, `${name}: stopped at ${onTemple(temple, normalize(end)).map((metres) => metres.toFixed(1)).join(', ')}`);
    assert.ok(Math.abs(heightOf(end) - top) < 0.4, `${name}: ${heightOf(end)}`);
  };
  goes('pagoda from the court', [[2, 17.5], [2, 35.5]], summitLevels.pagoda.top + 0.2);
  goes('pagoda from the meadow', [[21, 44.3], [9, 44.3], [8, 38]], summitLevels.pagoda.top);
  goes('dance stage from the court', [[2, -17.5], [2, -33], dance.at], summitLevels.dance.top + dance.floor);
  for (const [x, z] of shelters.at) goes(`viewing stage ${x}, ${z}`, [[x, z - Math.sign(z) * 21], [x, z]], (x > 0 ? summitLevels.frontStages : summitLevels.backStages)[0]!.top);
  for (const { x, z, top } of temple.landings) goes(`landing at ${x[0]}`, [[x[0] + 2.7, 0], [x[0] + 2.7, Math.sign(z[0]) * 7.5]], top);
  assert.ok(pagoda.tiers === 5);
});

test('every bench has room before it, and every small shrine lets one through its torii up to its steps', () => {
  const seats = seatsOf(temple);
  assert.ok(seats.length >= 20);
  for (const { at: [x, z], low } of seats) {
    const free = [[0, 0.75], [0, -0.75], [0.75, 0], [-0.75, 0]].some(([dx, dz]) => Math.abs(radiusAt(wayTo(x + dx!, z + dz!)) - summitRadius - low) < 0.35);
    assert.ok(free, `bench ${x}, ${z}`);
  }
  const small = smallShrinesOf(temple);
  assert.equal(small.length, 7);
  for (const { at: [x, z], faces } of small) {
    const out = (metres: number): Vec3 => spot(x + faces[0] * metres, z + faces[1] * metres);
    assert.equal(led([out(5), out(2.3)], 6).reached, 1, `shrine ${x}, ${z}`);
  }
});

test('nobody falls off a platform that stands high over the slope', () => {
  for (const { x, z, top } of temple.landings) {
    const middle = (x[0] + x[1]) / 2;
    const far = Math.abs(z[0]) > Math.abs(z[1]) ? z[0] : z[1];
    const { end } = led([spot(middle - 1.6, far - Math.sign(far) * 7), spot(middle - 1.6, far + Math.sign(far) * 6)], 8);
    assert.ok(length(end) - summitRadius > top - 0.3, `landing at ${x[0]}`);
  }
});

test('the court keeps a flat and empty round for the great tree, under open sky', () => {
  const tree = revealingTreeOf(temple);
  assert.equal(tree.free, 11);
  const floor = length(tree.at);
  for (let away = 0; away < tree.free; away += 0.5) {
    for (let turn = 0; turn < 24; turn++) {
      const [x, z] = [Math.cos(turn) * away, Math.sin(turn) * away];
      const direction = wayTo(x, z);
      assert.ok(Math.abs(radiusAt(direction) - floor) < 0.35);
      assert.ok(sight.clear(scale(direction, floor + 0.5), scale(direction, floor + 30)));
    }
  }
});

test('a meadow surrounds the coloured mountain and grows on its summit, without snow', () => {
  const { up, ahead, aside } = mountOf(SEED)!;
  let [green, bare] = [0, 0];
  for (const metres of [8, 40, 80, 170]) {
    for (let turn = 0; turn < 16; turn++) {
      const way = add(scale(ahead, Math.cos(turn)), scale(aside, Math.sin(turn)));
      const direction = normalize(add(scale(up, Math.cos(metres / 420)), scale(way, Math.sin(metres / 420))));
      const { meadow, snow, rock } = biomeAt(scale(direction, surfaceRadius(planet, direction)), direction, SEED);
      assert.equal(snow, 0);
      if (metres === 80) bare += rock;
      else green += meadow;
    }
  }
  assert.ok(green / 48 > 0.8, `green ${green / 48}`);
  assert.ok(bare / 16 > 0.95);
});

test('walls hold from both sides, and the altar is not walked over', () => {
  assert.ok(inShrine(shrine, led([at(0, 0, 0), at(0, 0, 20)], 9).end)[2] < hall.side);
  assert.ok(inShrine(shrine, led([at(12, 0, 6), at(-6, 0, 6)], 6).end)[0] > hall.front + hall.wall - 0.1);
  assert.ok(inShrine(shrine, led([at(-3, 0, 1.8), at(-12, 0, 1.8)], 6).end)[0] > altar.front + altar.deep);
});

test('the eye does not pass the walls or the roof, and does pass the door and the well', () => {
  const inside = at(0, EYE, 0);
  for (const beyond of [at(0, EYE, 18), at(0, EYE, -18), at(-14, EYE, 5), at(7, 13, 0)]) assert.ok(!sight.clear(inside, beyond));
  assert.ok(sight.clear(inside, at(13, EYE, 0)));
  assert.ok(sight.clear(inside, at(1, 13.5, 1)));
});

test('the wind all but goes silent inside, and is whole on the court', () => {
  const opennessAt = (head: Vec3): number => {
    const walls = createWalls(sight);
    let felt = walls.step(head, [], 1 / 60);
    for (let tick = 0; tick < 900; tick++) felt = walls.step(head, [], 1 / 60);
    return felt.openness;
  };
  assert.ok(windThroughWalls(opennessAt(at(-3, EYE, 0))).level < 0.08);
  assert.equal(opennessAt(at(30, EYE, 0)), 1);
});

test('the share of being inside goes from none to whole across the doorway without a jump', () => {
  let before = 0;
  for (let front = 18; front > 0; front -= 0.05) {
    const share = shareInHall([shrine], at(front, EYE, 0));
    assert.ok(share >= before && share - before < 0.05);
    before = share;
  }
  assert.equal(before, 1);
  assert.equal(shareInHall([shrine], add(at(0, 0, 0), scale(shrine.up, -30))), 0);
});

test('every window lies within its wall, and no two of a wall touch', () => {
  const long = [hall.side, hall.tall] as const;
  const short = [hall.front, hall.tall] as const;
  const walls = { front: long, back: long, aside: short, highFront: long, highBack: long, highAside: short, well: [SHRINE.well.side, SHRINE.well.tall] } as const;
  for (const [name, [half, tall]] of Object.entries(walls)) {
    const panes = SHRINE_WINDOWS[name as keyof typeof walls].filter(isOpening);
    for (const pane of panes) assert.ok(Math.abs(pane.along) + pane.half < half && pane.low + pane.tall < tall, `${name} ${pane.along}`);
    panes.slice(1).forEach((pane, index) => assert.ok(pane.along - pane.half > panes[index]!.along + panes[index]!.half));
  }
  const all = Object.values(SHRINE_WINDOWS).flat();
  for (const shape of ['moon', 'lattice', 'lancet', 'rose', 'door']) assert.ok(all.some((pane) => pane.shape === shape), shape);
  assert.ok(door.side < 2);
});

test('everything drawn is sound: finite points, unit normals, known matters', () => {
  const inside = hallWork(giant, cuts.map(drapeCloth));
  for (const chore of inside.chores) chore();
  for (const data of [inside.finished(), gardenGiant(giant, GIANT_STATUE.near), gardenGiant(giant, GIANT_STATUE.far), templeShell(), shellTrim(), courtMasses(temple), courtTrim(temple)]) {
    assert.equal(data.length % (3 * WORK_VERTEX_FLOATS), 0);
    for (let start = 0; start < data.length; start += WORK_VERTEX_FLOATS) {
      const vertex = data.subarray(start, start + WORK_VERTEX_FLOATS);
      assert.ok(vertex.every(Number.isFinite));
      const normal: Vec3 = [vertex[3]!, vertex[4]!, vertex[5]!];
      assert.ok(Math.abs(dot(normal, normal) - 1) < 0.01);
      assert.ok(matterOf(vertex[9]!) !== undefined);
    }
  }
});
