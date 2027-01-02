/** @central The round mouths of wormholes: light keeps its way where nothing bends it, turns ever more toward the rim, and at the surface goes exactly where a walker goes, so nothing jumps in a crossing. A ball is entered from every side and always left facing outward. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLOBES, isFrontsTurn, MOUTH_RESTS, restsAfterTurn, sizeShare } from '../src/engine/gpu/mouth-pass.ts';
import { MOUTH_WGSL } from '../src/engine/gpu/shaders/mouth.wgsl.ts';
import { add, distanceBetween, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { crossingOf, opened } from '../src/engine/world/portal-crossing.ts';
import { doorwaysOf, eyeKeptOutside, eyeThroughOpening, footOf, inPortal, passageThrough, placeIn, type Portal, PORTAL } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { bendingTable, bentAt, farLook, finestSeen, gluing, mouthOn, reachOf, RING, ringShown, ringTurn, WORMHOLE } from '../src/engine/world/wormhole.ts';

const mouthAt = (direction: Vec3, toward: Vec3): Portal => {
  const ground = scale(normalize(direction), PLANET.radius);
  return mouthOn(ground, add(ground, toward));
};
const near = mouthAt([0, 1, 0], [0, 0, 1]);
const far = mouthAt([1, 0.2, 0.3], [0, 1, 0.4]);
const pair = { near, far };
const table = bendingTable();
const BEARINGS = Array.from({ length: 16 }, (_, at) => (at / 16) * Math.PI * 2);
const IMPACTS = [0.1, 0.3, 0.5, 0.7, 0.9, 0.97, 0.99, 0.999];
const outwardAt = (portal: Portal, bearing: number): Vec3 => rotateAround(portal.normal, portal.up, bearing);
const feetAt = (portal: Portal, bearing: number, metres: number): Vec3 => add(footOf(portal), scale(outwardAt(portal, bearing), metres));

test('a mouth is a ball that sinks a little into the ground, wide enough to walk into', () => {
  assert.equal(near.mouth, WORMHOLE.radius);
  assert.ok(Math.abs(length(near.origin) - PLANET.radius - WORMHOLE.middleAbove) < 1e-9);
  assert.ok(WORMHOLE.radius > WORMHOLE.middleAbove && 2 * Math.sqrt(WORMHOLE.radius ** 2 - WORMHOLE.middleAbove ** 2) > PORTAL.walkerWide);
});

test('a ball is entered from every side, and whoever goes in comes out of the other one facing outward', () => {
  for (const bearing of BEARINGS) {
    const [before, after] = [feetAt(near, bearing, WORMHOLE.radius + 0.1), feetAt(near, bearing, WORMHOLE.radius - 0.1)];
    const crossing = crossingOf(pair, before, after);
    assert.ok(crossing && crossing.entry.origin === near.origin && crossing.exit.origin === far.origin);
    const { point, direction } = passageThrough(crossing.entry, crossing.exit);
    const arrived = point(after);
    const outward = sub(arrived, footOf(far));
    assert.ok(Math.abs(length(outward) - WORMHOLE.radius - 0.1) < 1e-6);
    assert.ok(dot(normalize(outward), direction(scale(outwardAt(near, bearing), -1))) > 1 - 1e-9);
    assert.equal(crossingOf(pair, arrived, point(feetAt(near, bearing, WORMHOLE.radius - 0.4))), null, 'walking on does not lead back');
  }
});

test('a step beside the ball leads nowhere', () => {
  const past = (metres: number): Vec3 => add(feetAt(near, 0, metres), scale(near.right, WORMHOLE.radius + 0.6));
  for (let metres = 3; metres > -3; metres -= 0.2) assert.equal(crossingOf(pair, past(metres), past(metres - 0.2)), null);
});

test('light turns ever more the closer it falls to the rim, and circles it many times', () => {
  const turns = IMPACTS.map((impact) => bentAt(table, Math.asin(impact / 6), 6, 1).turn);
  turns.slice(1).forEach((turn, at) => assert.ok(turn > turns[at]!));
  assert.ok(turns.at(-1)! > 2 * Math.PI);
  const around = [1.001, 1.01, 1.1, 1.3, 1.6, 2].map((impact) => bentAt(table, Math.asin(impact / 6), 6, 1).turn);
  around.slice(1).forEach((turn, at) => assert.ok(turn < around[at]!));
  assert.equal(bentAt(table, Math.asin((WORMHOLE.bendsUntil + 0.01) / 6), 6, 1).turn, 0);
});

test('without a flare the bending is that of a bare tunnel: light outside goes straight', () => {
  const bare = bendingTable(1e-4);
  assert.ok(bentAt(bare, Math.asin(1.2 / 6), 6, 1).turn < 0.01);
  assert.ok(Math.abs(bentAt(bare, Math.asin(0.5 / 6), 6, 1).turn - (2 * Math.asin(0.5) - Math.asin(0.5 / 6) + WORMHOLE.tunnel * Math.tan(Math.asin(0.5)))) < 0.01);
});

test('at the surface light goes exactly where a walker goes', () => {
  assert.equal(reachOf(0), 0);
  const eye = add(near.origin, scale(near.normal, WORMHOLE.radius));
  const [facing] = doorwaysOf(pair, eye);
  const { direction } = passageThrough(facing!.entry, facing!.exit);
  const glued = gluing(near, far);
  for (const angle of [0.1, 0.5, 1, 1.4]) {
    const across = normalize(add(near.right, scale(near.up, 0.6)));
    const ray = add(scale(near.normal, -Math.cos(angle)), scale(across, Math.sin(angle)));
    const { isThrough, place, turn } = bentAt(table, angle, 1, 0);
    assert.ok(isThrough && Math.abs(place) < 1e-9);
    const seen = add(scale(glued(near.normal), Math.cos(turn)), scale(glued(across), Math.sin(turn)));
    assert.ok(distanceBetween(seen, direction(ray)) < 1e-9);
  }
});

test('the look beyond begins where the camera will be once it has crossed', () => {
  const eye = add(near.origin, scale(near.normal, WORMHOLE.radius));
  const forward = normalize(add(scale(near.normal, -1), scale(near.right, 0.3)));
  const [facing] = doorwaysOf(pair, eye);
  const passage = passageThrough(facing!.entry, facing!.exit);
  const look = farLook(table, near, far, WORMHOLE.radius, eye, forward, 0);
  assert.ok(distanceBetween(look.eye, passage.point(eye)) < 1e-6 && distanceBetween(look.forward, passage.direction(forward)) < 1e-6);
  assert.ok(Math.abs(look.turns - 1) < 1e-6);
});

test('an eye beside a ball stays out of it, and an opening ball grows from its middle', () => {
  assert.ok(distanceBetween(eyeKeptOutside(near, add(near.origin, scale(near.right, 1))), near.origin) > WORMHOLE.radius);
  const outside = add(near.origin, scale(near.right, 3));
  assert.equal(eyeKeptOutside(near, outside), outside);
  const half = opened({ ...near, openness: 0.5 });
  assert.equal(half.origin, near.origin);
  assert.ok(half.mouth! > 0 && half.mouth! < WORMHOLE.radius);
});

test('a globe once drawn is not renewed while somebody crosses, and a small mouth asks for a small picture', () => {
  assert.ok([0, 1, 5, 100].every((since) => isFrontsTurn(since, 0, true)) && !isFrontsTurn(0, 2 * GLOBES.faces, true));
  assert.ok(!isFrontsTurn(GLOBES.firstEvery, 1, false) && isFrontsTurn(GLOBES.firstEvery, 0, false) && !isFrontsTurn(GLOBES.renewsEvery, 0, false));
  assert.deepEqual([1, 0.4, 0.1].map(sizeShare), [1, 0.5, 0.25]);
});

test('a mouth is drawn as often as it is large, and in every picture once somebody crosses it', () => {
  const turnsIn = (pictures: number, spans: number): number => Math.ceil(pictures / (1 + restsAfterTurn({ spans, isUrgent: false })));
  assert.deepEqual([2, MOUTH_RESTS.noneFrom, 0.16, 0.08, 0.001].map((spans) => turnsIn(60, spans)), [60, 60, 30, 15, 10]);
  assert.equal(restsAfterTurn({ spans: 0.001, isUrgent: true }), 0);
});

test('the picture bends light by the same measures as the world', () => {
  for (const measure of [WORMHOLE.tunnel, WORMHOLE.bendsUntil, WORMHOLE.bendsLessFrom, WORMHOLE.middleAbove, RING.width, RING.turnsAtRim]) assert.ok(MOUTH_WGSL.includes(measure.toFixed(4)));
});

test('at the rim both worlds bend by one mirrored curve, and the ring has left the picture before the eye steps through', () => {
  for (const inside of [0.99, 0.9, 0.75, 0.62]) assert.ok(Math.abs(ringTurn(inside) - ringTurn(1 / inside)) < 1e-12 && ringTurn(inside) > 0, `mirrored at ${inside}`);
  assert.ok(ringTurn(0.8) < ringTurn(0.9) && ringTurn(0.9) < ringTurn(0.999), 'it bends more the nearer the rim');
  assert.equal(ringTurn(0.5), 0, 'the middle, where he walks, stays clear');
  assert.ok(Math.exp(RING.width) < WORMHOLE.bendsUntil, 'the whole ring is followed');
  assert.deepEqual([ringShown(1, 1), ringShown(0, 3), ringShown(1, 3)], [0, 0, 1]);
});

test('light circles the mouth as in the published table of the pictures at the rim', () => {
  const lensing = 0.05 / 1.42953;
  const table = bendingTable(lensing);
  const x = 12 / (Math.PI * lensing);
  const away = 1 + lensing * (x * Math.atan(x) - 0.5 * Math.log(1 + x * x));
  const published = [[1, 6.5, 1.5, 0.24], [4, 3.9, 2.3, 1.1], [8, 2.5, 2, 1.4]] as const;
  for (const [tunnel, ...thick] of published) {
    const swept = (angle: number): number => {
      const { place } = bentAt(table, angle, away, 1);
      const meets = Math.asin(away * Math.sin(angle));
      return place + meets - angle + (tunnel - WORMHOLE.tunnel) * Math.tan(meets);
    };
    let inner = 0;
    thick.forEach((degrees, picture) => {
      let [low, high] = [0, Math.asin(1 / away) * (1 - 1e-13)];
      for (let step = 0; step < 60; step++) {
        const middle = (low + high) / 2;
        if (swept(middle) < (picture + 1) * Math.PI) low = middle;
        else high = middle;
      }
      const found = ((low - inner) * 180) / Math.PI;
      assert.ok(Math.abs(found - degrees) < 0.05 + degrees * 0.08, `picture ${picture + 1} through a tunnel of ${tunnel} is ${found.toFixed(2)} degrees thick, not ${degrees}`);
      inner = low;
    });
  }
});

test('from one pixel to the next no ray turns further than a pixel can show, so the rim does not flicker', () => {
  for (const away of [1.2, 2, 5, 15]) {
    const pixel = 0.0008;
    const finest = finestSeen(pixel * away);
    let last: number | undefined;
    for (let angle = 0; angle < Math.asin(1 / away); angle += pixel) {
      const { turn } = bentAt(table, angle, away, 1, finest);
      assert.ok(last === undefined || turn - last < 1.5 * WORMHOLE.mostTurnPerPixel, `${(turn - last!).toFixed(2)} in one pixel from ${away} radii`);
      last = turn;
    }
  }
});

test('looking away from the mouth the bending fades to nothing, without an edge, however near one stands', () => {
  for (const away of [1.02, 1.3, 2, 3, 8]) {
    let last = 0;
    for (let angle = Math.PI / 2; away * Math.sin(angle) > 1.2 && angle > 0; angle -= 0.002) {
      const { turn } = bentAt(table, angle, away, 1);
      assert.ok(Math.abs(turn - last) < 0.02, `an edge of ${(turn - last).toFixed(3)} at ${angle.toFixed(2)} from ${away} radii`);
      last = turn;
    }
  }
});

test('a camera following a jump through a mouth keeps its height, and still goes through near the middle', () => {
  const door = doorwaysOf({ near, far }, add(near.origin, scale(near.normal, 6)))[0]!.entry;
  const jumping = placeIn(door, [0.3, 1.2, -0.5]);
  const behind = placeIn(door, [0.2, 0.6, 4.5]);
  const followed = eyeThroughOpening(door, jumping, behind);
  assert.ok(distanceBetween(followed, behind) < 0.05, `thrown ${distanceBetween(followed, behind).toFixed(2)} m aside while the eye is still far before the mouth`);
  const landed = placeIn(door, [0.3, 0, -5]);
  for (const ahead of [2, 1, 0.5, 0.1, 0.01]) {
    const eye = eyeThroughOpening(door, landed, placeIn(door, [1.5, 1.4, ahead]));
    const [across, above] = inPortal(door, eye);
    const room = PORTAL.eyeMouthRoom + ahead + 0.35;
    assert.ok(Math.abs(across) <= room && Math.abs(above) <= room, `${ahead} m before the mouth the eye is ${across.toFixed(2)} aside and ${above.toFixed(2)} above its middle`);
  }
});
