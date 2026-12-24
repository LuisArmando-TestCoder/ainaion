/** @central The temple on a stair rock can be entered and is worth entering: the door lets one in, walls and altar do not, eyes and ears stop at the walls, the wind all but goes silent, and the hall is well made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWalls, windThroughWalls } from '../src/app/audio/walls.ts';
import { steerIntent, STILL } from '../src/app/steering.ts';
import { add, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { templeShell } from '../src/engine/mesh/temple-shell.ts';
import { WORK_MATTERS, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { fromShrine, inShrine, PLANET, type Rock, rockModels, rocksFrom, buildPlanet, shareInHall, SHRINE, SHRINE_WINDOWS, shrineOn, sightInShrines } from '../src/engine/world/index.ts';

const SEED = 7;
const planet = buildPlanet(SEED);
const models = rockModels(SEED);
const up = normalize([-0.318, 0.549, -0.773]);
const ahead = normalize(sub([0, 1, 0], scale(up, up[1])));
const aside: Vec3 = [ahead[1] * up[2] - ahead[2] * up[1], ahead[2] * up[0] - ahead[0] * up[2], ahead[0] * up[1] - ahead[1] * up[0]];
const model = models.findIndex(({ kind }) => kind === 'temple');
const temple: Rock = { kind: 'temple', model, foot: scale(up, PLANET.radius), up, ahead, aside, size: 1, reach: models[model]!.widest, top: models[model]!.top, own: 0.5 };
const { topAt } = rocksFrom(planet, models, [[temple], [], [], []], () => true);
const shrine = shrineOn(temple);
const { hall, door, altar } = SHRINE;
const EYE = 1.6;
const at = (front: number, height: number, side: number): Vec3 => fromShrine(shrine, [front, height, side]);
const sight = sightInShrines({ clearShare: () => 1, clear: () => true }, [shrine]);

function walked(from: Vec3, toward: Vec3, seconds: number): Vec3 {
  const land: Ground = { under: (direction) => ({ radius: Math.max(PLANET.radius, topAt(direction)) }) };
  const way = normalize(sub(toward, from));
  const simulation = createSimulation(land, normalize(from));
  simulation.teleport(normalize(from), way);
  for (let step = 0; step < seconds * 60; step++) simulation.step(steerIntent({ ...STILL, ahead: 1 }, way, simulation.walker(), (wanted) => wanted), 1 / 60);
  return inShrine(shrine, simulation.walker().position);
}

test('one walks up the steps and in through the open door, as far as the incense', () => {
  const [front, height, side] = walked(at(10.5, 0, 0), at(-6, 0, 0), 8);
  assert.ok(front < 1 && front > altar.front, `stopped at ${front.toFixed(1)}`);
  assert.ok(Math.abs(height) < 0.05 && Math.abs(side) < 0.2);
});

test('walls hold from both sides, and the altar is not walked over', () => {
  assert.ok(walked(at(0, 0, 0), at(0, 0, 9), 6)[2] < hall.side);
  assert.ok(walked(at(10, 0, 4.4), at(-6, 0, 4.4), 5)[0] > hall.front + hall.wall - 0.1);
  assert.ok(walked(at(-3, 0, 1.4), at(-9, 0, 1.4), 5)[0] > altar.front + altar.deep);
});

test('the eye does not pass the walls or the roof, and does pass the door and the well', () => {
  const inside = at(0, EYE, 0);
  for (const beyond of [at(0, EYE, 12), at(0, EYE, -12), at(-12, EYE, 4), at(5, 9, 0)]) assert.ok(!sight.clear(inside, beyond));
  assert.ok(sight.clear(inside, at(14, EYE, 0)));
  assert.ok(sight.clear(inside, at(1, 9.5, 1)));
  assert.ok(sight.clearShare(inside, at(0, EYE, 12)) * 12 <= hall.side + 0.2);
  assert.ok(sight.clear(at(30, EYE, 20), at(30, EYE, -20)));
});

test('the wind all but goes silent inside, and is whole on the plaza', () => {
  const opennessAt = (head: Vec3): number => {
    const walls = createWalls(sight);
    let felt = walls.step(head, [], 1 / 60);
    for (let tick = 0; tick < 900; tick++) felt = walls.step(head, [], 1 / 60);
    return felt.openness;
  };
  assert.ok(windThroughWalls(opennessAt(at(-3, EYE, 0))).level < 0.08);
  assert.equal(opennessAt(at(12, EYE, 0)), 1);
});

test('the share of being inside goes from none to whole across the doorway without a jump', () => {
  let before = 0;
  for (let front = 14; front > 0; front -= 0.05) {
    const share = shareInHall([shrine], at(front, EYE, 0));
    assert.ok(share >= before && share - before < 0.05);
    before = share;
  }
  assert.equal(before, 1);
  assert.equal(shareInHall([shrine], add(at(0, 0, 0), scale(up, -30))), 0);
});

test('every window lies within its wall, and no two of a wall touch', () => {
  const walls = { front: [hall.side, hall.tall], back: [hall.side, hall.tall], aside: [hall.front, hall.tall], well: [SHRINE.well.side, SHRINE.well.tall] } as const;
  for (const [name, [half, tall]] of Object.entries(walls)) {
    const panes = [...SHRINE_WINDOWS[name as keyof typeof walls]].sort((a, b) => a.along - b.along);
    for (const pane of panes) assert.ok(Math.abs(pane.along) + pane.half < half && pane.low + pane.tall < tall, `${name} ${pane.along}`);
    panes.slice(1).forEach((pane, index) => assert.ok(pane.along - pane.half > panes[index]!.along + panes[index]!.half));
  }
  assert.ok(door.side < 2);
});

test('hall and shell are sound: finite points, unit normals, known matters', () => {
  const work = hallWork();
  for (const chore of work.chores) chore();
  for (const data of [work.finished(), templeShell((front, height, side) => [front, height, side])]) {
    assert.equal(data.length % (3 * WORK_VERTEX_FLOATS), 0);
    for (let start = 0; start < data.length; start += WORK_VERTEX_FLOATS) {
      const vertex = data.subarray(start, start + WORK_VERTEX_FLOATS);
      assert.ok(vertex.every(Number.isFinite));
      const normal: Vec3 = [vertex[3]!, vertex[4]!, vertex[5]!];
      assert.ok(Math.abs(dot(normal, normal) - 1) < 0.01);
      assert.ok(vertex[9]! < WORK_MATTERS.length);
    }
  }
});
