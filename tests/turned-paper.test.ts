import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, BODY_NAMES } from '../src/engine/body/bodies.ts';
import { createFitting, createHandsFitting } from '../src/engine/body/fitted-body.ts';
import { DRAWN_BONES, type Finger, fingerBone } from '../src/engine/body/hand-rig.ts';
import { movedBy } from '../src/engine/body/hands.ts';
import { createSkinning } from '../src/engine/body/skinning.ts';
import { foundIn } from '../src/engine/math/pose.ts';
import { cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOOK_CARRYING, IN_HANDS, newHeldBookRow, PAGE_TURNING } from '../src/engine/physics/index.ts';
import { createSheet, type Hold, type SheetMake } from '../src/engine/physics/thin-sheet.ts';
import { bentPaper, CHAPTER_SIGNS, CURVE_FLOATS, heldBook, leavesBent, NET_FLOATS, PAGE_KNOTS, PAPER_FLOATS, PAPER_NET, pagePoint, plainSpread, spreadPaper, topCurve } from '../src/engine/world/index.ts';
import { armEdgesInBook, type DrawnEdge } from './support/drawn-arm.ts';
import { mesa, type Outing, outing, STEP } from './support/glider-outing.ts';

const WAYS = [[1, 'L'], [-1, 'R']] as const;
const WIDE = PAGE_KNOTS.length;
const MILLIMETRE = 0.001 / IN_HANDS.size;

const live = ({ simulation }: Outing, seconds: number, each: () => void = () => undefined): void => {
  for (let spent = 0; spent < seconds; spent += STEP) {
    simulation.step({ forward: 0, turn: 0 }, STEP);
    each();
  }
};

function reading(): Outing {
  const out = outing(0, mesa(0));
  live(out, 0.5);
  out.simulation.book.give({ isBound: true, sheet: 6, chapters: CHAPTER_SIGNS });
  assert.ok(out.simulation.turnReading());
  live(out, BOOK_CARRYING.drawSeconds + BOOK_CARRYING.liftSeconds + 0.3);
  return out;
}

const bookOf = ({ simulation }: Outing) => heldBook(simulation.book.pack(newHeldBookRow(), 1));

function netOf(out: Outing): Float32Array | undefined {
  const { leaves, paper } = bookOf(out);
  return paper && bentPaper(leavesBent(leaves, 1)[0]!, paper);
}

const pointOf = (net: Float32Array, knot: number, row: number): Vec3 => {
  const at = (row * WIDE + knot) * NET_FLOATS;
  return [net[at]!, net[at + 1]!, net[at + 2]!];
};

interface Off {
  readonly metres: number;
  readonly isInFront: boolean;
}

function offPaper(net: Float32Array, point: Vec3): Off {
  let nearest = { far: Infinity, isInFront: false };
  for (let row = 0; row < PAPER_NET.rows; row++) for (let knot = 0; knot < WIDE - 1; knot++) {
    const [corner, along, up] = [pointOf(net, knot, row), pointOf(net, knot + 1, row), pointOf(net, knot, row + 1)];
    const [u, v, away] = [sub(along, corner), sub(up, corner), sub(point, corner)];
    const [x, y] = [u, v].map((side) => Math.max(0, Math.min(1, dot(away, side) / dot(side, side)))) as [number, number];
    const gap = sub(away, [0, 1, 2].map((axis) => u[axis]! * x + v[axis]! * y) as unknown as Vec3);
    if (length(gap) < nearest.far) nearest = { far: length(gap), isInFront: dot(gap, cross(u, v)) > 0 };
  }
  return { metres: nearest.far * IN_HANDS.size, isInFront: nearest.isInFront };
}

for (const name of BODY_NAMES) for (const [way, side] of WAYS) {
  test(`the thumb and the index of the ${name} body hold the paper between them, turning ${way > 0 ? 'on' : 'back'}`, () => {
    const out = reading();
    const body = BODIES[name];
    const [fit, fitHands, { boneTransforms }] = [createFitting(body), createHandsFitting(body), createSkinning(body)];
    const mirrored = ([x, y, z]: Vec3): Vec3 => (side === 'L' ? [-x, y, z] : [x, y, z]);
    out.simulation.turnPage(way);
    let [spent, held] = [0, 0];
    live(out, PAGE_TURNING.seconds - STEP, () => {
      spent += STEP / PAGE_TURNING.seconds;
      if (spent < PAGE_TURNING.pinches[1] + 0.05 || spent > PAGE_TURNING.releases[0]) return;
      const { simulation } = out;
      const hands = simulation.hands();
      const bones = boneTransforms(fit(simulation.body(), { hands: { L: hands.L.held, R: hands.R.held }, feet: 1, pinching: hands }), simulation.headTurn(), simulation.chestSwell(), fitHands(hands));
      const net = netOf(out)!;
      const place = (finger: Finger, share: number): Vec3 => {
        const [from, to] = [body.hands[finger][2], body.hands[finger][3]];
        return foundIn(simulation.book.placed(), movedBy(bones[DRAWN_BONES.indexOf(fingerBone(finger, 2, side))]!, mirrored(mix(from, to, share))));
      };
      for (const finger of ['thumb', 'index'] as const) {
        const { metres, isInFront } = offPaper(net, place(finger, 1));
        const off = Math.abs(metres - body.flesh[finger][2]);
        assert.ok(off < 0.004, `the ${finger} is ${(off * 1000).toFixed(1)} mm from touching at ${spent.toFixed(2)}`);
        assert.equal(isInFront, (finger === 'thumb') === (way > 0), `the ${finger} is on the wrong side at ${spent.toFixed(2)}`);
      }
      held += 1;
    });
    assert.ok(held > 25);
  });
}

function goesThrough(net: Float32Array, [from, to]: DrawnEdge): boolean {
  const run = sub(to, from);
  const cuts = (corner: Vec3, one: Vec3, other: Vec3): boolean => {
    const [u, v, away] = [sub(one, corner), sub(other, corner), sub(from, corner)];
    const [across, over] = [cross(run, v), cross(away, u)];
    const size = dot(u, across);
    const [x, y, share] = [dot(away, across) / size, dot(run, over) / size, dot(v, over) / size];
    return x >= 0 && y >= 0 && x + y <= 1 && share >= 0 && share <= 1;
  };
  for (let row = 0; row < PAPER_NET.rows; row++) for (let knot = 0; knot < WIDE - 1; knot++) {
    const corner = pointOf(net, knot, row);
    if (distanceBetween(corner, from) > 0.12) continue;
    const [along, up, beyond] = [pointOf(net, knot + 1, row), pointOf(net, knot, row + 1), pointOf(net, knot + 1, row + 1)];
    if (cuts(corner, along, up) || cuts(beyond, up, along)) return true;
  }
  return false;
}

for (const name of BODY_NAMES) for (const [way, side] of WAYS) {
  test(`no skin on the arm of the ${name} body comes through the paper, turning ${way > 0 ? 'on' : 'back'}`, () => {
    const out = reading();
    const armOf = armEdgesInBook(name, side);
    out.simulation.turnPage(way);
    let [seen, spent] = [0, 0];
    live(out, PAGE_TURNING.seconds - STEP, () => {
      spent += STEP / PAGE_TURNING.seconds;
      const net = netOf(out);
      if (!net || spent > PAGE_TURNING.returns[1] - 0.05) return;
      const through = armOf(out.simulation).filter((edge) => goesThrough(net, edge)).length;
      assert.equal(through, 0, `${through} edges of the skin are through the page at ${spent.toFixed(2)}`);
      seen += 1;
    });
    assert.ok(seen > 90);
  });
}

for (const [way, side] of WAYS) {
  test(`the paper hardly stretches, never jumps and never sinks into the pages under it, turned by the hand ${side}`, () => {
    const out = reading();
    const lying = [0, 1].map((flown) => bentPaper(leavesBent([{ flown, edge: 'leads' }], 1)[0]!, new Float32Array(PAPER_FLOATS)));
    const [start, end] = way > 0 ? lying : [...lying].reverse();
    const furthest = (net: Float32Array, other: Float32Array): number => Math.max(...Array.from({ length: net.length / NET_FLOATS }, (_, point) => distanceBetween(pointOf(net, point, 0), pointOf(other, point, 0))));
    const long = (net: Float32Array, knot: number, row: number): number => distanceBetween(pointOf(net, knot, row), pointOf(net, knot, row + 1));
    out.simulation.turnPage(way);
    let before = start!;
    let most = 0;
    live(out, PAGE_TURNING.seconds + 0.1, () => {
      const net = netOf(out);
      if (!net) return;
      most = Math.max(most, furthest(net, bentPaper(leavesBent(bookOf(out).leaves, 1)[0]!, new Float32Array(PAPER_FLOATS))));
      assert.ok(furthest(net, before) < 90 * MILLIMETRE, `the paper jumps ${(furthest(net, before) / MILLIMETRE).toFixed(0)} mm`);
      for (let row = 0; row < PAPER_NET.rows; row++) for (let knot = 0; knot < WIDE; knot += 3) assert.ok(Math.abs(long(net, knot, row) / long(start!, knot, row) - 1) < 0.08);
      for (let knot = 0; knot < WIDE; knot++) for (let row = 0; row <= PAPER_NET.rows; row++) {
        const [x, , z] = pointOf(net, knot, row);
        const under = PAGE_KNOTS.findIndex((_, each) => pointOf(start!, each, 0)[0] * way >= Math.abs(x));
        if (under > 0) assert.ok(z > pointOf(start!, under - 1, 0)[2] - 3 * MILLIMETRE, `the paper is in the pages at ${x.toFixed(2)}`);
      }
      before = net;
    });
    assert.ok(furthest(before, end!) < 0.5 * MILLIMETRE, `it lands ${(furthest(before, end!) / MILLIMETRE).toFixed(1)} mm from where it lies`);
    assert.ok(most > 40 * MILLIMETRE, 'the hand does not bend it');
  });
}

test('a page is the same however often the moment is lived again', () => {
  const out = reading();
  out.simulation.turnPage(1);
  live(out, 0.8);
  const again = out.simulation.keep();
  live(out, 0.3);
  const first = netOf(out)!;
  again();
  live(out, 0.3);
  assert.deepEqual(netOf(out), first);
});

test('pages turned in haste and while strolling stay whole', () => {
  const out = reading();
  for (let ask = 0; ask < 3; ask++) out.simulation.turnPage(1);
  for (let spent = 0; spent < 4; spent += STEP) {
    out.simulation.step({ forward: 0.8, turn: 0.2 }, STEP);
    netOf(out)?.forEach((value) => assert.ok(Math.abs(value) < 2));
  }
});

const STRIP: SheetMake = { columns: 10, rows: 4, wide: 0.2, tall: 0.08, droops: 0.1, creased: 0, shears: 1e-7, air: 9, calms: 6 };
const FLAT = Float64Array.from({ length: 11 * 5 * 3 }, (_, k) => [((k / 3 | 0) % 11) * 0.02, Math.floor((k / 3 | 0) / 11) * 0.02, 0][k % 3]!);

const CLAMP: Hold = { at: [0.02, 0.04, 0], along: [1, 0, 0], up: [0, 1, 0], column: 1, row: 2, within: 0.06, share: 1, slips: 0 };

function hangsBy(droops: number): number {
  const sheet = createSheet({ ...STRIP, droops }, FLAT, 9.8);
  let state = sheet.laid(FLAT);
  for (let step = 0; step < 240; step++) state = sheet.step(state, { gravity: [0, 0, -9.8], holds: [CLAMP], things: [], floorAt: () => -1, guide: { to: FLAT, rate: 0 } }, 1 / 60);
  return -state.at.at(-1)!;
}

test('a stiffer sheet hangs less from where it is held, and a soft one hangs down', () => {
  const [soft, paper, card] = [hangsBy(0.02), hangsBy(0.1), hangsBy(0.4)];
  assert.ok(card < 0.06 && paper > 0.07 && paper < 0.11 && soft > 0.13, `${[soft, paper, card].map((each) => each.toFixed(3))}`);
});

test('a page whose paper is not bent is exactly the plain curve of its leaf, and its front looks to the reader', () => {
  const curve = leavesBent([{ flown: 0.3, edge: 'leads' }], 1)[0]!;
  const net = bentPaper(curve, new Float32Array(PAPER_FLOATS));
  PAGE_KNOTS.forEach((_, knot) => {
    const [x, , z] = pointOf(net, knot, 5);
    assert.deepEqual([x, z], [curve[knot * CURVE_FLOATS], curve[knot * CURVE_FLOATS + 1]]);
  });
  assert.ok(dot(normalize([net[4]!, net[5]!, net[6]!]), scale([0, 0, 1], 1)) > 0);
});

test('a loose double page is drawn exactly as its sheet lies, whole at the fold, both halves looking to the reader', () => {
  const [right, left] = spreadPaper(plainSpread(0.97)) as [Float32Array, Float32Array];
  for (let row = 0; row <= PAPER_NET.rows; row++) {
    assert.ok(distanceBetween(pointOf(right, 0, row), pointOf(left, 0, row)) < 1e-6, 'the halves part at the fold');
    for (let knot = 0; knot < WIDE; knot++) {
      const [[x, y, z], [farX, farY, farZ]] = [pointOf(right, knot, row), pointOf(left, knot, row)];
      assert.ok(Math.abs(x + farX) + Math.abs(y - farY) + Math.abs(z - farZ) < 1e-5, 'the halves are not alike');
      for (const net of [right, left]) assert.ok(net[(row * WIDE + knot) * NET_FLOATS + 6]! > 0.3, 'a half looks away from the reader');
    }
    assert.ok(Math.abs(pointOf(right, WIDE - 1, row)[0] - pagePoint(topCurve(0.97), 1).out) < 1e-4);
  }
});
