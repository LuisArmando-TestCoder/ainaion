import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FINGER_FLESH } from '../src/engine/body/hand-rig.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { handSpace, PINCHING } from '../src/engine/body/book-grip.ts';
import { fleshed } from '../src/engine/body/grip.ts';
import { WRIST_AT_REST } from '../src/engine/body/hands.ts';
import type { Side } from '../src/engine/body/anatomy.ts';
import { foundIn, placedBy } from '../src/engine/math/pose.ts';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOOK_CARRYING, IN_HANDS, newHeldBookRow, PAGE_TURNING } from '../src/engine/physics/index.ts';
import { CHAPTER_SIGNS, BOOK, heldBook, leavesBent, pagePoint } from '../src/engine/world/index.ts';
import { boneDualQuaternions, skinVertex } from '../src/engine/body/skinning.ts';
import { furthestJump, mesa, mostForced, type Outing, outing, STEP, TRUNK_SKIN, UP } from './support/glider-outing.ts';

const FLAT = mesa(0);
const NEXT_TO = 1.6;
type Each = (out: Outing) => void;

const live = (out: Outing, seconds: number, forward = 0, each: Each = () => undefined): void => {
  for (let spent = 0; spent < seconds; spent += STEP) {
    out.simulation.step({ forward, turn: 0 }, STEP);
    each(out);
  }
};

function withBook(): Outing {
  const out = outing(0, FLAT);
  live(out, 0.5);
  const { position, forward } = out.simulation.walker();
  assert.ok(out.simulation.takeBook({ pose: { at: add(position, add(scale(UP, 1.35), scale(forward, NEXT_TO))), turn: [0, 0, 0, 1], size: 1 }, open: 1, sheet: 2 }));
  live(out, 1.8);
  out.simulation.book.give({ isBound: true, sheet: 2, chapters: CHAPTER_SIGNS });
  return out;
}

function reading(): Outing {
  const out = withBook();
  assert.ok(out.simulation.turnReading());
  live(out, 1.6);
  assert.equal(out.simulation.book.stage(), 'reading');
  return out;
}

const right = ({ simulation }: Outing): Vec3 => scale(frameOf(simulation.body(), 'pelvis').right, -1);
const rowOf = ({ simulation }: Outing) => heldBook(simulation.book.pack(newHeldBookRow(), 1));

function pinchedAt({ simulation }: Outing, side: Side): Vec3 {
  const { wrist, hand } = { wrist: simulation.body()[`wrist${side}`], hand: simulation.body()[`hand${side}`] };
  const { shape, palm } = simulation.hands()[side];
  const space = handSpace({ wrist, fingers: normalize(sub(hand, wrist)), palm }, side);
  const under = fleshed('index', shape)[2]!.to;
  return space.toWorld(sub(add(under, scale(PINCHING().thumbward, FINGER_FLESH.index[2])), WRIST_AT_REST));
}

test('the book comes to the right hand and stays there with nothing held down', () => {
  const out = withBook();
  assert.equal(out.simulation.book.stage(), 'hand');
  live(out, 6, 1.4, ({ simulation }) => {
    const { at } = simulation.book.placed();
    const body = simulation.body();
    assert.ok(dot(sub(at, body.pelvis), right(out)) > 0.1, 'it left the right side');
    assert.ok(distanceBetween(at, body.wristL) < 0.2, 'it left the hand');
    assert.equal(simulation.book.stage(), 'hand');
  });
});

for (const [name, pace] of [['standing', 0], ['walking', 1.4], ['running', 4.5]] as const) {
  test(`${name} with the book asks no joint for more than it can give, and the book stays out of the body`, () => {
    const out = withBook();
    live(out, 1.5, pace);
    let step = 0;
    live(out, 1.5, pace, ({ simulation }) => {
      const { joint, degrees } = mostForced(out);
      if (/arm L/.test(joint)) assert.ok(degrees < 0.5, `${joint} by ${degrees}`);
      if (step++ % 6 > 0) return;
      const packed = boneDualQuaternions(simulation.body());
      const placed = simulation.book.placed();
      const inside = TRUNK_SKIN.map(({ at, bones, weights }) => foundIn(placed, skinVertex(packed, { bones, weights }, at))).filter(([x, y, z]) => Math.abs(x) < BOOK.thick && Math.abs(y) < BOOK.page.tall / 2 && z > 0 && z < BOOK.page.wide);
      assert.equal(inside.length, 0, `${inside.length} points of the body are in the book`);
    });
  });
}

test('taking, reading, turning pages and stowing never jump and never force an arm', () => {
  const out = withBook();
  const { simulation } = out;
  let before = simulation.body();
  const watched: Each = () => {
    const after = simulation.body();
    assert.ok(furthestJump({ stage: 'none', before, after }) < 0.11, `a joint jumps in ${simulation.book.stage()} at ${simulation.book.carried()}`);
    const { joint, degrees } = mostForced(out);
    assert.ok(degrees < 0.5, `${joint} by ${degrees} in ${simulation.book.stage()}`);
    before = after;
  };
  live(out, 0.2, 0, watched);
  simulation.turnReading();
  live(out, 1.6, 0, watched);
  simulation.turnPage(1);
  live(out, 2, 0, watched);
  simulation.turnPage(-1);
  live(out, 2, 0, watched);
  simulation.turnReading();
  live(out, 1.6, 0, watched);
  simulation.turnBook();
  live(out, BOOK_CARRYING.drawSeconds + 0.1, 0, watched);
  assert.equal(simulation.book.stage(), 'hip');
});

for (const [way, side] of [[1, 'L'], [-1, 'R']] as const) {
  test(`the fingers of the hand ${side} carry a page turned ${way > 0 ? 'on' : 'back'} by its edge`, () => {
    const out = reading();
    out.simulation.turnPage(way);
    const { share, up } = IN_HANDS.pinches;
    let [held, spent] = [0, 0];
    live(out, PAGE_TURNING.seconds - STEP, 0, ({ simulation }) => {
      spent += STEP / PAGE_TURNING.seconds;
      const { leaves } = rowOf(out);
      if (spent < PAGE_TURNING.pinches[1] + 0.03 || spent > PAGE_TURNING.releases[0]) return;
      const { out: across, high } = pagePoint(leavesBent(leaves, 1)[0]!, share);
      const edge = placedBy(simulation.book.placed(), [across, (up - 0.5) * BOOK.page.tall, high]);
      assert.ok(distanceBetween(pinchedAt(out, side), edge) < 0.012, `the fingers are ${(distanceBetween(pinchedAt(out, side), edge) * 100).toFixed(1)} cm off the page at ${spent.toFixed(2)}`);
      held += 1;
    });
    assert.ok(held > 25);
    live(out, 0.2);
    assert.equal(out.simulation.book.sheet(), 2 + way);
    assert.equal(rowOf(out).leaves.length, 0);
  });
}

test('pages asked for quickly are turned one after another', () => {
  const out = reading();
  for (let ask = 0; ask < 3; ask++) out.simulation.turnPage(1);
  live(out, 5, 0, () => assert.ok(rowOf(out).leaves.length <= 1));
  assert.equal(out.simulation.book.sheet(), 5);
});

test('the open book faces its reader and reads from their left to their right', () => {
  const out = reading();
  const { turn, at } = out.simulation.book.placed();
  const { head } = out.simulation.body();
  assert.ok(dot(rotateByQuaternion(turn, [0, 0, 1]), normalize(sub(head, at))) > 0.8);
  assert.ok(dot(rotateByQuaternion(turn, [1, 0, 0]), right(out)) > 0.95);
});

test('a run closes the book, and a boat, a flight or a leap through time leaves it with the being', () => {
  const out = reading();
  live(out, 2.5, 4);
  assert.equal(out.simulation.book.stage(), 'hand');
  const sheet = out.simulation.book.sheet();
  const restore = out.simulation.keep();
  out.simulation.teleport([0, 0.1, 1]);
  assert.equal(out.simulation.book.stage(), 'hip');
  restore();
  assert.equal(out.simulation.book.stage(), 'hand');
  assert.equal(out.simulation.book.sheet(), sheet);
});

test('without the book nothing can be read or put away', () => {
  const { simulation } = outing(0, FLAT);
  assert.ok(!simulation.turnReading() && !simulation.turnBook() && !simulation.turnPage(1));
  assert.equal(simulation.book.stage(), 'none');
});
