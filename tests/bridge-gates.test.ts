/** @central The gates of the great bridge: shut they stop whoever comes, they rise in time for a runner, let everybody through, wait for the last and sink again, and while they are up the wall hides them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { archHeight, bridgeGround, deckAt, GATES, gatesIn, MASONRY } from '../src/engine/world/bridges/index.ts';
import { greatBridgeIn } from '../src/engine/world/planets/voluna-ways.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';

const bridge = greatBridgeIn(RIFT_FRAME);
const gates = gatesIn(bridge);
const TICK = 1 / 60;
const RUNS = 9;
const KNEE = 0.55;

const onRoad = (front: number, side = 0): Vec3 => add(bridge.foot, add(scale(bridge.ahead, front), add(scale(bridge.up, deckAt(bridge, front)), scale(bridge.aside, side))));
const isStopped = (ground: ReturnType<typeof bridgeGround>, front: number, side = 0): boolean => {
  const at = onRoad(front, side);
  return ground.topUnder(normalize(at), length(at), KNEE) > length(at) + KNEE;
};

test('a portcullis hangs in every passage and stops whoever comes while it is shut', () => {
  const ground = bridgeGround([bridge]);
  assert.equal(gates.length, 3);
  gates.forEach(({ front }) => [-3, 0, 3].forEach((side) => {
    assert.ok(isStopped(ground, front, side));
    assert.ok(!isStopped(ground, front - 2, side));
  }));
});

[-1, 1].forEach((way) => test(`a runner going ${way < 0 ? 'west' : 'east'} passes every gate, and each sinks behind them`, () => {
  const ground = bridgeGround([bridge]);
  const reach = bridge.long / 2 + 20;
  for (let front = -way * reach; way * front < reach; front += way * RUNS * TICK) {
    ground.gates.step([onRoad(front)], TICK);
    if (Math.abs(front) > bridge.long / 2) continue;
    assert.ok(!isStopped(ground, front), `stopped at ${front.toFixed(1)}`);
    assert.ok(ground.roofOver(onRoad(front), KNEE) - length(onRoad(front)) > 2, `no headroom at ${front.toFixed(1)}`);
  }
  for (let seconds = 0; seconds < 6; seconds += TICK) ground.gates.step([], TICK);
  assert.deepEqual(ground.gates.lifts(), [0, 0, 0]);
}));

test('a gate that is up hides in the wall, and a gate that is shut fills its arch', () => {
  const { springs, crown, deep } = MASONRY.fortress.passage;
  const { gate, keep } = MASONRY.fortress;
  assert.ok(GATES.lift + GATES.clears + GATES.tall < Math.min(gate.over, keep.over));
  assert.ok(GATES.thick < Math.min(gate.reach, keep.reach) * deep);
  gates.forEach(({ half }) => {
    const opening = springs + archHeight({ opens: bridge.level.half + 0.1, crown: crown - springs }, half * 0.3);
    assert.ok(GATES.tall + GATES.clears > opening - 0.1 && half >= bridge.level.half + 0.1);
  });
});
