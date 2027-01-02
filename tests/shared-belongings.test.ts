/** @central What a person has with them reaches the others: the hoverboard under the feet, how they burn, and the colour that only the relay may give. Lines and clocks are made up here, so nothing waits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardOnThisSide, boardRowOf, boardToShare } from '../src/app/shared-boards.ts';
import { halvesOf } from '../src/app/half-through.ts';
import { BODIES, EASY_HANDS, outfitWith, UNDRESSED } from '../src/engine/body/index.ts';
import { add, distanceBetween, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { type Belongings, belongingsIn, belongingsRow, carriedPerson, createGathering, createRelay, type Dial, NO_BELONGINGS, NO_PUSH, type Own, type Person, RELAY, type SharedBoard } from '../src/engine/net/index.ts';
import { mouthOn, passageThrough, type PortalPair } from '../src/engine/world/index.ts';

const FRAME = 1 / 60;
const { rest } = BODIES.female;
const riderAt = (x: number): Person => ({ isShown: true, isAfoot: false, body: 'female', pose: Object.fromEntries(Object.entries(rest).map(([joint, at]) => [joint, add(at, [x, 900, 0])])) as unknown as Person['pose'], hands: EASY_HANDS, forward: [0, 0, 1], headTurn: 0, chestSwell: 0, frame: 0 });
const boardUnder = ({ pose: { pelvis } }: Person): SharedBoard => ({ at: add(pelvis, [0.05, -0.95, 0.1]), turn: [0, Math.SQRT1_2, 0, Math.SQRT1_2] });
const ownOf = (person: Person, belongings: Belongings): Own => ({ person: () => person, frame: 0, at: person.pose.pelvis, forward: person.forward, isAfoot: false, pushed: NO_PUSH, isPilot: false, belongings, looksAt: undefined });

test('what somebody has with them comes out of the wire as it went in, and nonsense is nothing', () => {
  const person = riderAt(3);
  const { pelvis } = person.pose;
  const row = belongingsRow({ way: undefined, board: boardUnder(person), burning: 268_435_455, outfit: outfitWith(UNDRESSED, 'poncho', true) }, pelvis);
  const told = belongingsIn(row, pelvis);
  assert.ok(distanceBetween(told.board!.at, boardUnder(person).at) < 0.002);
  told.board!.turn.forEach((part, index) => assert.ok(Math.abs(part - boardUnder(person).turn[index]!) < 1e-3));
  assert.equal(told.burning, 268_435_455);
  assert.deepEqual([...told.outfit], ['poncho']);
  assert.deepEqual(belongingsIn(NO_BELONGINGS, pelvis), { way: undefined, board: undefined, burning: 0, outfit: UNDRESSED });
  const nonsense = belongingsIn(new Int32Array(row.length).fill(-2_000_000_000).with(18, 1), pelvis);
  assert.deepEqual(nonsense, { way: undefined, board: undefined, burning: 0, outfit: UNDRESSED });
});

test('a ridden board stays under the feet of the rider for whoever watches, and is gone when it is put away', async () => {
  let clock = 0;
  const relay = createRelay(() => clock);
  const dialAs = (colour: number): Dial => (ears) => {
    const seat = relay.enter({ isClear: () => true, say: ears.heard, close: ears.closed }, colour)!;
    queueMicrotask(ears.opened);
    return { isClear: () => true, say: seat.hear, close: seat.leave };
  };
  const [rides, watches] = [createGathering(dialAs(11)), createGathering(dialAs(22))];
  let x = 0;
  let rider = riderAt(x);
  let isOut = true;
  const pass = async (seconds: number, seen: (person: Person) => void = () => undefined): Promise<void> => {
    for (let step = 0; step < seconds / FRAME; step++) {
      clock += FRAME;
      rider = riderAt((x += 15 * FRAME));
      rides.step(ownOf(rider, { way: undefined, board: isOut ? boardUnder(rider) : undefined, burning: 5, outfit: UNDRESSED }), FRAME);
      watches.step(ownOf(riderAt(5), { way: undefined, board: undefined, burning: 0, outfit: UNDRESSED }), FRAME);
      if (step % (60 / RELAY.ticksPerSecond) === 0) relay.tick();
      await Promise.resolve();
      watches.others().forEach(seen);
    }
  };
  await pass(1.5);
  await pass(1, (person) => assert.ok(distanceBetween(sub(person.board!.at, person.pose.pelvis), sub(boardUnder(person).at, person.pose.pelvis)) < 0.01));
  assert.equal(watches.others()[0]!.colour, 11);
  assert.equal(watches.others()[0]!.burning, 5);
  assert.equal(rides.others()[0]!.colour, 22);
  isOut = false;
  await pass(1);
  assert.equal(watches.others()[0]!.board, undefined);
});

test('a board goes through a door with its rider, and lies on one side of it', () => {
  const pair: PortalPair = { near: mouthOn([0, 900, 0], [0, 900, 10]), far: mouthOn([0, 0, 4200], [10, 0, 4200]) };
  const passage = passageThrough(pair.near, pair.far);
  const person = riderAt(0);
  const shift = add(sub(add(pair.near.origin, scale(pair.near.normal, pair.near.mouth! + 0.05)), person.pose.pelvis), [0, 0, 0]);
  const pose = Object.fromEntries(Object.entries(person.pose).map(([joint, at]) => [joint, add(at, shift)])) as unknown as Person['pose'];
  const rider = { ...person, pose, board: boardUnder({ ...person, pose }) };
  const { board } = carriedPerson(rider, passage);
  assert.ok(distanceBetween(board!.at, passage.point(rider.board.at)) < 1e-9);
  const halves = halvesOf(rider, [pair]);
  assert.equal(halves.length, 2);
  assert.equal(halves.filter((half) => boardOnThisSide(half)).length, 1);
});

test('the row that is drawn and the board that is told are the same', () => {
  const board: SharedBoard = { at: [1, 2, 3] satisfies Vec3, turn: [0, 0.6, 0, 0.8] };
  const back = boardToShare(boardRowOf(board));
  assert.deepEqual(back.at, board.at);
  back.turn.forEach((part, index) => assert.ok(Math.abs(part - board.turn[index]!) < 1e-6));
});
