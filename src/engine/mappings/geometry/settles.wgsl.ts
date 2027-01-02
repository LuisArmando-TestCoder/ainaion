/** @central How a level sinks into the next one on the card. Every corner of a limb knows how far its finest relief will have sunk when the coarser level takes over (`sinks`, in metres out of the limb's heart). `sunkInto` draws it in by that much as the level nears its end, so at the swap both levels have the same outline. `standsBefore` is how much still stands at a distance from the eye, for a level that is swapped at once where it `ends`. Its twin on the processor is for a thing drawn whole, which is told once how far it has settled. `SINKS` packs that height into one signed byte. */
import { smoothstep } from '../../math/smoothstep.ts';
import { f } from '../../math/wgsl-values.ts';

export const SINKS = { span: 0.25, from: 0.7 } as const;

export const packedSink = (metres: number): number => Math.max(-1, Math.min(1, metres / SINKS.span));

export const standsBefore = (ends: number, metres: number): number => 1 - smoothstep(ends * SINKS.from, ends, metres);

export const SETTLES_WGSL = `
fn standsBefore(ends: f32, metres: f32) -> f32 {
  return 1.0 - smoothstep(ends * ${f(SINKS.from)}, ends, metres);
}

fn sinksIn(packed: f32) -> f32 {
  return (packed * 2.0 - 1.0) * ${f(SINKS.span)};
}

fn sunkInto(offset: vec3f, sinks: f32, stands: f32) -> vec3f {
  let reach = max(length(offset), 1e-4);
  return offset * (1.0 - clamp(sinks * ${f(SINKS.span)} * (1.0 - stands) / reach, -1.0, 0.9));
}
`;
