import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot } from '../src/engine/math/vec3.ts';
import { AWAKENING, embersOf, goneOf, isMature, opennessOf, type Ruins, ruinsAsleep, stepRuins } from '../src/engine/physics/awakening.ts';
import { TOP_SPEED } from '../src/engine/physics/walker.ts';
import { gardenDoors } from '../src/engine/world/garden-portals.ts';
import { SANCTUARY_VERTEX, sanctuaryModel, stuffIn } from '../src/engine/mesh/sanctuary/model.ts';
import { farthestRuins, RUIN_PORTAL, ruinPortal } from '../src/engine/world/ruin-portals.ts';
import { SANCTUARY } from '../src/engine/world/sanctuary-plan.ts';
import { sanctuariesOf } from '../src/engine/world/sanctuary-site.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { growthAt, TREE_GROWTH } from '../src/engine/world/tree-growth.ts';

const STEP = 1 / 60;
const FARTHEST = [1, 2, 1];
const FAR = 900;
const OUTERMOST = 60;

interface Told {
  readonly at?: number;
  readonly watches?: boolean;
  readonly hasCrossed?: boolean;
  readonly mayShut?: boolean;
}

function lived(ruins: Ruins, seconds: number, metresOf: (time: number) => number, told: Told = {}): Ruins {
  const { at = 0, watches = false, hasCrossed = false, mayShut = true } = told;
  let now = ruins;
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    const metres = FARTHEST.map((_, index) => (index === at ? metresOf(step * STEP) : FAR));
    now = stepRuins(now, FARTHEST, { metres, edges: metres.map((away) => away - OUTERMOST), watches: () => watches, hasCrossed: hasCrossed && step === 0, mayShut }, STEP);
  }
  return now;
}

const NEAR = OUTERMOST + 25;
const TOUCHING = AWAKENING.opensWithin - 0.2;
const opened = (): Ruins => lived(lived(ruinsAsleep(3), 20, () => NEAR), 10, () => TOUCHING);
const shutAfterCrossing = (): Ruins => lived(lived(opened(), 1, () => 1, { at: 1, hasCrossed: true }), 4, () => 12, { at: 1 });

test('a passage joins a ruin to the ruin farthest from it, and no garden portal stands in a ruin', () => {
  const ruins = sanctuariesOf(WORLD_SEED);
  farthestRuins(ruins).forEach((partner, index) => {
    assert.notEqual(partner, index);
    ruins.forEach((other) => assert.ok(dot(ruins[partner]!.up, ruins[index]!.up) <= dot(other.up, ruins[index]!.up)));
  });
  const gardens = new Set(gardenDoors(WORLD_SEED).map(({ site }) => site.id));
  ruins.forEach(({ site }) => assert.ok(!gardens.has(site.id)));
});

test('a ruin portal is the size of the tree it replaces', () => {
  const portal = ruinPortal(sanctuariesOf(WORLD_SEED)[0]!);
  assert.equal(portal.height, RUIN_PORTAL.height);
  assert.ok(portal.height > 11 && portal.width / 2 < SANCTUARY.plazaRadius, 'it is tall as the crown and fits the open floor around the tree');
});

test('however fast the being comes, the ruin has risen before it is reached', () => {
  for (const speed of [1.2, 4, 7, TOP_SPEED]) {
    let ruins = ruinsAsleep(3);
    for (let metres = OUTERMOST + AWAKENING.stirsWithin + 20; metres > OUTERMOST; metres -= speed * STEP) ruins = lived(ruins, STEP, () => metres);
    assert.equal(ruins.wakings[0]!.risen, 1, `at ${speed.toFixed(1)} m/s`);
  }
});

test('only touching the tree opens the passage, and the paint flies before the portal stands open', () => {
  const beside = lived(lived(ruinsAsleep(3), 20, () => NEAR), 20, () => AWAKENING.opensWithin + 0.5);
  assert.equal(beside.joined, null, 'standing near is not touching');
  const touched = lived(beside, AWAKENING.opensAfterSeconds, () => TOUCHING);
  assert.ok(goneOf(touched.joined) > 0.5 && opennessOf(touched.joined) === 0, 'most of the paint has left while nothing is open');
  assert.equal(opennessOf(lived(touched, AWAKENING.opensSeconds + STEP * 2, () => TOUCHING).joined), 1);
});

test('embers gather as the paint leaves, stay over the floor, and go home as the tree matures', () => {
  assert.equal(embersOf(0, TREE_GROWTH.matureAge), 0);
  assert.equal(embersOf(1, TREE_GROWTH.matureAge), 1);
  assert.equal(embersOf(0, 0), 1);
  const ages = Array.from({ length: 200 }, (_, index) => embersOf(0, (index / 200) * TREE_GROWTH.matureAge));
  ages.slice(1).forEach((share, index) => assert.ok(share <= ages[index]! && ages[index]! - share < 0.1));
});

test('both ends open together, and stay while the being is within the circle of no return', () => {
  const ruins = opened();
  assert.deepEqual([ruins.joined!.from, ruins.joined!.to], [0, 1]);
  assert.ok(ruins.wakings[1]!.risen === 1 && ruins.wakings[2]!.risen === 0, 'the far end stands too, and only that one');
  const crossed = lived(ruins, 30, () => AWAKENING.noReturnMetres - 0.5, { at: 1, hasCrossed: true });
  assert.equal(opennessOf(crossed.joined), 1);
});

test('one crossing uses the passage up: past the circle it shuts and leaves a sprout at both ends', () => {
  const ruins = shutAfterCrossing();
  assert.equal(ruins.joined, null);
  assert.ok(!isMature(ruins.wakings[0]!) && !isMature(ruins.wakings[1]!) && isMature(ruins.wakings[2]!));
});

test('the passage waits for a camera that has not come through yet', () => {
  assert.ok(lived(opened(), 9, () => 12, { at: 1, hasCrossed: true, mayShut: false }).joined);
});

test('a plant ages only while it is watched, and no portal opens before it is mature', () => {
  const sprout = lived(shutAfterCrossing(), 3, () => 12, { at: 1 });
  const unwatched = lived(sprout, 200, () => 12, { at: 1 });
  assert.equal(growthAt(unwatched.wakings[1]!.age), growthAt(sprout.wakings[1]!.age), 'nobody looked');
  assert.ok(growthAt(unwatched.wakings[1]!.age) > 0, 'but the sprout is there');
  const halfway = lived(unwatched, TREE_GROWTH.matureAge / 2, () => 12, { at: 1, watches: true });
  assert.ok(growthAt(halfway.wakings[1]!.age) > 0.3 && growthAt(halfway.wakings[1]!.age) < 0.8);
  assert.equal(lived(lived(halfway, 5, () => 50, { at: 1 }), 5, () => TOUCHING, { at: 1 }).joined, null);
});

test('a tree that matures beside the being waits for it to walk up again before it opens', () => {
  const grown = lived(shutAfterCrossing(), 100, () => 12, { at: 1, watches: true });
  assert.ok(isMature(grown.wakings[1]!) && !grown.joined);
  const returned = lived(lived(grown, 20, () => 40, { at: 1 }), 5, () => TOUCHING, { at: 1 });
  assert.deepEqual([returned.joined?.from, returned.joined?.to], [1, 2], 'it opens to its own farthest ruin');
});

test('however the watching is broken up, the mature tree is the first tree, every stroke of it', () => {
  const sprout = shutAfterCrossing();
  const broken = Array.from({ length: 60 }, (_, visit) => visit).reduce((ruins, visit) => lived(lived(ruins, 1 + (visit % 4), () => 30, { at: 1, watches: true }), 1 + (visit % 3), () => 30, { at: 1 }), sprout);
  assert.equal(growthAt(broken.wakings[1]!.age), 1);
  assert.equal(growthAt(ruinsAsleep(1).wakings[0]!.age), 1);
  const [sanctuary] = sanctuariesOf(WORLD_SEED);
  const [first, again] = [sanctuaryModel(sanctuary!).mesh, sanctuaryModel(sanctuary!).mesh];
  assert.deepEqual(new Uint8Array(first.vertices), new Uint8Array(again.vertices), 'one seed, one tree');
  const bytes = new Uint8Array(first.vertices);
  const latest = Math.max(...Array.from({ length: bytes.length / SANCTUARY_VERTEX.bytes }, (_, vertex) => {
    const at = vertex * SANCTUARY_VERTEX.bytes + SANCTUARY_VERTEX.stroke;
    return ['bark', 'canopy'].includes(stuffIn(bytes[at + 2]!)) ? bytes[at + 3]! / 255 : 0;
  }).reduce<number[]>((most, born) => [Math.max(most[0]!, born)], [0]));
  assert.ok(latest + TREE_GROWTH.partGrowsOver <= 1, 'every part is full grown at maturity');
});

test('growth never goes back, and rests between its stages', () => {
  const growths = Array.from({ length: 860 }, (_, tick) => growthAt(tick / 10));
  growths.slice(1).forEach((growth, index) => assert.ok(growth >= growths[index]!));
  const resting = growths.slice(17).filter((growth, index) => growth === growths[index + 16]).length;
  assert.ok(resting > 150, `${resting} tenths of a second at rest`);
});
