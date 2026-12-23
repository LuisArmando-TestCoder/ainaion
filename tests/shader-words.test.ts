/** @central No shader names anything after a word WGSL keeps for itself, such as `from` or `pass`. The browser refuses such a shader and the world stays black, so this catches it without a graphics card. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const RESERVED = new Set(
  'NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await become cast catch class co_await co_return co_yield coherent column_major common compile compile_fragment concept const_cast consteval constexpr constinit crate debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export extends extern external fallthrough filter final finally friend from fxgroup get goto groupshared highp impl implements import inline instanceof interface layout lowp macro macro_rules match mediump meta mod module move mut mutable namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null nullptr of operator package packoffset pass patch pixelfragment precise precision premerge priv protected pub public readonly ref regardless register reinterpret_cast require resource restrict self set shared sizeof smooth snorm static static_assert static_cast std subroutine super target template this thread_local throw trait try type typedef typeid typename typeof union unless unorm unsafe unsized use using varying virtual volatile wgsl where with writeonly yield'.split(' '),
);
const NAMED = /\b(?:let|var(?:<[^>]*>)?|const|fn|struct|override)\s+([A-Za-z_]\w*)|\b([A-Za-z_]\w*)\s*:\s*(?:vec|mat|f32|u32|i32|array|bool|texture|sampler)/g;

test('no shader uses a word that WGSL reserves', () => {
  const taken = Object.entries(SHADERS).flatMap(([name, code]) => [...code.matchAll(NAMED)].map((match) => match[1] ?? match[2]!).filter((word) => RESERVED.has(word)).map((word) => `${name}: ${word}`));
  assert.deepEqual(taken, []);
});
