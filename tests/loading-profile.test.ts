/** @central What makes the world load sooner, held so it cannot slip back: the card reads a shader text once however many passes ask for it, a palette is harmonised once, and the profile of the loading names the freezes over the limit by the part that was being made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shaderOf } from '../src/engine/gpu/late-pipeline.ts';
import { paletteOf } from '../src/engine/world/palettes.ts';
import { freezesOver, hasEnded, LOADING_LIMITS, slowestPrograms } from '../scripts/loading-limits.mjs';

function cardCountingReads(): { readonly device: GPUDevice; readonly reads: () => number } {
  let reads = 0;
  const device = { createShaderModule: ({ code }: GPUShaderModuleDescriptor) => ({ code, read: ++reads }) } as unknown as GPUDevice;
  return { device, reads: () => reads };
}

test('the card reads a shader text once, however many passes ask for it letter for letter', () => {
  const { device, reads } = cardCountingReads();
  const first = shaderOf(device, { label: 'one pass', code: 'fn same() {}' });
  assert.equal(shaderOf(device, { label: 'another pass', code: 'fn same() {}' }), first);
  assert.notEqual(shaderOf(device, { label: 'one pass', code: 'fn other() {}' }), first);
  assert.equal(reads(), 2);
});

test('a new card reads every shader text itself', () => {
  const [lost, fresh] = [cardCountingReads(), cardCountingReads()];
  shaderOf(lost.device, { code: 'fn same() {}' });
  shaderOf(fresh.device, { code: 'fn same() {}' });
  assert.equal(fresh.reads(), 1);
});

test('a palette is harmonised once and handed out again', () => {
  assert.equal(paletteOf('polarDay'), paletteOf('polarDay'));
});

test('a freeze over the limit is named by the part that was being made, and the reading of the page itself is left out', () => {
  const reached = [{ name: LOADING_LIMITS.scriptArrives, at: 3000 }, { name: 'rocks', at: 5000 }, { name: 'forest', at: 9000 }];
  const freezes = [{ at: 1000, milliseconds: 2000 }, { at: 4000, milliseconds: 900 }, { at: 6000, milliseconds: 300 }, { at: 9500, milliseconds: 1200 }];
  assert.deepEqual(freezesOver(freezes, 700, reached), [{ at: 4000, milliseconds: 900, during: 'rocks' }, { at: 9500, milliseconds: 1200, during: LOADING_LIMITS.whole }]);
});

test('the programs the card took longest over come first', () => {
  const programs = [{ label: 'quick', from: 0, milliseconds: 5 }, { label: 'slow', from: 0, milliseconds: 500 }];
  assert.deepEqual(slowestPrograms(programs).map(({ label }) => label), ['slow', 'quick']);
});

test('the profile ends when the page has left its mark of being whole, or has failed, and not before', () => {
  const whole = `${LOADING_LIMITS.mark} ${LOADING_LIMITS.whole}`;
  assert.equal(hasEnded({ marks: [`${LOADING_LIMITS.mark} card`, whole], state: 'loading' }), true);
  assert.equal(hasEnded({ marks: [`${LOADING_LIMITS.mark} card`], state: 'loading' }), false);
  assert.equal(hasEnded({ marks: [], state: 'failed' }), true);
});
