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

const TYPES = /^(?:array|atomic|bool|f32|i32|u32|vec[234][fiu]?|mat[234]x[234]f?|ptr|if|for|while|switch|return|loop|else)$/;
const BUILTIN = new Set('abs acos acosh all any arrayLength asin asinh atan atan2 atomicAdd atomicLoad atomicMax atomicMin atomicStore atomicSub bitcast ceil clamp cos cosh cross degrees determinant distance dot dpdx dpdxCoarse dpdxFine dpdy dpdyCoarse dpdyFine exp exp2 faceForward floor fma fract fwidth fwidthCoarse fwidthFine inverseSqrt length log log2 max min mix modf normalize pack2x16float pack4x8snorm pack4x8unorm pow radians reflect refract round saturate select sign sin sinh smoothstep sqrt step tan tanh textureDimensions textureGather textureLoad textureNumLayers textureNumLevels textureSample textureSampleBaseClampToEdge textureSampleCompare textureSampleCompareLevel textureSampleGrad textureSampleLevel textureStore transpose unpack2x16snorm trunc unpack2x16float unpack4x8snorm unpack4x8unorm workgroupBarrier storageBarrier countOneBits firstLeadingBit firstTrailingBit extractBits insertBits reverseBits'.split(' '));

test('no shader calls a function that nobody has written', () => {
  for (const [shader, code] of Object.entries(SHADERS)) {
    const bare = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*|@\w+(?:\([^)]*\))?/g, ' ');
    const written = new Set([...bare.matchAll(/\b(?:fn|struct|alias)\s+(\w+)/g)].map((match) => match[1]!));
    const called = new Set([...bare.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].map((match) => match[1]!));
    assert.deepEqual([...called].filter((name) => !written.has(name) && !BUILTIN.has(name) && !TYPES.test(name)), [], `${shader}`);
  }
});
