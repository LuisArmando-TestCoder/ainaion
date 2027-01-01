/** @central The colours of the jungle's wood and how much moss it bears, for the living wood of engine/mappings/textures. Giants wear the plates of an ordinary tree enlarged by `size`, and their moss climbs as much higher as `stretches` says. */
import type { Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from './wgsl-values.ts';

export const JUNGLE_WOOD = {
  wood: { deep: [0.022, 0.015, 0.01], lit: [0.17, 0.128, 0.09], grey: [0.155, 0.142, 0.118] },
  moss: { paint: [0.062, 0.076, 0.018], everywhere: 0.34, stretches: 0.16 },
  size: 2.4,
} as const;

export interface GiantWood {
  readonly wood: { readonly deep: Vec3; readonly lit: Vec3; readonly grey: Vec3 };
  readonly moss: { readonly paint: Vec3; readonly everywhere: number; readonly stretches: number };
  readonly size: number;
}

export const giantBarkWgsl = ({ wood, moss, size }: GiantWood): string => `
@diagnostic(off, derivative_uniformity)
fn giantBark(world: vec3f, grown: vec3f, n: vec3f, over: f32) -> LivingWood {
  let colours = WoodPaint(${[wood.deep, wood.lit, wood.grey, moss.paint].map(vec3).join(', ')}, ${f(moss.everywhere)});
  return livingWood(limbSpot(grown, ${f(size)}), colours, Stance(n, dpdxFine(world), dpdyFine(world), n.y, over * ${f(moss.stretches)}, ${f(size)}, 0.2, 0.4, 1.0));
}
`;
