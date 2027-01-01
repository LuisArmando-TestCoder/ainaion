/** @central What stands beyond an open portal is drawn as near as it looks through the door: the little giant, the great ones with their shadows and prints, and the night butterflies on both sides, wherever the camera has been left behind. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createShownGiants } from '../src/app/giants-shown.ts';
import { createShownLittleGiant, LITTLE_SHOWN } from '../src/app/little-giant-shown.ts';
import { createNightwings, NIGHTWING_NIGHTS } from '../src/app/nightwings.ts';
import { GIANT, LITTLE_GIANT, parseGiant } from '../src/engine/life/index.ts';
import { add, distanceBetween, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createLittleGiant, createTrodden, type Giants } from '../src/engine/physics/index.ts';
import { buildPlanet, type CaveView, eyesThrough, GIANT_PRINT, giantPrintsHere, giantPrintsIn, printBounds, widestPrints, metresFromNearest, PLANET, PORTAL, type Portal, type PortalPair, portalOn, WORLD_SEED } from '../src/engine/world/index.ts';

const asset = parseGiant(readFileSync('assets/giant.bin'));
const planet = buildPlanet(WORLD_SEED);
const FIELD_OF_VIEW = 1;
const SECOND = 1;
const ground = { under: () => ({ radius: PLANET.radius }) };
const noCaves = { seenFrom: () => undefined } as unknown as CaveView;
const on = (metres: number, aside = 0): Vec3 => scale(rotateAround(rotateAround([0, 1, 0], [0, 0, 1], -metres / PLANET.radius), [1, 0, 0], aside / PLANET.radius), PLANET.radius);
const above = (at: Vec3, metres: number): Vec3 => add(at, scale(normalize(at), metres));

const FAR_AWAY = 600;
const near = portalOn(on(0), on(-10));
const far = portalOn(on(FAR_AWAY), on(FAR_AWAY + 10));
const pair: PortalPair = { near, far };
const inFront = (door: Portal, metres: number): Vec3 => add(door.origin, scale(door.normal, metres));
const eye = inFront(near, 5);
const beyond = above(scale(normalize(inFront(far, 3)), PLANET.radius), 0);

test('through an open door the way is as long as it looks, from either side, and a shut or absent door changes nothing', () => {
  assert.ok(distanceBetween(eye, inFront(far, 3)) > LITTLE_SHOWN.farthest);
  assert.ok(Math.abs(metresFromNearest(eyesThrough(eye, pair), inFront(far, 3)) - 8) < 1e-6);
  assert.ok(Math.abs(metresFromNearest(eyesThrough(inFront(far, 5), pair), inFront(near, 3)) - 8) < 1e-6);
  assert.deepEqual(eyesThrough(eye, null), [eye]);
  assert.deepEqual(eyesThrough(eye, { near: { ...near, openness: 0 }, far: { ...far, openness: 0 } }), [eye]);
});

test('a door too far away to be seen brings nothing beyond it nearer', () => {
  const justSeen = inFront(near, PORTAL.farthestSeen - 1);
  const outOfSight = inFront(near, PORTAL.farthestSeen + 1);
  assert.equal(eyesThrough(justSeen, pair).length, 2);
  assert.deepEqual(eyesThrough(outOfSight, pair), [outOfSight]);
});

const littleOneBeyond = (doors: PortalPair | null): ReturnType<typeof createShownLittleGiant> => {
  const little = createLittleGiant(asset, () => ground, beyond);
  little.waitAt(beyond, far.normal);
  const shown = createShownLittleGiant(little, asset, noCaves);
  shown.look(eyesThrough(eye, doors), FIELD_OF_VIEW, SECOND);
  return shown;
};

test('the little giant that went through after him is seen while the camera still looks through the door', () => {
  const shown = littleOneBeyond(pair);
  assert.equal(shown.shown(pair, 0, 1).length, 1);
  assert.equal(shown.shown(pair, 0, 1)[0]!.height, LITTLE_GIANT.height);
  assert.equal(shown.casting().length, 1);
  assert.equal(littleOneBeyond(null).shown(null, 0, 1).length, 0);
});

test('a great giant beyond the door is as fine as from before it, and casts its shadow', () => {
  const middle = above(beyond, GIANT.height / 2);
  const giant = { isAwake: () => true, middle: () => middle, bonesInto: (out: Float32Array) => out, capsules: () => [] };
  const seenBy = (eyes: readonly Vec3[]) => {
    const shown = createShownGiants({ each: [giant] } as unknown as Giants, asset, planet);
    shown.look(eyes, FIELD_OF_VIEW, SECOND);
    return { level: shown.shown(0, 1)[0]!.levels[0]!.level, shadows: shown.casting(eyes).length };
  };
  const through = seenBy(eyesThrough(eye, pair));
  assert.deepEqual(through, seenBy([inFront(far, 1)]));
  assert.notDeepEqual(through, seenBy([eye]));
  assert.equal(through.shadows, 1);
});

test('the prints of a great giant are drawn beyond the door too', () => {
  const trodden = createTrodden();
  const footfall = { at: beyond, forward: far.right, print: { depth: 0.7, rim: 1 }, pressed: 1, liftedFor: 0 };
  trodden.step([{ lastStep: () => 0, footfall: () => footfall } as unknown as Giants['each'][number]], beyond);
  assert.equal(giantPrintsIn(trodden.shown([eye])), 0);
  assert.ok(giantPrintsIn(trodden.shown(eyesThrough(eye, pair))) > 0);
});

test('prints around the eye and prints beyond a door are bounded apart, so the ground between asks about neither', () => {
  const trodden = createTrodden();
  const unpressed = { depth: 0, rim: 1 };
  const walkers = [eye, beyond].map((at) => ({ lastStep: () => 0, footfall: (_: unknown, step: number) => ({ at, forward: far.right, print: step === 0 ? { depth: 0.7, rim: 1 } : unpressed, pressed: 1, liftedFor: 0 }) }));
  trodden.step(walkers as unknown as Giants['each'], eye);
  const packed = trodden.shown(eyesThrough(eye, pair));
  const [here, there] = [printBounds(packed, 0), printBounds(packed, 1)];
  const between = distanceBetween(eye, beyond);
  assert.ok(giantPrintsHere(packed) > 0 && giantPrintsHere(packed) < giantPrintsIn(packed));
  assert.ok(distanceBetween([here[0]!, here[1]!, here[2]!], eye) < 1 && distanceBetween([there[0]!, there[1]!, there[2]!], beyond) < 1);
  assert.ok(here[3]! + there[3]! < between);
  assert.equal(widestPrints(packed), Math.max(here[3]!, there[3]!));
});

test('prints seen through two doors are bounded apart too, however far the doors stand from each other', () => {
  const trodden = createTrodden();
  const eyes: readonly Vec3[] = [on(0), on(900), on(1800)];
  const unpressed = { depth: 0, rim: 1 };
  const walkers = eyes.map((at) => ({ lastStep: () => 0, footfall: (_: unknown, step: number) => ({ at, forward: far.right, print: step === 0 ? { depth: 0.7, rim: 1 } : unpressed, pressed: 1, liftedFor: 0 }) }));
  trodden.step(walkers as unknown as Giants['each'], eyes[0]!);
  const packed = trodden.shown(eyes);
  eyes.forEach((eye, group) => {
    const [x, y, z] = printBounds(packed, group);
    assert.ok(distanceBetween([x, y, z], eye) < 1);
  });
  assert.ok(widestPrints(packed) < 20);
});

test('many prints on one side of the eye do not pull the bound away from a lone print on the other', () => {
  const trodden = createTrodden();
  const unpressed = { depth: 0, rim: 1 };
  const spots: readonly Vec3[] = [on(-200), ...Array.from({ length: 6 }, (_, index) => on(190 + index * 2))];
  const walkers = spots.map((at) => ({ lastStep: () => 0, footfall: (_: unknown, step: number) => ({ at, forward: far.right, print: step === 0 ? { depth: 0.7, rim: 1 } : unpressed, pressed: 1, liftedFor: 0 }) }));
  trodden.step(walkers as unknown as Giants['each'], on(0));
  const reach = 2 * GIANT_PRINT.reach * GIANT.height;
  assert.ok(widestPrints(trodden.shown([on(0)])) < 200 + reach + 5);
});

test('a flock of night butterflies stays awake on the side the being has left', () => {
  const create = () => createNightwings({ seed: WORLD_SEED, groundRadius: () => PLANET.radius, holds: () => false, trees: () => [] });
  const flocks = create();
  const [flock] = flocks.nearestAt(on(0), () => 0);
  const away = scale(flock!, -1);
  const awakeAt = (walker: Vec3, doors: readonly Vec3[]): boolean => {
    const night = create();
    night.step({ walker, doors, sun: scale(normalize(flock!), -1), now: 0, scares: [], obstacles: () => [] }, 1 / 60);
    return night.shown(1).length > 0;
  };
  assert.ok(distanceBetween(flock!, away) > NIGHTWING_NIGHTS.keptWithin);
  assert.ok(awakeAt(away, [flock!, away]));
  assert.ok(!awakeAt(away, [away]));
});
