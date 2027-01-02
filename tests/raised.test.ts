/** @central Buildings that are raised in a thread of their own: every ask and every answer can cross to it and back, and nothing large is copied on the way home. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { hurried } from '../src/engine/math/index.ts';
import { type RaiseAsk, raisedBuffersOf, raisedPatiently } from '../src/engine/mesh/raised.ts';
import { buildPlanet, refrainOnRuin, sanctuariesOf, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';

const temple = templeOn(buildPlanet(WORLD_SEED))!;
const skin = parseGiant(readFileSync('assets/giant.bin'));
const { plan, biome } = sanctuariesOf(WORLD_SEED)[0]!;
const ASKS: readonly RaiseAsk[] = [
  { raises: 'shellTrim', temple }, { raises: 'courtTrim', temple }, { raises: 'mossCushions', temple }, { raises: 'gardenGiant', temple, skin },
  { raises: 'hall', temple, skin, cloths: [] }, { raises: 'sanctuary', plan, biome }, { raises: 'loneTree', seed: 3, biome: 'meadow' },
];
const LARGE = 1e5;

const largeIn = (value: unknown): readonly ArrayBufferLike[] => {
  if (value instanceof ArrayBuffer) return value.byteLength > LARGE ? [value] : [];
  if (ArrayBuffer.isView(value)) return value.byteLength > LARGE ? [value.buffer] : [];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(largeIn) : [];
};

for (const ask of ASKS) test(`${ask.raises} crosses to its thread and comes back without a copy`, () => {
  const raised = hurried(raisedPatiently(structuredClone(ask)));
  const handed = raisedBuffersOf(raised);
  assert.ok(handed.length > 0);
  assert.deepEqual(largeIn(raised).filter((buffer) => !handed.includes(buffer)).length, 0);
  structuredClone(raised, { transfer: [...handed] as ArrayBuffer[] });
  assert.ok(handed.every(({ byteLength }) => byteLength === 0));
});

test('a sanctuary comes back with the words of its walls, as the walls have them', () => {
  const { written } = hurried(raisedPatiently({ raises: 'sanctuary', plan: structuredClone(plan), biome }));
  assert.ok(written.length > 0);
  assert.deepEqual(written, refrainOnRuin(plan));
});
