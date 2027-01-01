/** @central The lotuses round the tree of light, which glow toward the tips of their petals, and their pads. */
import { JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/plant-body.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { FLOWER_SKIN_WGSL } from './flower-body.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FAR_GARDEN_LOOK = {
  lotus: { heart: [0.95, 0.55, 0.85], tip: [0.3, 0.8, 1.15], gain: 1.1, slim: 0.5, shines: [0.55, 0.9] },
  pad: { paint: [0.02, 0.1, 0.09], rim: [0.02, 0.32, 0.36] },
} as const;

const L = FAR_GARDEN_LOOK;
const { petal } = JUNGLE_MATTER;
const FOOT = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]] as const;

export const FAR_GARDEN_WGSL = `
${ROOTS_COMMON_WGSL}
${FLOWER_SKIN_WGSL}
struct GardenOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) @interpolate(flat) matter: u32,
  @location(5) fromMiddle: vec3f,
}

@vertex
fn gardenVertex(@location(0) at: vec3f, @location(1) out: vec3f, @location(2) normal: vec4f, @location(3) paint: vec4f) -> GardenOut {
  let matter = u32(paint.x * 255.0 + 0.5) / ${MATTER_STEP}u;
  let local = ${vec3([...FOOT])} + at + out;
  let world = rootsWorld(local);
  return GardenOut(frame.viewProjection * vec4f(world, 1.0), world, local, normal.xyz, paint.yzw, matter, out);
}

@fragment
fn gardenFragment(in: GardenOut) -> @location(0) vec4f {
  let across = dpdx(in.local);
  let down = dpdy(in.local);
  let sheet = sheetAlong(in.paint.z, in.fromMiddle, across, down, ${f(FAR_GARDEN_LOOK.lotus.slim)}, 0.0);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let glow = in.paint.x;
  let along = in.paint.z;
  if (in.matter == ${petal}u) {
    let skin = flowerGrown(${f(FLOWER_PART.petal)}, sheet);
    let n = flowerNormal(skin, normalize(in.normal), across, down);
    let facing = mix(${L.lotus.shines.map(f).join(', ')}, dot(n, normalize(roots.eye.xyz - in.local)) * 0.5 + 0.5);
    return vec4f(skin.tone * facing * 1.25 * mix(${vec3([...L.lotus.heart])}, ${vec3([...L.lotus.tip])}, along) * (0.12 + glow * glow) * ${f(L.lotus.gain)}, 1.0);
  }
  return vec4f(${vec3([...L.pad.paint])} * farLit(in.local, vec3f(0.0, 1.0, 0.0), 1.0, UNSHADED) + ${vec3([...L.pad.rim])} * glow * glow, 1.0);
}
`;
