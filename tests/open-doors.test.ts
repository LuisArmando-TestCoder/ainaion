/** @central Nobody waits for a door. Whoever walks at a door that is still opening goes through it in one go, as soon as the opening takes a body and never before, and it is the same rule for every door in the world. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPortalMaking, PORTAL_MAKING } from '../src/app/portal-making.ts';
import { openPortalKeep } from '../src/app/portal-keep.ts';
import { HALL_MEETING } from '../src/app/hall-meeting.ts';
import { MONSTER } from '../src/engine/life/index.ts';
import { add, cross, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { AWAKENING, createAwakenings, doorPair, opennessOf, PACES, WALK_SPEED } from '../src/engine/physics/index.ts';
import { crossingOf, farthestRuins, holeOf, inPortal, isPassable, letsThrough, PORTAL, type Portal, portalOn, type PortalPair, type PortalSize, RUIN_PORTAL, ruinPortal, sanctuariesOf, SEA_RADIUS, thresholdHeight, widened, WORLD_SEED } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const GROUND = 430;
const up: Vec3 = normalize([0.3, 0.8, 0.5]);
const forward: Vec3 = normalize(cross([0, 1, 0], up));
const feet = scale(up, GROUND);
const far = portalOn([GROUND, 0, 0], [GROUND, 10, 0]);
const pairAt = (openness: number, size?: PortalSize, isClosing = false): PortalPair => {
  const near = portalOn(add(feet, scale(forward, 3)), feet, size);
  return { near: { ...near, openness, isClosing }, far: { ...far, ...size, openness, isClosing } };
};
const past = (portal: Portal, aside: number, ahead: number): Vec3 => add(add(add(portal.origin, scale(portal.up, PORTAL.sunk - portal.height / 2)), scale(portal.right, aside)), scale(portal.normal, ahead));
const crosses = (pair: PortalPair, aside = 0): boolean => crossingOf(pair, past(pair.near, aside, 0.1), past(pair.near, aside, -0.1)) !== null;
const letsAt = (size: PortalSize): number => Array.from({ length: 1001 }, (_, share) => share / 1000).find((openness) => letsThrough({ ...size, openness }))!;

test('doors of every size let a body through well before they are fully open, and never while its feet or shoulders would touch the edge', () => {
  for (const size of [PORTAL, RUIN_PORTAL]) {
    const lets = letsAt(size);
    assert.ok(lets > 0.3 && lets < 0.65, `it waits until ${lets}`);
    for (let openness = 0; openness <= 1; openness += 0.01) {
      const { width, height, middle } = holeOf({ ...size, openness });
      assert.equal(crosses(pairAt(openness, size)), openness >= lets, `at ${openness.toFixed(2)}`);
      if (openness >= lets) assert.ok(width >= PORTAL.walkerWide && middle - height / 2 + size.height / 2 - PORTAL.sunk <= PORTAL.walkerSteps);
    }
  }
});

test('a half open door is crossed through its opening, not through the wall beside it', () => {
  const pair = pairAt(letsAt(PORTAL));
  const edge = holeOf(pair.near).width / 2;
  assert.ok(crosses(pair, edge - 0.05) && crosses(pair, 0.05 - edge));
  assert.ok(!crosses(pair, edge + 0.05) && !crosses(pair, -edge - 0.05));
  assert.ok(crosses(pairAt(1), edge + 0.05));
});

test('a door that is closing takes nobody in once it has begun to narrow', () => {
  assert.ok(isPassable(pairAt(1, undefined, true)));
  assert.ok(!isPassable(pairAt(0.95, undefined, true)));
});

test('whoever opens a door and walks or runs on goes through it without stopping', () => {
  for (const speed of [PACES.walk, PACES.jog, PACES.sprint].map((pace) => pace * WALK_SPEED)) {
    const making = createPortalMaking({ footingAt: () => ({ under: () => ({ radius: GROUND }), waterRadius: SEA_RADIUS }), others: () => [], isClear: () => true, ready: () => new Map([['garden', far]]), keep: openPortalKeep(7, () => undefined as unknown as Storage) });
    making.give();
    const maker = { forward, mayAct: true, isPassing: false };
    making.step({ ...maker, feet }, { toggles: true, turns: 0, picks: undefined }, STEP);
    let at = feet;
    let crossedAt: number | undefined;
    while (crossedAt === undefined && inPortal(making.pair()!.near, at)[2] > -1) {
      const next = add(at, scale(forward, speed * STEP));
      if (crossingOf(making.pair()!, at, next)) crossedAt = making.pair()!.near.openness;
      at = next;
      making.step({ ...maker, feet: at }, { toggles: false, turns: 0, picks: undefined }, STEP);
    }
    assert.ok(crossedAt !== undefined, `at ${speed.toFixed(1)} m/s the door was reached before it let anyone through`);
    const passing = { ...maker, feet: at, isPassing: true };
    for (let spent = 0; spent < PORTAL_MAKING.opensIn; spent += STEP) making.step(passing, { toggles: true, turns: 1, picks: undefined }, STEP);
    assert.equal(making.pair()!.near.openness, 1, 'it stopped opening behind whoever went through');
  }
});

test('the picture follows a door that opens on while the camera is still before it, and holds one that closes or leads elsewhere', () => {
  const held = pairAt(0.6);
  const now = { near: { ...held.near, openness: 0.8 }, far: { ...held.far, openness: 0.8 } };
  assert.equal(widened(held, now), now);
  assert.equal(widened(held, { near: { ...now.near, isClosing: true }, far: now.far }), held);
  assert.equal(widened(held, { near: now.far, far: now.near }), held);
  assert.equal(widened(held, null), held);
});

test('in a ruin the trunk leaves the way free at the very moment its door lets the being through', () => {
  const ruins = sanctuariesOf(WORLD_SEED);
  const awakenings = createAwakenings(ruins, farthestRuins(ruins));
  const at = scale(ruins[0]!.up, SEA_RADIUS + thresholdHeight(ruins[0]!));
  let freeAt: number | undefined;
  for (let spent = 0; spent < 60 && freeAt === undefined; spent += STEP) {
    awakenings.step(at, () => true, true, STEP);
    const openness = opennessOf(awakenings.joined());
    const isFree = awakenings.standing()[0]!.trunk === 0;
    assert.equal(isFree, letsThrough({ ...ruinPortal(ruins[0]!), openness }));
    if (isFree) freeAt = openness;
  }
  assert.ok(freeAt! < 0.65 && AWAKENING.opensSeconds > 0);
});

test('the little one is a friend before the door of the Wendigo lets the being through, and the Wendigo fits when he sets out', () => {
  const spot = { ground: feet, facing: forward };
  const passes = (openness: number): boolean => isPassable(doorPair({ here: spot, there: { ground: far.origin, facing: far.normal }, openness }));
  assert.ok(!passes(HALL_MEETING.befriendsAt));
  assert.ok(passes(MONSTER.entersAt));
});
