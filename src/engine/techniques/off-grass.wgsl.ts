/** @central Keeps whatever glows on the ground off the grass. `grassShare` says how much grass grows at a spot, by the same slope and dry ground the grass itself is sown on. Where it does, `glowOffGrass` lets no glowing patch grow, and `lightOnGrass` spreads the light of the patches around it evenly, so no bright pool lies on a lawn. Walls, roofs, bare ground and the beds of rivers keep all their glow. */
import type { Vec3 } from '../math/vec3.ts';
import { f, vec3 } from '../math/wgsl-values.ts';

export interface OffGrassRules {
  readonly levelFrom: number;
  readonly levelOver: number;
  readonly dry: readonly [bare: number, grown: number];
  readonly even: Vec3;
  readonly pools: number;
}

export const offGrassWgsl = ({ levelFrom, levelOver, dry: [bare, grown], even, pools }: OffGrassRules): string => `
fn grassShare(level: f32, overWater: f32, sown: f32) -> f32 {
  return sown * smoothstep(${f(levelFrom - levelOver)}, ${f(levelFrom)}, level) * smoothstep(${f(bare)}, ${f(grown)}, overWater);
}

fn glowOffGrass(glow: f32, grass: f32) -> f32 {
  return glow - grass * (max(glow, 0.0) + 1.0);
}

fn lightOnGrass(light: vec3f, grass: f32) -> vec3f {
  return mix(light, ${vec3(even)} + ${f(pools)} * light, grass);
}
`;
