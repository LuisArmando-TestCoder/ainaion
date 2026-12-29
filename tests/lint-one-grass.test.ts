/** @central Holds the two rules that keep all grass one grass: nothing models or stands up blades beside the system of the meadows, and no pass asks for a program only when its ground arrives. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { oneGrass } from '../lint/one-grass.js';
import { programsBeforeGround } from '../lint/programs-before-ground.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'one-grass': oneGrass, 'programs-before-ground': programsBeforeGround } } }, rules: { 'ainaion/one-grass': 'error', 'ainaion/programs-before-ground': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): readonly string[] => new Linter().verify(code, config, { filename }).map(({ message }) => message);
const MESH = 'src/engine/mesh/garden/beds.ts';
const SHADER = 'src/engine/gpu/shaders/orchard.wgsl.ts';

test('a mesh that models a grass of its own is refused and sent to the sods', () => {
  for (const code of ['const GROW = { grass: (brush) => brush.dab() };', 'const tussock = (parts) => parts.leaf();', 'function tallGrass(parts) { parts.leaf(); }', 'const grass = leafy(9);']) {
    const found = complaints(code, MESH);
    assert.equal(found.length, 1, code);
    assert.match(found[0]!, /sodsOver.*createSodGrass/);
  }
});

test('a shader that stands blades up or leans them is refused outside the grass of the meadows', () => {
  for (const code of ['const W = `@vertex fn tuftVertex() {}`;', 'const W = `fn lawnBladeVertex () {}`;', 'const W = `fn bladeSpine(up: vec3f) {}`;', "import { GRASS_LEAN_WGSL } from '../../world/grass-lean.ts';"]) assert.equal(complaints(code, SHADER).length, 1, code);
  assert.deepEqual(complaints('const W = `@vertex fn bladeVertex() {}`;', 'src/engine/gpu/shaders/grass.wgsl.ts'), []);
});

test('ground colours, flowers and lawns laid in sods pass', () => {
  for (const code of ['const YIELDS = { grass: 1.25 };', 'const lawn = lawnWork(plan);', 'const GROW = { fern: (brush) => brush.dab() };']) assert.deepEqual(complaints(code, MESH), [], code);
  assert.deepEqual(complaints('const W = `@vertex fn flowerVertex() {}`;', SHADER), []);
});

test('a program asked for while ground is filled in is refused', () => {
  const pass = 'src/engine/gpu/orchard-pass.ts';
  assert.match(complaints('const p = { fill: (rows) => { grown = createSodGrass(rows); } };', pass)[0]!, /before it has compiled/);
  assert.deepEqual(complaints('const grass = createSodGrass(device); const p = { fill: (rows) => { ground = buffer(rows); } };', pass), []);
});
