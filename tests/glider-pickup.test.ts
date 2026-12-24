import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, length, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createGliderShape, GLIDER_VERTEX_FLOATS } from '../src/engine/mesh/glider-mesh.ts';
import { createGliding, GLIDING, gripAlong, spreadOf } from '../src/engine/physics/gliding.ts';
import { placedPoint } from '../src/engine/physics/rowboat.ts';
import { CREASES, clothPoint, clothReach, GLIDER, GLIDER_ROW, WING_SPAN, wingAt } from '../src/engine/world/glider.ts';
import { closestToStaff, furthestJump, outing, TRUNK_SKIN } from './support/glider-outing.ts';

const FANS = ['inner', 'outer', 'tail'] as const;

test('the staff waits planted on the last canyon, and nothing waits where there is no last canyon', () => {
  const { gliding } = outing();
  assert.equal(gliding.stage(), 'waiting');
  assert.equal(gliding.pack(new Float32Array(12))[GLIDER_ROW.shown], 1);
  const none = createGliding(null);
  assert.equal(none.stage(), 'none');
  assert.equal(none.pack(new Float32Array(12))[GLIDER_ROW.shown], 0);
  assert.equal(none.inReach([0, 0, 430]), false);
  assert.equal(none.turnWings(), false);
  assert.deepEqual(none.rods(), []);
});

test('one press walks to the staff, takes it and unfolds it, in that order', () => {
  const { simulation, gliding, go } = outing();
  const stages = [gliding.stage()];
  assert.ok(simulation.nearGlider());
  simulation.turnWings();
  go(14, {}, ({ stage }) => {
    if (stage !== stages.at(-1)) stages.push(stage);
  });
  assert.deepEqual(stages, ['waiting', 'taking', 'turning', 'open']);
});

test('while it is taken and unfolded the hand stays on the staff, no joint is forced and no limb jumps', () => {
  const { simulation, gliding, go } = outing();
  simulation.turnWings();
  let [furthest, strained, jumped] = [0, 0, 0];
  go(12, {}, (moment) => {
    const { stage, after } = moment;
    if (stage === 'waiting') return;
    jumped = Math.max(jumped, furthestJump(moment));
    strained = Math.max(strained, worstExcess(after).degrees);
    const carried = gliding.carried();
    if (stage === 'turning' && carried >= 1 && carried < 1.5) furthest = Math.max(furthest, distanceBetween(after.wristR, placedPoint(gliding.placed(), [0, 0, gripAlong(carried)])));
  });
  assert.ok(furthest < 0.18, `the wrist left the staff by ${furthest.toFixed(3)} m`);
  assert.ok(strained < 32, `a joint was forced by ${strained.toFixed(0)} degrees`);
  assert.ok(jumped < 0.27, `a joint jumped ${jumped.toFixed(3)} m in one step`);
});

test('unfolding is folded paper: the cloth keeps its size along every crease while it opens', () => {
  const lengthsAt = (spread: number): readonly number[] => FANS.flatMap((name) => {
    const fan = wingAt(spread, 1)[name];
    return Array.from({ length: CREASES + 1 }, (_, crease) => distanceBetween(clothPoint(fan, 1, crease, 0), clothPoint(fan, 1, crease, 1)));
  });
  const open = lengthsAt(1);
  for (const spread of [0, 0.25, 0.5, 0.75]) lengthsAt(spread).forEach((size, index) => assert.ok(Math.abs(size - open[index]!) < 0.05 * open[index]!, `crease ${index} is ${size.toFixed(3)} m at ${spread}, ${open[index]!.toFixed(3)} m open`));
  assert.ok(FANS.every((name) => clothReach(wingAt(1, 1)[name], 1, 1) > 0));
});

test('shut it is no thicker than a staff, open it is wide, and it opens without a jump', () => {
  const shape = createGliderShape(0);
  const count = shape.vertices.length / GLIDER_VERTEX_FLOATS;
  const point = (vertex: number): Vec3 => [0, 1, 2].map((axis) => shape.vertices[vertex * GLIDER_VERTEX_FLOATS + axis]!) as unknown as Vec3;
  const all = (): readonly Vec3[] => Array.from({ length: count }, (_, vertex) => point(vertex));
  assert.ok(Math.max(...all().map(([x, y]) => Math.hypot(x, y))) < 0.06);
  assert.ok(all().every(([, , z]) => z > GLIDER.tail - 0.05 && z < GLIDER.head + 0.05));
  let before = all();
  let furthest = 0;
  for (let step = 1; step <= 100; step++) {
    shape.reshape(step / 100);
    const now = all();
    furthest = Math.max(furthest, ...now.map((at, index) => length(sub(at, before[index]!))));
    before = now;
  }
  assert.ok(furthest < 0.3, `a corner moved ${furthest.toFixed(3)} m in a hundredth of the opening`);
  assert.ok(Math.abs(Math.max(...before.map(([x]) => x)) * 2 - WING_SPAN) < 0.15);
  assert.ok(before.every((at) => at.every(Number.isFinite)));
});

test('it does not begin to open before it is clear of the body', () => {
  const { simulation, gliding, go } = outing();
  simulation.turnWings();
  let least = Infinity;
  go(12, {}, ({ stage, after }) => {
    if (stage !== 'turning' || spreadOf(gliding.carried()) > 0.02) return;
    const { from, to } = gliding.rods()[0]!;
    least = Math.min(least, closestToStaff(after, TRUNK_SKIN, from, to));
  });
  assert.ok(least > GLIDER.casing * 0.7, `the staff came within ${least.toFixed(3)} m of the middle of the trunk's skin`);
  assert.ok(GLIDING.unfoldsFrom > 0);
});
