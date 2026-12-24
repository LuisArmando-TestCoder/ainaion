import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const RESERVED = new Set(`NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await become cast catch class co_await co_return co_yield coherent column_major common compile compile_fragment concept const_cast consteval constexpr constinit crate debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export extends extern external fallthrough filter final finally friend from fxgroup get goto groupshared highp impl implements import inline instanceof interface layout lowp macro macro_rules match mediump meta mod module move mut mutable namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null nullptr of operator package packoffset pass patch pixelfragment precise precision premerge priv protected pub public readonly ref regardless register reinterpret_cast require resource restrict self set shared sizeof smooth snorm static static_assert static_cast std subroutine super target template this thread_local throw trait try type typedef typeid typename typeof union unless unorm unsafe unsized use using varying virtual volatile wgsl where with writeonly yield`.split(/\s+/));

test('no shader names anything with a word that WGSL keeps for itself', () => {
  for (const [shader, code] of Object.entries(SHADERS)) {
    const named = [...code.matchAll(/(?:\b(?:let|var(?:<[^>]*>)?|const|override|fn|struct)\s+|[(,{]\s*(?:@\w+(?:\([^)]*\))?\s*)*)([A-Za-z_]\w*)(?=\s*[:=(<{])/g)].map((match) => match[1]!);
    assert.deepEqual(named.filter((name) => RESERVED.has(name)), [], shader);
  }
});
