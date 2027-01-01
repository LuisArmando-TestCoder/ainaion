/** @central The colours of the jungle's wood and how much moss it bears, for the living wood of engine/mappings/textures. Giants wear the plates of an ordinary tree enlarged by `size`, and their moss climbs as much higher as `stretches` says. `GiantLives` is what the place and the years of one tree are. */
import type { Vec3 } from '../../math/vec3.ts';
import { barkHabit, type BarkHabitName } from '../../mappings/textures/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const JUNGLE_WOOD = {
  wood: { deep: [0.022, 0.015, 0.01], lit: [0.17, 0.128, 0.09], grey: [0.155, 0.142, 0.118] },
  moss: { paint: [0.052, 0.078, 0.02], everywhere: 0.34, stretches: 0.16 },
  size: 2.4,
  habit: 'smooth',
} as const;

export interface GiantWood {
  readonly wood: { readonly deep: Vec3; readonly lit: Vec3; readonly grey: Vec3 };
  readonly moss: { readonly paint: Vec3; readonly everywhere: number; readonly stretches: number };
  readonly size: number;
  readonly habit: BarkHabitName;
}

export const giantBarkWgsl = ({ wood, moss, size, habit }: GiantWood): string => `
struct GiantLives {
  damp: f32,
  shaded: f32,
  age: f32,
}

@diagnostic(off, derivative_uniformity)
fn giantBark(world: vec3f, grown: vec3f, n: vec3f, over: f32, lives: GiantLives) -> LivingWood {
  let colours = WoodPaint(${[wood.deep, wood.lit, wood.grey, moss.paint].map(vec3).join(', ')}, ${f(moss.everywhere)}, ${barkHabit(habit)});
  return livingWood(limbSpot(grown, ${f(size)}), colours, Stance(n, dpdxFine(world), dpdyFine(world), n.y, over * ${f(moss.stretches)}, ${f(size)}, lives.damp, lives.shaded, lives.age));
}
`;
