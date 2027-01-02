/** @central How one mesh of a built thing grows plain by itself as it gets farther away. Every corner knows where it goes when the relief it belongs to is lost in a pixel (`sinks`, metres from where it stands), how high that relief is (`height`), and which way the face looks that is left then (`rests`). `settledCorner` moves it there on the card by the rule of stands-out.ts, so a groove closes and a stone lies down before a mesh without them takes over, and nothing jumps. `bitsOf` packs three numbers and a fourth into one word. */
import { f } from '../../math/wgsl-values.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { STANDS_OUT } from './stands-out.ts';

export const CORNER_SETTLES = { span: 0.127, lit: [1.2, 2.6] } as const;

const signedByte = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127) & 0xff;

export const bitsOf = ([x, y, z]: Vec3, last: number): number => (signedByte(x) | (signedByte(y) << 8) | (signedByte(z) << 16) | (signedByte(last) << 24)) >>> 0;

export const sinkBits = ([x, y, z]: Vec3, height: number): number => {
  const { span } = CORNER_SETTLES;
  return bitsOf([x / span, y / span, z / span], height / span);
};

export const goneFrom = (height: number): number => height / (STANDS_OUT.settles[0] * STANDS_OUT.pixel);

export const CORNER_SETTLES_WGSL = `
struct SettledCorner {
  at: vec3f,
  normal: vec3f,
}

fn settledCorner(at: vec3f, normal: vec3f, sinks: vec4f, rests: vec3f, metresAway: f32) -> SettledCorner {
  if (sinks.w <= 0.0) {
    return SettledCorner(at, normal);
  }
  let pixels = sinks.w * ${f(CORNER_SETTLES.span)} / max(metresAway * ${f(STANDS_OUT.pixel)}, 1e-6);
  let stands = smoothstep(${STANDS_OUT.settles.map(f).join(', ')}, pixels);
  return SettledCorner(at + sinks.xyz * ${f(CORNER_SETTLES.span)} * (1.0 - stands), normalize(mix(rests, normal, smoothstep(${CORNER_SETTLES.lit.map(f).join(', ')}, pixels))));
}
`;
