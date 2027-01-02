/** @central The pink tree that gives the power to make portals, and the power itself: the gift comes once and plays the same every time, no portal of the sanctuaries wakes because of it, an entrance opens only on level open ground, leads where it was told, and is remembered. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createPortalMaking, PORTAL_MAKING, type MakerNow, type PortalMaking } from '../src/app/portal-making.ts';
import { openPortalKeep, type PortalKeep } from '../src/app/portal-keep.ts';
import { createPortalTravel } from '../src/app/portal-travel.ts';
import { createRevealing, REVEALING } from '../src/app/revealing.ts';
import { createSanctuaries } from '../src/app/sanctuaries.ts';
import { nearestTo } from '../src/app/sway.ts';
import { createWays, FOUND_LANDS, FOUND_WAYS, type FoundWay, outlookFrom, type Ways, WAYS } from '../src/app/ways.ts';
import { PLACELESS } from '../src/engine/mappings/places/index.ts';
import { STEP_SECONDS } from '../src/engine/clock/fixed-step.ts';
import { buildOrder, loneTreePlot } from '../src/engine/gpu/sanctuary-pass.ts';
import { atOnce, hurried } from '../src/engine/math/patience.ts';
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { loneTreeWork, SANCTUARY_VERTEX, sanctuaryModel, SHADE_VOLUME, STUFFS } from '../src/engine/mesh/sanctuary/model.ts';
import { createLoosePetal } from '../src/engine/physics/loose-petal.ts';
import { createRevelation, REVELATION } from '../src/engine/physics/revelation.ts';
import { mossyWoodPatiently, nearestMossyWood } from '../src/engine/world/forest.ts';
import { floraPaintOf } from '../src/engine/world/sanctuary-paint.ts';
import { archesNear, GARDEN_PORTALS, gardenDoors } from '../src/engine/world/garden-portals.ts';
import { type Footing, MADE_PORTAL, portalBefore, portalNear } from '../src/engine/world/made-portals.ts';
import { crossingOf } from '../src/engine/world/portal-crossing.ts';
import { footOf, passageThrough, type Portal, portalOn, standsBetween } from '../src/engine/world/portal.ts';
import { mouthOn } from '../src/engine/world/wormhole.ts';
import { frameOfTree, isTreeBelowHorizon, metresFromTree, onTreeFloor, type RevealingTree } from '../src/engine/world/revealing-tree.ts';
import { sanctuariesOf, SEA_RADIUS } from '../src/engine/world/sanctuary-site.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const GROUND = SEA_RADIUS + 10;
const up: Vec3 = normalize([0.3, 0.8, 0.5]);
const forward: Vec3 = normalize(cross([0, 1, 0], up));
const flat: Footing = { under: () => ({ radius: GROUND }), waterRadius: SEA_RADIUS };
const open = (): boolean => true;
const away = (metres: number, bearing = 0): Vec3 => normalize(rotateAround(up, rotateAround(cross(up, forward), up, bearing), metres / GROUND));
const feet = scale(up, GROUND);
const farPortal = (metres: number, bearing: number): Portal => {
  const place = scale(away(metres, bearing), GROUND);
  return mouthOn(place, add(place, forward));
};
const READY = new Map<FoundWay, Portal>([['garden', farPortal(300, 1)], ['sand', farPortal(400, 2)], ['snow', farPortal(500, 3)]]);
const STILL = { toggles: false, turns: 0, picks: undefined } as const;

function shelf(): Pick<Storage, 'getItem' | 'setItem'> & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return { kept, getItem: (name) => kept.get(name) ?? null, setItem: (name, value) => void kept.set(name, value) };
}
const keepOn = (store = shelf()): PortalKeep => openPortalKeep(7, () => store as unknown as Storage);
const makingWith = (keep = keepOn(), ready: ReadonlyMap<FoundWay, Portal> = READY, footing = flat): PortalMaking => createPortalMaking({ footingAt: () => footing, others: () => [], isClear: open, ready: () => ready, keep });
const standing = (at: Vec3 = feet, changes: Partial<MakerNow> = {}): MakerNow => ({ feet: at, forward, mayAct: true, isPassing: false, ...changes });
function wait(making: PortalMaking, seconds: number, maker = standing()): void {
  for (let spent = 0; spent < seconds; spent += STEP_SECONDS) making.step(maker, STILL, STEP_SECONDS);
}
function owned(keep = keepOn()): PortalMaking {
  const making = makingWith(keep);
  making.give();
  return making;
}
function opened(keep = keepOn()): PortalMaking {
  const making = owned(keep);
  making.step(standing(), { ...STILL, toggles: true }, STEP_SECONDS);
  wait(making, 1);
  return making;
}

const tree: RevealingTree = { at: scale(away(9), GROUND + 40), up: away(9), free: 11 };

test('the gift is given once, always at the same moment, and slows the world gently', () => {
  const play = (): readonly string[] => {
    const revelation = createRevelation(false);
    const told: string[] = [];
    for (let step = 0; step < 40 / STEP_SECONDS; step++) {
      const event = revelation.step(3, true, STEP_SECONDS);
      if (event) told.push(`${event} ${step}`);
      assert.ok(revelation.glow() >= 0 && revelation.glow() <= 1);
      assert.ok(revelation.pace() >= REVELATION.slowest - 1e-9 && revelation.pace() <= 1);
      assert.ok(revelation.whiteness() <= REVELATION.whitest);
    }
    assert.equal(revelation.stage(), 'given');
    assert.equal(revelation.pace(), 1);
    return told;
  };
  assert.deepEqual(play().map((line) => line.split(' ')[0]), ['gathering', 'granted']);
  assert.deepEqual(play(), play());
});

test('the light of the tree never jumps, from the first glow to the greeting', () => {
  const revelation = createRevelation(false);
  let before = revelation.glow();
  for (let step = 0; step < 25 / STEP_SECONDS; step++) {
    revelation.step(3, true, STEP_SECONDS);
    assert.ok(Math.abs(revelation.glow() - before) < 0.02, `it jumped at ${(step * STEP_SECONDS).toFixed(2)} s`);
    before = revelation.glow();
  }
});

test('the gift waits for the being to come near on foot, and finishes even if it walks away', () => {
  const revelation = createRevelation(false);
  revelation.step(REVELATION.beginsWithin + 0.1, true, 1);
  revelation.step(1, false, 1);
  assert.equal(revelation.stage(), 'waiting');
  revelation.step(REVELATION.beginsWithin - 0.1, true, STEP_SECONDS);
  assert.equal(revelation.stage(), 'giving');
  const told = Array.from({ length: 20 / STEP_SECONDS }, () => revelation.step(300, false, STEP_SECONDS)).filter(Boolean);
  assert.deepEqual(told, ['gathering', 'granted']);
});

test('whoever already has the power is met by the same petal, which goes home once they leave', () => {
  const revelation = createRevelation(true);
  const headingAt = (metres: number): string => {
    assert.equal(revelation.step(metres, true, STEP_SECONDS), undefined);
    return revelation.heading();
  };
  assert.deepEqual([20, REVELATION.greetsWithin + 1, REVELATION.greetsWithin - 1, REVELATION.greetsWithin + 1, REVELATION.partsBeyond + 1].map(headingAt), ['crown', 'crown', 'being', 'being', 'crown']);
  assert.equal(revelation.pace(), 1);
});

test('one single petal of the revealing tree can come loose, and a sanctuary has none', () => {
  const loose = STUFFS.indexOf('petal');
  const petalsIn = ({ vertices }: { readonly vertices: ArrayBuffer }): number => {
    const bytes = new Uint8Array(vertices);
    let corners = 0;
    for (let at = SANCTUARY_VERTEX.stroke + 2; at < bytes.length; at += SANCTUARY_VERTEX.bytes) corners += Number(bytes[at] === loose);
    return corners / 4;
  };
  const work = loneTreeWork(createSanctuaries(WORLD_SEED).treeSeed, 'meadow');
  work.chores.forEach((chore) => chore());
  assert.equal(petalsIn(work.finished().mesh), 1);
  assert.equal(petalsIn(sanctuaryModel(sanctuariesOf(WORLD_SEED)[0]!).mesh), 0);
});

const settled = (quickness: number, toward: Vec3): ReturnType<typeof createLoosePetal> => {
  const petal = createLoosePetal();
  petal.setHome([0, 7.6, 0]);
  for (let step = 0; step < 30 / STEP_SECONDS; step++) petal.step(toward, quickness, STEP_SECONDS);
  return petal;
};

test('a jump does not carry the petal: it stays behind and only stirs', () => {
  const toward: Vec3 = [3, 1.45, 0];
  const [followed, alone] = [settled(REVEALING.keepsCompany, toward), settled(REVEALING.keepsCompany, toward)];
  const jump = { metres: 1.5, seconds: 1 };
  let [most, atTop] = [0, 0];
  for (let seconds = 0; seconds < 12; seconds += STEP_SECONDS) {
    const share = Math.min(1, seconds / jump.seconds);
    const rise = 4 * jump.metres * share * (1 - share);
    followed.step([toward[0], toward[1] + rise, toward[2]], REVEALING.keepsCompany, STEP_SECONDS);
    alone.step(toward, REVEALING.keepsCompany, STEP_SECONDS);
    const stirred = Math.abs(followed.shown(1).at[1] - alone.shown(1).at[1]);
    most = Math.max(most, stirred);
    if (Math.abs(share - 0.5) < STEP_SECONDS) atTop = stirred;
  }
  assert.ok(atTop < 0.1 * jump.metres, `at the top of the jump it had risen ${atTop.toFixed(2)} m`);
  assert.ok(most < 0.2 * jump.metres, `it rose ${most.toFixed(2)} m`);
  assert.ok(Math.abs(followed.shown(1).at[1] - alone.shown(1).at[1]) < 0.05);
});

test('the petal floats at a calm pace and never jumps, even when the being runs or is suddenly elsewhere', () => {
  const petal = createLoosePetal();
  petal.setHome([0, 7.6, 0]);
  let before = petal.shown(1);
  assert.equal(before.open, 0);
  for (let step = 0; step < 60 / STEP_SECONDS; step++) {
    const seconds = step * STEP_SECONDS;
    const toward: Vec3 | undefined = seconds < 20 ? [5 * seconds, 1.4, 0] : seconds < 30 ? [-40, 1.4, 60] : undefined;
    petal.step(toward, REVEALING.gives, STEP_SECONDS);
    const now = petal.shown(1);
    const pace = distanceBetween(now.at, before.at) / STEP_SECONDS;
    assert.ok(pace < 2.6, `it went ${pace.toFixed(1)} m/s at ${seconds.toFixed(1)} s`);
    assert.ok(Math.abs(now.open - before.open) < 0.05);
    before = now;
  }
});

test('near the tree no sanctuary wakes and no portal opens until the power is given, then the first one opens around the petal', () => {
  const sanctuaries = createSanctuaries(WORLD_SEED);
  const making = makingWith(keepOn(), READY, { ...flat, under: () => ({ radius: length(tree.at) }) });
  const revealing = createRevealing(tree, sanctuaries.treeSeed, making);
  const maker = { feet: scale(up, GROUND + 40), forward };
  const near = metresFromTree(tree, maker.feet);
  const beside = { feet: scale(away(5), GROUND + 40), forward };
  assert.ok(near > REVELATION.beginsWithin && metresFromTree(tree, beside.feet) < REVELATION.beginsWithin);
  const frame = frameOfTree(tree);
  const petalAt = (): Vec3 => revealing.shown(1)!.gift.petal.at;
  const chest = add(onTreeFloor(frame, beside.feet), [0, REVEALING.handHigh, 0]);
  let [seconds, closest, highest] = [0, Infinity, 0];
  while (!making.isOwned()) {
    revealing.step(beside, true, STEP_SECONDS);
    if (seconds < REVELATION.leadsFrom) closest = Math.min(closest, distanceBetween(petalAt(), chest));
    highest = Math.max(highest, petalAt()[1]);
    making.step(standing(beside.feet), STILL, STEP_SECONDS);
    if (!making.isOwned()) assert.equal(making.pair(), null);
    seconds += STEP_SECONDS;
    assert.ok(seconds < REVELATION.grantsAt + 0.1);
  }
  revealing.step(beside, true, STEP_SECONDS);
  making.step(standing(beside.feet), STILL, STEP_SECONDS);
  const pair = making.pair();
  assert.ok(pair);
  const fromPetal = distanceBetween(petalAt(), onTreeFloor(frame, pair.near.origin)) - pair.near.mouth!;
  assert.ok(highest > REVEALING.crownHigh - 0.5, 'it comes down from the crown');
  assert.ok(closest < 0.9, `it came within ${closest.toFixed(2)} m of the being`);
  assert.ok(fromPetal < 1.1, `the portal opened ${fromPetal.toFixed(2)} m from the petal`);
  assert.equal(sanctuaries.pair(), null);
  assert.ok(sanctuaries.standing().every(({ lift }) => lift <= 0));
});

test('without a temple there is no tree, and nothing else changes', () => {
  const revealing = createRevealing(undefined, 1, makingWith());
  revealing.step({ feet, forward }, true, 1);
  assert.equal(revealing.shown(1), undefined);
  assert.equal(revealing.stage(), 'absent');
  assert.equal(revealing.standing(), undefined);
  assert.equal(revealing.pace(), 1);
});

test('the lone tree is the very tree of a sanctuary, crown, bark and all', () => {
  const [sanctuary] = sanctuariesOf(WORLD_SEED);
  const work = loneTreeWork(sanctuary!.plan.seed, 'meadow');
  work.chores.forEach((chore) => chore());
  const { mesh, shade } = work.finished();
  assert.ok(mesh.indices.length > 10_000);
  assert.ok(mesh.indices.length < sanctuaryModel(sanctuary!).mesh.indices.length);
  const leaves = shade.filter((texel, index) => index % SHADE_VOLUME.channels === 1 && texel > 0).length;
  const stone = shade.filter((texel, index) => index % SHADE_VOLUME.channels === 0 && texel > 0).length;
  assert.ok(leaves > 500);
  assert.equal(stone, 0);
});

test('on a mountain the tree keeps its size, and stands on its floor', () => {
  const { uniform, shade } = loneTreePlot({ tree, seed: 1, gift: { petal: { at: [0, 0, 0], open: 0, tilt: 0 }, glow: 0 } });
  const [ux, uy, uz, lift, ex, ey, ez] = uniform(PLACELESS) as readonly number[] as readonly [number, number, number, number, number, number, number];
  const place = (x: number): Vec3 => scale(normalize(add(scale([ux, uy, uz], SEA_RADIUS), scale([ex, ey, ez], x))), SEA_RADIUS + lift);
  assert.ok(distanceBetween(place(0), tree.at) < 1e-6);
  assert.ok(Math.abs(distanceBetween(place(8), tree.at) - 8) < 0.01);
  const local = (dot(place(8), shade.east) * SEA_RADIUS) / dot(place(8), shade.up);
  assert.ok(Math.abs(local - 8) < 0.01, `its shade falls ${local} m away`);
  assert.equal(uniform(PLACELESS).length, 28);
  assert.equal(isTreeBelowHorizon(tree, scale(away(60), GROUND + 2)), false);
  assert.equal(isTreeBelowHorizon(tree, scale(tree.up, -PLANET.radius)), true);
});

test('an entrance opens in front, faces its maker, and stands level with the feet', () => {
  const portal = portalBefore({ feet, forward }, flat, [], open)!;
  const foot = footOf(portal);
  assert.ok(Math.abs(distanceBetween(foot, feet) - MADE_PORTAL.ahead[0]) < 0.05);
  assert.ok(dot(normalize(add(foot, scale(feet, -1))), forward) > 0.99);
  assert.ok(dot(portal.normal, forward) < -0.99);
});

test('an entrance never rises between the camera and its maker: it stands to the side when the camera looks from the front', () => {
  const eyeAt = (bearing: number): Vec3 => add(add(feet, scale(up, 2)), scale(rotateAround(forward, up, bearing), 6));
  const straight = portalBefore({ feet, forward }, flat, [], open)!;
  assert.ok(standsBetween(straight, eyeAt(0), feet) && !standsBetween(straight, eyeAt(Math.PI), feet));
  assert.deepEqual(portalBefore({ feet, forward, eye: eyeAt(Math.PI) }, flat, [], open), straight);
  for (let bearing = -3; bearing <= 3; bearing += 0.25) {
    const portal = portalBefore({ feet, forward, eye: eyeAt(bearing) }, flat, [], open);
    assert.ok(portal && !standsBetween(portal, eyeAt(bearing), feet), `from bearing ${bearing}`);
  }
});

test('no entrance stands on a slope, in water, behind a wall or upon another portal', () => {
  const slope: Footing = { ...flat, under: (direction) => ({ radius: GROUND + 1000 * dot(direction, forward) }) };
  const sea: Footing = { under: () => ({ radius: SEA_RADIUS - 1 }), waterRadius: SEA_RADIUS };
  assert.equal(portalBefore({ feet, forward }, slope, [], open), undefined);
  assert.equal(portalBefore({ feet, forward }, sea, [], open), undefined);
  assert.equal(portalBefore({ feet, forward }, flat, [], () => false), undefined);
  assert.equal(portalBefore({ feet, forward }, flat, [portalOn(feet, add(feet, forward))], open), undefined);
});

test('when the ground ahead is broken the entrance stands to the side', () => {
  const step: Footing = { ...flat, under: (direction) => ({ radius: dot(direction, forward) * GROUND > 1 ? GROUND + 2 : GROUND }) };
  const portal = portalBefore({ feet, forward }, step, [], open)!;
  assert.ok(dot(add(portal.origin, scale(feet, -1)), forward) < 1);
});

test('the far end keeps to free level ground near the place it is for', () => {
  const isFree = (direction: Vec3): boolean => distanceBetween(scale(direction, GROUND), feet) > 6;
  const portal = portalNear(up, forward, flat, [], isFree)!;
  const metres = distanceBetween(footOf(portal), feet);
  assert.ok(metres > 6 && metres < 10);
  assert.ok(dot(portal.normal, forward) > 0.99);
  assert.equal(portalNear(up, forward, flat, [], () => false), undefined);
});

test('a press opens a portal, turning changes where it leads, and only then can it be crossed', () => {
  const making = opened();
  const first = making.pair()!;
  assert.equal(first.near.openness, 1);
  assert.equal(first.far.origin, READY.get('garden')!.origin);
  assert.ok(making.isChoosing());
  assert.deepEqual(making.offered(), ['garden', 'sand', 'snow']);
  making.step(standing(), { ...STILL, turns: 1 }, STEP_SECONDS);
  assert.equal(making.chosen(), 'sand');
  assert.equal(crossingOf(making.pair()!, add(feet, scale(forward, 2.5)), add(feet, scale(forward, 3.5))), null, 'it could be crossed while it changed');
  wait(making, 1);
  const turned = making.pair()!;
  assert.equal(turned.far.origin, READY.get('sand')!.origin);
  assert.equal(turned.near.origin, first.near.origin);
  assert.ok(crossingOf(turned, add(feet, scale(forward, 2.5)), add(feet, scale(forward, 3.5))));
  making.step(standing(), { ...STILL, turns: -2 }, STEP_SECONDS);
  assert.equal(making.chosen(), 'snow');
  making.step(standing(), { ...STILL, picks: 'garden' }, STEP_SECONDS);
  assert.equal(making.chosen(), 'garden');
});

test('nothing about a portal changes while someone passes through it', () => {
  const making = opened();
  const { near, far } = making.pair()!;
  for (let step = 0; step < 120; step++) making.step(standing(feet, { isPassing: true }), { toggles: true, turns: 1, picks: 'snow' }, STEP_SECONDS);
  assert.equal(making.pair()!.near.origin, near.origin);
  assert.equal(making.pair()!.far.origin, far.origin);
  assert.equal(making.pair()!.near.openness, 1);
  assert.equal(making.isChoosing(), false);
});

test('a portal waits for whoever else is in it, but nobody can keep it from its maker', () => {
  const making = opened();
  const inside = standing(feet, { company: [making.pair()!.near.origin] });
  making.step(inside, { ...STILL, toggles: true }, STEP_SECONDS);
  wait(making, PORTAL_MAKING.waitsFor / 2, inside);
  assert.ok(!making.pair()!.near.isClosing && making.pair()!.near.openness === 1);
  wait(making, 1);
  assert.equal(making.pair(), null);

  const kept = opened();
  kept.step(inside, { ...STILL, toggles: true }, STEP_SECONDS);
  wait(kept, PORTAL_MAKING.waitsFor + 1, inside);
  assert.equal(kept.pair(), null);
});

test('no portal opens on top of somebody', () => {
  const alone = portalBefore({ feet, forward }, flat, [], open)!;
  const beside = portalBefore({ feet, forward, company: [alone.origin] }, flat, [], open)!;
  assert.ok(distanceBetween(beside.origin, alone.origin) > alone.mouth! + MADE_PORTAL.clearOfPeople);
});

test('a press beside a portal closes it, a press elsewhere moves it, and one left behind closes by itself', () => {
  const making = opened();
  making.step(standing(), { ...STILL, toggles: true }, STEP_SECONDS);
  wait(making, 1);
  assert.equal(making.pair(), null);

  const moving = opened();
  const first = moving.pair()!.near.origin;
  const elsewhere = standing(scale(away(30, 2), GROUND));
  moving.step(elsewhere, { ...STILL, toggles: true }, STEP_SECONDS);
  wait(moving, 2, elsewhere);
  assert.ok(distanceBetween(moving.pair()!.near.origin, first) > 20);

  const left = opened();
  wait(left, 1, standing(scale(away(PORTAL_MAKING.leftBehind + 10, 2), GROUND)));
  assert.equal(left.pair(), null);
});

test('the last entrance is a way of its own, so any two spots can be joined', () => {
  const store = shelf();
  const making = opened(keepOn(store));
  const first = making.pair()!.near;
  const second = standing(scale(away(200, 2), GROUND));
  wait(making, 1, second);
  making.step(second, { ...STILL, toggles: true }, STEP_SECONDS);
  wait(making, 1, second);
  making.step(second, { ...STILL, picks: 'last' }, STEP_SECONDS);
  wait(making, 1, second);
  const { near, far } = making.pair()!;
  assert.equal(far.origin, first.origin);
  const arrived = passageThrough(near, far).point(add(near.origin, scale(near.normal, near.mouth! - 0.1)));
  assert.ok(Math.abs(distanceBetween(arrived, first.origin) - far.mouth! - 0.1) < 1e-6);

  const later = makingWith(keepOn(store));
  assert.ok(later.isOwned());
  const third = standing(scale(away(300, 4), GROUND));
  later.step(third, { ...STILL, toggles: true }, STEP_SECONDS);
  assert.equal(later.chosen(), 'last');
  assert.ok(distanceBetween(later.pair()!.far.origin, near.origin) < 1e-9);
});

test('without the power a press only says who gives it, and without room it says so', () => {
  const making = makingWith();
  making.step(standing(), { ...STILL, toggles: true }, STEP_SECONDS);
  assert.equal(making.pair(), null);
  assert.equal(making.help(), 'not-yet');
  const walled = createPortalMaking({ footingAt: () => flat, others: () => [], isClear: () => false, ready: () => READY, keep: keepOn() });
  walled.give();
  walled.step(standing(), { ...STILL, toggles: true }, STEP_SECONDS);
  assert.equal(walled.help(), 'no-room');
  wait(walled, PORTAL_MAKING.saysFor + 0.1);
  assert.equal(walled.help(), 'none');
});

test('the power lasts between visits, and a browser that keeps nothing does no harm', () => {
  const store = shelf();
  assert.equal(makingWith(keepOn(store)).isOwned(), false);
  owned(keepOn(store));
  assert.equal(makingWith(keepOn(store)).isOwned(), true);
  assert.equal(openPortalKeep(8, () => store as unknown as Storage).read(), undefined);
  for (const [name] of store.kept) store.kept.set(name, '{"entrance":{"origin":[1,"x"]},"way":"nowhere"}');
  assert.deepEqual(keepOn(store).read(), { entrance: undefined, way: undefined });
  for (const [name] of store.kept) store.kept.set(name, '{');
  assert.equal(keepOn(store).read(), undefined);
  const refused = openPortalKeep(7, () => {
    throw new Error('refused');
  });
  assert.equal(owned(refused).isOwned(), true);
});

const LANDS_OPEN = { isLandOpen: open };
function visitedEverywhere(ways: Ways): Ways {
  ways.resume(FOUND_WAYS.map((way) => ({ way, from: up })));
  hurried(ways.workWanted(undefined, true)!);
  return ways;
}

test('only a place the being came near is offered, it stays offered, and it is remembered between visits', () => {
  const sandAt = away(200);
  const find = Object.fromEntries(FOUND_WAYS.map((way) => [way, () => atOnce(() => (way === 'sand' ? { at: sandAt, toward: forward } : undefined))])) as unknown as Parameters<typeof createWays>[0]['find'];
  const parts = { home: up, find, plantAround: function* () {}, footingAt: () => flat, isFree: open, others: () => [], ...LANDS_OPEN };
  const ways = createWays(parts);
  const walkTo = (metres: number): void => {
    const work = ways.workWanted({ at: scale(away(metres), GROUND), planet: 'terra' }, true);
    if (work) hurried(work);
  };
  [0, 60, 120, 200 - FOUND_LANDS.sand.reach - 5].forEach(walkTo);
  assert.deepEqual([...ways.ready().keys()], []);
  walkTo(198);
  walkTo(0);
  assert.deepEqual([...ways.ready().keys()], ['sand']);
  const later = createWays(parts);
  later.resume(ways.record());
  hurried(later.workWanted(undefined, true)!);
  assert.deepEqual([...later.ready()], [...ways.ready()]);
});

test('a place on a planet that is not there yet waits, and is made ready once it is', () => {
  let isThere = false;
  const find = Object.fromEntries(FOUND_WAYS.map((way) => [way, () => atOnce(() => ({ at: away(140), toward: forward }))])) as unknown as Parameters<typeof createWays>[0]['find'];
  const ways = createWays({ home: up, find, plantAround: function* () {}, footingAt: () => flat, isFree: open, others: () => [], isLandOpen: (planet) => planet === 'terra' || isThere });
  ways.resume([{ way: 'salt', from: up }]);
  assert.equal(ways.workWanted(undefined, true), undefined);
  isThere = true;
  hurried(ways.workWanted(undefined, true)!);
  assert.deepEqual([...ways.ready().keys()], ['salt']);
});

test('a portal opens on Voluna only once the woods beyond it have grown', () => {
  const find = Object.fromEntries(FOUND_WAYS.map((way) => [way, () => atOnce(() => ({ at: away(140), toward: forward }))])) as unknown as Parameters<typeof createWays>[0]['find'];
  const readyWhenGrown: number[] = [];
  const ways: ReturnType<typeof createWays> = createWays({ home: up, find, plantAround: () => atOnce(() => void readyWhenGrown.push(ways.ready().size)), footingAt: () => flat, isFree: open, others: () => [], ...LANDS_OPEN });
  ways.resume([{ way: 'salt', from: up }]);
  hurried(ways.workWanted(undefined, true)!);
  assert.deepEqual(readyWhenGrown, [0]);
  assert.deepEqual([...ways.ready().keys()], ['salt']);
});

test('the tile that comes to rest nearest the middle of the gallery is the one chosen', () => {
  assert.deepEqual([-50, 40, 160, 999].map((middle) => nearestTo(middle, [50, 150, 250])), [0, 0, 1, 2]);
});

test('every way is found from where it was visited, kept apart, and skipped when its place has no room', () => {
  const view = (metres: number, bearing: number) => () => atOnce(() => ({ at: away(metres, bearing), toward: forward }));
  const find = Object.fromEntries(FOUND_WAYS.map((way, index) => [way, view(100 + 30 * index, index)])) as unknown as Parameters<typeof createWays>[0]['find'];
  const others = [farPortal(0, 0)];
  const parts = { home: up, find: { ...find, snow: () => atOnce(() => undefined) }, plantAround: function* () {}, footingAt: () => flat, isFree: open, others: () => others, ...LANDS_OPEN };
  const [one, two] = [createWays(parts), createWays(parts)].map(visitedEverywhere) as [Ways, Ways];
  assert.deepEqual([...one.ready()], [...two.ready()]);
  assert.deepEqual([...one.ready().keys()], FOUND_WAYS.filter((way) => way !== 'snow'));
  const origins = [...one.ready().values(), ...others].map(({ origin }) => origin);
  origins.forEach((origin, index) => origins.slice(index + 1).forEach((other) => assert.ok(distanceBetween(origin, other) > MADE_PORTAL.apart)));
});

test('the pink tree is built before the gardens that rest, and only a garden that stirs comes before it', () => {
  const plot = (name: string, isStirring = false) => ({ name, isStirring });
  const order = buildOrder([plot('resting'), plot('stirring', true), plot('far')], [plot('tree')]);
  assert.deepEqual(order.map(({ name }) => name), ['stirring', 'tree', 'resting', 'far']);
});

test('ground that is kept free of portals can still let in the one way that stands on it', () => {
  const place = away(140);
  const find = Object.fromEntries(FOUND_WAYS.map((way) => [way, () => atOnce(() => (way === 'temple' || way === 'mountain' ? { at: place, toward: forward } : undefined))])) as unknown as Parameters<typeof createWays>[0]['find'];
  const isFree = (direction: Vec3, way: FoundWay): boolean => way === 'temple' || distanceBetween(scale(direction, GROUND), scale(place, GROUND)) > 60;
  const ways = createWays({ home: up, find, plantAround: function* () {}, footingAt: () => flat, isFree, others: () => [], ...LANDS_OPEN });
  visitedEverywhere(ways);
  assert.deepEqual([...ways.ready().keys()], ['temple']);
  assert.ok(distanceBetween(ways.ready().get('temple')!.origin, scale(place, GROUND)) < 5);
});

test('a way without a view of its own looks where the land rises a little', () => {
  const hill = rotateAround(forward, up, 1);
  const { toward } = outlookFrom(up, { under: (direction) => ({ radius: GROUND + 90 * dot(direction, hill) }) });
  assert.ok(dot(normalize(toward), hill) > 0.9);
});

test('a made portal is drawn beside the pair in play, and never takes more arches than there are', () => {
  const doors = gardenDoors(WORLD_SEED);
  const [door, partner] = [doors[0]!, doors[doors[0]!.leadsTo]!];
  const pair = { near: door.portal, far: partner.portal };
  const made = opened().pair()!;
  const plain = archesNear([...doors], door.portal.origin, pair);
  const arches = archesNear([...doors], door.portal.origin, pair, null, made);
  assert.equal(arches.length, plain.length);
  assert.equal(arches.length, GARDEN_PORTALS.archesDrawn + 2);
  assert.ok(arches.includes(made.near) && arches.includes(made.far));
  assert.deepEqual(archesNear([...doors], door.portal.origin, made, null, made).slice(0, 2), [made.near, made.far]);
});

test('the page offers every way there is', () => {
  const page = readFileSync('src/app/index.html', 'utf8');
  for (const way of WAYS) assert.match(page, new RegExp(`<button data-way="${way}" data-added aria-pressed="false" hidden>`));
  assert.equal([...page.matchAll(/data-way="/g)].length, WAYS.length);
  assert.ok(page.includes('data-key="portal"'));
});

test('the tree stays asleep in the picture until someone could see it', () => {
  const revealing = createRevealing(tree, 1, makingWith());
  revealing.step({ feet: scale(away(REVEALING.shownWithin + 30, 2), GROUND), forward }, true, STEP_SECONDS);
  assert.equal(revealing.shown(1), undefined);
  assert.equal(revealing.isNear(), false);
});

test('a portal shut or turned behind the camera never carries the camera back through it', () => {
  const near = opened().pair()!.near;
  const [garden, sand] = [READY.get('garden')!, READY.get('sand')!];
  const carriedBack = (now: { near: Portal; far: Portal } | null): number => {
    let pair: typeof now = { near, far: garden };
    let carried = 0;
    const travel = createPortalTravel(() => pair, { being: [], camera: [() => carried++] });
    const [before, beyond] = [0.5, -0.5].map((metres) => add(near.origin, scale(near.normal, near.mouth! + metres))) as [Vec3, Vec3];
    const past = add(near.origin, scale(near.normal, near.mouth! - 1.5));
    travel.beingMoved(before, beyond);
    travel.cameraMoved(past, past);
    assert.equal(carried, 1);
    pair = now;
    travel.cameraMoved(add(garden.origin, scale(garden.normal, -1)), garden.origin);
    return carried - 1;
  };
  assert.equal(carriedBack({ near, far: garden }), 1);
  assert.equal(carriedBack({ near, far: { ...garden, openness: 0.5 } }), 0);
  assert.equal(carriedBack({ near, far: sand }), 0);
  assert.equal(carriedBack(null), 0);
});

test('a camera left behind joins the being at once when asked, and stays there', () => {
  const { near, far } = opened().pair()!;
  let carried = 0;
  const travel = createPortalTravel(() => ({ near, far }), { being: [], camera: [() => carried++] });
  travel.catchUp();
  assert.equal(carried, 0);
  travel.beingMoved(add(near.origin, scale(near.normal, near.mouth! + 0.5)), add(near.origin, scale(near.normal, near.mouth! - 0.5)));
  assert.ok(travel.lag());
  travel.catchUp();
  travel.cameraMoved(add(far.origin, scale(far.normal, -3)), add(footOf(far), scale(far.normal, 2)));
  assert.equal(travel.lag(), null);
  assert.equal(carried, 1);
});

test('looking for the wood pauses between plots and finds the same wood as looking at once', () => {
  const plots = [0, 3, 40, 80].map((leaners, index) => ({ middle: away(100 * index), trees: Array.from({ length: leaners }, () => ({ kind: 'leaner' })) }));
  const forest = { plotsFrom: () => plots.values(), treeAt: () => undefined } as unknown as Parameters<typeof nearestMossyWood>[0];
  const work = mossyWoodPatiently(forest, up);
  let pauses = 0;
  let step = work.next();
  for (; !step.done; step = work.next()) pauses++;
  assert.ok(pauses >= 1);
  assert.deepEqual(step.value, nearestMossyWood(forest, up));
});

test('the paint of a tree is mixed once, not for every picture', () => {
  assert.equal(floraPaintOf('snow'), floraPaintOf('snow'));
});

test('a way stands on the ground of its own place, whatever ground the being walks on', () => {
  const find = Object.fromEntries(FOUND_WAYS.map((way) => [way, () => atOnce(() => (way === 'garden' ? { at: away(140), toward: forward } : undefined))])) as unknown as Parameters<typeof createWays>[0]['find'];
  const asked: Vec3[] = [];
  const ways = createWays({ home: up, find, plantAround: function* () {}, footingAt: (place) => (asked.push(place), flat), isFree: open, others: () => [], ...LANDS_OPEN });
  visitedEverywhere(ways);
  assert.deepEqual(asked, [away(140)]);
  assert.ok(ways.ready().has('garden'));
});
