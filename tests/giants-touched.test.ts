/** @central The giants of the jungle are touched where their bark is drawn and nowhere else: what is drawn is felt, what is felt is drawn, and whoever walks, climbs or rides among them meets the trunk that stands there and no post beside it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { type FeltGiant, feltGiant } from '../src/engine/mesh/roots/felt-giant.ts';
import { createGiantFlesh } from '../src/engine/mesh/roots/giant-flesh.ts';
import type { JungleRun } from '../src/engine/mesh/roots/jungle-sown.ts';
import { ballOf, createNearMesh, meshBody, woundAlong } from '../src/engine/mappings/collision/index.ts';
import { growJungleTree } from '../src/engine/mesh/roots/jungle-trees.ts';
import { JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody } from '../src/engine/mesh/roots/plant-body.ts';
import { createHighland, createSimulation, type Ground, NO_CLIMB_ASK, type Simulation, type WalkerIntent, withHighland } from '../src/engine/physics/index.ts';
import { HOVER, NO_RIDER_ASK, type RideLand, setOff, stepRide } from '../src/engine/physics/hover-ride.ts';
import { CALM_AIR, diceOf, type GiantKind, JUNGLE_TREES, NO_BRIDGES, planTree, PLANET, rootSpace, SALAR } from '../src/engine/world/index.ts';
import { joinedLays, laidOn, layRound } from '../src/engine/world/roots/ground-lay.ts';
import { trunkOf } from '../src/engine/mesh/roots/tree-trunk.ts';
import { NO_CAVES } from './caveless.ts';
import { throughItsEyes } from './support/through-its-eyes.ts';

const LEVEL = SALAR.level + 2;
const bankAt = (x: number, z: number): number => LEVEL + 0.8 * Math.sin(x / 9) * Math.cos(z / 11);
const KINDS = ['umbrella', 'spire', 'gnarled'] as const satisfies readonly GiantKind[];
const SIZE = 0.9;
const MOST_ASKED = 20_000;
const space = rootSpace({ foot: [0, PLANET.radius, 0], inward: [0.2, 0.1, 1] });

const bodyOf = (kind: GiantKind): { readonly body: PlantBody; readonly felt: FeltGiant } => {
  const body = growJungleTree(kind, 0, 'whole');
  return { body, felt: feltGiant(body) };
};

const standing = KINDS.map((kind, index) => {
  const [x, z] = [index * 160 - 160, 120];
  const foot: Vec3 = [x, bankAt(x, z), z];
  return { kind, foot, turn: 0.7 * index + 0.4, lay: layRound(foot, SIZE, (east, _, north) => bankAt(east, north)), ...bodyOf(kind) };
});
const rows = Float32Array.from(standing.flatMap(({ kind, foot, turn }, index) => [...foot, turn, SIZE, 0.3, 0.3, 700, 0, index, 2, JUNGLE_TREES[kind].tall * SIZE, 0]));
const runs = standing.map(({ kind, foot }, first): JungleRun => ({ kind, form: 0, centre: foot, first, count: 1 }));
const grown = new Map(standing.map(({ kind, body, felt }) => [kind, [{ bodies: { whole: body, spare: body, far: body, distant: body, speck: body }, ball: { height: 0, reach: 0 }, felt }]] as const));
const bare = feltGiant({ vertices: new ArrayBuffer(0), triangles: new Uint32Array(0) });
const flesh = createGiantFlesh(space, CALM_AIR);
flesh.take({ jungle: { rows, runs, lays: joinedLays(standing.map(({ lay }) => lay)) }, grown, lightTree: { felt: bare } });

const WAYS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).filter((way) => way.some(Boolean)).map(normalize);

function barkOf({ vertices, triangles }: PlantBody): { readonly count: number; readonly spotOn: (nth: number, roll: () => number) => Vec3 } {
  const [metres, small, bytes] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices)];
  const isStill = (corner: number): boolean => Math.floor(bytes[corner * JUNGLE_VERTEX_FLOATS * 4 + 28]! / MATTER_STEP) === JUNGLE_MATTER.bark && small[corner * JUNGLE_VERTEX_FLOATS * 4 + 27] === 0;
  const faces = Array.from({ length: triangles.length / 3 }, (_, face) => [...triangles.subarray(face * 3, face * 3 + 3)]).filter((corners) => corners.every(isStill));
  const placeOf = (corner: number): Vec3 => [...metres.subarray(corner * JUNGLE_VERTEX_FLOATS, corner * JUNGLE_VERTEX_FLOATS + 3)] as unknown as Vec3;
  return {
    count: faces.length,
    spotOn: (nth, roll) => {
      const [one, other] = [roll(), roll()].toSorted((a, b) => a - b) as [number, number];
      return faces[nth]!.map(placeOf).map((at, corner) => scale(at, [one, other - one, 1 - other][corner]!)).reduce(add);
    },
  };
}

const standsAt = ({ foot, turn, lay }: (typeof standing)[number], [x, y, z]: Vec3): Vec3 => {
  const [along, aside] = [Math.cos(turn), Math.sin(turn)];
  return space.worldOf(add(foot, scale(laidOn(lay, [x * along - z * aside, y, x * aside + z * along]), SIZE)));
};

test('the bark of a giant is felt where it is drawn, from its roots to its leader', () => {
  const roll = diceOf(5, 1);
  for (const tree of standing) {
    const { count, spotOn } = barkOf(tree.body);
    const open = Array.from({ length: 250 }, () => standsAt(tree, spotOn(Math.floor(roll() * count), roll))).filter((at) => !flesh.holds(at) && !WAYS.some((way) => flesh.holds(add(at, scale(way, 0.01)))));
    assert.ok(open.length <= 2, `${open.length} of 250 places on the ${tree.kind} are not felt`);
  }
});

test('the bark stood up round a person is the bark of the whole mesh, and its inside is inside from every side', () => {
  const roll = diceOf(7, 2);
  const same = (at: Vec3): Vec3 => at;
  const tally = { triangles: 0 };
  for (const { kind, felt: { still } } of standing) {
    const whole = meshBody(still);
    const near = createNearMesh(() => [{ felt: still, reaches: ballOf(still), shrinks: 1, back: same, forth: same }]);
    for (let place = 0; place < 1500; place++) {
      const [out, turn] = [6 * roll(), 2 * Math.PI * roll()];
      const at: Vec3 = [Math.cos(turn) * out, 4 * roll(), Math.sin(turn) * out];
      const isHeld = whole.outside(at, 0.2) < 0;
      assert.equal(near.outside(at, 0.2) < 0, isHeld, `the ${kind} is told two ways at ${at.map((metres) => metres.toFixed(2)).join(', ')}`);
      if (place < 200) WAYS.forEach((way) => assert.equal(woundAlong(still, { from: add(at, scale(way, 200)), to: at }, tally) > 0, isHeld, `the ${kind} has a hole`));
    }
  }
});

test('beside the foot of a leaning trunk the air is free, however thick the foot is', () => {
  for (const tree of standing) {
    const plan = planTree(tree.kind, 0);
    const { spineAt, girthAt } = trunkOf(plan);
    const { forks, girth } = plan.recipe;
    const [height] = Array.from({ length: 40 }, (_, step) => (forks * (step + 1)) / 40).filter((y) => Math.hypot(spineAt(y)[0], spineAt(y)[2]) > girthAt(y) * 2.2 && y < girth * 1.35 * 8);
    if (height === undefined) continue;
    assert.ok(!flesh.hides(standsAt(tree, [0, height, 0])), `a post stands beside the ${tree.kind} ${height.toFixed(0)} m up`);
  }
});

const ground: Ground = { under: () => ({ radius: PLANET.radius }) };
const highland = createHighland(space, undefined, NO_BRIDGES, undefined, [], undefined, flesh);
highland.open({ topUnder: (x, z) => bankAt(x, z), roofOver: () => Infinity, storeys: (x, z) => [{ bottom: -500, top: bankAt(x, z) }] });

const overhead = (position: Vec3, metres: number): Vec3 => scale(position, 1 + metres / Math.hypot(...position));
const nearestBark = (position: Vec3): number => Math.min(...[0.3, 0.7, 1.1, 1.5, 1.9].map((high) => flesh.freeAt(overhead(position, high), 5)));

function walksAt({ foot }: (typeof standing)[number], turn: number): Simulation {
  const spotAt = (away: number): Vec3 => {
    const [x, z] = [foot[0] + Math.cos(turn) * away, foot[2] + Math.sin(turn) * away];
    return space.worldOf([x, bankAt(x, z), z]);
  };
  const start = spotAt(16);
  return createSimulation(ground, start, normalize(tangentPart(sub(spotAt(0), start), normalize(start))), undefined, undefined, undefined, undefined, withHighland(NO_CAVES, highland));
}

const ahead = (simulation: Simulation, climbs: 0 | 1 = 0): WalkerIntent => ({ forward: climbs > 0 ? 0 : 1.25, turn: 0, jump: false, climber: { ...NO_CLIMB_ASK, ahead: climbs, view: simulation.walker().forward } });

test('whoever walks at a giant is stopped by its bark, and nobody is stopped in empty air', () => {
  for (const tree of standing) for (const turn of [0, 3]) {
    const simulation = walksAt(tree, turn);
    for (let step = 0, stoodFor = 0; step < 500 && stoodFor < 5; step++) {
      const before = simulation.walker().position;
      const asked = flesh.asked();
      simulation.step(ahead(simulation), 1 / 60);
      assert.ok(flesh.asked() - asked < MOST_ASKED, `one step beside the ${tree.kind} looks at ${flesh.asked() - asked} triangles`);
      const { position } = simulation.walker();
      stoodFor = step > 60 && distanceBetween(position, before) < 1e-3 ? stoodFor + 1 : 0;
      assert.ok(stoodFor === 0 || nearestBark(position) < 0.9, `somebody is stopped ${nearestBark(position).toFixed(1)} m before the ${tree.kind}`);
    }
    assert.ok(!flesh.hides(overhead(simulation.walker().position, 0.9)), `somebody stands within the ${tree.kind}`);
  }
});

test('whoever climbs a giant keeps to its bark', () => {
  const climbed = standing.flatMap((tree) => [1, 3].map((turn) => {
    const simulation = walksAt(tree, turn);
    let highest = 0;
    for (let step = 0; step < 700; step++) {
      const isJumping = step > 360 && step % 30 < 8 && !simulation.climbing.isClimbing();
      simulation.step(simulation.climbing.isClimbing() ? ahead(simulation, 1) : { ...ahead(simulation), jump: isJumping }, 1 / 60);
      if (!simulation.climbing.isClimbing()) continue;
      const { position } = simulation.walker();
      highest = Math.max(highest, space.localOf(position)[1] - tree.foot[1]);
      assert.ok(nearestBark(position) < 0.9, `somebody climbs ${nearestBark(position).toFixed(1)} m away from the ${tree.kind}`);
    }
    return highest;
  }));
  assert.ok(climbed.some((metres) => metres > 4), `nobody climbed a giant: ${climbed.map((metres) => metres.toFixed(1)).join(' ')}`);
});

test('whoever climbs a giant in first person never looks into its bark', () => {
  const climbs = standing.map((tree) => {
    const simulation = walksAt(tree, 1);
    const { look, seen } = throughItsEyes(simulation);
    for (let step = 0; step < 700; step++) {
      const isJumping = step > 360 && step % 30 < 8 && !simulation.climbing.isClimbing();
      simulation.step(simulation.climbing.isClimbing() ? ahead(simulation, 1) : { ...ahead(simulation), jump: isJumping }, 1 / 60);
      if (step > 300) look();
    }
    return { ...seen, kind: tree.kind };
  });
  assert.ok(climbs.some(({ wouldHaveBeenInside }) => wouldHaveBeenInside > 0), 'no climb would have shown the inside');
  for (const { kind, leapt } of climbs) assert.ok(leapt < 0.1, `the eye leapt ${(leapt * 100).toFixed(1)} cm on the ${kind}`);
});

const plateau: RideLand = {
  gravity: 9.8,
  heightAt: (direction) => {
    const [x, , z] = space.localOf(scale(direction, PLANET.radius));
    return Math.hypot(...space.worldOf([x, bankAt(x, z), z]));
  },
};

test('a hoverboard among the giants goes round their bark, and rides as on the open plateau where no bark is near', () => {
  for (const tree of standing) for (const aside of [0, 3, 9]) {
    const spotAt = (along: number): Vec3 => {
      const [x, z] = [tree.foot[0] + along, tree.foot[2] + aside];
      return space.worldOf([x, bankAt(x, z) + 0.5, z]);
    };
    const way = normalize(sub(spotAt(-29), spotAt(-30)));
    const wood: RideLand = { ...plateau, isTrunk: flesh.holds };
    let state = setOff(spotAt(-30), way, scale(way, 15));
    for (let step = 0; step < 240; step++) {
      const near = flesh.freeAt(overhead(state.at, HOVER.trunks.high), 30);
      const [met, free] = [wood, plateau].map((land) => stepRide(state, { ...NO_RIDER_ASK, throttle: 1 }, land, 1 / 60).state) as [typeof state, typeof state];
      assert.ok(!flesh.holds(overhead(met.at, HOVER.trunks.high)), `the rider is inside the ${tree.kind}`);
      assert.ok(near < 25 || distanceBetween(met.at, free.at) < 1e-6, `something unseen turns the board beside the ${tree.kind}`);
      state = met;
    }
  }
});
