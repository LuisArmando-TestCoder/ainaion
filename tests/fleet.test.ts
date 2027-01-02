import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFleet, FLEET } from '../src/app/fleet.ts';
import { BODIES, EASY_HANDS, UNDRESSED } from '../src/engine/body/index.ts';
import { add, distanceBetween, type Vec3 } from '../src/engine/math/index.ts';
import { createGathering, createRelay, type Dial, NO_PUSH, type Own, PERSON_FIELDS, personIn, RELAY, rowOf, type Person, type Vessel } from '../src/engine/net/index.ts';
import { FIRST_PLANET, rootSpace, spacePlace, volunaAt } from '../src/engine/world/index.ts';
import { starMapOf, frameNumber } from '../src/game/space.ts';

const FRAME = 1 / 60;
const map = starMapOf(FIRST_PLANET, volunaAt(rootSpace({ foot: [0, 430, 0], inward: [0, 0, 1] })));
const vesselAt = (at: Vec3, isFlown = true, planet: 'terra' | 'voluna' = 'terra'): Vessel => ({ frame: frameNumber(planet), at, turn: [0, 0.6, 0, 0.8], velocity: [130, 0, -40], spool: 1, throttle: 0.5, boost: 0, leap: 0, legs: 0, isFlown });
const personWith = (vessel?: Vessel): Person => ({ isShown: vessel === undefined, isAfoot: vessel === undefined, body: 'female', pose: BODIES.female.rest, hands: EASY_HANDS, forward: [0, 0, 1], headTurn: 0, chestSwell: 0, frame: 0, vessel });

test('a ship comes out of the wire as it went in, on the ground as between the planets', () => {
  for (const at of [[12.3456, 431.2, -7.75], [-1234567890.123, 987654321.987, 3.5]] satisfies Vec3[]) {
    const vessel = personIn(rowOf({ seconds: 1, person: personWith(vesselAt(at)) }))!.person.vessel!;
    assert.ok(distanceBetween(vessel.at, at) < 0.002);
    assert.ok(Math.abs(vessel.turn[1] - 0.6) < 1e-3);
    assert.ok(vessel.isFlown);
  }
  assert.equal(personIn(rowOf({ seconds: 1, person: personWith() }))!.person.vessel, undefined);
});

test('a ship whose numbers make no sense closes nobody but the one who said it', () => {
  const row = rowOf({ seconds: 1, person: personWith(vesselAt([0, 900, 0])) });
  for (const [from, value] of [[PERSON_FIELDS - 21, 9], [PERSON_FIELDS - 20, 99], [PERSON_FIELDS - 1, 2_000_000_000]] as const) {
    const wrong = new Int32Array(row);
    wrong[from] = value;
    assert.equal(personIn(wrong), undefined);
  }
});

test('whoever stands on the ground sees a ship go smoothly by, far beyond where people are seen', async () => {
  let clock = 0;
  const relay = createRelay(() => clock);
  const dial: Dial = (ears) => {
    const seat = relay.enter({ isClear: () => true, say: ears.heard, close: ears.closed })!;
    queueMicrotask(ears.opened);
    return { isClear: () => true, say: seat.hear, close: seat.leave };
  };
  const [stands, flies] = [createGathering(dial), createGathering(dial)];
  const own = (person: Person): Own => ({ person: () => person, frame: 0, at: person.pose.pelvis, forward: person.forward, isAfoot: person.isAfoot, pushed: NO_PUSH, isPilot: false, belongings: { way: undefined, board: undefined, burning: 0, outfit: UNDRESSED }, looksAt: undefined });
  let x = 2000;
  let longest = 0;
  let before: Vec3 | undefined;
  for (let step = 0; step < 6 / FRAME; step++) {
    clock += FRAME;
    x += 130 * FRAME;
    stands.step(own(personWith()), FRAME);
    flies.step(own(personWith(vesselAt([x, 900, 0]))), FRAME);
    if (step % (60 / RELAY.ticksPerSecond) === 0) relay.tick();
    await Promise.resolve();
    const at = stands.vessels()[0]?.vessel.at;
    if (step > 3 / FRAME && at && before) longest = Math.max(longest, distanceBetween(at, before));
    before = at;
  }
  assert.ok(before && Math.abs(before[0] - x) < 130 * 0.5);
  assert.ok(longest > 1 && longest < 130 * FRAME * 2.5, `${longest}`);
  assert.equal(stands.others().length, 0);
});

test('a ship over the other planet is a far contact and is not drawn, and one beside me is both', () => {
  const me: Vec3 = [0, 1400, 0];
  const others = [{ seat: 1, vessel: vesselAt([0, 9000, 0], true, 'voluna') }, { seat: 2, vessel: vesselAt([60, 1400, 0]) }];
  const fleet = createFleet(map, () => others, () => ({ planet: 'terra', at: me, inTheDeep: null }));
  assert.equal(fleet.pieces(me).length, 1);
  assert.ok(fleet.contacts()[0]!.metres > 3e9);
  assert.ok(Math.abs(fleet.contacts()[1]!.metres - 60) < 1e-6);
  const place = map.seenIn(spacePlace('voluna', [0, 9000, 0]), 'terra').at;
  const inTheDeep = createFleet(map, () => others, () => ({ planet: 'terra', at: me, inTheDeep: add(place, [300, 0, 0]) }));
  assert.equal(inTheDeep.pieces(me).length, 1);
  assert.ok(Math.abs(inTheDeep.contacts()[0]!.metres - 300) < 0.01);
});

test('no ship lands on another', () => {
  const fleet = createFleet(map, () => [{ seat: 1, vessel: vesselAt([0, 431, 0], false) }], () => ({ planet: 'terra', at: [0, 431, 0], inTheDeep: null }));
  assert.equal(fleet.leavesRoomAt('terra', [5, 431, 0]), false);
  assert.equal(fleet.leavesRoomAt('voluna', [5, 431, 0]), true);
  assert.equal(fleet.leavesRoomAt('terra', [FLEET.parksApart * 20, 431, 0]), true);
});
