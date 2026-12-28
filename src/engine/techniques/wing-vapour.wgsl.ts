/** @central Wet air that turns white over a wing. Where a wing bears much, the air above it thins and cools, and its water shows for a moment; the wetter the air, the less it takes. So a level flight is clear low down and trails white near the clouds, and a hard turn shows it anywhere. `condensed` says how white the air is, and is a twin, so the picture leaves the vapour out while there is none. */
import { f } from '../math/wgsl-values.ts';
import { smoothstep } from '../math/smoothstep.ts';

export const WING_VAPOUR = { dry: 0.5, wet: 1.15, wettestUnder: 0.9, driestUnder: 0.15, shows: [0.6, 1.05], needsPace: [5.5, 8.5] } as const;

const V = WING_VAPOUR;

export function wetness(metresUp: number, cloudsFrom: number): number {
  return V.dry + (V.wet - V.dry) * smoothstep(V.driestUnder * cloudsFrom, V.wettestUnder * cloudsFrom, metresUp);
}

export function condensed(load: number, pace: number, wet: number): number {
  return smoothstep(...V.shows, Math.max(load, 0) * wet) * smoothstep(...V.needsPace, pace);
}

export const WING_VAPOUR_WGSL = `
fn wetness(metresUp: f32, cloudsFrom: f32) -> f32 {
  return mix(${f(V.dry)}, ${f(V.wet)}, smoothstep(${f(V.driestUnder)} * cloudsFrom, ${f(V.wettestUnder)} * cloudsFrom, metresUp));
}

fn condensed(load: f32, pace: f32, wet: f32) -> f32 {
  return smoothstep(${V.shows.map(f).join(', ')}, max(load, 0.0) * wet) * smoothstep(${V.needsPace.map(f).join(', ')}, pace);
}
`;
