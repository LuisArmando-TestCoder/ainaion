import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compiled, partLast, partLater, partOf, PASSES, renderPipeline } from '../src/engine/gpu/index.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/index.ts';
import { everywhere, nearFirst, type Stock } from '../src/engine/world/index.ts';
import { passesByPlace } from '../src/app/pass-places.ts';

const at = (name: string, x: number, reach: number): Stock<string> => ({ name, reach, metresFrom: (spot) => distanceBetween(spot, [x, 0, 0]) });
const HERE: Vec3 = [0, 0, 0];

test('what is within its own reach is near, nearest first, and the rest is far, nearest first', () => {
  const order = nearFirst([at('hill', 900, 100), at('well', 40, 50), everywhere('sky'), at('gate', 10, 50), at('tower', 300, 100)]);
  assert.deepEqual(order.near(HERE), ['sky', 'gate', 'well']);
  assert.deepEqual(order.far(HERE), ['tower', 'hill']);
});

test('the same order serves the end of a journey: there the hill is near and the gate is far', () => {
  const order = nearFirst([at('hill', 900, 100), at('gate', 10, 50), everywhere('sky')]);
  assert.deepEqual(order.near([880, 0, 0]), ['sky', 'hill']);
  assert.deepEqual(order.far([880, 0, 0]), ['gate']);
});

test('a spot is whole once everything near it is held, whatever is still missing far away', () => {
  const order = nearFirst([at('hill', 900, 100), at('gate', 10, 50), everywhere('sky')]);
  const held = new Set(['sky']);
  assert.equal(order.isNearHeld(HERE, (name) => held.has(name)), false);
  held.add('gate');
  assert.equal(order.isNearHeld(HERE, (name) => held.has(name)), true);
  assert.equal(order.isNearHeld([900, 0, 0], (name) => held.has(name)), false);
});

test('two stocks may not share a name', () => {
  assert.throws(() => nearFirst([everywhere('sky'), everywhere('sky')]), /share a name/);
});

const TEMPLE: Vec3 = [0, 6000, 0];
const MOUTH: Vec3 = [3000, 0, 0];
const RIFT_FOOT: Vec3 = [0, 0, 5000];
const DEEP: Vec3 = [1, 1, 1];
const places = passesByPlace({ temple: TEMPLE, caveMouth: MOUTH, rift: RIFT_FOOT, isInCaves: (spot) => spot === DEEP, isAmongRoots: () => false });

test('every pass has exactly one place, and far from everything only the placed ones are far', () => {
  const open: Vec3 = [-6000, 0, 0];
  assert.deepEqual([...places.near(open), ...places.far(open)].sort(), [...PASSES].sort());
  assert.deepEqual([...places.far(open)].sort(), ['cave mouth', 'caves', 'stone roots', 'temple meadow', 'temples']);
});

test('at the temple its passes are near, and under the ground the caves and the roots are', () => {
  assert.ok(['temples', 'temple meadow'].every((name) => places.near(TEMPLE).includes(name as never)));
  assert.ok(places.far(TEMPLE).includes('caves'));
  assert.ok(['caves', 'stone roots'].every((name) => places.near(DEEP).includes(name as never)));
  assert.ok(places.near(MOUTH).includes('cave mouth') && places.near(RIFT_FOOT).includes('cave mouth'));
});

test('what is built last is asked for only when the first and the later programs are done', async () => {
  const asked: string[] = [];
  const finish = new Map<string, () => void>();
  const device = {
    createRenderPipelineAsync: ({ label }: GPURenderPipelineDescriptor) => {
      asked.push(label!);
      return new Promise((resolve) => finish.set(label!, () => resolve({} as GPURenderPipeline)));
    },
  } as unknown as GPUDevice;
  const ask = (label: string) => () => renderPipeline(device, { label } as GPURenderPipelineDescriptor);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  partLast(device, 'temples', ask('temples'));
  partOf(device, 'terrain', ask('terrain'));
  partLater(device, 'grass', ask('grass'));
  await settle();
  assert.deepEqual(asked, ['temples', 'terrain']);
  partLast(device, 'caves', ask('caves'));
  finish.get('terrain')!();
  await settle();
  assert.deepEqual(asked, ['temples', 'terrain', 'grass']);
  finish.get('grass')!();
  await settle();
  assert.deepEqual(asked, ['temples', 'terrain', 'grass', 'caves']);
  finish.get('temples')!();
  finish.get('caves')!();
  await compiled(device);
});
