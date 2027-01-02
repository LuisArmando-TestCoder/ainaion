/** @central What the crystals of each land have around them. Under the stone roots light comes from the mist, from the ground and the still water, and from the crown of the tree of light, whose thousand leaves are what a crystal breaks into sparks. In the first caves it comes from the ink and the glowing moss of the chamber. Nothing is lit here that the land itself does not light: both ask the same functions as stone and grass. */
import { FAR_CAVE } from '../../world/roots/far-cave.ts';
import { FAR_LAKE } from '../../world/roots/cave-rivers.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { CAVE_LIGHT } from './cave-light.wgsl.ts';
import type { CrystalPlace } from './crystal.wgsl.ts';
import { GRAIN_AT_WGSL } from './grain-at.wgsl.ts';
import { FAR_CAVE_LOOK } from './far-cave.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CRYSTAL_PLACES = {
  crown: { reach: 20, leaves: 0.62, gain: 2.1, sparks: { fine: 1.7, narrow: 7, gain: 26 }, gaps: 0.55, trunk: 2.1 },
  mist: { ahead: 12, gain: 1.1 },
  ground: { grass: [0.03, 0.085, 0.03], water: [0.004, 0.02, 0.028], mirrors: 0.3, islet: [12, 17] },
  cave: { low: 0.3, high: 1.1, moss: { fine: 0.9, narrow: 5, gain: 8 }, wall: 1.6, lit: 1.8 },
} as const;

const { crown, mist, ground, cave } = CRYSTAL_PLACES;
const HEART = [LIGHT_TREE.at[0], LIGHT_TREE.foot + LIGHT_TREE.heart, LIGHT_TREE.at[1]] as const;
const TREE = `vec2f(${f(LIGHT_TREE.at[0])}, ${f(LIGHT_TREE.at[1])})`;

export const CRYSTALS_UNDER_ROOTS: CrystalPlace = {
  eye: 'roots.eye.xyz',
  common: `
${ROOTS_COMMON_WGSL}
fn crystalWorld(local: vec3f) -> vec3f {
  return rootsWorld(local);
}

fn crystalTurned(way: vec3f) -> vec3f {
  return rootsTurned(way);
}

fn crownSeen(local: vec3f, way: vec3f) -> vec4f {
  let toHeart = ${vec3([...HEART])} - local;
  let along = dot(toHeart, way);
  let aside = dot(toHeart, toHeart) - along * along;
  let inside = ${f(crown.reach ** 2)} - aside;
  if (inside <= 0.0 || along + sqrt(inside) <= 0.0) {
    return vec4f(0.0);
  }
  let met = local + way * max(along - sqrt(inside), 0.5);
  let leaves = grainAt(met * 0.11);
  let sparks = pow(max(grainAt(met * ${f(crown.sparks.fine)} + 0.4), 0.0), ${f(crown.sparks.narrow)}) * ${f(crown.sparks.gain)};
  let cover = smoothstep(${f(crown.gaps - 0.25)}, ${f(crown.gaps + 0.15)}, leaves + 0.35 * min(inside / ${f(crown.reach ** 2)}, 1.0));
  return vec4f(${vec3([...FAR_CAVE_LOOK.tree.colour])} * ${f(crown.gain)} * treeBreath() * ${f(crown.leaves)} * leaves + vec3f(sparks * treeBreath()), cover);
}

fn trunkHides(local: vec3f, way: vec3f) -> f32 {
  let toTree = ${TREE} - local.xz;
  let level = max(length(way.xz), 1e-4);
  let along = dot(toTree, way.xz) / level;
  let aside = length(toTree - way.xz / level * along);
  return step(0.0, along) * (1.0 - smoothstep(${f(crown.trunk * 0.8)}, ${f(crown.trunk)}, aside)) * step(local.y + way.y * along / level, ${f(HEART[1])});
}

fn crystalLit(local: vec3f, n: vec3f, room: vec4f) -> vec3f {
  return deepLit(local, n, 1.0, UNSHADED) + litByMist(n, 0.5) * (1.0 - deepShare(local));
}

fn groundBelow(local: vec3f, way: vec3f) -> vec3f {
  let fromTree = distance(local.xz, ${TREE});
  let floor = mix(${f(FAR_CAVE.low + FAR_CAVE.islet.rises)}, ${f(FAR_LAKE.level)}, smoothstep(${ground.islet.map(f).join(', ')}, fromTree));
  let met = local + way * clamp((local.y - floor) / max(-way.y, 0.02), 0.0, 60.0);
  let isWater = smoothstep(${ground.islet.map(f).join(', ')}, distance(met.xz, ${TREE}));
  let up = vec3f(0.0, 1.0, 0.0);
  let above = crownSeen(met, reflect(way, up));
  let turf = ${vec3([...ground.grass])} * (0.4 + 1.2 * grainAt(met * 0.4)) * crystalLit(met, up, vec4f(0.0));
  return mix(turf, ${vec3([...ground.water])} + above.rgb * above.a * ${f(ground.mirrors)} * pow(max(1.0 + way.y, 0.0), 2.0), isWater);
}

fn crystalSurroundings(local: vec3f, way: vec3f, room: vec4f) -> vec3f {
  let share = deepShare(local);
  let ahead = local + way * ${f(mist.ahead)};
  var light = mix(mistToward(way), farShine(ahead, grainAt(ahead * 0.04)) * ${f(mist.gain)}, share);
  if (share <= 0.0) {
    return light;
  }
  light = mix(light, groundBelow(local, way), smoothstep(0.02, -0.12, way.y) * share);
  let above = crownSeen(local, way);
  light = mix(light, above.rgb, above.a * share);
  return mix(light, ${vec3([...FAR_CAVE_LOOK.tree.colour])} * 0.03, trunkHides(local, way) * share);
}
`,
};

export const CRYSTALS_IN_CAVES: CrystalPlace = {
  eye: 'cave.eye.xyz',
  common: `
${CAVE_COMMON_WGSL}
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;
@group(0) @binding(7) var grit: texture_3d<f32>;
@group(0) @binding(8) var lumps: texture_3d<f32>;
${GRAIN_AT_WGSL}

fn crystalWorld(local: vec3f) -> vec3f {
  return caveWorld(local);
}

fn crystalTurned(way: vec3f) -> vec3f {
  return caveTurned(way);
}

fn crystalLit(local: vec3f, n: vec3f, room: vec4f) -> vec3f {
  return room.rgb * ${f(CAVE_LIGHT.gain * cave.lit)} * (0.5 + 0.5 * n.y) + paintOf(room.w, 1u) * ${f(CAVE_LIGHT.ambient)};
}

fn crystalSurroundings(local: vec3f, way: vec3f, room: vec4f) -> vec3f {
  let far = grainAt(way * 0.6 + local * 0.02);
  let moss = pow(max(grainAt(way * ${f(cave.moss.fine)} + local * 0.05 + 0.3), 0.0), ${f(cave.moss.narrow)}) * ${f(cave.moss.gain)};
  return caveInk(room.w, mix(${f(cave.low)}, ${f(cave.high)}, far * (0.65 + 0.35 * way.y))) + caveNeon(room.w) * moss + room.rgb * ${f(cave.wall)} * far;
}
`,
};
