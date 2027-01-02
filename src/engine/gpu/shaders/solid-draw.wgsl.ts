/** @central Draws any set of solids. The vertex stage moves each kind the way its set says (still, bobbing on water, leaving its post by day, swaying) and bends flames and leaves; the fragment stage paints each matter: solid, lamp glass, flame coloured by height with a torn tip, leaves with broken colour and sparkling snow on what faces up, wood grown old (old-wood.wgsl.ts), stone a mason dressed and the wind has worn since (materials/stone.ts), and pools of light laid over the ground. */
import { SKY_FRAME } from '../../world/sky.ts';
import { CUT_STONE_GRAMMAR, layeredWgsl, livingTreeWgsl, lumpedWgsl } from '../../mappings/textures/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { BROKEN_COLOUR_WGSL } from '../../world/broken-colour.ts';
import { FIRE, FIRE_COLOURS } from '../../world/fire.ts';
import { FLOATING_LANTERN_WGSL, FLOATING_LANTERNS } from '../../world/floating-lanterns.ts';
import { ASIDE_SPAN } from '../../mesh/solid-mesh.ts';
import { SWAYING_WGSL } from '../../mappings/swaying/index.ts';
import { BREEZE_WGSL } from '../../world/breeze.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { type GardenPart, MATTERS, type Matter } from '../../world/garden-part.ts';
import { LEAF_SNOW } from '../../world/leaf-snow.ts';
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import { MOTIONS, SOLIDS, SOLIDS_EACH, type Motion, type SolidSet } from '../../world/solid-set.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { OLD_WOOD_WGSL } from './old-wood.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { SOLID_STRUCT_WGSL } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const SNOW_BARK = { moss: [0.045, 0.058, 0.03], mossy: -0.1, barely: -1.5, frozen: 0.2, wornLeaves: 0.1, snowTakes: 0.55 } as const;
export const SNOW_LEAF = { worn: 0.16, dries: 0.34, wilts: 0.45, freezes: 0.5, rime: { from: 0.55, most: 0.55, inShade: 0.5 }, deepens: 0.72 } as const;
const WORN_STONE = { worn: 0.55, aged: 0.5, shifts: 17, dustMetres: 0.35, dust: [1.16, 1.1, 1] } as const;
const TAU = 2 * Math.PI;
const matter = (name: Matter): string => `${MATTERS.indexOf(name)}.0`;
const motion = (name: Motion): string => `${MOTIONS.indexOf(name)}u`;

const WORN_STONE_WGSL = `
fn stoneLit(in: SolidOut, n: vec3f, up: vec3f, open: f32, tone: vec3f) -> vec3f {
  let sun = frame.sun.xyz;
  let sunLight = sunLightAt(in.world, sun, frame.sun.w);
  let facing = clamp((dot(n, sun) + ${f(SOLIDS.stoneWrap)}) / ${f(1 + SOLIDS.stoneWrap)}, 0.0, 1.0) * open;
  let grounded = mix(${f(SOLIDS.stoneDarkAtFoot)}, 1.0, clamp(in.aboveFoot / ${f(SOLIDS.stoneFootMetres)}, 0.0, 1.0));
  return tone * mix(in.otherPaint, in.color, facing) * (sunLight * facing + (skyAmbient(n, sun) + groundLight(n, up, sun, sunLight)) * grounded);
}

fn wornStone(in: SolidOut, n: vec3f, up: vec3f, open: f32, spot: Spot, across: vec3f, down: vec3f) -> vec3f {
  let stone = cutStoneGrown(spot, Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), 0.0, ${f(WORN_STONE.worn)}, ${f(WORN_STONE.aged)});
  let dust = clamp(1.0 - in.aboveFoot / ${f(WORN_STONE.dustMetres)}, 0.0, 1.0) * 0.5 + 0.5 * smoothstep(0.6, 0.95, dot(n, up));
  return stoneLit(in, tippedBy(stone.climbs * (1.0 - 0.6 * dust), n, across, down), up, open, mix(stone.tone, ${vec3(WORN_STONE.dust)}, 0.6 * dust));
}
`;

export const hasStone = (set: SolidSet): boolean => Object.values(set).some(({ parts }) => parts.some((part) => part.matter === 'stone'));

const tallestOf = (parts: readonly GardenPart[]): number => parts.reduce((most, { shape: { rings } }) => rings.reduce((high, { at }) => Math.max(high, at[1]), most), 0);

export function solidDrawWgsl(plan: PlanetPlan, set: SolidSet): string {
  const kinds = Object.values(set);
  const isStretched = kinds.some(({ stretches }) => stretches);
  const isStony = hasStone(set);
  const paints = kinds.reduce((sum, kind) => sum + kind.parts.length, 0);
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${SOLID_STRUCT_WGSL}
${PALETTE_BLEND_WGSL}
${PASSING_SHADE_WGSL}
${BROKEN_COLOUR_WGSL}
${FLOATING_LANTERN_WGSL}
${OLD_WOOD_WGSL}
struct Paint {
  own: vec4f,
  look: vec4f,
  dark: vec4f,
}

@group(1) @binding(0) var<storage, read> solids: array<Solid, ${SOLIDS_EACH}>;
@group(1) @binding(1) var<storage, read> paints: array<Paint, ${paints}>;
@group(1) @binding(3) var grit: texture_3d<f32>;
@group(1) @binding(4) var gritSampler: sampler;
${livingTreeWgsl()}
${isStony ? `@group(1) @binding(5) var lumps: texture_3d<f32>;
${lumpedWgsl('gritSampler')}${layeredWgsl('cutStoneGrown', CUT_STONE_GRAMMAR)}${WORN_STONE_WGSL}` : ''}
${WIND_WGSL}
${SWAYING_WGSL}
${BREEZE_WGSL}
const MOTION = array<u32, ${kinds.length}>(${kinds.map((kind) => motion(kind.motion)).join(', ')});
const REACHES = array<f32, ${kinds.length}>(${kinds.map((kind) => f(kind.reachMetres)).join(', ')});
const TALLS = array<f32, ${kinds.length}>(${kinds.map(({ parts }) => f(tallestOf(parts))).join(', ')});
${isStretched ? `const STRETCHES = array<vec3f, ${kinds.length}>(${kinds.map(({ stretches }) => vec3(stretches?.along ?? [0, 0, 0])).join(', ')});` : ''}
const LAMP = ${matter('lamp')};
const FLAME = ${matter('flame')};
const LEAF = ${matter('leaf')};
const COBBLE = ${matter('cobble')};
const TWIG = ${matter('twig')};
const BROADLEAF = ${matter('broadleaf')};
const POST = ${matter('post')};
const BEAM = ${matter('beam')};
const STONE = ${matter('stone')};
const BARK = ${matter('bark')};
const PAINTED_POST = ${matter('painted post')};
const GLOW = ${vec3(SOLIDS.glow)};

struct SolidIn {
  @location(0) at: vec4f,
  @location(1) normal: vec4f,
  @location(2) gives: f32,
}

struct SolidOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) color: vec3f,
  @location(2) glow: vec3f,
  @location(3) normal: vec3f,
  @location(4) @interpolate(flat) faceted: f32,
  @location(5) @interpolate(flat) matter: f32,
  @location(6) rise: f32,
  @location(7) local: vec3f,
  @location(8) @interpolate(flat) otherPaint: vec3f,
  @location(9) @interpolate(flat) own: f32,
  @location(10) facing: vec3f,
  @location(11) @interpolate(flat) sunned: f32,
  @location(12) aboveFoot: f32,
  @location(13) aside: f32,
  @location(14) @interpolate(flat) land: vec2f,
  @location(15) @interpolate(flat) habit: u32,
}

fn painted(paint: Paint, biome: u32, states: vec4f) -> vec3f {
  let ruling = linearOfOklab(ruledThroughDay(biome, u32(paint.look.x), states)) * paint.look.y;
  return mix(ruling, paint.own.rgb, paint.own.a);
}

fn flameBend(rise: f32, own: f32, tongue: f32) -> vec2f {
  let climb = frame.camera.w * ${f(FIRE.risesPerSecond * FIRE.wavesPerMetre)};
  let wave = rise * ${f(FIRE.wavesPerMetre)};
  let phase = own * 40.0 + tongue * 1.9;
  let loose = ${f(FIRE.bendMetres)} * rise * sqrt(rise);
  return loose * vec2f(sin(wave - climb + phase) + 0.45 * sin(wave * 2.1 - climb * 1.7 + phase * 2.3), cos(wave * 0.9 - climb * 1.1 + phase * 1.4) + 0.45 * sin(wave * 1.9 - climb * 2.1 - phase));
}

@vertex
fn solidVertex(in: SolidIn, @builtin(instance_index) instance: u32) -> SolidOut {
  let solid = solids[instance];
  let up = solid.up.xyz;
  let own = solid.up.w;
  let part = u32(in.at.w);
  let paint = paints[part];
  let kindOfMatter = paint.look.w;
  let kind = u32(solid.root.w);
  let biome = u32(solid.look.x);
  let size = solid.look.z;
  let states = dayStateShares(frame.sun.xyz, up);
  let basis = tangentBasis(up);
  let color = painted(paint, biome, states);
  let sunHeight = dot(frame.sun.xyz, up);
  var at = in.at.xyz * size${isStretched ? ' * mix(vec3f(1.0), vec3f(solid.stands.x), STRETCHES[kind])' : ''};
  var turn = solid.look.y;
  var root = solid.root.xyz + up * giantPress(solid.root.xyz);
  var upright = up;
  var sways = 0.0;
  var lit = 1.0 - smoothstep(${f(SOLIDS.fullGlowBelowSun)}, ${f(SOLIDS.glowsBelowSun)}, sunHeight);
  if (MOTION[kind] == ${motion('bob')}) {
    at.y += ${f(SOLIDS.bobMetres)} * sin(frame.camera.w * ${f(TAU / SOLIDS.bobSeconds)} + own * ${f(TAU)});
  } else if (MOTION[kind] == ${motion('float')}) {
    let pose = floatingLanternPose(sunHeight, frame.camera.w, own);
    lit = pose.lit;
    upright = normalize(up + basis[0] * pose.sway.x + basis[1] * pose.sway.y);
    root += basis[0] * pose.offset.x + up * pose.offset.y + basis[1] * pose.offset.z + (up - upright) * ${f(FLOATING_LANTERNS.hangsFromMetres)};
    turn += pose.turn;
  } else if (MOTION[kind] == ${motion('sway')}) {
    sways = in.gives * size;
  }
  if (kindOfMatter == FLAME) {
    let bend = flameBend(in.normal.w, own, f32(part % ${FIRE.tongues}u));
    at.x += bend.x;
    at.z += bend.y;
    at.y += 0.06 * in.normal.w * sin(frame.camera.w * 9.0 + own * 30.0 + f32(part));
  }
  let facing = basis[0] * cos(turn) + basis[1] * sin(turn);
  let north = normalize(cross(upright, facing));
  let east = cross(north, upright);
  let reach = REACHES[kind];
  let grown = 1.0 - smoothstep(reach * ${f(1 - SOLIDS.fadesOver)}, reach, distance(solid.root.xyz, frame.centre.xyz));
  var local = east * at.x + north * at.z + upright * at.y;
  if (sways > 0.0) {
    local += swayedBy(local, sways, breezeAt(root, up, east, TALLS[kind] * size, own));
  }
  let world = root + local * grown;
  let glow = mix(GLOW, GLOW * color * 2.0, ${f(SOLIDS.glowFollowsPalette)}) * lit * select(0.0, 1.0, kindOfMatter == LAMP);
  var out: SolidOut;
  out.clip = clipOf(world);
  if (grown < 0.02 || (CASTS && kindOfMatter == FLAME)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.normal = east * in.normal.x + north * in.normal.z + upright * in.normal.y;
  out.faceted = paint.look.z;
  out.matter = kindOfMatter;
  let isLeaf = kindOfMatter == LEAF || kindOfMatter == BROADLEAF;
  out.color = select(color, brokenInstance(color, own, f32(part)), isLeaf || kindOfMatter == COBBLE);
  out.glow = glow;
  out.rise = in.normal.w;
  out.local = in.at.xyz;
  out.otherPaint = linearOfOklab(ruledThroughDay(biome, 3u, states));
  if (kindOfMatter == STONE) {
    let step = paletteStep(biome, biome, 0.0, u32(paint.look.x), states);
    let tone = mix(${f(SOLIDS.stoneTones[0])}, ${f(SOLIDS.stoneTones[1])}, fract(own * 7.3));
    out.color = linearOfOklab(paint.own.rgb + step) * tone;
    out.otherPaint = linearOfOklab(paint.dark.rgb + step) * tone;
${isStony && isStretched ? `    let bedded = in.at.xyz * mix(vec3f(1.0), vec3f(solid.stands.x), STRETCHES[kind]);
    out.local = select(bedded.yxz, bedded, STRETCHES[kind].x > 0.0) + own * ${f(WORN_STONE.shifts)};
` : ''}  }
  out.sunned = solid.stands.y;
  out.aboveFoot = solid.stands.z + dot(world - solid.root.xyz, up);
  out.own = select(own, fract(own + f32(part) * 0.618034), isLeaf);
  out.aside = (fract(in.at.w) - 0.5) / ${f(ASIDE_SPAN)};
  out.facing = in.normal.xyz;
  out.land = vec2f(solid.look.w, solid.stands.w);
  out.habit = u32(paint.dark.w);
  return out;
}

fn grainFacing(cell: vec3i) -> vec3f {
  let first = hash3(cell, 47u);
  return normalize(vec3f(unitOf(first), unitOf(first >> 16u), unitOf(hash3(cell, 53u))) - 0.5);
}

fn flameLight(in: SolidOut) -> vec3f {
  let climbing = vec3f(in.local.x, in.local.y - frame.camera.w * ${f(FIRE.risesPerSecond)}, in.local.z) * ${f(FIRE.tearsPerMetre)} + vec3f(in.own * 50.0);
  let torn = 0.5 + 0.5 * gradientNoise3(climbing, 41u);
  let burnt = smoothstep(${f(FIRE.tornFrom)}, 1.0, in.rise);
  if (torn < burnt * 0.8) {
    discard;
    return vec3f(0.0);
  }
  let heat = in.rise + 0.35 * (0.5 - torn);
  let color = mix(mix(${vec3(FIRE_COLOURS.core)}, ${vec3(FIRE_COLOURS.body)}, smoothstep(0.05, 0.5, heat)), ${vec3(FIRE_COLOURS.tip)}, smoothstep(0.5, 1.0, heat));
  return color * ${f(FIRE.brightness)} * mix(1.0, 0.45, smoothstep(0.4, 1.0, heat));
}

fn snowOn(world: vec3f, facesUp: f32) -> f32 {
  let crusted = 0.5 + 0.5 * gradientNoise3(world * ${f(LEAF_SNOW.clumpsPerMetre)}, 43u);
  return smoothstep(${f(LEAF_SNOW.bareBelow)}, ${f(LEAF_SNOW.whiteAbove)}, facesUp + ${f(LEAF_SNOW.raggedness)} * (crusted - 0.5));
}

@diagnostic(off, derivative_uniformity)
fn snowLeaf(in: SolidOut, place: LeafPlace) -> LivingLeaf {
  let age = leafAge(in.own, ${f(SNOW_LEAF.worn)} + ${f(SNOW_LEAF.dries)} * max(-in.land.x, 0.0));
  var skin = livingNeedle(place, age);
  if (in.matter == BROADLEAF) {
    skin = livingLeaf(place, age);
  }
  skin.tone *= 1.0 - ${f(SNOW_LEAF.wilts)} * max(skin.aged.dry, 0.5 * skin.aged.yellow);
  return skin;
}

fn rimed(in: SolidOut, paint: vec3f) -> vec3f {
  let deep = paint * mix(${f(SNOW_LEAF.deepens)}, 1.0, smoothstep(0.0, 0.5, in.rise));
  let edge = smoothstep(${f(SNOW_LEAF.rime.from)}, 1.0, max(abs(in.aside), in.rise));
  let wet = clamp(0.5 + ${f(SNOW_LEAF.freezes)} * in.land.x + ${f(SNOW_LEAF.rime.inShade)} * in.land.y, 0.0, 1.0);
  return mix(deep, in.otherPaint, edge * wet * ${f(SNOW_LEAF.rime.most)});
}

@fragment
fn solidFragment(in: SolidOut) -> @location(0) vec4f {
  let facet = normalize(cross(dpdx(in.world), dpdy(in.world)));
  let pixel = Pixel(dpdx(in.local), dpdy(in.local));
  let leaf = leafPlaceOf(vec2f(in.aside, in.rise), in.world, facet, in.own);
  let spot = limbSpot(in.local.xzy + in.own * 53.0, 1.0);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  if (in.matter == FLAME) {
    return vec4f(flameLight(in), 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toCamera = frame.camera.xyz - in.world;
  let view = normalize(toCamera);
  let faced = facet * sign(dot(facet, view) + 1e-5);
  var n = normalize(mix(in.normal + faced * 1e-3, faced, in.faceted));
  let open = in.sunned * passingShade(in.world + n * 0.02, sun);
${isStony ? `  if (in.matter == STONE) {
    return vec4f(wornStone(in, n, up, open, Spot(in.local, pixel.right, pixel.down), leaf.across, leaf.down), 1.0);
  }
` : ''}  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * open;
  let halfway = normalize(sun + view);
  var color = in.color;
  var sparkle = 0.0;
  var skyOpen = 1.0;
  let isBark = in.matter == BARK || in.matter == TWIG;
  let isLeaf = in.matter == LEAF || in.matter == BROADLEAF;
  if (isBark) {
    let mossy = select(${f(SNOW_BARK.mossy)}, ${f(SNOW_BARK.barely)}, in.matter == TWIG);
    let skin = livingWood(spot, WoodPaint(color * 0.3, color * 1.7, vec3f(dot(color, vec3f(0.3, 0.6, 0.1)) * 1.5), ${vec3(SNOW_BARK.moss)}, mossy, in.habit), Stance(n, leaf.across, leaf.down, dot(n, up), in.aboveFoot, 1.0, in.land.x - ${f(SNOW_BARK.frozen)}, shadedSide(n, up, ${vec3(SKY_FRAME.axis)}, in.land.y), 1.0));
    color = mix(skin.paint, in.otherPaint, snowOn(in.world, dot(skin.normal, up) + ${f(SNOW_BARK.snowTakes)}));
    n = skin.normal;
    skyOpen = skin.open;
  }
  if (isLeaf) {
    let skin = snowLeaf(in, leaf);
    if (skin.aged.isEaten) {
      discard;
      return vec4f(0.0, 0.0, 0.0, 1.0);
    }
    color = rimed(in, color * skin.tone);
    n = normalize(n + skin.normal - leaf.n);
  }
  if (isLeaf || in.matter == COBBLE) {
    let snow = snowOn(in.world, dot(n, up));
    color = mix(color, in.otherPaint, snow);
    let grain = grainFacing(vec3i(floor(in.world * ${f(LEAF_SNOW.grainsPerMetre)})));
    sparkle = smoothstep(${f(LEAF_SNOW.sparkleFrom)}, 1.0, dot(grain, halfway)) * snow * (1.0 - smoothstep(${f(LEAF_SNOW.sparkleNear)}, ${f(LEAF_SNOW.sparkleFar)}, length(toCamera)));
  }
  let isWood = in.matter >= POST && in.matter < STONE;
  if (isWood) {
    let along = select(vec3f(0.0, 0.0, 1.0), vec3f(0.0, 1.0, 0.0), in.matter == POST || in.matter == PAINTED_POST);
    let place = in.local + vec3f(in.own * 53.0, 0.0, in.own * 31.0);
    let weather = clamp(0.7 + 0.3 * dot(n, up), 0.0, 1.0);
    if (in.matter > BEAM) {
      color = agedPaint(place, normalize(in.facing + vec3f(0.0, 1e-4, 0.0)), along, color, weather, pixel).colour;
    } else {
      color = agedWood(place, normalize(in.facing + vec3f(0.0, 1e-4, 0.0)), along, color, weather, 0.0, pixel).colour;
    }
  }
  let lit = sunLight * clamp(dot(n, sun), 0.0, 1.0) + skyAmbient(n, sun) * skyOpen + groundLight(n, up, sun, sunLight);
  let shine = pow(max(dot(n, halfway), 0.0), ${f(SOLIDS.shineSharpness)}) * select(${f(SOLIDS.shine)}, 0.0, isWood || isBark);
  return vec4f(color * lit + sunLight * shine + sparkle * ${f(LEAF_SNOW.sparkle)} * (sunLight + skyAmbient(up, sun)) + in.glow, 1.0);
}
`;
}
