/** @central The little white giant: that it waits, becomes a companion when he comes close, walks beside him without sliding a foot or jumping a joint, takes his way round walls and through portals, finds him again when it is lost, and meets the great ones for as long as their song lasts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LISTENING } from '../src/app/listening.ts';
import { PORTAL_MAKING } from '../src/app/portal-making.ts';
import type { PlacedGiant } from '../src/engine/life/giant/body.ts';
import { GIANT_REST, LEG_NAMES } from '../src/engine/life/giant/plan.ts';
import { giantBone } from '../src/engine/life/giant/rig.ts';
import { type Course, createGiantPair, createLittleFeet, createMeetings, GIANT, GIANT_MEETING, giantSpeed, LITTLE_GIANT, MONSTER, parseGiant, routeThrough, singingShare, TOGETHER } from '../src/engine/life/index.ts';
import { DUET } from '../src/engine/music/index.ts';
import { add, cross, distanceBetween, dot, hurried, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createCaverns, createLittleGiant, type Ground, type LittleGiant } from '../src/engine/physics/index.ts';
import { caveSiteNear, caveSpace, type Crossing, crossingOf, FAR_HALL, FIRST_HOME, GALLERY, GALLERY_LEFT, galleryClearance, isGalleryCell, isPassable, layCaveFloorPatiently, mouthOn, passageThrough, planCave, planGallery, PLANET, portalOn, type PortalPair, shapeCave } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const LASTS = DUET.seconds;
const STILL_AIR: Vec3 = [0, 0, 0];
const asset = parseGiant(readFileSync('assets/giant.bin'));
const up = normalize(FIRST_HOME);
const north = normalize(tangentPart([0.2, 0.3, 1], up));
const east = cross(north, up);
const hills: Ground = { under: (direction) => ({ radius: PLANET.radius + 0.7 * Math.sin(dot(direction, north) * PLANET.radius * 0.35) + 0.5 * Math.sin(dot(direction, east) * PLANET.radius * 0.5) }) };
const flat: Ground = { under: () => ({ radius: PLANET.radius }) };
const onGround = (ground: Ground, at: Vec3): Vec3 => scale(normalize(at), ground.under(normalize(at)).radius);
const spot = (ground: Ground, ahead: number, aside = 0): Vec3 => onGround(ground, add(scale(up, PLANET.radius), add(scale(north, ahead), scale(east, aside))));

interface Walked {
  at: Vec3;
  heading: Vec3;
}

interface Trip {
  readonly pet: LittleGiant;
  readonly friend: Walked;
  readonly doors?: () => PortalPair | null;
  readonly each?: (before: PlacedGiant, now: PlacedGiant, second: number, crossed: boolean) => void;
}

const TURNS = 2.6;
function walkTo({ pet, friend, doors = () => null, each }: Trip, ground: () => Ground, goal: Vec3, speed: number, most = 60): void {
  for (let second = 0; second < most && distanceBetween(friend.at, goal) > 0.3; second += STEP) {
    const here = normalize(friend.at);
    const wanted = normalize(tangentPart(sub(goal, friend.at), here));
    const angle = Math.atan2(dot(wanted, cross(friend.heading, here)), dot(wanted, friend.heading));
    friend.heading = normalize(tangentPart(rotateAround(friend.heading, here, -Math.sign(angle) * Math.min(Math.abs(angle), TURNS * STEP)), here));
    const next = onGround(ground(), add(friend.at, scale(friend.heading, speed * STEP * Math.max(0.1, Math.cos(angle)))));
    const pair = doors();
    const crossed: Crossing | null = pair && crossingOf(pair, friend.at, next);
    const passage = crossed && passageThrough(crossed.entry, crossed.exit);
    friend.at = passage ? passage.point(next) : next;
    friend.heading = passage ? passage.direction(friend.heading) : friend.heading;
    stepWith(pet, friend, speed, { crossed, doors: pair, each, second });
    if (passage) return;
  }
}

function stepWith(pet: LittleGiant, friend: Walked, speed: number, { crossed = null, doors = null, each, second = 0, metres = 2 }: { crossed?: Crossing | null; doors?: PortalPair | null; each?: Trip['each'] | undefined; second?: number; metres?: number } = {}): void {
  const before = pet.placed();
  const was = pet.at()!;
  pet.step({ friend: { ...friend, speed, head: add(friend.at, scale(normalize(friend.at), 1.6)), isOnFoot: true }, crossed, doors, isSeen: () => false, wind: STILL_AIR, song: null, parent: null, metresAway: () => metres }, STEP);
  each?.(before, pet.placed(), second, distanceBetween(was, pet.at()!) > 1);
}

const stay = (trip: Trip, seconds: number): void => {
  for (let second = 0; second < seconds; second += STEP) stepWith(trip.pet, trip.friend, 0, { doors: trip.doors?.() ?? null, each: trip.each, second });
};

function companionOn(ground: Ground, at = spot(ground, 0, 1.4)): { readonly pet: LittleGiant; readonly friend: Walked } {
  const pet = createLittleGiant(asset, () => ground, at);
  pet.waitAt(at, north);
  pet.befriend();
  return { pet, friend: { at: spot(ground, 0), heading: north } };
}

const legsAndTrunk = asset.bones.flatMap(({ limb }, bone) => (limb === 'body' || limb === 'leg' ? [bone] : []));

test('it is a big dog beside him: its head stands a head lower than his', () => {
  const { pet } = companionOn(flat);
  const top = length(pet.placed().places[giantBone(asset, 'head')]!) - PLANET.radius;
  assert.ok(top > 1.2 && top < 1.55, `its crown is ${top.toFixed(2)} m above the ground`);
});

test('a planted foot never slides, at any pace, in a curve and up and down hills', () => {
  let course: Course = { at: spot(hills, 0), up, ahead: north, right: east, speed: 0, turning: 0 };
  const feet = createLittleFeet(hills, course);
  let mostSwinging = 0;
  for (let second = 0; second < 40; second += STEP) {
    const speed = second < 3 ? 0 : 3.6 * (1 - Math.cos((second - 3) / 4));
    const turning = 0.9 * Math.sin(second / 2);
    const here = normalize(course.at);
    const ahead = normalize(tangentPart(rotateAround(course.ahead, here, -turning * STEP), here));
    course = { at: onGround(hills, add(course.at, scale(ahead, speed * STEP))), up: here, ahead, right: cross(ahead, here), speed, turning };
    const before = LEG_NAMES.map(feet.foot);
    feet.step(course, STEP);
    LEG_NAMES.forEach((leg, index) => {
      const [was, is] = [before[index]!, feet.foot(leg)];
      if (was.swing === 1 && is.swing === 1) assert.ok(distanceBetween(was.at, is.at) < 1e-9, `${leg} slid at ${second.toFixed(1)} s`);
      assert.ok(length(is.at) - hills.under(normalize(is.at)).radius > -0.02, `${leg} went under the ground at ${second.toFixed(1)} s`);
    });
    mostSwinging = Math.max(mostSwinging, LEG_NAMES.filter((leg) => feet.foot(leg).swing < 1).length);
  }
  assert.ok(mostSwinging >= 2, 'it never ran');
});

test('it follows him over the hills, strolling, walking and sprinting, and no joint jumps', () => {
  const trip = companionOn(hills);
  let farthest = 0;
  const each = (before: PlacedGiant, now: PlacedGiant, second: number): void => {
    for (const bone of legsAndTrunk) {
      const moved = distanceBetween(before.places[bone]!, now.places[bone]!);
      assert.ok(moved < 0.3, `${asset.bones[bone]!.name} moved ${moved.toFixed(2)} m in a step at ${second.toFixed(2)} s`);
    }
    for (const leg of LEG_NAMES) {
      const [lower, foot] = [giantBone(asset, `${leg} lower`), giantBone(asset, `${leg} foot`)];
      const rest = length(asset.offsets[foot]!) * LITTLE_GIANT.height;
      assert.ok(Math.abs(distanceBetween(now.places[lower]!, now.places[foot]!) - rest) < 0.03, `${leg} came apart at ${second.toFixed(2)} s`);
    }
  };
  for (const [ahead, aside, speed] of [[12, 3, 0.7], [30, -8, 1.3], [80, 12, 4.1], [40, 30, 2.2]] as const) {
    walkTo({ ...trip, each }, () => hills, spot(hills, ahead, aside), speed);
    farthest = Math.max(farthest, distanceBetween(trip.pet.at()!, trip.friend.at));
  }
  assert.ok(farthest < 4.5, `it trailed ${farthest.toFixed(1)} m behind`);
  stay({ ...trip, each }, 4);
  const rested = trip.pet.at()!;
  stay({ ...trip, each }, 2);
  assert.ok(distanceBetween(rested, trip.pet.at()!) < 0.01, 'it never comes to rest');
  assert.ok(distanceBetween(rested, trip.friend.at) < 2.4 && distanceBetween(rested, trip.friend.at) > TOGETHER.keepsOff * 0.95);
});

test('standing, it follows him with head and neck first, and its feet step round only when they reach no farther', () => {
  const at = spot(flat, 0);
  const pet = createLittleGiant(asset, () => flat, at);
  pet.waitAt(at, north);
  const [chest, beak] = ['chest', 'beak'].map((name) => giantBone(asset, name)) as [number, number];
  const beside = (angle: number): Walked => ({ at: spot(flat, 4 * Math.cos(angle), 4 * Math.sin(angle)), heading: north });
  const steppedWhile = (angle: number): number => {
    let steps = 0;
    for (let second = 0; second < 3; second += STEP) {
      stepWith(pet, beside(angle), 0);
      steps += pet.noises().length;
    }
    return steps;
  };
  const facing = (bone: number): number => {
    const way = tangentPart(sub(pet.placed().places[beak]!, pet.placed().places[bone]!), up);
    return Math.atan2(dot(way, east), dot(way, north));
  };
  const ahead = facing(chest);
  assert.equal(steppedWhile(0.9), 0, 'it stepped round though its neck could reach him');
  assert.ok(facing(chest) - ahead > 0.25, 'it did not look');
  assert.ok(steppedWhile(2.6) >= 4, 'it never stepped round');
});

test('whoever walks into it moves its weight, and it steps to catch itself and comes to rest', () => {
  const trip = companionOn(flat, spot(flat, 0, 1.4));
  stay(trip, 5);
  const hips = giantBone(asset, 'hips');
  const over = (): number => dot(sub(trip.pet.placed().places[hips]!, trip.pet.at()!), east);
  const before = over();
  let [farthest, steps] = [0, 0];
  const each = (): void => {
    farthest = Math.max(farthest, Math.abs(over() - before));
    steps += trip.pet.noises().length;
  };
  walkTo({ ...trip, each }, () => flat, spot(flat, 0, 1), 1.3, 3);
  stay({ ...trip, each }, 2);
  assert.ok(farthest > 0.02, `its trunk moved only ${farthest.toFixed(3)} m`);
  assert.ok(steps > 0, 'it did not step');
  stay(trip, 4);
  let late = 0;
  stay({ ...trip, each: () => (late += trip.pet.noises().length) }, 3);
  assert.equal(late, 0, 'it never came to rest');
});

test('at a run it trips over a ledge, walking it does not, and no foot jumps', () => {
  const ledge: Ground = { under: (direction) => ({ radius: PLANET.radius + (Math.abs((dot(direction, north) * PLANET.radius) % 7) > 6.6 ? 0.45 : 0) }) };
  const stumbles = (speed: number): number => {
    let course: Course = { at: spot(ledge, 0), up, ahead: north, right: east, speed, turning: 0 };
    const feet = createLittleFeet(ledge, course);
    let count = 0;
    for (let second = 0; second < 24 / speed; second += STEP) {
      const here = normalize(course.at);
      const ahead = normalize(tangentPart(north, here));
      course = { ...course, at: onGround(ledge, add(course.at, scale(ahead, speed * STEP))), up: here, ahead, right: cross(ahead, here) };
      feet.step(course, STEP);
      count += feet.stumbled() ? 1 : 0;
    }
    return count;
  };
  assert.ok(stumbles(4) > 0, 'it never tripped');
  assert.equal(stumbles(1.3), 0);
});

test('from far away it stands and walks where it would close by, only its feathers hold still', () => {
  const [near, far] = [companionOn(flat), companionOn(flat)];
  const body = asset.bones.flatMap(({ limb }, bone) => (limb === 'body' || limb === 'leg' ? [bone] : []));
  let apart = 0;
  for (let second = 0; second < 6; second += STEP) {
    for (const [trip, metres] of [[near, 2], [far, 120]] as const) {
      trip.friend.at = spot(flat, second * 1.3);
      stepWith(trip.pet, trip.friend, 1.3, { metres });
    }
    apart = Math.max(apart, ...body.map((bone) => distanceBetween(near.pet.placed().places[bone]!, far.pet.placed().places[bone]!)));
  }
  assert.ok(apart < 0.12, `a joint stood ${apart.toFixed(3)} m elsewhere`);
});

test('it goes through a portal after him and is drawn on both sides while it is halfway', () => {
  const trip = companionOn(flat);
  const pair: PortalPair = { near: portalOn(spot(flat, 8), spot(flat, 0)), far: portalOn(spot(flat, 200, 90), spot(flat, 220, 90)) };
  const doors = (): PortalPair => pair;
  let halves = 0;
  let crossings = 0;
  const each: Trip['each'] = (_, __, ___, crossed) => {
    halves += trip.pet.copies(pair).length === 2 ? 1 : 0;
    crossings += crossed ? 1 : 0;
  };
  walkTo({ ...trip, doors, each }, () => flat, spot(flat, 12), 1.3);
  assert.ok(distanceBetween(trip.friend.at, spot(flat, 200, 90)) < 2, 'he did not cross');
  walkTo({ ...trip, doors, each }, () => flat, spot(flat, 214, 90), 1.3);
  assert.equal(crossings, 1);
  assert.ok(halves > 20, `it was cut in two for only ${halves} steps`);
  assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 3.5);
});

test('it goes through after him at any pace, wherever it stood when he went, even behind the door', () => {
  const pair: PortalPair = { near: portalOn(spot(flat, 8), spot(flat, 0)), far: portalOn(spot(flat, 200, 90), spot(flat, 220, 90)) };
  for (const speed of [1.3, 3, 6]) {
    for (const [ahead, aside] of [[0, 1.4], [6, -1.4], [8.5, 1.4], [9.5, 0], [10, -1.5], [7.8, 2.5]] as const) {
      const trip = { ...companionOn(flat, spot(flat, ahead, aside)), doors: () => pair };
      trip.friend.at = spot(flat, 7);
      let waited = 0;
      let wasHidden = false;
      walkTo(trip, () => flat, spot(flat, 12), speed);
      const each: Trip['each'] = () => {
        waited += distanceBetween(trip.pet.at()!, trip.friend.at) > 100 ? STEP : 0;
        wasHidden ||= trip.pet.presence() === 0;
      };
      walkTo({ ...trip, each }, () => flat, spot(flat, 206, 90), speed);
      stay({ ...trip, each }, 8);
      const from = `at ${speed} m/s, from ${ahead} ${aside}`;
      assert.ok(waited < 5, `it stayed behind for ${waited.toFixed(1)} s ${from}`);
      assert.ok(!wasHidden, `it was lost and found instead of crossing ${from}`);
      assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 3.5, `it was not beside him ${from}`);
    }
  }
});

test('it goes through the ball of a wormhole after him at any pace, wherever it stood when he went', () => {
  const pair: PortalPair = { near: mouthOn(spot(flat, 8), spot(flat, 0)), far: mouthOn(spot(flat, 200, 90), spot(flat, 220, 90)) };
  for (const speed of [1.3, 3, 6]) {
    for (const [ahead, aside] of [[0, 1.4], [3, -1.4], [4.5, 1.6], [5, 0]] as const) {
      const trip = { ...companionOn(flat, spot(flat, ahead, aside)), doors: () => pair };
      trip.friend.at = spot(flat, 4);
      let wasHidden = false;
      const each: Trip['each'] = () => {
        wasHidden ||= trip.pet.presence() === 0;
      };
      walkTo({ ...trip, each }, () => flat, spot(flat, 12), speed);
      const from = `at ${speed} m/s, from ${ahead} ${aside}`;
      assert.ok(distanceBetween(trip.friend.at, pair.far.origin) < 4, `he did not go through ${from}`);
      walkTo({ ...trip, each }, () => flat, spot(flat, 209, 90), speed);
      stay({ ...trip, each }, 8);
      assert.ok(!wasHidden, `it was lost and found instead of crossing ${from}`);
      assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 3.5, `it was not beside him ${from}`);
    }
  }
});

test('it goes through after him when he does not wait for the door to open fully, neither his own nor that of the Wendigo', () => {
  const [near, far] = [portalOn(spot(flat, 8), spot(flat, 0)), portalOn(spot(flat, 200, 90), spot(flat, 220, 90))];
  for (const opensIn of [PORTAL_MAKING.opensIn, MONSTER.openingSeconds]) {
    for (const speed of [1.3, 3, 6]) {
      for (const [ahead, aside] of [[6, 1.4], [7.6, -1.6], [9.5, 0]] as const) {
        let opened = 0;
        const doorsAt = (openness: number): PortalPair => ({ near: { ...near, openness }, far: { ...far, openness } });
        const doors = (): PortalPair => doorsAt(Math.min(1, (opened += STEP) / opensIn));
        while (!isPassable(doorsAt((opened + 0.5 / speed) / opensIn))) opened += STEP;
        const trip = { ...companionOn(flat, spot(flat, ahead, aside)), doors };
        trip.friend.at = spot(flat, 7.4);
        walkTo(trip, () => flat, spot(flat, 12), speed);
        const from = `at ${speed} m/s, from ${ahead} ${aside}, opening in ${opensIn} s`;
        assert.ok(opened < opensIn * 0.9, `the door was open before he went ${from}`);
        assert.ok(distanceBetween(trip.friend.at, far.origin) < 3, `he did not go through ${from}`);
        let wasHidden = false;
        const each: Trip['each'] = () => {
          wasHidden ||= trip.pet.presence() === 0;
        };
        walkTo({ ...trip, each }, () => flat, spot(flat, 206, 90), speed);
        stay({ ...trip, each }, 8);
        assert.ok(!wasHidden, `it was lost and found instead of crossing ${from}`);
        assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 3.5, `it was not beside him ${from}`);
      }
    }
  }
});

test('when he stops right behind the door it comes out beside him and is never pushed back through', () => {
  const pair: PortalPair = { near: portalOn(spot(flat, 8), spot(flat, 0)), far: portalOn(spot(flat, 200, 90), spot(flat, 220, 90)) };
  for (const speed of [1.3, 3, 6]) {
    for (const metres of [0.3, 0.5, 0.9, 1.5]) {
      const trip = { ...companionOn(flat), doors: () => pair };
      walkTo(trip, () => flat, spot(flat, 12), speed);
      walkTo(trip, () => flat, spot(flat, 200 + metres, 90), speed, metres / speed);
      let hasCome = false;
      let steps = 0;
      const each: Trip['each'] = (_, now) => {
        const at = trip.pet.at()!;
        const ahead = dot(sub(at, pair.far.origin), pair.far.normal);
        hasCome ||= distanceBetween(at, pair.far.origin) < 5;
        steps += now ? 1 : 0;
        if (hasCome) assert.ok(ahead > -0.05, `it stood ${(-ahead).toFixed(2)} m behind the door, ${metres} m, ${speed} m/s, step ${steps}`);
      };
      stay({ ...trip, each }, 8);
      assert.ok(hasCome, `it did not come, ${metres} m, ${speed} m/s`);
      assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 3.5);
      assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) > TOGETHER.keepsOff - 0.1, 'it stood in him');
    }
  }
});

test('when he is suddenly somewhere else it is beside him at once', () => {
  const trip = companionOn(hills);
  stay(trip, 1);
  trip.friend.at = spot(hills, -150, 60);
  stay(trip, 0.1);
  assert.equal(trip.pet.presence(), 1);
  assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 2.2);
});

test('when he climbs where it cannot, it comes up behind him later', () => {
  const cliff: Ground = { under: (direction) => ({ radius: PLANET.radius + (dot(direction, north) * PLANET.radius > 10 ? 6 : 0) }) };
  const trip = companionOn(cliff);
  walkTo(trip, () => cliff, spot(cliff, 26), 1.3);
  stay(trip, 6);
  assert.ok(trip.pet.isFriend() && trip.pet.presence() === 1);
  assert.ok(distanceBetween(trip.pet.at()!, trip.friend.at) < 3, 'it stayed below the cliff');
});

test('he can be led through the whole gallery with it at his heels, and it never stands in a wall', () => {
  const plan = planCave();
  const shape = shapeCave(plan);
  const gallery = planGallery();
  const space = caveSpace(caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true }), shape.bounds);
  const caverns = createCaverns(space, shape, gallery, () => false);
  caverns.open(hurried(layCaveFloorPatiently(shape)));
  const end = { at: [0, FAR_HALL.to - 6], facing: [0, -1] } as const;
  const roomAt = ([x, z]: readonly [number, number]): Vec3 => caverns.placeAt([plan.gallery[0] + x, plan.gallery[2] + z])!;
  const facing = normalize(add(scale(space.across, end.facing[0]), scale(space.inward, end.facing[1])));
  const pet = createLittleGiant(asset, (standing) => caverns.withCaves(flat, standing), roomAt(end.at));
  pet.waitAt(roomAt(end.at), facing);
  const ahead = (metres: number): readonly [number, number] => [end.at[0] + end.facing[0] * metres, end.at[1] + end.facing[1] * metres];
  const friend: Walked = { at: roomAt(ahead(12)), heading: scale(facing, -1) };
  const ground = (): Ground => caverns.withCaves(flat, () => friend.at);
  walkTo({ pet, friend }, ground, roomAt(ahead(3)), 1.3);
  assert.ok(!pet.isFriend() && distanceBetween(pet.at()!, roomAt(end.at)) < 1e-6, 'it did not wait');
  walkTo({ pet, friend }, ground, roomAt(ahead(1.2)), 1.3);
  assert.ok(pet.isFriend(), 'it did not become his companion');
  const { side, cell } = GALLERY;
  const middle = (column: number, row: number): readonly [number, number] => [GALLERY_LEFT + (column + 0.5) * cell, (row + 0.5) * cell];
  const cellOf = ([x, z]: readonly [number, number]): readonly [number, number] => [Math.floor((x - GALLERY_LEFT) / cell), Math.floor(z / cell)];
  const from = cellOf(end.at);
  const cameFrom = new Map<string, readonly [number, number] | null>([[from.join(), null]]);
  const queue = [from];
  for (const [column, row] of queue) {
    for (const [across, away] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = [column + across, row + away] as const;
      const [here, there] = [middle(column, row), middle(...next)];
      const isOpen = isGalleryCell(...next) && galleryClearance(gallery, (here[0] + there[0]) / 2, (here[1] + there[1]) / 2) > 0.5;
      if (!isOpen || cameFrom.has(next.join())) continue;
      cameFrom.set(next.join(), [column, row]);
      queue.push(next);
    }
  }
  const way: (readonly [number, number])[] = [];
  for (let at: readonly [number, number] | null | undefined = [Math.floor(side / 2), 0]; at; at = cameFrom.get(at.join())) way.unshift(at);
  let apart = 0;
  const each = (): void => {
    const [x, , z] = space.localOf(pet.at()!);
    const room = galleryClearance(gallery, x - plan.gallery[0], z - plan.gallery[2]);
    assert.ok(room > 0.2, `it is ${(0.2 - room).toFixed(2)} m too close to a wall at ${(x - plan.gallery[0]).toFixed(1)}, ${(z - plan.gallery[2]).toFixed(1)}`);
    apart = Math.max(apart, distanceBetween(pet.at()!, friend.at));
  };
  for (const at of way) walkTo({ pet, friend, each }, ground, roomAt(middle(...at)), 2);
  assert.ok(distanceBetween(friend.at, roomAt(middle(Math.floor(side / 2), 0))) < 0.5, 'he did not get out');
  assert.ok(apart < 5, `it fell ${apart.toFixed(1)} m behind in the halls`);
});

const ring = Array.from({ length: 700 }, (_, index) => rotateAround(up, east, (index / 700) * 2 * Math.PI));
const route = routeThrough(ring);

test('when the little one comes near, the great one stops for as long as the song, turns to it, and walks on as before', () => {
  const pair = createGiantPair(asset, { ...flat, waterRadius: PLANET.radius - 5 }, route);
  const [giant, opposite] = [pair.giants[0]!, pair.giants[1]!];
  const meetings = createMeetings(LASTS);
  const little = scale(normalize(add(route.at(60).up, scale(route.at(60).right, 40 / PLANET.radius))), PLANET.radius + 1);
  const solid = asset.bones.flatMap(({ limb }, bone) => (limb === 'body' || limb === 'leg' ? [bone] : []));
  let before: PlacedGiant | undefined;
  let [stood, met, longest, speed] = [0, 0, 0, giantSpeed];
  for (let second = 0; second < 110; second += STEP) {
    const meeting = meetings.step(little, pair.giants.map((each) => ({ middle: each.middle(), beak: each.beak() })), STEP);
    met += meeting ? STEP : 0;
    if (meeting) assert.ok(distanceBetween(meeting.big, meeting.little) < LISTENING.duet.near, `the world was not whole in its hush at ${second.toFixed(1)} s`);
    pair.attend(meeting ? meeting.little : null);
    const was = giant.travelled();
    pair.step(STEP, () => STILL_AIR, [little]);
    const now = giant.placed()!;
    const pace = (giant.travelled() - was) / STEP;
    if (before) for (const bone of solid) assert.ok(distanceBetween(before.places[bone]!, now.places[bone]!) < 0.8, `${asset.bones[bone]!.name} jumped at ${second.toFixed(1)} s`);
    assert.ok(Math.abs(pace - speed) < giantSpeed * 0.02, `his pace jumped at ${second.toFixed(1)} s`);
    longest = pace === 0 ? longest + STEP : longest;
    stood = Math.max(stood, giant.stands());
    [before, speed] = [now, pace];
    assert.ok(dot(normalize(giant.middle()), normalize(opposite.middle())) < -1 + 1e-9, 'the two are no longer opposite');
  }
  assert.ok(Math.abs(met - LASTS) < 0.1, `they met for ${met.toFixed(1)} s`);
  assert.equal(stood, 1);
  assert.ok(longest > LASTS - 2 * GIANT_REST.slowsSeconds && longest < LASTS + 5, `he stood for ${longest.toFixed(1)} s`);
  assert.ok(Math.abs(speed - giantSpeed) < 1e-3, 'he did not walk on');
});

test('they meet again only after they have parted, and nobody sings alone', () => {
  const meetings = createMeetings(LASTS);
  const at = (metres: number): Vec3 => scale(rotateAround(up, east, metres / PLANET.radius), PLANET.radius);
  const great = [{ middle: scale(up, PLANET.radius + GIANT.height / 2), beak: scale(up, PLANET.radius + 55) }];
  const during = (metres: number, seconds: number): number => Array.from({ length: Math.round(seconds) }, () => (meetings.step(at(metres), great, 1) ? 1 : 0)).reduce<number>((sum, one) => sum + one, 0);
  assert.equal(during(GIANT_MEETING.within + 5, 10), 0);
  assert.equal(during(50, 200), LASTS);
  assert.equal(during(GIANT_MEETING.partsBeyond + 5, 5), 0);
  assert.equal(during(50, 200), LASTS);
  assert.equal(meetings.step(null, great, 1), null);
  assert.equal(singingShare({ secondsIn: 0, lasts: LASTS }), 0);
  assert.equal(singingShare({ secondsIn: LASTS / 2, lasts: LASTS }), 1);
  assert.equal(singingShare({ secondsIn: LASTS, lasts: LASTS }), 0);
});

test('on a slope it comes to rest beside him as it does on flat ground', () => {
  const slope: Ground = { under: (direction) => ({ radius: PLANET.radius + 0.5 * dot(direction, east) * PLANET.radius }) };
  const { pet, friend } = companionOn(slope);
  walkTo({ pet, friend }, () => slope, spot(slope, 6), 1.4);
  stay({ pet, friend }, 4);
  let metres = 0;
  let was = pet.at()!;
  stay({ pet, friend, each: () => {
    metres += distanceBetween(was, pet.at()!);
    was = pet.at()!;
  } }, 2);
  assert.ok(metres < 0.01, `it went on for ${metres.toFixed(2)} m while he stood still`);
});
