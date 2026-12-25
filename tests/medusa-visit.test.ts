/** @central The medusas that visit the temple touch nothing: through the whole visit every body, from its bell to the tips of its arms, stays clear of everything that is built there, of the crown of the pink tree and of the others. They come and go by the main door, keep the hours of the hall's own clock, swim no faster than a medusa does, and a leap of the hour never drags one through the temple in plain sight. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { shownOf } from '../src/engine/gpu/medusa-pass.ts';
import { parseGiant } from '../src/engine/life/index.ts';
import { add, type Capsule, distanceBetween, dot, length, mix, nearestOn, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { bodyInHall, bodyOf, buildPlanet, createMedusaShoal, createMedusaVisit, DAY_SECONDS, fromShrine, hangsBelow, inShrine, liftAt, localClock, MEDUSA_DANCE, MEDUSA_FLOCKS, MEDUSA_VISIT, type Medusa, revealingTreeOf, REVEALING_TREE, shareShown, SHRINE, sunDirection, surfaceRadius, templeLidAt, templeOn, templePlace, templeVisitors, visitFrom, visitTo } from '../src/engine/world/index.ts';
import { stonesNear, templeTriangles } from './support/temple-stones.ts';

const planet = buildPlanet(7);
const temple = templeOn(planet)!;
const { shrine } = temple;
const HOUR = DAY_SECONDS / 24;
const LOOKS_EVERY = 0.25;
const LIVES = [0, 7.3, 21.9];
const CLEAR = 0.06;
const APART = 0.12;
const STEP = 1 / 60;
const FAR: Vec3 = fromShrine(shrine, [90, 0, 0]);
const SHARES = Array.from({ length: 10 }, (_, index) => index / 9);

const triangles = templeTriangles(temple, parseGiant(readFileSync('assets/giant.bin')));
const lidOf = (direction: Vec3): number => surfaceRadius(planet, direction) + templeLidAt(temple, direction);

const secondsAt = (hour: number): number => (((hour - localClock(shrine.up, 0).hour + 48) % 24) * HOUR);
const gathering = secondsAt(MEDUSA_VISIT.gathers);

function bodiesAt(now: number, life: number): readonly Capsule[] {
  return templeVisitors.map((visitor) => {
    const { at, axis } = bodyInHall(visitor, now, life);
    return bodyOf(visitor.medusa, add(at, scale(axis, visitor.medusa.radius * liftAt(life / visitor.medusa.beatSeconds + visitor.medusa.startsAt))), axis);
  });
}

const alongBody = ({ from, to }: Capsule): readonly Vec3[] => SHARES.map((share) => mix(from, to, share));

function ballsOf({ from, to, radius }: Capsule, medusa: Medusa): readonly { readonly at: Vec3; readonly radius: number }[] {
  const tips = add(from, scale(normalize(sub(to, from)), hangsBelow(medusa)));
  return SHARES.map((share) => ({ at: mix(from, tips, share), radius: radius * Math.min(1, 1.25 - share) }));
}

function everyLook(look: (bodies: readonly Capsule[], now: number) => void): void {
  for (const life of LIVES) for (let now = visitFrom; now < visitTo; now += LOOKS_EVERY) look(bodiesAt(now, life + now), now);
}

test('no visiting medusa is ever cut by the temple', () => {
  const metresTo = stonesNear(triangles, 0.7);
  let worst = { gap: Infinity, where: '' };
  everyLook((bodies, now) => bodies.forEach((body, index) => ballsOf(body, templeVisitors[index]!.medusa).forEach(({ at: point, radius }) => {
    const gap = metresTo(point) - radius;
    if (gap < worst.gap) worst = { gap, where: `medusa ${index} at ${point.map((value) => value.toFixed(2)).join(', ')}, ${now.toFixed(1)} s after gathering` };
  })));
  assert.ok(worst.gap > CLEAR, `${worst.gap.toFixed(3)} metres, ${worst.where}`);
});

test('they pass outside the crown of the pink tree and leave each other room', () => {
  const trunk = inShrine(shrine, revealingTreeOf(temple).at);
  let closest = { gap: Infinity, where: '' };
  everyLook((bodies, now) => bodies.forEach((body, index) => {
    for (const [front, , side] of [body.from, body.to]) assert.ok(Math.hypot(front - trunk[0], side - trunk[2]) > REVEALING_TREE.crownReach + body.radius, `medusa ${index} brushed the tree`);
    if (shareShown(templeVisitors[index]!, now) === 0) return;
    bodies.slice(index + 1).forEach((other, further) => {
      if (shareShown(templeVisitors[index + 1 + further]!, now) === 0 || distanceBetween(body.from, other.from) > 4) return;
      const gap = Math.min(...alongBody(body).map((point) => distanceBetween(point, nearestOn(other, point)))) - body.radius - other.radius;
      if (gap < closest.gap) closest = { gap, where: `medusas ${index} and ${index + 1 + further}, ${now.toFixed(1)} s after gathering` };
    });
  }));
  assert.ok(closest.gap > APART, `${closest.gap.toFixed(3)} metres, ${closest.where}`);
});

test('they come in and go out by the main door, and swim no faster than a medusa', () => {
  const { hall, door } = SHRINE;
  templeVisitors.forEach((visitor, index) => {
    let crossings = 0;
    let before = bodyInHall(visitor, visitFrom, 0).at;
    for (let now = visitFrom + 0.05; now < visitTo; now += 0.05) {
      const { at } = bodyInHall(visitor, now, now - visitFrom);
      assert.ok(distanceBetween(at, before) / 0.05 < MEDUSA_DANCE.fastest, `medusa ${index} raced`);
      if (at[0] < hall.front !== before[0] < hall.front) {
        crossings += 1;
        assert.ok(Math.abs(at[2]) < door.side && at[1] < door.tall, `medusa ${index} missed the door`);
      }
      before = at;
    }
    assert.equal(crossings, 2);
  });
});

test('by the clock of the hall they are over their cushions at 15:17, sit from 15:22 to 17:00 and are gone before 18:00', () => {
  const visit = createMedusaVisit(shrine, (seconds) => seconds, 0);
  const settledAt = (hour: number): readonly boolean[] => {
    visit.step(FAR, secondsAt(hour));
    return visit.poses(1).map(({ at, presence }) => {
      const [front, , side] = inShrine(shrine, at);
      return presence === 1 && SHRINE.cushions.hall.some(([f, s]) => Math.hypot(front - f, side - s) < 0.4);
    });
  };
  for (const hour of [MEDUSA_VISIT.gathers, MEDUSA_VISIT.settled, 16, MEDUSA_VISIT.leaves]) assert.ok(settledAt(hour).every(Boolean), `${hour}`);
  for (const hour of [18, 23, 3, 9, 14]) {
    settledAt(hour);
    assert.ok(visit.poses(1).every((pose) => shownOf(pose, sunDirection(secondsAt(hour))) === 0), `${hour}`);
  }
  const taken = templeVisitors.map((visitor) => bodyInHall(visitor, 60, 0).at).map(([front, , side]) => SHRINE.cushions.hall.findIndex(([f, s]) => Math.hypot(front - f, side - s) < 0.4));
  assert.equal(new Set(taken).size, SHRINE.cushions.hall.length - 1);
});

test('when the hour is dragged, whoever shows never leaps, and all end where the clock wants them', () => {
  let turned = 0;
  const visit = createMedusaVisit(shrine, (seconds) => gathering + seconds + turned, 0);
  let before = visit.poses(1);
  let life = 0;
  const pass = (seconds: number, dragged: number): void => {
    for (const until = life + seconds; life < until;) {
      life += STEP;
      turned += dragged * STEP;
      visit.step(FAR, life);
      const poses = visit.poses(1);
      poses.forEach((pose, index) => {
        const isSeen = Math.min(pose.presence!, before[index]!.presence!) > 0;
        assert.ok(!isSeen || distanceBetween(pose.at, before[index]!.at) / STEP <= MEDUSA_VISIT.leap.quickest + 1, `medusa ${index} leapt at ${life}`);
        assert.ok(Math.abs(length(pose.axis) - 1) < 1e-6 && Math.abs(dot(pose.axis, pose.side)) < 1e-6);
      });
      before = poses;
    }
  };
  pass(1, 0);
  pass(1.5, 90);
  pass(1, -200);
  pass(2, 0);
  turned -= 25;
  pass(2, 0);
  const wanted = templeVisitors.map((visitor) => bodyInHall(visitor, life + turned, life).at);
  visit.poses(1).forEach(({ at }, index) => assert.ok(distanceBetween(inShrine(shrine, at), wanted[index]!) < 0.1, `medusa ${index}`));
});

const WALKER_WIDE = 0.3;
const onHallFloor = (front: number, side: number): Vec3 => fromShrine(shrine, [front, 0, side]);
const fromGuest = (each: Vec3, guest: Vec3): readonly [number, number] => {
  const [[front, , side], [guestFront, , guestSide]] = [inShrine(shrine, each), inShrine(shrine, guest)];
  return [front - guestFront, side - guestSide];
};
const strolls: Readonly<Record<string, { readonly from: number; readonly seconds: number; readonly at: (life: number) => Vec3; readonly settles: number }>> = {
  'stands in the middle of the door': { from: -42, seconds: 40, at: () => onHallFloor(10, 0), settles: 0 },
  'stands on one side of the door': { from: -42, seconds: 40, at: () => onHallFloor(9.8, 0.6), settles: 0 },
  'waits in the aisle': { from: -42, seconds: 40, at: () => onHallFloor(3.6, 0.5), settles: 0 },
  'sits down where a medusa sits': { from: 20, seconds: 10, at: () => onHallFloor(1.2, -1.3), settles: 2.5 },
  'walks among those who sit': { from: 20, seconds: 24, at: (life) => onHallFloor(2.8 - 2.6 * Math.sin(life * 0.5), 2 * Math.sin(life * 0.37)), settles: 2 },
  'walks out with them': { from: 103, seconds: 40, at: (life) => onHallFloor(Math.min(13.5, 1 + life * 0.8), 0.2), settles: 2 },
};

Object.entries(strolls).forEach(([what, { from, seconds, at, settles }]) =>
  test(`when the player ${what}, they slip aside, touch nobody and nothing, and go on`, () => {
    const metresTo = stonesNear(triangles, 0.7);
    const visit = createMedusaVisit(shrine, (life) => gathering + from + life, 0);
    const turns = templeVisitors.map(() => 0);
    let nearest = { gap: Infinity, where: '' };
    let stones = { gap: Infinity, where: '' };
    let before = visit.poses(1);
    for (let life = STEP, step = 0; life < seconds; life += STEP, step++) {
      const guest = at(life);
      const up = normalize(guest);
      const being: Capsule = { from: add(guest, scale(up, WALKER_WIDE)), to: add(guest, scale(up, MEDUSA_DANCE.walker.tall - WALKER_WIDE)), radius: WALKER_WIDE };
      visit.step(guest, life);
      const poses = visit.poses(1);
      poses.forEach((pose, index) => {
        if (pose.presence === 0) return;
        const [[a, b], [c, d]] = [fromGuest(before[index]!.at, at(life - STEP)), fromGuest(pose.at, guest)];
        if (Math.hypot(c, d) < 2.5) turns[index]! += Math.atan2(a * d - b * c, a * c + b * d);
        if (step % 6 !== 0 || life < settles) return;
        for (const ball of ballsOf(bodyOf(templeVisitors[index]!.medusa, pose.at, pose.axis), templeVisitors[index]!.medusa)) {
          const gap = distanceBetween(ball.at, nearestOn(being, ball.at)) - ball.radius - being.radius;
          if (gap < nearest.gap) nearest = { gap, where: `medusa ${index} at ${life.toFixed(1)} s` };
          const clear = metresTo(inShrine(shrine, ball.at)) - ball.radius;
          if (clear < stones.gap) stones = { gap: clear, where: `medusa ${index} at ${life.toFixed(1)} s, ${inShrine(shrine, ball.at).map((value) => value.toFixed(2)).join(', ')}` };
        }
      });
      before = poses;
    }
    assert.ok(nearest.gap > 0, `${nearest.gap.toFixed(3)} metres from the player, ${nearest.where}`);
    assert.ok(stones.gap > 0, `${stones.gap.toFixed(3)} metres from the temple, ${stones.where}`);
    turns.forEach((turn, index) => assert.ok(Math.abs(turn) < 1.7 * Math.PI, `medusa ${index} went round the player, ${turn.toFixed(1)}`));
  }),
);

test('they return to their cushions when the player has gone, and a kept moment leads back to the same place', () => {
  const visit = createMedusaVisit(shrine, (seconds) => gathering + 20 + seconds, 0);
  for (let life = STEP; life < 6; life += STEP) visit.step(onHallFloor(1.2, -1.3), life);
  const restore = visit.keep();
  const kept = visit.poses(1).map(({ at }) => at);
  for (let life = 6; life < 12; life += STEP) visit.step(FAR, life);
  visit.poses(1).forEach(({ at }, index) => assert.ok(distanceBetween(inShrine(shrine, at), bodyInHall(templeVisitors[index]!, 32, 12).at) < 0.15));
  restore();
  visit.poses(1).forEach(({ at }, index) => assert.ok(distanceBetween(at, kept[index]!) < 1e-9));
});

test('the lid over the temple holds all that is built there', () => {
  for (const triangle of triangles) for (const corner of triangle) {
    const at = fromShrine(shrine, corner);
    assert.ok(length(at) < lidOf(normalize(at)), `${corner.map((value) => value.toFixed(1)).join(', ')} stands out`);
  }
});

test('a flock of the night that has to cross the mountain swims over the temple', () => {
  const [near, beyond] = [-1, 1].map((side) => templePlace(temple, [0, 0, side * 130])) as [Vec3, Vec3];
  const night = scale(normalize(near), -1);
  const shoal = createMedusaShoal(MEDUSA_FLOCKS.slice(0, 2), { skyline: (direction) => Math.max(surfaceRadius(planet, direction), lidOf(direction)), closed: [], sunAt: () => night }, near, 0);
  let crossed = 0;
  for (let seconds = STEP * 3; seconds < 150; seconds += STEP * 3) {
    shoal.step(beyond, seconds);
    shoal.poses(1).forEach(({ at, axis }, index) => {
      const body = bodyOf(shoal.medusas[index]!, at, axis);
      if (length(at) < lidOf(normalize(at))) assert.fail(`medusa ${index} sank into the temple at ${seconds.toFixed(1)}`);
      if (distanceBetween(at, shrine.floor) < 60) crossed += 1;
      assert.ok(length(body.to) - body.radius > surfaceRadius(planet, normalize(body.to)));
    });
  }
  assert.ok(crossed > 0);
});
