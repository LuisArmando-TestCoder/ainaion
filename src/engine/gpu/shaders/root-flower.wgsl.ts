/** @central The little flowers of the rift and of the mouth of its caves. The first sods of every plot of the lawn, ROOT_FLOWERS.share of them all, bear one each, so a flower stands in the grass, keeps its place and needs no sowing of its own. It has the shape, the thinning and the manners of the meadow flowers: it leans in the same wind, parts before the being, and glows only when a shaft of sun touches it among shade. Its light is that of the lawn round it. The white flowers that lead through the rift are drawn here too, but all of them stand at every distance, and they glow of themselves, most in the dark. */
import { EAST_OF_WGSL } from '../../techniques/index.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { BOUQUETS } from '../../world/bouquets.ts';
import { LIGHT_FLOWER, LIGHT_FLOWERS } from '../../world/roots/light-flowers.ts';
import { ROOT_FLOWERS } from '../../world/root-flowers.ts';
import { REVEALED, SMALLEST_DOT, SUN_TOUCH, type Wildflower, WILDFLOWER_FIELD, WILDFLOWER_STAGES } from '../../world/wildflowers.ts';
import { FLOWER_SHAPE_WGSL, flowerKindsWgsl, revealedWgsl } from './flower-shape.wgsl.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { SILK, SILK_WGSL } from '../../world/silk.ts';
import { FOLIAGE_WGSL } from './jungle-light.wgsl.ts';
import { CAVE_LAWN_WGSL, CAVE_SKY, RIFT_LAWN_WGSL } from './lawn-light.wgsl.ts';
import { PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SOD_STRUCT_WGSL } from './sods.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

interface FlowerLook {
  readonly kinds: readonly Wildflower[];
  readonly stands: string;
  readonly glow: number;
  readonly ray: string;
  readonly lit: string;
}

const SUN_AMONG_SHADE_WGSL = `
fn sunAmongShade(local: vec3f) -> f32 {
  let here = sunAt(local) * roots.sunlight.w;
  if (here <= 0.0) {
    return 0.0;
  }
  var around = 0.0;
  for (var side = 0u; side < 4u; side++) {
    let turn = f32(side) * 0.5 * PI;
    around += 0.25 * sunAt(local + vec3f(cos(turn), 0.0, sin(turn)) * ${f(ROOT_FLOWERS.roundRay)});
  }
  return smoothstep(${SUN_TOUCH.lit.map(f).join(', ')}, here) * smoothstep(${ROOT_FLOWERS.amongShade.map(f).join(', ')}, 1.0 - around);
}
`;

const rootFlowerWgsl = (lawn: string, seed: number, { kinds, stands, glow, ray, lit }: FlowerLook): string => `
${lawn}
const SEED: u32 = ${seed >>> 0}u;
${GRADIENT_NOISE_WGSL}
${SILK_WGSL}
${plantMotionWgsl(PLANT_GAITS.blade)}
${SOD_STRUCT_WGSL}
@group(1) @binding(0) var<storage, read> sods: array<Sod>;
const PI = 3.14159265;
${flowerKindsWgsl(kinds)}
${EAST_OF_WGSL}
${FLOWER_SHAPE_WGSL}
${revealedWgsl(REVEALED)}
struct FlowerOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) petal: vec3f,
  @location(4) heart: vec3f,
  @location(5) spot: vec2f,
  @location(6) glow: vec3f,
  @location(7) @interpolate(flat) day: f32,
  @location(8) light: vec3f,
  @location(9) sheet: vec4f,
  @location(10) fromLens: vec3f,
  @location(11) @interpolate(flat) grows: vec4f,
  @location(12) @interpolate(flat) habit: vec3f,
}

fn companyAt(spot: vec2f) -> f32 {
  return 0.5 + 0.5 * sin(spot.x * 0.61 + 1.9 * sin(spot.y * 0.47 + 0.2 * spot.x));
}

struct Standing {
  stand: Stand,
  kind: Wildflower,
  share: f32,
  touched: f32,
  breath: f32,
}

const NOT_STANDING = Standing();

fn grownOn(sod: Sod) -> Standing {
  let seed = f32(sod.seed >> 1u) / 2147483648.0;
  let away = distance(sod.at, roots.eye.xyz);
  let stands = ${stands};
  let grown = stands * (1.0 - smoothstep(${ROOT_FLOWERS.fades.map(f).join(', ')}, away));
  if (grown < 0.02) {
    return NOT_STANDING;
  }
  let up = vec3f(0.0, 1.0, 0.0);
  let looks = fract(vec4f(seed) * vec4f(17.31, 41.17, 73.93, 113.7));
  let company = companyAt(sod.at.xz) + 0.12 * looks.x;
  let species = fract(select(looks.x, company, looks.y < ${f(WILDFLOWER_FIELD.keepsCompany)}));
  let kind = KINDS[min(u32(species * ${f(kinds.length)}), ${kinds.length - 1}u)];
  let lens = vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y);
  let pixel = 2.0 * away / (length(lens) * frame.screen.y);
  let own = mix(${WILDFLOWER_FIELD.sizes.map(f).join(', ')}, looks.z);
  let seenLarger = clamp(pixel * ${f(SMALLEST_DOT.pixels)} / (headOf(kind) * own), 1.0, ${f(SMALLEST_DOT.grows)});
  let mound = silkMound(normalize(rootsWorld(sod.at)) * roots.up.w);
  let heaped = mix(${WILDFLOWER_FIELD.followsMound.map(f).join(', ')}, mound);
  let overClumps = mix(1.0, ${f(ROOT_FLOWERS.overClumps.times)}, smoothstep(${f(ROOT_FLOWERS.overClumps.from)}, ${f(ROOT_FLOWERS.overClumps.by)}, away));
  let stem = (mix(kind.form.z, kind.form.w, looks.w) * heaped * ${f(ROOT_FLOWERS.taller)} + mound * ${f(SILK.heaps)}) * overClumps * grown;
  let turn = seed * 2.0 * PI;
  let bend = leanInWind(rootsWind(sod.at), frame.camera.w, turn, windWave(sod.at, frame.camera.w)) + partFrom(roots.being.xyz, sod.at, up);
  let tall = stem / (1.0 + 0.5 * dot(bend, bend));
  let top = sod.at + (up + bend) * tall;
  let axis = normalize(up + bend * 2.0 + vec3f(cos(turn), sin(turn * 1.7), sin(turn)) * 0.28);
  let touched = ${ray};
  let breath = 1.0 + ${f(SUN_TOUCH.breathes)} * sin(frame.camera.w * ${f((2 * Math.PI) / SUN_TOUCH.breathSeconds)} + turn * 5.0);
  let size = own * seenLarger * grown;
  let stand = Stand(sod.at, up, bend, top, axis, turn, looks.z, tall, size, headOf(kind) * size * (1.0 + ${f(SUN_TOUCH.swells)} * touched), 1.0 - smoothstep(${f(0.65 * WILDFLOWER_STAGES.simple.within)}, ${f(WILDFLOWER_STAGES.simple.within)}, away), lifeOf(looks.z, 0.0), vec3f(1.0));
  return Standing(stand, kind, grown, touched, breath);
}

@vertex
fn flowerVertex(@location(0) place: vec4f, @builtin(instance_index) index: u32) -> FlowerOut {
  let sod = sods[index];
  let flower = grownOn(sod);
  if (flower.share <= 0.0) {
    return FlowerOut(vec4f(0.0, 0.0, -1.0, 1.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec2f(0.0), vec3f(0.0), 0.0, vec3f(0.0), vec4f(0.0), vec3f(0.0), vec4f(0.0), vec3f(0.0));
  }
  let kind = flower.kind;
  let part = bloomPart(place, kind, flower.stand, roots.eye.xyz, ${f(ROOT_FLOWERS.stem)} * flower.share);
  let world = rootsWorld(part.leaf.world);
  let clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world, 1.0), part.leaf.shown > 0.5);
  let isFloret = select(1.0, 0.0, kind.form.y == OPEN_FLOWER);
  return FlowerOut(clip, world, part.leaf.world, part.leaf.normal, part.petal, kind.heart.rgb, place.yz, lawnGlow(sod.at, sod.light), lawnDay(sod.at, sod.light), vec3f(flower.touched * flower.breath, isFloret, part.rise), part.leaf.sheet, part.leaf.world - roots.eye.xyz, vec4f(part.which, fract(flower.stand.seed + place.x * 0.618), kind.shape.w, place.w * isFloret), vec3f(part.life.opens, part.life.withers, kind.leaf));
}

@fragment
fn flowerFragment(in: FlowerOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let leaf = vec4f(in.spot, in.grows.xy);
  let seen = 1.0 - smoothstep(0.15, 0.6, max(fwidth(leaf.x), fwidth(leaf.y)));
  let sheet = bloomSheet(in.sheet, leaf.z, leaf.w, in.light.y);
  let habit = Habit(Life(in.habit.x, in.habit.y), in.habit.z);
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  if (cutAway(in.world) || isOffBloom(leaf, sheet, in.light.y, in.grows.zw, habit)) {
    discard;
    return vec4f(0.0);
  }
  let up = vec3f(0.0, 1.0, 0.0);
  let isStem = leaf.z == ${f(FLOWER_PART.stem)};
  let isLeaf = leaf.z <= ${f(FLOWER_PART.leaf)};
  let grown = flowerGrown(leaf.z, sheet);
  let faced = select(select(-in.normal, in.normal, front), faceForward(in.normal, in.fromLens, in.normal), isStem || isLeaf);
  let n = flowerNormal(grown, normalize(mix(faced, up, ${f(ROOT_FLOWERS.groundLight)})), across, down);
  if (isStem || isLeaf) {
    let green = ${vec3([...ROOT_FLOWERS.stemGreen])};
    let paint = select(green, leafInTime(green, sheet, habit.life), isLeaf) * grown.tone * (0.4 + 0.6 * in.light.z);
    return vec4f(${lit}, 1.0);
  }
  let bloom = bloomPaint(leaf, in.petal, in.heart, in.light.y, seen, sheet, habit.life, select(1.0, 0.0, front));
  let paint = bloom.paint * grown.tone;
  return vec4f(${lit} + mix(paint, vec3f(1.0), ${f(SUN_TOUCH.whitens)}) * in.light.x * ${f(glow)}, 1.0);
}
`;

const SOWN_AMONG_GRASS = { kinds: BOUQUETS.rift, glow: ROOT_FLOWERS.glow, stands: `1.0 - smoothstep(1.0, ${f(REVEALED.fadesOver)}, f32(sod.seed >> 16u) / 65536.0 / (${f(ROOT_FLOWERS.share)} * revealedShare(away)))` } as const;
const IN_THE_RIFT = `paint * mix(in.glow, foliageLight(n, in.local, ${f(ROOT_FLOWERS.lets)}, sunAt(in.local)), in.day)`;

export const riftFlowersWgsl = (seed: number): string => rootFlowerWgsl(`${RIFT_LAWN_WGSL}${FOLIAGE_WGSL}${SUN_AMONG_SHADE_WGSL}`, seed, {
  ...SOWN_AMONG_GRASS,
  ray: 'sunAmongShade(top)',
  lit: IN_THE_RIFT,
});

const FLOWER_HALO_WGSL = `
struct HaloOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: f32,
}

const HALO_CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

@vertex
fn haloVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> HaloOut {
  let flower = grownOn(sods[index]);
  let toEye = normalize(roots.eye.xyz - flower.stand.top);
  let side = normalize(cross(vec3f(0.0, 1.0, 0.0), toEye));
  let corner = HALO_CORNERS[vertex];
  let world = rootsWorld(flower.stand.top + (side * corner.x + cross(toEye, side) * corner.y + toEye * 0.3) * ${f(LIGHT_FLOWERS.halo.wide)});
  let clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world, 1.0), flower.share > 0.0 && !cutAway(world));
  return HaloOut(clip, corner, flower.share * flower.touched * flower.breath * ${f(LIGHT_FLOWERS.halo.gain)});
}

@fragment
fn haloFragment(in: HaloOut) -> @location(0) vec4f {
  let off = min(dot(in.spot, in.spot), 1.0);
  return vec4f(${vec3([...LIGHT_FLOWERS.colour])} * in.light * (1.0 - off) * (1.0 - off) * exp(-3.0 * off), 0.0);
}
`;

export const lightFlowersWgsl = (seed: number): string => `${rootFlowerWgsl(`${RIFT_LAWN_WGSL}${FOLIAGE_WGSL}`, seed, {
  kinds: [LIGHT_FLOWER],
  stands: '1.0',
  glow: LIGHT_FLOWERS.glow,
  ray: `mix(1.0, ${f(LIGHT_FLOWERS.byDay)}, roots.across.w * lawnDay(sod.at, sod.light))`,
  lit: IN_THE_RIFT,
})}${FLOWER_HALO_WGSL}`;

export const caveFlowersWgsl = (seed: number): string => rootFlowerWgsl(CAVE_LAWN_WGSL, seed, {
  ...SOWN_AMONG_GRASS,
  ray: '0.0',
  lit: `paint * (0.6 + 0.5 * dot(n, up)) * (${CAVE_SKY} * in.day + in.glow)`,
});
