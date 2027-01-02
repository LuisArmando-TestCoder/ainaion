/** @central Small things that one person moves lie there for everybody: for those who watch, for whoever comes later, and for a room where two reach for the same cup. Lines and clocks are made up here, so nothing waits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, EASY_HANDS, UNDRESSED } from '../src/engine/body/index.ts';
import { createGathering, createRelay, type Dial, type Gathering, NO_PUSH, type Own, RELAY, type SharedThing, thingsIn, thingsRow, type ThingsHere } from '../src/engine/net/index.ts';

const FRAME = 1 / 60;
const THINGS = 60;
const own: Own = { person: () => ({ isShown: true, isAfoot: true, body: 'female', pose: BODIES.female.rest, hands: EASY_HANDS, forward: [0, 0, 1], headTurn: 0, chestSwell: 0, frame: 0 }), frame: 0, at: BODIES.female.rest.pelvis, forward: [0, 0, 1], isAfoot: true, pushed: NO_PUSH, isPilot: false, belongings: { way: undefined, board: undefined, burning: 0, outfit: UNDRESSED }, looksAt: undefined };

function table() {
  const lies: SharedThing[] = Array.from({ length: THINGS }, (_, thing) => ({ thing, at: [thing * 100, 700, 0], turn: 0 }));
  const here: ThingsHere = { lying: () => [...lies], place: (things) => things.forEach((one) => (lies[one.thing] = one)) };
  return { here, put: (thing: number, x: number) => (lies[thing] = { thing, at: [x, 700, 5], turn: 9 }), x: (thing: number) => lies[thing]!.at[0] };
}

function house() {
  let clock = 0;
  const relay = createRelay(() => clock);
  const dial: Dial = (ears) => {
    const seat = relay.enter({ isClear: () => true, say: ears.heard, close: ears.closed })!;
    queueMicrotask(ears.opened);
    return { isClear: () => true, say: seat.hear, close: seat.leave };
  };
  const pass = async (seconds: number, people: readonly Gathering[], each = (): void => undefined): Promise<void> => {
    for (let step = 0; step < seconds / FRAME; step++) {
      clock += FRAME;
      each();
      people.forEach((one) => one.step(own, FRAME));
      if (step % (60 / RELAY.ticksPerSecond) === 0) relay.tick();
      await Promise.resolve();
    }
  };
  const visit = () => {
    const things = table();
    return { ...things, gathering: createGathering(dial, undefined, things.here) };
  };
  return { pass, visit };
}

test('things come out of the wire as they went in, and a number that no thing has is refused', () => {
  const things: readonly SharedThing[] = [{ thing: 0, at: [1, -2, 3], turn: -4 }, { thing: 7, at: [5, 6, 7], turn: 8 }];
  assert.deepEqual(thingsIn(thingsRow(things)), things);
  assert.equal(thingsIn(thingsRow([{ thing: 99_999, at: [0, 0, 0], turn: 0 }])), undefined);
  assert.equal(thingsIn(thingsRow([{ thing: 1, at: [2e9, 0, 0], turn: 0 }])), undefined);
});

test('what one puts down lies there for the others, and comes home when it is put back', async () => {
  const { pass, visit } = house();
  const [one, two] = [visit(), visit()];
  const both = [one.gathering, two.gathering];
  await pass(2, both);
  one.put(3, 1234);
  await pass(1, both);
  assert.equal(two.x(3), 1234);
  two.put(3, 300);
  await pass(1, both);
  assert.equal(one.x(3), 300);
});

test('whoever comes later finds every thing where it was put, also by somebody who was alone', async () => {
  const { pass, visit } = house();
  const first = visit();
  for (let thing = 0; thing < THINGS; thing++) first.put(thing, 5000 + thing);
  await pass(3, [first.gathering]);
  const late = visit();
  await pass(3, [first.gathering, late.gathering]);
  for (let thing = 0; thing < THINGS; thing++) assert.equal(late.x(thing), 5000 + thing);
});

test('two who move one thing at once end with it in one place', async () => {
  const { pass, visit } = house();
  const [one, two] = [visit(), visit()];
  const both = [one.gathering, two.gathering];
  await pass(2, both);
  one.put(5, 1111);
  two.put(5, 2222);
  await pass(2, both);
  assert.equal(one.x(5), two.x(5));
});

test('a thing that is carried moves on smoothly for whoever watches', async () => {
  const { pass, visit } = house();
  const [one, two] = [visit(), visit()];
  const both = [one.gathering, two.gathering];
  await pass(2, both);
  let x = 100;
  let longest = 0;
  one.put(1, x);
  await pass(1, both);
  let before = two.x(1);
  await pass(2, both, () => {
    one.put(1, (x += 23));
    longest = Math.max(longest, Math.abs(two.x(1) - before));
    before = two.x(1);
  });
  await pass(1, both);
  assert.equal(two.x(1), x);
  assert.ok(longest < 23 * 3, `${longest} mm in one frame`);
});
