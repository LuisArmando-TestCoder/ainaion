import assert from 'node:assert/strict';
import { test } from 'node:test';
import { length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { CHORD_SEEN, ringsFrom, spansSeen } from '../src/engine/gpu/chord-drawer.ts';
import { weightAt } from '../src/engine/gravity/pull.ts';
import { createHighland } from '../src/engine/physics/highland.ts';
import { createWalker, stepWalker, type Ground, type WalkerState } from '../src/engine/physics/walker.ts';
import { buildPlanet } from '../src/engine/world/index.ts';
import { isStillOpenWgsl } from '../src/engine/world/planet-recipe.ts';
import { VOLUNA_MASS, volunaAt } from '../src/engine/world/planets/voluna.ts';
import { chordAir, chordCarver, chordLandIn, CHORD_MOUTH } from '../src/engine/world/roots/chord-mouth.ts';
import { CHORD, chordIn } from '../src/engine/world/roots/chord.ts';
import { riftAdditions } from '../src/engine/world/roots/rift-additions.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { roomHolding } from '../src/engine/world/roots/rooms.ts';
import { PLATEAU_BALL, RIFT_FRAME, SALAR } from '../src/engine/world/roots/salar.ts';
import { snapBetween } from './falling-body.ts';

const chord = chordIn(RIFT_FRAME);
const OLD_CAVES_REACH = 3200;
const NO_TRAIL = -1;
const VOLUNA_SKIRT = 2;
const localOf = (world: Vec3): Vec3 => [(world[0] / world[1]) * PLATEAU_BALL, length(world) - PLATEAU_BALL, (world[2] / world[1]) * PLATEAU_BALL];
const WOOD = PLATEAU_BALL + CHORD.exit.level;

test('the tunnel runs straight through the planetoid and beside its middle, clear of the old caves', () => {
  const depths = Array.from({ length: 400 }, (_, step) => length(chord.worldOf({ aside: 0, over: 0, along: (step / 399) * chord.metres })));
  const deepest = Math.min(...depths);
  assert.ok(deepest > OLD_CAVES_REACH + 200, `its deepest spot is ${deepest.toFixed(0)} m from the middle`);
  assert.ok(deepest < PLATEAU_BALL - 500, 'it goes deep below the land');
  assert.ok(Math.abs(length(chord.end) - WOOD) < 8, 'its far end is level with the wood');
});

test('the floor of the tunnel holds every step of the way without a break', () => {
  const floors = Array.from({ length: 5000 }, (_, step) => {
    const at = chord.worldOf({ aside: 1, over: -4, along: CHORD.begins + 1 + step });
    return chord.floorUnder(normalize(at), length(at));
  }).filter((_, step) => CHORD.begins + 1 + step < chord.metres);
  assert.ok(floors.every((way) => way !== undefined && way.roof - way.floor > 10));
  const rises = floors.slice(1).map((way, index) => Math.abs(way!.floor - floors[index]!.floor));
  assert.ok(Math.max(...rises) < 0.9, `one metre on, the floor is ${Math.max(...rises).toFixed(2)} m higher`);
});

test('the hall opens onto the tunnel along its whole beginning', () => {
  const spots = [0, 14, 30, 60].flatMap((along) => [[0, 0], [5, 0], [-5, 0], [0, 6], [0, -4.8]].map(([aside, over]) => chordAir(...localOf(chord.worldOf({ aside: aside!, over: over!, along })))));
  assert.ok(Math.min(...spots) > 0, `the narrowest is ${Math.min(...spots).toFixed(2)}`);
});

test('the hole at the far mouth stays open whatever closes the rift', () => {
  const written = isStillOpenWgsl({ recipe: volunaAt(RIFT_FRAME), seed: 0 }, 'world', 'eye');
  assert.match(written, /landClosesOver\(normalize\(world\), eye\)\) \|\| insideTheChord\(world\)/);
});

test('the wood lies level and open round the far mouth, and the land has a hole just there', () => {
  const { level, shaft: { mouth: opening }, offMouth } = chordLandIn(RIFT_FRAME);
  const at = (aside: number, along: number): Vec3 => normalize(chord.worldOf({ aside, over: 0, along: chord.metres + along }));
  assert.equal(opening.measure(at(0, 0), 0), 1);
  assert.equal(opening.measure(at(CHORD.radius + 1, 0), 0), 0);
  assert.equal(offMouth.measure(at(0, 0), 0), 0);
  assert.equal(offMouth.measure(at(CHORD_MOUTH.wood.clear[1] + 5, 0), 0), 1);
  assert.ok(Math.abs(level.measure(400, at(0, 0), 0) - (CHORD.exit.level - SALAR.level)) < 1e-6);
  assert.equal(level.measure(400, at(CHORD_MOUTH.wood.level[1] + 5, 0), 0), 400);
});

test('the tunnel ends at its two mouths: the line it follows is no tunnel in the hall before it or in the sky behind it', () => {
  const middle = { aside: 0, over: 0 };
  for (const along of [CHORD.begins + 1, chord.metres / 2, chord.metres + CHORD.opensOver - 1]) assert.ok(chord.isAir(chord.worldOf({ ...middle, along })), `${along} m along`);
  for (const along of [-120, -68, CHORD.begins - 1, chord.metres + CHORD.opensOver + 1, chord.metres + 200]) assert.ok(!chord.isAir(chord.worldOf({ ...middle, along })), `${along} m along`);
});

interface Ride {
  readonly seconds: number;
  readonly swiftest: number;
  readonly arrives: WalkerState;
  readonly strays: number;
  readonly snaps: number;
  readonly isGrounded: boolean;
}

function ride(isBack: boolean): Ride {
  const space = rootSpace({ foot: [0, 400, 0], inward: [0, 0, 1] });
  const highland = createHighland(space, () => WOOD);
  highland.open({ topUnder: () => undefined, roofOver: () => Infinity, storeys: () => [] });
  const base: Ground = { under: () => ({ radius: 0 }), pullAt: (position) => weightAt(VOLUNA_MASS, length(position)) };
  const ground = highland.withRoots(base);
  const { worldOf, spotOf, metres, way } = space.chord;
  const from = worldOf({ aside: 1, over: -5, along: isBack ? metres - 14 : 34 });
  highland.arrive(from);
  const standing = scale(normalize(from), ground.under(from).radius);
  let ridden: Ride = { seconds: 0, swiftest: 0, arrives: { ...createWalker(from, isBack ? scale(way, -1) : way, base), position: standing }, strays: 0, snaps: 0, isGrounded: true };
  const isThere = (along: number): boolean => (isBack ? along < 22 : along > metres + 4);
  while (!isThere(spotOf(ridden.arrives.position).along) && ridden.seconds < 150) {
    highland.attend(ridden.arrives.position);
    const next = highland.kept(stepWalker(ridden.arrives, { forward: 3.3, turn: 0 }, 1 / 60, ground).state);
    ridden = {
      seconds: ridden.seconds + 1 / 60,
      swiftest: Math.max(ridden.swiftest, next.speed),
      arrives: next,
      strays: Math.max(ridden.strays, Math.abs(spotOf(next.position).aside)),
      snaps: Math.max(ridden.snaps, snapBetween(ridden.arrives, next)),
      isGrounded: ridden.isGrounded && next.grounded,
    };
  }
  return ridden;
}

for (const isBack of [false, true]) {
  test(`whoever walks in slides through ${isBack ? 'back to the hall' : 'to the far wood'} and walks out`, () => {
    const { seconds, swiftest, arrives, strays, snaps, isGrounded } = ride(isBack);
    assert.ok(seconds < 120, `after ${seconds.toFixed(0)} s it is not through`);
    assert.ok(swiftest > 60 && swiftest < 200, `it went ${swiftest.toFixed(0)} m/s`);
    assert.ok(arrives.speed < 9 && isGrounded, 'it arrives on its feet at a walk');
    assert.ok(snaps < 0.6, `one step carries it ${snaps.toFixed(1)} m farther than its speed`);
    assert.ok(strays < 6, `it strayed ${strays.toFixed(1)} m from the middle`);
  });
}

test('the drawn rings follow one another without a gap and stay few', () => {
  for (const eye of [-100, 30, 2500, 5000, chord.metres]) {
    const rings = ringsFrom(eye, chord.metres);
    assert.ok(rings.length < CHORD_SEEN.most, `${rings.length} rings`);
    assert.equal(rings.at(-1), chord.metres + CHORD.opensOver);
    assert.ok(rings.slice(1).every((ring, index) => ring > rings[index]!));
    const near = rings.slice(1).filter((ring) => Math.abs(ring - eye) < 20).every((ring, index, all) => index === 0 || ring - all[index - 1]! <= CHORD_SEEN.finest + 1e-6);
    assert.ok(near, `the wall by the eye at ${eye} m is drawn finely`);
  }
});

test('behind its hall the tunnel breaks into no cave, no hotel and no other room', () => {
  const [, hallEnds] = CHORD_MOUTH.hall.reaches;
  const { rooms } = planRoots();
  const { carvers = [] } = riftAdditions();
  const others = carvers.filter((carver) => carver !== chordCarver);
  assert.ok(others.length > 3);
  const steps = Math.floor((chord.metres - hallEnds) / 4);
  for (let step = 0; step < steps; step++) {
    for (let turn = 0; turn < 12; turn++) {
      const [aside, over] = [Math.cos(turn), Math.sin(turn)].map((share) => share * (CHORD.radius + 2)) as [number, number];
      const world = chord.worldOf({ aside, over, along: hallEnds + step * 4 });
      if (world[1] <= 0) continue;
      const spot = localOf(world);
      const met = others.find(({ box, air }) => spot.every((metres, axis) => metres > box.min[axis]! && metres < box.max[axis]!) && air(...spot) > 0);
      assert.equal(met?.name, undefined, `${hallEnds + step * 4} m along`);
      assert.equal(roomHolding(rooms, spot, 2), undefined);
    }
  }
});

test('the far mouth stands clear of every river, trail and place of the land', () => {
  const plan = volunaAt(RIFT_FRAME);
  const seed = 7;
  const planet = buildPlanet(seed, plan);
  const { clear } = CHORD_MOUTH.wood;
  const mouth = normalize(chord.end);
  const round = Array.from({ length: 24 }, (_, step) => (step / 24) * 2 * Math.PI).map((turn) => normalize(chord.worldOf({ aside: Math.cos(turn) * clear[1], over: Math.sin(turn) * clear[1], along: chord.metres })));
  for (const up of [mouth, ...round]) {
    const water = planet.recipe.rivers?.riverAt(up, seed);
    assert.ok(!water || water.toBank > 0, 'no river runs over it');
    const walked = planet.recipe.trails?.metres.measure(up, seed) ?? NO_TRAIL;
    assert.ok(walked === NO_TRAIL || walked > 3, 'no trail leads into it');
  }
  for (const [name, { up }] of Object.entries(planet.recipe.places(seed))) assert.ok(WOOD * length(sub(up, mouth)) > 150, `${name} is at its rim`);
});

test('no ring is drawn that lies outside the picture, and no visible one is left out', () => {
  const rings = ringsFrom(2000, chord.metres);
  const ahead = (middle: Vec3, reach: number): boolean => chord.spotOf(middle).along + reach > 2000;
  const seen = spansSeen(rings, chord, ahead);
  assert.ok(seen.length < rings.length * 1.5, 'the rings behind the eye are left out');
  assert.equal(seen.at(-1), rings.at(-1));
  assert.ok(seen[0]! <= 2000);
  for (let index = 2; index < seen.length; index += 2) assert.equal(seen[index], seen[index - 1], 'no gap in the wall');
  assert.deepEqual(spansSeen(rings, chord, () => false), []);
});

test('what hangs from a tile of the ground is cut away inside the tunnel, though the ground above it stands', () => {
  const { shaft: { mouth, hollow } } = chordLandIn(RIFT_FRAME);
  const overhang = Array.from({ length: 60 }, (_, step) => normalize(chord.worldOf({ aside: 0, over: 0, along: chord.metres - 40 + step }))).filter((up) => mouth.measure(up, 0) === 0);
  const hangsInto = overhang.filter((up) => hollow.measure(scale(up, WOOD - VOLUNA_SKIRT)) > 0);
  assert.ok(hangsInto.length > 0, 'the roof of the tunnel is thinner than a skirt is long');
  assert.ok(hangsInto.every((up) => hollow.measure(scale(up, WOOD)) === 0), 'the ground over the roof stays');
});
