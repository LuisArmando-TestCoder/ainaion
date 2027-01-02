/** @central Holds what scripts/card-stages.mjs promises: a shader that reads what its stage is not shown is refused, however deep the reading lies and on whichever planet, and one that reads only what it is shown is let through. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judged, type PipelineRead } from '../scripts/card-stages.mjs';

const SHADER = `
struct Frame { rows: vec4f }
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(19) var<storage, read> rows: array<vec4f>;
fn nearRiver(at: vec3f) -> f32 { return rows[0].x + at.x; }
fn biomeAt(at: vec3f) -> f32 { return nearRiver(at); }
@fragment fn fragmentMain() -> @location(0) vec4f { return vec4f(biomeAt(frame.rows.xyz)); }
`;
const shown = (kind: string, ...stages: readonly string[]) => ({ kinds: new Set([kind]), stages: new Set(stages) });
const pipeline = (rows = shown('buffer', 'fragment'), corners: readonly (readonly [number, readonly string[]])[] = []): PipelineRead => ({
  at: 'river-pass.ts:1',
  isAuto: false,
  groups: [new Map([[0, shown('buffer', 'vertex', 'fragment')], [19, rows]])],
  lost: [],
  stages: ['vertex', 'fragment'].map((stage) => ({ stage, corners: new Map(corners), entries: [`${stage}Main`], producers: ['riverWgsl'], lost: [] })),
});
const vertexThat = (reads: string): string => `${SHADER}@vertex fn vertexMain() -> @builtin(position) vec4f { return ${reads}; }`;
const faultsOf = (read: PipelineRead, ...planets: readonly string[]): readonly string[] => judged([read], new Map([['riverWgsl', [new Set(planets)]]])).faults;
const CLEAN = vertexThat('frame.rows');
const DEEP = vertexThat('vec4f(biomeAt(vec3f(1.0)))');

test('a stage may read only what the layout shows it, and a field is not taken for a binding of its name', () => {
  assert.deepEqual(faultsOf(pipeline(), CLEAN), []);
  assert.match(faultsOf(pipeline(), DEEP).join(), /vertex stage of riverWgsl reads rows \(group 0, binding 19\), which is shown only to fragment\. The way there: vertexMain > biomeAt > nearRiver/);
});

test('one planet with the fault is enough', () => {
  assert.equal(faultsOf(pipeline(), CLEAN, DEEP).length, 1);
});

test('a binding of another kind, or one the layout lacks, is refused', () => {
  assert.match(faultsOf(pipeline(shown('texture', 'vertex', 'fragment')), CLEAN).join(), /is a buffer, and the layout holds a texture there/);
  assert.match(faultsOf({ ...pipeline(), groups: [new Map([[0, shown('buffer', 'vertex', 'fragment')]])] }, CLEAN).join(), /is in no layout/);
});

test('a corner that lacks what the shader asks of it, or holds another kind of number or a colour there, is refused', () => {
  const settled = `${SHADER}struct Corner { @location(2) settled: vec3f }
@vertex fn vertexMain(@location(0) at: vec3f, corner: Corner) -> @builtin(position) vec4f { return vec4f(at + corner.settled, 1.0); }`;
  const given = (...formats: readonly string[]) => faultsOf(pipeline(undefined, [[0, ['float32x3']], ...(formats.length > 0 ? [[2, formats] as const] : [])]), settled).join();
  assert.equal(given('float32x3'), '');
  assert.match(given(), /asks each corner for a vec3f at @location\(2\), which its corners do not carry/);
  assert.match(given('uint8x4'), /holds uint8x4 there/);
  assert.match(given('float32x3', 'unorm8x4'), /holds a colour \(unorm8x4\) there/);
});

test('a pipeline that cannot be followed is never let through in silence', () => {
  assert.equal(judged([{ ...pipeline(), lost: ['a layout'] }], new Map()).lost.length, 1);
});
