/** @central Holds the rule that no file writes a pull of its own, and that the rule leaves lengths that happen to be 9.8 alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { oneGravity } from '../lint/one-gravity.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'one-gravity': oneGravity } } }, rules: { 'ainaion/one-gravity': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename = 'src/engine/physics/pebble.ts'): readonly string[] => new Linter().verify(code, config, { filename }).map(({ message }) => message);

test('a pull written by hand is refused, whatever it is called', () => {
  const own = ['const PEBBLE = { gravity: 9.8 };', 'const PEBBLE = { gravity: 3 };', 'const moonGravity = 1.6;', 'function fall(gravity = 5) { return gravity; }', 'const speed = 9.81 * seconds;', 'const W = `let k = 9.8 * age;`;'];
  for (const code of own) {
    const found = complaints(code);
    assert.equal(found.length, 1, code);
    assert.match(found[0]!, /gravityOf\(ground, position\)/);
  }
});

test('lengths, the shared pull and the recipes of planets pass', () => {
  for (const code of ['const drum = { side: -9.8, reach: 19.8 };', 'const SURF = { gravity: GRAVITY };', 'const W = `let k = 19.8 * age + 9.85;`;', 'const fall = gravity * seconds;']) assert.deepEqual(complaints(code), [], code);
  assert.deepEqual(complaints('const MECHANICS = { gravity: 3.7 };', 'src/engine/world/planets/third.ts'), []);
});
