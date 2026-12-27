/** @central Both ends of the great bridge against the land as it is shaped now: its road runs out onto the lawn, neither hanging in the air nor buried under a bank. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { deckAt } from '../src/engine/world/bridges/index.ts';
import { shapeRoots } from '../src/engine/world/index.ts';
import { greatBridgeIn } from '../src/engine/world/planets/voluna-ways.ts';
import { ROOT_SPACE } from '../src/engine/world/roots/root-space.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';

const MOST_STEP = 0.9;
const bridge = greatBridgeIn(RIFT_FRAME);
const { stone } = shapeRoots();
const { radius } = ROOT_SPACE;

function isLand(world: Vec3): boolean {
  const { up, across, inward } = RIFT_FRAME;
  const wide = radius / dot(world, up);
  return stone(dot(world, across) * wide, length(world) - radius, dot(world, inward) * wide) > 0;
}

function landAt(front: number, side: number): number {
  for (let height = 9; height > -20; height -= 0.1) {
    if (isLand(add(bridge.foot, add(scale(bridge.ahead, front), add(scale(bridge.up, height), scale(bridge.aside, side)))))) return height;
  }
  return -Infinity;
}

[['west', -bridge.long / 2], ['east', bridge.long / 2]].forEach(([name, front]) => test(`the road of the great bridge meets the land at its ${name} end`, () => {
  const end = Number(front);
  const steps = [-2, 0, 2].map((side) => landAt(end, side) - deckAt(bridge, end));
  assert.ok(steps.every((step) => Math.abs(step) < MOST_STEP), `the land stands ${steps.map((step) => step.toFixed(2)).join(', ')} m over the road`);
}));
