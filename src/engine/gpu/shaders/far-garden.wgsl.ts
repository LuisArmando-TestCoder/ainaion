/** @central The lotuses round the tree of light, which glow toward the tips of their petals, and their pads. */
import { JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/plant-body.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { FLOWER_SKIN_WGSL } from './flower-body.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FAR_GARDEN_LOOK = {
  lotus: { heart: [0.95, 0.55, 0.85], tip: [0.3, 0.8, 1.15], gain: 1.1, slim: 0.5, shines: [0.55, 0.9] },
  pad: { paint: [0.03, 0.15, 0.1], rim: [0.02, 0.32, 0.36], ribs: 18, heart: 0.12, red: [0.16, 0.05, 0.07], worn: 0.18, glows: 0.1, wet: 0.5 },
} as const;

const L = FAR_GARDEN_LOOK;
const { petal } = JUNGLE_MATTER;
const P = FAR_GARDEN_LOOK.pad;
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

struct Pad {
  sector: Sheet,
  whole: Sheet,
}

fn padSheets(in: GardenOut) -> Pad {
  let chance = in.paint.y;
  let way = atan2(in.fromMiddle.z, in.fromMiddle.x) * ${f(P.ribs / (2 * Math.PI))} + chance;
  let reach = length(in.fromMiddle.xz);
  let radius = reach / max(in.paint.z, 1e-3);
  let wide = max(reach, 1e-3) * ${f((2 * Math.PI) / P.ribs)};
  let sector = sheetOf(vec2f((fract(way) - 0.5) * wide, reach), vec2f(radius, wide), fract(chance + floor(way) * 0.618034), 1.0);
  return Pad(sector, sheetOf(in.fromMiddle.xz, vec2f(radius), chance, 1.0));
}

fn floatingPad(in: GardenOut, pad: Pad, across: vec3f, down: vec3f) -> vec4f {
  let chance = in.paint.y;
  let along = in.paint.z;
  let grown = leafGrown(pad.sector);
  let aged = agedLeaf(pad.whole, leafAge(chance, ${f(P.worn)}));
  let n = flowerNormal(grown, normalize(in.normal), across, down);
  let paint = mix(${vec3([...P.paint])}, ${vec3([...P.red])}, smoothstep(0.86, 1.0, along) * (0.4 + 0.6 * chance)) * mix(1.5, 1.0, smoothstep(0.0, ${f(P.heart)}, along)) * grown.tone;
  let toEye = normalize(roots.eye.xyz - in.local);
  let gleam = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 4.0) * ${f(P.wet)};
  let lit = farLit(in.local, n, 1.0, UNSHADED);
  let rim = ${vec3([...P.rim])} * in.paint.x * in.paint.x * (${f(P.glows)} + along * along * along) * grown.tone;
  return vec4f(witheredPaint(paint, aged) * lit + lit * gleam * 0.2 + rim, select(1.0, 0.0, aged.isEaten));
}

@fragment
fn gardenFragment(in: GardenOut) -> @location(0) vec4f {
  let across = dpdx(in.fromMiddle);
  let down = dpdy(in.fromMiddle);
  let sheet = sheetAlong(in.paint.z, in.fromMiddle, across, down, ${f(FAR_GARDEN_LOOK.lotus.slim)}, 0.0);
  let sheets = padSheets(in);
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
  let pad = floatingPad(in, sheets, across, down);
  if (pad.a < 0.5) {
    discard;
    return vec4f(0.0);
  }
  return pad;
}
`;
