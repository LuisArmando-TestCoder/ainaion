/** @central The skin of the skull mask (mesh/skull-mask-mesh.ts) and how it sits on a head. Its paint is stacked from coarse to fine: bone that is pale where hands rubbed it and dark wherever dirt could stay, in the sockets, under the cheekbones, between the teeth and in streaks that ran down from them; then the layers of the material bone; then two black stripes sprayed from the front, which let go first on the edges and where the bone below is blotted; then black cloth in the holes. Everything is asked in metres of the mask itself, so it is as fine on every head and sinks with distance by the rule of its grammar. Its carving settles by `settledCarving`, as all carvings do. */
import { GROWN_WGSL, heapedKitWgsl, layeredWgsl, BONE_GRAMMAR, OLD_PAINT_GRAMMAR, STRETCHED_GRAMMAR } from '../../mappings/textures/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { SKULL_MASK } from '../../mesh/skull-mask.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LAID_VERTEX_WGSL, SETTLED_CARVING_WGSL } from './laid-vertex.wgsl.ts';
import { OWN_BODY_WGSL } from './own-body.wgsl.ts';
import { PERSON_LIGHT_WGSL } from './person-light.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MASK_ROWS = 15;

export const SKULL_SKIN = {
  bone: { rubbed: [0.62, 0.59, 0.52], pale: [0.4, 0.375, 0.32], stained: [0.12, 0.105, 0.082], dirt: [0.018, 0.014, 0.011], tooth: [0.5, 0.42, 0.27] },
  soil: { hollow: 1, shut: 0.9, cloud: 1.1, blotch: 0.7, streak: 0.45, rubbed: 0.5, rests: 0.14, stains: [0, 0.5], blackens: [0.45, 1.05] },
  clouds: 0.06,
  blotches: 0.016,
  streaks: { metres: 0.007, longer: 0.12, from: [0.02, 0.34] },
  stripe: { from: 0.0265, to: 0.0475, soft: 0.0003, wanders: 0.0022, colour: [0.011, 0.011, 0.012], holds: 0.48, rubbed: 0.5, blotch: 0.95, cloud: 0.35, bone: 0.5, teeth: 0.5, edge: 0.05, lip: 0.07, front: [-0.4, -0.1], aged: 0.8 },
  cloth: [0.0045, 0.0045, 0.005],
  finer: 2.6,
  slack: 0.12,
  shade: 0.3,
} as const satisfies Record<string, unknown> & { readonly cloth: Vec3 };

const { bone: B, soil: D, stripe: P, streaks: S } = SKULL_SKIN;
const between = ([from, to]: readonly [number, number], value: string): string => `smoothstep(${f(from)}, ${f(to)}, ${value})`;

export const SKULL_SKIN_WGSL = `
${heapedKitWgsl()}${GROWN_WGSL}
${layeredWgsl('boneGrown', BONE_GRAMMAR)}
${layeredWgsl('stripeGrown', OLD_PAINT_GRAMMAR)}
${layeredWgsl('holeCloth', STRETCHED_GRAMMAR)}
const UNTHREADED = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));

struct SkullLies {
  open: f32,
  hollow: f32,
  rubbed: f32,
  tooth: f32,
  cloth: f32,
  front: f32,
}

fn skullBone(spot: Spot, lies: SkullLies, cloud: f32, blotch: f32) -> Grown {
  let run = vec3f(1.0, ${f(S.longer)}, 1.0);
  let ran = gritOn(Spot(spot.at * run, spot.across * run, spot.down * run), ${f(1 / (5 * S.metres))}).w;
  let streak = ${between(S.from, 'ran')} * (0.4 + lies.front);
  let soil = ${f(D.rests)} + ${f(D.hollow)} * lies.hollow + ${f(D.shut)} * (1.0 - lies.open) + ${f(D.cloud)} * cloud + ${f(D.blotch)} * blotch + ${f(D.streak)} * streak - ${f(D.rubbed)} * lies.rubbed;
  let soiled = clamp(soil, 0.0, 1.0);
  let grown = boneGrown(spot, UNTHREADED, soiled, lies.rubbed);
  let clean = mix(mix(${vec3(B.pale)}, ${vec3(B.tooth)}, lies.tooth), ${vec3(B.rubbed)}, lies.rubbed * (1.0 - 0.5 * lies.tooth));
  let stained = mix(clean, ${vec3(B.stained)}, ${between(D.stains, 'soil')});
  return Grown(mix(stained, ${vec3(B.dirt)}, ${between(D.blackens, 'soil + 0.25 * (1.0 - grown.tone.g)')}) * grown.tone, grown.climbs);
}

fn skullSkin(spot: Spot, lies: SkullLies) -> Grown {
  let cloud = gritOn(spot, ${f(1 / (5 * SKULL_SKIN.clouds))}).w;
  let blotch = gritOn(spot, ${f(1 / (5 * SKULL_SKIN.blotches))}).w;
  let bone = skullBone(spot, lies, cloud, blotch);
  let aside = abs(spot.at.x) + ${f(P.wanders)} * blotch;
  let sprayed = smoothstep(${f(P.from - P.soft)}, ${f(P.from + P.soft)}, aside) * (1.0 - smoothstep(${f(P.to - P.soft)}, ${f(P.to + P.soft)}, aside)) * ${between(P.front, 'lies.front + 0.2 * blotch')};
  let film = stripeGrown(Spot(spot.at.xzy, spot.across.xzy, spot.down.xzy), UNTHREADED, 0.0, lies.rubbed, ${f(P.aged)});
  let stays = ${f(P.holds)} - ${f(P.rubbed)} * lies.rubbed - ${f(P.teeth)} * lies.tooth + ${f(P.blotch)} * blotch + ${f(P.cloud)} * cloud + ${f(P.bone)} * (film.tone.g - 1.0);
  let share = sprayed * smoothstep(0.0, ${f(P.edge)}, stays);
  let lip = sprayed * smoothstep(${f(-P.lip)}, 0.0, stays) * (1.0 - share);
  let painted = mix(bone.tone * (1.0 - 0.5 * lip), ${vec3(P.colour)} * film.tone, share);
  let gauze = Spot(spot.at * ${f(SKULL_SKIN.finer)}, spot.across * ${f(SKULL_SKIN.finer)}, spot.down * ${f(SKULL_SKIN.finer)});
  let weave = holeCloth(gauze, Threads(gauze.at.x, gauze.at.y, vec2f(gauze.across.x, gauze.down.x), vec2f(gauze.across.y, gauze.down.y)), 0.0, 0.5, 0.5);
  let tone = mix(painted, ${vec3(SKULL_SKIN.cloth)} * weave.tone, lies.cloth);
  let climbs = mix(mix(bone.climbs, 0.6 * bone.climbs + film.climbs, share), ${f(SKULL_SKIN.slack)} * weave.climbs, lies.cloth);
  return Grown(tone * mix(${f(SKULL_SKIN.shade)}, 1.0, lies.open), climbs);
}
`;

export const skullMaskWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${PERSON_LIGHT_WGSL}
${INTERLEAVED_WGSL}
${OWN_BODY_WGSL}
@group(1) @binding(1) var grit: texture_3d<f32>;
@group(1) @binding(2) var lumps: texture_3d<f32>;
@group(1) @binding(3) var gritSampler: sampler;
${SKULL_SKIN_WGSL}
${LAID_VERTEX_WGSL}
${SETTLED_CARVING_WGSL}

struct Wearer {
  turn: vec4f,
  place: vec4f,
  clip: vec4f,
  own: vec4f,
}

@group(1) @binding(0) var<uniform> wearers: array<Wearer, ${MASK_ROWS}>;

struct MaskIn {
  @location(0) at: vec3f,
  @location(1) normal: vec4f,
  @location(2) rests: vec4f,
  @location(3) proud: vec4f,
  @location(4) lies: vec4f,
  @location(5) stands: vec2f,
}

struct MaskOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) rest: vec3f,
  @location(3) lies: vec3f,
  @location(4) made: vec3f,
  @location(5) @interpolate(flat) which: u32,
}

struct MaskShown {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

@vertex
fn maskVertex(in: MaskIn, @builtin(instance_index) which: u32) -> MaskOut {
  let wearer = wearers[which];
  let metres = wearer.place.w * ${f(SKULL_MASK.worn)};
  let away = distance(wearer.place.xyz + turnedBy(wearer.turn, in.at) * metres, frame.camera.xyz) / metres;
  let settled = settledCarving(LaidCorner(in.at, vec2f(0.0), in.normal, in.rests, in.stands, 0u, in.proud), away);
  let world = wearer.place.xyz + turnedBy(wearer.turn, settled.local) * metres;
  return MaskOut(frame.viewProjection * vec4f(world, 1.0), world, turnedBy(wearer.turn, settled.normal), in.at * ${f(SKULL_MASK.worn)}, in.lies.xyz, vec3f(in.rests.w, in.normal.w, settled.normal.z), which);
}

@fragment
fn maskFragment(in: MaskOut) -> MaskShown {
  let wearer = wearers[in.which];
  let isOwn = wearer.own.x > 0.5;
  let spot = spotOf(in.rest, 1.0);
  let across = dpdx(in.world);
  let down = dpdy(in.world);
  let isGone = select(dot(in.world, wearer.clip.xyz) + wearer.clip.w < 0.0 || cutAway(in.world), isOwnGone(in.world, in.clip.xy), isOwn);
  if (isGone) {
    discard;
    return MaskShown(vec4f(0.0, 0.0, 0.0, 1.0), 0.0);
  }
  let facing = normalize(in.normal);
  let skin = skullSkin(spot, SkullLies(in.lies.x, in.lies.y, in.lies.z, in.made.x, in.made.y, in.made.z));
  let n = tippedBy(skin.climbs, select(facing, -facing, dot(facing, frame.camera.xyz - in.world) < 0.0), across, down);
  let lit = personLit(in.world, n, skin.tone, interleaved(in.clip.xy, 0.0));
  return MaskShown(vec4f(lit, 1.0), select(in.clip.z, beforeTheBall(in.world, in.clip.z), isOwn));
}
`;
