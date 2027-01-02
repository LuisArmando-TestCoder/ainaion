import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkbench, timed } from '../src/engine/clock/index.ts';
import { compiled, isReady, partLater, partOf, renderPipeline } from '../src/engine/gpu/index.ts';
import { atOnce, type Awaiting, hurried, inTurns, mappedPatiently, type Patient, WAITS } from '../src/engine/math/index.ts';

function* pieces(count: number, done: string[], name: string): Patient<string> {
  for (let piece = 0; piece < count; piece++) {
    done.push(`${name}${piece}`);
    yield;
  }
  return name;
}

test('patient work gives the same result as hurried work', () => {
  const items = Array.from({ length: 1000 }, (_, index) => index);
  assert.deepEqual(hurried(mappedPatiently(items, (item) => item * 2)), items.map((item) => item * 2));
  assert.equal(hurried(atOnce(() => 7)), 7);
});

test('the bench does its work in the order it was laid, a few pieces at a time', async () => {
  const done: string[] = [];
  let clock = 0;
  const bench = createWorkbench(() => clock++);
  const both = Promise.all([bench.lay(pieces(3, done, 'a')), bench.lay(pieces(2, done, 'b'))]);
  bench.workFor(1);
  assert.ok(done.length > 0 && done.length < 3);
  for (let picture = 0; picture < 20; picture++) bench.workFor(2);
  assert.deepEqual(await both, ['a', 'b']);
  assert.deepEqual(done, ['a0', 'a1', 'a2', 'b0', 'b1']);
});

test('what is needed now does not wait for what is done ahead, and neither starves', async () => {
  const done: string[] = [];
  const bench = createWorkbench(() => 0);
  const both = Promise.all([bench.lay(pieces(4, done, 'ahead')), bench.lay(pieces(2, done, 'now'), 'now')]);
  for (let picture = 0; picture < 4; picture++) bench.workFor(1);
  await both;
  assert.deepEqual(done, ['now0', 'ahead0', 'now1', 'ahead1', 'ahead2', 'ahead3']);
});

test('work that is counted in turns does as many pieces whatever the clock says', () => {
  const done: string[] = [];
  const bench = createWorkbench(() => Infinity);
  void bench.lay(pieces(9, done, 'a'));
  bench.workTurns(4);
  assert.equal(done.length, 4);
});

test('work that waits for an answer costs one look a picture, and what lies behind it goes on', async () => {
  const done: string[] = [];
  let hasAnswer = false;
  let looks = 0;
  const bench = createWorkbench(() => 0);
  const waiting = bench.lay((function* (): Awaiting<string> {
    while (!hasAnswer) {
      looks += 1;
      yield WAITS;
    }
    return 'answered';
  })());
  void bench.lay(pieces(3, done, 'behind'));
  bench.workTurns(50);
  assert.deepEqual([looks, done.length], [1, 3]);
  bench.workTurns(50);
  assert.equal(looks, 2);
  hasAnswer = true;
  bench.workTurns(1);
  assert.equal(await waiting, 'answered');
  assert.throws(() => hurried(inTurns((function* (): Awaiting<void> { yield WAITS; })())), /cannot be hurried/);
});

test('works that go in turns each take a step, until all are done', () => {
  const done: string[] = [];
  hurried(inTurns(pieces(1, done, 'a'), pieces(3, done, 'b')));
  assert.deepEqual(done, ['a0', 'b0', 'b1', 'b2']);
});

test('work that fails tells whoever laid it, and the bench goes on', async () => {
  const bench = createWorkbench(() => 0);
  const failing = bench.lay(atOnce(() => {
    throw new Error('no meadow');
  }));
  const next = bench.lay(atOnce(() => 'next'));
  const refused = assert.rejects(failing, /no meadow/);
  for (let picture = 0; picture < 6; picture++) bench.workFor(5);
  await refused;
  assert.equal(await next, 'next');
});

test('timing patient work changes nothing about it', () => {
  const timings: Record<string, number> = {};
  assert.equal(hurried(timed(timings, 'walk', pieces(4, [], 'walk'))), 'walk');
  assert.ok(timings['walk']! >= 0);
});

function deviceThat(compile: () => Promise<GPURenderPipeline>): GPUDevice {
  return { createRenderPipelineAsync: compile } as unknown as GPUDevice;
}

test('a part is ready once everything it asked for has compiled, and never before', async () => {
  let finish: (pipeline: GPURenderPipeline) => void = () => {};
  const device = deviceThat(() => new Promise((resolve) => (finish = resolve)));
  const asked = partOf(device, 'grass', () => renderPipeline(device, { label: 'grass' } as GPURenderPipelineDescriptor));
  assert.equal(isReady(device, 'grass'), false);
  assert.throws(() => asked.now, /before it had compiled/);
  const pipeline = {} as GPURenderPipeline;
  finish(pipeline);
  await compiled(device);
  assert.equal(isReady(device, 'grass'), true);
  assert.equal(asked.now, pipeline);
});

test('a program that does not compile is reported and its part never counts as ready', async () => {
  const device = deviceThat(() => Promise.reject(new Error('bad word')));
  partOf(device, 'sky', () => renderPipeline(device, { label: 'sky' } as GPURenderPipelineDescriptor));
  await assert.rejects(compiled(device), /sky did not compile: bad word/);
  assert.equal(isReady(device, 'sky'), false);
});

test('a part that may come later waits for everything the first picture needs', async () => {
  const asked: string[] = [];
  const finish = new Map<string, () => void>();
  const device = {
    createRenderPipelineAsync: ({ label }: GPURenderPipelineDescriptor) => {
      asked.push(label!);
      return new Promise((resolve) => finish.set(label!, () => resolve({} as GPURenderPipeline)));
    },
  } as unknown as GPUDevice;
  const ask = (label: string) => () => renderPipeline(device, { label } as GPURenderPipelineDescriptor);
  partOf(device, 'terrain', ask('terrain'));
  partLater(device, 'grass', ask('grass'));
  await Promise.resolve();
  assert.deepEqual(asked, ['terrain']);
  finish.get('terrain')!();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(asked, ['terrain', 'grass']);
  assert.deepEqual([isReady(device, 'terrain'), isReady(device, 'grass')], [true, false]);
  finish.get('grass')!();
  await compiled(device);
  assert.equal(isReady(device, 'grass'), true);
});
