import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { add, distanceBetween, dot, length, normalize, scale, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { skinRootsPatiently } from '../src/engine/mesh/roots/root-mesh.ts';
import { createHighland, createSimulation, type Ground, HIGHLAND, headingToward, type Caverns, PACES, withHighland } from '../src/engine/physics/index.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { CHORD } from '../src/engine/world/roots/chord.ts';
import { FAR_TEMPLE, templePosts } from '../src/engine/world/roots/far-temple.ts';
import { ROOT_STONE } from '../src/engine/world/roots/root-shape.ts';
import { layTrunks } from '../src/engine/world/roots/trunks.ts';
import { CAVE_SITE, greatFloor, layRootGround, passageAt, PLANET, RIFT, buildPlanet, isBehindLand, rootSpace, shapeRoots, solidAt, surfaceRadius, turnedToward, volunaAt, WORLD_SEED, WORMHOLE } from '../src/engine/world/index.ts';
import { snapBetween } from './falling-body.ts';

const shape = shapeRoots();
const ground = layRootGround(hurried(skinRootsPatiently(shape)));
const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
const highland = createHighland(space);
highland.open(ground);
highland.raise();
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const noCaves: Caverns = {
  open: () => undefined, isOpen: () => false, rests: () => [], attend: () => undefined, leave: () => undefined, holds: () => false, isBeneath: () => false, dripped: () => [], falling: () => undefined,
  withCaves: (bare) => bare, halls: { holds: () => false, under: () => ({ radius: 0 }), waterRadius: 0 }, sight: (open) => open, placeAt: () => undefined,
};
const TICK = 1 / 60;
const wayPoints = shape.plan.way.points.map(({ at }) => at);
const heading = (across: number, inward: number, at: Vec3): Vec3 => normalize(tangentPart(add(scale(space.across, across), scale(space.inward, inward)), normalize(at)));
const startingOn = (around: Ground, at: Vec3, toward: Vec3) => createSimulation(around, at, toward, undefined, undefined, undefined, undefined, withHighland(noCaves, highland));

type Place = (typeof wayPoints)[number];

function walkAlong(points: readonly Place[], level: number): void {
  const [startX, , startZ] = points[0]!;
  const start = space.worldOf([startX, ground.topUnder(startX, startZ, level, 0.6)!, startZ]);
  const simulation = starting(start, heading(points[1]![0] - startX, points[1]![2] - startZ, start));
  const mostSeconds = 900;
  let [next, airborne, reachedAt] = [1, 0, 0];
  for (let seconds = 0; seconds < mostSeconds; seconds += TICK) {
    const walker = simulation.walker();
    const [x, y, z] = space.localOf(walker.position);
    const where = `${[x, y, z].map((metres) => metres.toFixed(1)).join()} on the way to point ${next} of ${points.length}`;
    while (next < points.length && Math.hypot(points[next]![0] - x, points[next]![2] - z) < 3) {
      next += 1;
      reachedAt = seconds;
    }
    if (next === points.length) return;
    const wanted = heading(points[next]![0] - x, points[next]![2] - z, walker.position);
    simulation.step({ forward: PACES.jog, turn: Math.max(-1, Math.min(1, headingToward(walker, wanted) * 2)) }, TICK);
    airborne = simulation.walker().grounded ? 0 : airborne + TICK;
    assert.ok(airborne < 2.5, `falls for ${airborne.toFixed(1)} s near ${where}`);
    assert.ok(seconds - reachedAt < 20, `stands still at ${where}`);
  }
  assert.fail(`still walking after ${mostSeconds} s`);
}

const starting = (at: Vec3, toward: Vec3) => startingOn(land, at, toward);

test('the being walks the whole broad root from the rift down to the deep on the drawn stone', () => walkAlong([[0, RIFT.sunk, 2], ...wayPoints.filter(([, , z]) => z > 4)], RIFT.sunk + 0.4));

test('the being walks the great cave from the foot of the vine to the pass', () => {
  const [, , foot] = shape.plan.descent.points.at(-1)!.at;
  const [passX, , end] = shape.plan.pass;
  const stations = Array.from({ length: Math.floor((end - foot) / 6) }, (_, index) => foot + 4 + index * 6).filter((z) => z < end - 3);
  walkAlong([...stations.map((z) => [passageAt(z).x, 0, z] as const), [passX, 0, end]], greatFloor(passageAt(foot + 4).x, foot + 4) + 1);
});

test('where no stone is drawn, the floor of the rift holds whoever stands on it, and is no floor for the caves far below', () => {
  const bare = createHighland(space);
  bare.open({ topUnder: () => undefined, roofOver: () => Infinity, storeys: () => [] });
  const roots = bare.withRoots(land);
  const floorAt = (at: Place): number => {
    const standing = space.worldOf(at);
    bare.attend(standing);
    return space.localOf(scale(normalize(standing), roots.under(standing).radius))[1];
  };
  for (const above of [0, 1, 20]) assert.ok(Math.abs(floorAt([0, RIFT.sunk + above, 0]) - RIFT.sunk) < 0.01, `standing ${above} m above it`);
  assert.ok(floorAt([-212, FAR_TEMPLE.floor, -322]) <= FAR_TEMPLE.floor);
});

const furnished = createHighland(space);
furnished.open(ground, layTrunks(new Float32Array(templePosts().flat())));
const inFurnished = (at: Vec3, toward: Vec3) => createSimulation(land, at, toward, undefined, undefined, undefined, undefined, withHighland(noCaves, furnished));

test('wherever the being has room in the caves, on its feet or in a jump, the ground is under it and never over it', () => {
  const { min, max } = ROOT_STONE.bounds;
  const [apart, tall, trough] = [5, 1.8, 0.5];
  const roots = furnished.withRoots(land);
  const lifted: string[] = [];
  const isAir = (x: number, y: number, z: number): boolean => shape.stone(x, y, z) < 0;
  let asked = 0;
  for (let x = min[0] + 3; x < max[0]; x += apart) for (let z = min[2] + 3; z < max[2]; z += apart) for (const { top } of ground.storeys(x, z)) for (const jump of [0.05, 1]) {
    if (top > 50 || ground.roofOver(x, z, top) < top + jump + tall || !isAir(x, top + jump + tall, z)) continue;
    const at = space.worldOf([x, top + jump, z]);
    furnished.attend(at);
    const rise = roots.under(at).radius - length(at);
    if (rise > trough) lifted.push(`${rise.toFixed(0)} m at ${[x, top, z].map((metres) => metres.toFixed(0)).join()}`);
    asked += 1;
  }
  assert.ok(asked > 20_000, `only ${asked} places asked`);
  assert.deepEqual(lifted, []);
});

test('whoever walks up to the small temple in the far caves arrives on foot, from every side of the mountain', () => {
  const [middleX, middleZ] = FAR_TEMPLE.at;
  const [starts, sides, tooFar] = [22, 12, 1];
  for (let side = 0; side < sides; side++) {
    const [x, z] = [middleX + starts * Math.cos((side / sides) * 2 * Math.PI), middleZ + starts * Math.sin((side / sides) * 2 * Math.PI)];
    const start = space.worldOf([x, ground.topUnder(x, z, FAR_TEMPLE.floor, 0.6)!, z]);
    const simulation = inFurnished(start, heading(middleX - x, middleZ - z, start));
    for (let seconds = 0; seconds < 8; seconds += TICK) {
      const before = simulation.walker();
      const { position } = before;
      const [atX, , atZ] = space.localOf(position);
      const turn = Math.max(-1, Math.min(1, headingToward(simulation.walker(), heading(middleX - atX, middleZ - atZ, position)) * 2));
      simulation.step({ forward: PACES.jog, turn, jump: seconds % 2 < 0.1 }, TICK);
      const snap = snapBetween(before, simulation.walker());
      assert.ok(snap < tooFar, `from side ${side} he is snapped ${snap.toFixed(0)} m away at ${atX.toFixed(0)}, ${atZ.toFixed(0)}`);
    }
  }
});

test('a fall into the deep is borne by the mist and ends gently on its floor', () => {
  let place: readonly [number, number] | undefined;
  for (let x = -40; x <= 40 && !place; x += 2) for (let z = 40; z <= 200 && !place; z += 2) if ((ground.storeys(x, z)[0]?.top ?? 0) < -110) place = [x, z];
  assert.ok(place, 'somewhere the deep lies open to the sky of mist');
  const start = space.worldOf([place[0], 20, place[1]]);
  const simulation = starting(start, heading(0, 1, start));
  let [fastest, last, seconds] = [0, 0, 0];
  while (seconds < 60) {
    const before = length(simulation.walker().position);
    simulation.step({ forward: 0, turn: 0 }, TICK);
    const speed = (before - length(simulation.walker().position)) / TICK;
    if (simulation.walker().grounded && seconds > 1) break;
    fastest = Math.max(fastest, speed);
    last = speed;
    seconds += TICK;
  }
  assert.ok(seconds < 40, `lands after ${seconds.toFixed(1)} s`);
  assert.ok(fastest < HIGHLAND.falls.fastest + 0.5, `no faster than the mist allows, not ${fastest.toFixed(1)}`);
  assert.ok(last < 7, `touches down at ${last.toFixed(1)} m/s`);
});

test('a leap under low stone never lifts the head into it', () => {
  let tried = 0;
  for (let x = -60; x <= 60; x += 3) for (let z = 30; z <= 320; z += 3) for (const { top } of ground.storeys(x, z)) {
    const roof = ground.roofOver(x, z, top + 0.1);
    if (tried >= 12 || roof - top < 1.95 || roof - top > 2.5) continue;
    tried += 1;
    const start = space.worldOf([x, top, z]);
    const simulation = starting(start, heading(0, 1, start));
    for (let tick = 0; tick < 60; tick++) {
      simulation.step({ forward: 0, turn: 0, jump: tick > 5 }, TICK);
      const [, y] = space.localOf(simulation.walker().position);
      assert.ok(y < roof, `at ${x},${z} he passes through a roof ${(roof - top).toFixed(2)} m up`);
    }
  }
  assert.ok(tried > 3, `${tried} low places tried`);
});

test('the cleft lets the being walk from the land into the portal and its stone does not', () => {
  const { sill, before } = CAVE_SITE;
  const isInCliff = (direction: Vec3): boolean => space.riftLocalOf(scale(normalize(direction), PLANET.radius))[2] > before;
  const ways: readonly (readonly [number, boolean])[] = [[0, true], [RIFT.wide + 2.6, false], [-RIFT.wide - 2.6, false]];
  for (const [across, opens] of ways) {
    const start = add(space.riftFoot, add(scale(space.across, across), scale(space.inward, -9)));
    const simulation = startingOn({ under: (direction) => ({ radius: PLANET.radius - sill.above + (isInCliff(direction) ? 24 : 0) }), sea: 0 }, scale(normalize(start), PLANET.radius - sill.above), heading(0, 1, start));
    for (let tick = 0; tick < 60 * 9; tick++) simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
    const [, , z] = space.riftLocalOf(simulation.walker().position);
    const [, y] = space.riftLocalOf(simulation.walker().position);
    if (opens) assert.ok(Math.abs(y) < 0.12, `he stands ${y.toFixed(2)} m off the threshold`);
    assert.equal(z > RIFT.ball.onLand, opens, `starting ${across} m aside he reaches ${z.toFixed(1)}`);
  }
});

test('until the land beyond is laid the portal stands there, and the cleft holds the being before it', () => {
  const unlaid = createHighland(space);
  unlaid.raise();
  const start = add(space.riftFoot, scale(space.inward, -9));
  const level = PLANET.radius - CAVE_SITE.sill.above;
  const simulation = createSimulation({ under: () => ({ radius: level }), sea: 0 }, scale(normalize(start), level), heading(0, 1, start), undefined, undefined, undefined, undefined, withHighland(noCaves, unlaid));
  for (let tick = 0; tick < 60 * 9; tick++) simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
  const [, y, z] = space.riftLocalOf(simulation.walker().position);
  assert.ok(z < RIFT.ball.onLand - WORMHOLE.radius && z > RIFT.ball.onLand - RIFT.holdsBack - 1.5, `he stands at ${z.toFixed(1)}`);
  assert.ok(Math.abs(y) < 1.5, `he stands ${y.toFixed(1)} m above the threshold`);
});

test('the pass joins the end of the hall to the way into the caves', () => {
  const far = { origin: [0, 3201, 0] as Vec3, right: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, normal: [0, 0, 1] as Vec3, width: 4.3, height: 4.5, isPlain: true };
  const { near } = space.passInto(far, shape.plan.pass);
  assert.ok(distanceBetween(near.origin, space.worldOf(shape.plan.pass)) < 2);
  assert.ok(dot(near.normal, space.inward) < -0.99, 'it faces whoever comes down the hall');
});

test('the plain and the stone of Voluna hide the rift, and never while any of it shows', () => {
  const voluna = buildPlanet(WORLD_SEED, volunaAt(space));
  const isLand = highland.landWith((point) => solidAt(voluna, point));
  const { far } = space.pair;
  const eyes = Array.from({ length: 120 }, (_, index): Vec3 => {
    const [turn, away] = [index * 2.399963, 10 + ((index * 37) % 250)];
    const up = normalize(space.worldOf([Math.cos(turn) * away, 0, Math.sin(turn) * away]));
    return scale(up, surfaceRadius(voluna, up) + 2 + (index % 4) * 3);
  }).filter((eye) => !isLand(eye));
  const hidden = eyes.filter((eye) => isBehindLand(turnedToward(far, eye), eye, isLand));
  assert.ok(hidden.length > eyes.length * 0.3, `${hidden.length} of ${eyes.length} eyes`);
  hidden.forEach((eye) => {
    const ahead = normalize(add(far.origin, scale(eye, -1)));
    const aside = normalize(tangentPart([ahead[1], ahead[2], ahead[0]], ahead));
    const above = normalize(tangentPart(tangentPart([ahead[2], ahead[0], ahead[1]], ahead), aside));
    const isBlocked = (to: Vec3): boolean => {
      const steps = Math.floor((distanceBetween(eye, to) - far.mouth!) / 0.5);
      return Array.from({ length: steps }, (_, step) => (step + 1) / (steps + 1)).some((share) => isLand(add(scale(eye, 1 - share), scale(to, share))));
    };
    for (let ray = 0; ray < 40; ray++) {
      const [turn, out] = [ray * 2.399963, far.mouth! * Math.sqrt((ray + 0.5) / 40)];
      assert.ok(isBlocked(add(far.origin, add(scale(aside, out * Math.cos(turn)), scale(above, out * Math.sin(turn))))), `the rift shows from ${space.localOf(eye).map((metres) => metres.toFixed(0)).join()}`);
    }
  });
});

const { chord } = space;

test('the rock round the coloured tunnel is rock, far from every drawn skin, and the tunnel itself is free', () => {
  for (let along = 200; along < chord.metres - 200; along += 300) {
    const { isSolid } = highland.withRoots(land, () => chord.worldOf({ aside: 0, over: 0, along }), () => true);
    for (let turn = 0; turn < 8; turn++) {
      const beside = (metres: number): Vec3 => chord.worldOf({ aside: Math.sin((turn * Math.PI) / 4) * metres, over: Math.cos((turn * Math.PI) / 4) * metres, along });
      assert.ok(isSolid!(beside(11)), `a hole ${along} m along`);
      assert.ok(!isSolid!(beside(3)), `a stone ${along} m along`);
    }
  }
});

test('a hoverboard at full speed keeps to the coloured tunnel, steering or not, and nothing throws it', () => {
  for (const [along, way] of [[60, 1], [chord.metres / 2, 1], [chord.metres - 60, -1]] as const) for (const steer of [0, 0.25]) {
    const at = chord.worldOf({ aside: 0, over: -5.4, along });
    const simulation = startingOn(land, at, normalize(tangentPart(scale(chord.way, way), normalize(at))));
    const ride = (second: number, throttle: number): void => simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle, surges: throttle > 0, steer: second % 4 < 1 ? steer : second % 4 > 3 ? -steer : 0 } }, TICK);
    for (let second = 0; second < 0.5; second += TICK) simulation.step({ forward: 0, turn: 0 }, TICK);
    simulation.boarding.give();
    simulation.turnRide();
    let velocity: Vec3 | null = null;
    for (let second = 0; second < 9; second += TICK) {
      ride(second, 1);
      const now = simulation.boarding.now();
      const { aside, over } = chord.spotOf(simulation.boarding.placed().at);
      assert.ok(now && Math.hypot(aside, over) < CHORD.radius, `out of the tunnel after ${second.toFixed(1)} s`);
      const thrown: number = velocity && second > 2 ? Math.abs(dot(add(now.velocity, scale(velocity, -1)), normalize(simulation.walker().position))) / TICK : 0;
      assert.ok(thrown < 300, `thrown with ${thrown.toFixed(0)} m/s2 after ${second.toFixed(1)} s from ${along.toFixed(0)}`);
      velocity = now.velocity;
    }
  }
});
