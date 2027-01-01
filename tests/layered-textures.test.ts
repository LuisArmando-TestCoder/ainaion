/** @central Holds what layered textures promise: a layer hears only layers above it, one without parents stands alone, and a giant's down stays off its beak and its eyes without taking the hold of a climber. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEAK_GRAMMAR, DOWN_PELT, heededWgsl, layeredWgsl, peltWgsl } from '../src/engine/mappings/textures/index.ts';
import { GIANT_BEAK, GIANT_COAT, GIANT_EYES, giantBeakAt, giantCoatAt, giantHoldAt } from '../src/engine/world/giant-coat.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

test('a layer may only heed layers that stand above it, and one without parents stands alone', () => {
  assert.equal(heededWgsl([], []), '1.0');
  assert.match(heededWgsl([{ of: 1, by: 0.5 }, { of: 2, by: -1 }], ['lock', 'tuft']), /0\.5000 \* tuft \+ -1\.0000 \* lock/);
  assert.throws(() => heededWgsl([{ of: 1, by: 1 }], []), /cannot heed/);
  assert.throws(() => heededWgsl([{ of: 0, by: 1 }], ['lock']), /cannot heed/);
});

test('every layer of a material is written, from coarse to fine', () => {
  const places = (code: string, names: readonly string[], ends: string): readonly number[] => names.map((name) => code.indexOf(`${name}${ends}`));
  for (const found of [places(peltWgsl('fur', DOWN_PELT), DOWN_PELT.layers.map(({ name }) => name), 'Shown ='), places(layeredWgsl('horn', BEAK_GRAMMAR), BEAK_GRAMMAR.bands.map(({ name }) => name), 'Is =')]) {
    assert.ok(found.every((place, index) => place > (found[index - 1] ?? 0)), found.join(' '));
  }
  for (const list of [DOWN_PELT.layers, BEAK_GRAMMAR.bands]) assert.ok(list.every(({ metres }, index) => index === 0 || metres < list[index - 1]!.metres));
});

const alongBeak = (share: number): Vec3 => GIANT_BEAK.brow.map((from, axis) => from + (GIANT_BEAK.hook[axis]! - from) * share) as unknown as Vec3;

test('no down grows on the beak or over the eyes, and the brow keeps its own', () => {
  for (const share of [0.75, 0.85, 1]) assert.equal(giantCoatAt(alongBeak(share)), 0);
  for (const eye of GIANT_EYES.at) assert.equal(giantCoatAt(eye), 0);
  assert.equal(giantBeakAt(alongBeak(0.3)), 0);
});

test('what is bare to the eye still holds the hand', () => {
  for (const place of [alongBeak(0.75), alongBeak(1), ...GIANT_EYES.at]) assert.ok(giantHoldAt(place) >= GIANT_COAT.shortest);
});
