/** @central The tree of light, its crystals and its lotuses. The leaves are the lamp of the hall: they shine from within, palest at the rim of the crown, and a slow wave of light runs outward through them. The bark is dark, lit by its own crown, with veins of light that climb it from the ground. Crystals glow toward their tips, lotuses toward the tips of their petals. */
import { JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/plant-body.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FAR_GARDEN_LOOK = {
  leaf: { deep: [0.004, 0.12, 0.42], pale: [0.2, 0.85, 1.2], gain: 2.4, wave: { metres: 13, seconds: 5, by: 0.3 }, sparkle: 1.5 },
  bark: { paint: [0.05, 0.06, 0.075], vein: [0.1, 0.62, 1], gain: 1.1, climbs: 2.6, metres: 9 },
  crystal: { heart: [0.03, 0.3, 0.75], tip: [0.35, 0.85, 1.1], violet: [0.42, 0.25, 1], gain: 1.15 },
  lotus: { heart: [0.95, 0.55, 0.85], tip: [0.3, 0.8, 1.15], gain: 1.1 },
  pad: { paint: [0.02, 0.1, 0.09], rim: [0.02, 0.32, 0.36] },
  sways: 0.16,
} as const;

const L = FAR_GARDEN_LOOK;
const { bark, leaf, petal, cane } = JUNGLE_MATTER;
const FOOT = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]] as const;

export const FAR_GARDEN_WGSL = `
${ROOTS_COMMON_WGSL}
struct GardenOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) grain: vec3f,
  @location(5) @interpolate(flat) matter: u32,
}

@vertex
fn gardenVertex(@location(0) at: vec3f, @location(1) out: vec3f, @location(2) normal: vec4f, @location(3) paint: vec4f) -> GardenOut {
  let matter = u32(paint.x * 255.0 + 0.5) / ${MATTER_STEP}u;
  let isBark = matter == ${bark}u;
  let seconds = frame.camera.w;
  let blown = vec3f(sin(seconds * 0.8 + at.x * 0.4 + at.z * 0.3), 0.35 * sin(seconds * 1.1 + at.z * 0.5), cos(seconds * 0.7 + at.z * 0.4)) * ${f(L.sways)} * normal.w * 4.0;
  let local = ${vec3([...FOOT])} + at + select(out, vec3f(0.0), isBark) + blown;
  let world = rootsWorld(local);
  return GardenOut(frame.viewProjection * vec4f(world, 1.0), world, local, normal.xyz, paint.yzw, out, matter);
}

fn leafShine(local: vec3f, shade: f32, along: f32) -> vec3f {
  let outward = local - ${vec3([FOOT[0], FOOT[1] + LIGHT_TREE.heart, FOOT[2]])};
  let wave = 0.5 + 0.5 * sin(length(outward) * ${f((2 * Math.PI) / L.leaf.wave.metres)} - frame.camera.w * ${f((2 * Math.PI) / L.leaf.wave.seconds)});
  let own = grainAt(local * 0.37);
  let glint = pow(max(grainAt(local * 1.9 + 0.3), 0.0), 5.0) * ${f(L.leaf.sparkle)} * 6.0;
  let pale = clamp(shade * 1.25 - 0.35 + 0.35 * along + 0.7 * (own - 0.5), 0.0, 1.0);
  return mix(${vec3([...L.leaf.deep])}, ${vec3([...L.leaf.pale])}, pale) * ${f(L.leaf.gain)} * (${f(1 - L.leaf.wave.by)} + ${f(2 * L.leaf.wave.by)} * wave) * (0.35 + 0.9 * shade + glint * pale) * treeBreath();
}

fn barkShine(grain: vec3f, local: vec3f) -> vec3f {
  let turn = atan2(local.z - ${f(FOOT[2])}, local.x - ${f(FOOT[0])});
  let high = local.y - ${f(FOOT[1])};
  let thread = 1.0 - abs(2.0 * grainAt(vec3f(cos(turn) * 0.24, high * 0.012, sin(turn) * 0.24) + grain * 0.004) - 1.0);
  let climbs = 0.5 + 0.5 * sin((high - frame.camera.w * ${f(L.bark.climbs)}) * ${f((2 * Math.PI) / L.bark.metres)});
  return ${vec3([...L.bark.vein])} * ${f(L.bark.gain)} * smoothstep(0.86, 0.99, thread) * (0.25 + 0.75 * climbs);
}

@fragment
fn gardenFragment(in: GardenOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let view = normalize(roots.eye.xyz - in.local);
  var n = normalize(in.normal);
  n = select(n, -n, dot(n, view) < 0.0);
  let glow = in.paint.x;
  let shade = in.paint.y;
  let along = in.paint.z;
  if (in.matter == ${leaf}u) {
    return vec4f(leafShine(in.local, shade, along), 1.0);
  }
  if (in.matter == ${bark}u) {
    let rough = 0.6 + 0.8 * grainAt(in.local * vec3f(0.9, 0.12, 0.9));
    return vec4f(${vec3([...L.bark.paint])} * rough * shade * farLit(in.local, normalize(in.normal), 1.0, UNSHADED) * 2.0 + barkShine(in.grain, in.local), 1.0);
  }
  if (in.matter == ${cane}u) {
    let rim = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 2.0);
    let violet = smoothstep(0.45, 0.7, grainAt(in.local * 0.05 + 0.2));
    let heart = mix(${vec3([...L.crystal.heart])}, ${vec3([...L.crystal.violet])}, violet);
    let inside = 0.6 + 0.9 * grainAt(in.local * 1.3 + n * 0.35);
    return vec4f((mix(heart, ${vec3([...L.crystal.tip])}, glow * glow) * (0.25 + glow) * inside + ${vec3([...L.crystal.tip])} * rim * 0.6) * ${f(L.crystal.gain)}, 1.0);
  }
  if (in.matter == ${petal}u) {
    return vec4f(mix(${vec3([...L.lotus.heart])}, ${vec3([...L.lotus.tip])}, along) * (0.12 + glow * glow) * ${f(L.lotus.gain)}, 1.0);
  }
  return vec4f(${vec3([...L.pad.paint])} * farLit(in.local, vec3f(0.0, 1.0, 0.0), 1.0, UNSHADED) + ${vec3([...L.pad.rim])} * glow * glow, 1.0);
}
`;
