/** @central The giants' skin: white feathers and hide from two sheets of pictures, and, where the pictures are too coarse for a body this tall, the bands of two materials (mappings/textures/material-grammar.wgsl.ts): feather on whatever its bones make a feather, hide on the rest, each finer the closer the lens comes. It takes the light of the place it stands in, the open sky or the great hall (body-light.wgsl.ts). Under the hill there is no sun, so there a giant is lit from above by the light of the hall it stands in. Close to the eyes its down stands off the hide in shells, each a slice through the same pelt (`DOWN_PELT`, mappings/textures/pelt.wgsl.ts). A pixel looks on from its shell along its own line of sight down to the next one (`looks`) and then back to where it first met a hair (`nearer`), more often the closer the lens, so hairs stand whole between the shells and no shell has to be added. Past the reach of the shells the skin wears the same pelt flat (`downFromAfar`). The beak is horn (`BEAK_GRAMMAR`) under paint of its own (`GIANT_HORN`) and grows out of a bare yellow skin with the nostrils in it, over which the down thins out. Mud climbs the legs, old down yellows at its roots and rime sits on its tips (`GIANT_AGE`), as the land the giant walks on and its age tell it through `damp`, `cold` and `aged` in its draw. The farthest levels carry no pictures and are coloured from one shade per vertex. */
import { GIANT_BEAK, GIANT_COAT_WGSL, GIANT_EYES } from '../../world/giant-coat.ts';
import { BEAK_GRAMMAR, DOWN_PELT, EYE_WGSL, eyeWgsl, FEATHER_GRAMMAR, GROWN_WGSL, HIDE_GRAMMAR, layeredWgsl, MATERIAL_WGSL, PELT_WGSL, peltWgsl, RAPTOR_EYE, surfaceGrownWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { boneThreadsWgsl } from '../bone-threads.ts';
import { BODY_LIGHT_WGSL } from './body-light.wgsl.ts';
import { COAT_LIGHT_WGSL } from './coat-light.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { BONE_BLEND_WGSL, DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const GIANT_BONES = 216;
export const GIANT_COUNT = 4;
export const GIANT_DRAWS = GIANT_COUNT * 2;
export const GIANT_DRAW_FLOATS = 16;
export const GIANT_VERTEX_BYTES = 24;
export const GIANT_LOOK = {
  relief: 1.1,
  lift: 1.02,
  darkest: 0.02,
  shadeTint: [0.94, 1, 1.07],
  paleTint: [1.01, 1, 0.975],
  ownShadowFrom: 0.05,
  littleShadowFrom: 0.08,
  bareFadesFrom: 25,
  bareFadesTo: 70,
  hallFromBelow: 0.7,
  hallRim: 0.16,
  bareTint: [0.84, 0.85, 0.9],
  furrowTint: [0.9, 1, 1.18],
} as const;
export const GIANT_DOWN = {
  shells: 7,
  metres: 0.44,
  lies: [-0.8, -0.62, 0],
  waves: { by: 0.22, each: [[0.9, 0.35, 0.5], [0.4, 0.8, 1.1], [0.7, 0.25, -0.9]] },
  sways: 0.05,
  swaySeconds: 2.6,
  root: [0.5, 0.47, 0.47],
  tip: [0.97, 0.96, 0.94],
  rootOpen: 0.42,
  sunReaches: 0.16,
  sunShades: 2.2,
  fadesFrom: 28,
  fadesTo: 55,
  looks: { hair: { each: 0.026, most: 4 }, fibre: { each: 0.014, most: 6 } },
  nearer: 2,
  flattestSight: 0.2,
  blurs: 1.5,
  flat: { at: 0.5, paint: 0.72, open: 0.8, sunned: 0.85 },
} as const;
export const GIANT_HORN = {
  paints: [[0.46, 0.37, 0.2], [0.27, 0.2, 0.125], [0.05, 0.046, 0.046]],
  turnsAt: [0.078, 0.096, 0.111],
  over: 0.88,
  cere: [0.5, 0.37, 0.17],
  cereWears: 0.7,
  nostril: [0.05, 0.03, 0.025],
  polish: { horn: 0.62, cere: 0.25, dulls: 0.75 },
} as const;
export const GIANT_EYE = { polish: [0.5, 1.45] } as const;
export const GIANT_AGE = {
  mud: [0.19, 0.145, 0.105],
  old: [0.93, 0.83, 0.64],
  rime: [0.86, 0.92, 1],
  frosts: 0.55,
  onHorn: 0.55,
  onDown: 0.82,
  toHollows: 3,
  clumps: 0.55,
  yellows: 0.55,
  bleachedOver: 0.75,
} as const;

const f = (value: number): string => value.toFixed(4);
const tint = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const GIANT_DRAW_WGSL = `
struct GiantDraw {
  giant: f32,
  plain: f32,
  owned: vec2f,
  cut: vec4f,
  hall: vec4f,
  height: f32,
  damp: f32,
  cold: f32,
  aged: f32,
}

@group(1) @binding(0) var<storage, read> bones: array<DualQuaternion, ${GIANT_BONES * GIANT_COUNT}>;
@group(1) @binding(1) var<uniform> draws: array<GiantDraw, ${GIANT_DRAWS}>;

fn giantBone(joints: vec4u, weights: vec4f, which: u32) -> DualQuaternion {
  return boneBlend(joints, weights, u32(draws[which].giant) * ${GIANT_BONES}u);
}

fn giantStands(position: vec3f, joints: vec4u, weights: vec4f, which: u32) -> vec3f {
  let bone = giantBone(joints, weights, which);
  return turnedBy(bone.real, position * draws[which].height) + translationOf(bone);
}
`;

export function giantWgsl(plan: PlanetPlan, tallest: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${BODY_LIGHT_WGSL}
${DUAL_QUATERNION_WGSL}
${BONE_BLEND_WGSL}
${GIANT_COAT_WGSL}
${GIANT_DRAW_WGSL}@group(1) @binding(2) var colour: texture_2d<f32>;
@group(1) @binding(3) var relief: texture_2d<f32>;
@group(1) @binding(4) var skinSampler: sampler;
@group(1) @binding(5) var grit: texture_3d<f32>;
@group(1) @binding(6) var gritSampler: sampler;
@group(1) @binding(7) var<uniform> boneThreads: BoneThreadTable;
${boneThreadsWgsl(GIANT_BONES)}
${MATERIAL_WGSL}
${COAT_LIGHT_WGSL}
${GROWN_WGSL}
${PELT_WGSL}
${peltWgsl('downGrown', DOWN_PELT)}
${layeredWgsl('beakGrown', BEAK_GRAMMAR)}
${EYE_WGSL}
${eyeWgsl('eyeSeen', RAPTOR_EYE)}
${surfaceGrownWgsl({ threaded: FEATHER_GRAMMAR, plain: HIDE_GRAMMAR })}

struct SkinIn {
  @location(0) position: vec4f,
  @location(1) normalShade: vec4f,
  @location(2) uv: vec2f,
  @location(3) joints: vec4u,
  @location(4) weights: vec4f,
}

struct SkinOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) rest: vec3f,
  @location(4) shade: f32,
  @location(5) @interpolate(flat) which: u32,
  @location(6) threads: vec3f,
  @location(7) fromLens: vec3f,
  @location(8) lies: vec3f,
  @location(9) @interpolate(flat) turned: vec4f,
}

fn lieOfDown(rest: vec3f, stood: vec3f) -> vec3f {
  let beat = frame.camera.w * ${f((2 * Math.PI) / GIANT_DOWN.swaySeconds)} + dot(rest, vec3f(0.35, 0.2, 0.3));
  let waves = sin(vec3f(${GIANT_DOWN.waves.each.map((way) => `dot(rest, ${tint(way)})`).join(', ')}));
  let lies = ${tint(GIANT_DOWN.lies)} + ${f(GIANT_DOWN.waves.by)} * waves + ${f(GIANT_DOWN.sways)} * vec3f(sin(beat), 0.0, cos(beat * 0.8));
  return lies - stood * dot(lies, stood);
}

fn downShown(world: vec3f) -> f32 {
  return 1.0 - smoothstep(${f(GIANT_DOWN.fadesFrom)}, ${f(GIANT_DOWN.fadesTo)}, distance(world, frame.camera.xyz));
}

@vertex
fn giantVertex(in: SkinIn, @builtin(instance_index) which: u32) -> SkinOut {
  let bone = giantBone(in.joints, in.weights, which);
  let rest = in.position.xyz * draws[which].height;
  let world = giantStands(in.position.xyz, in.joints, in.weights, which);
  return SkinOut(frame.viewProjection * vec4f(world, 1.0), world, turnedBy(bone.real, in.normalShade.xyz), in.uv, rest, in.normalShade.w, which, threadsAt(rest, draws[which].height, in.joints, in.weights), world - frame.camera.xyz, turnedBy(bone.real, in.normalShade.xyz + lieOfDown(rest, in.normalShade.xyz)), bone.real);
}

struct DownOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) rest: vec3f,
  @location(4) @interpolate(flat) layer: vec2u,
  @location(5) grows: f32,
  @location(6) fromLens: vec3f,
  @location(7) toLensAtRest: vec3f,
  @location(8) stoodAtRest: vec3f,
  @location(9) leansAtRest: vec3f,
  @location(10) leans: vec3f,
  @location(11) sunAtRest: vec3f,
  @location(12) soiled: f32,
}

@vertex
fn giantDownVertex(in: SkinIn, @builtin(instance_index) instance: u32) -> DownOut {
  let which = instance / ${GIANT_DOWN.shells}u;
  let shell = ${GIANT_DOWN.shells - 1}u - instance % ${GIANT_DOWN.shells}u;
  let bone = boneBlend(in.joints, in.weights, u32(draws[which].giant) * ${GIANT_BONES}u);
  let rest = in.position.xyz * draws[which].height;
  let skin = turnedBy(bone.real, rest) + translationOf(bone);
  let height = (f32(shell) + 1.0) / ${f(GIANT_DOWN.shells)};
  let lies = lieOfDown(rest, in.normalShade.xyz);
  let grows = in.normalShade.xyz * height + lies * height * height;
  let shown = downShown(skin);
  let place = in.position.xyz;
  let toward = towardHook(place);
  let world = skin + turnedBy(bone.real, grows) * ${f(GIANT_DOWN.metres)} * shown;
  let placed = frame.viewProjection * vec4f(world, 1.0);
  let fromLens = world - frame.camera.xyz;
  return DownOut(
    select(vec4f(0.0, 0.0, -1.0, 1.0), placed, shown > 0.0),
    world,
    turnedBy(bone.real, in.normalShade.xyz),
    in.uv,
    rest,
    vec2u(which, shell),
    coatFrom(place, toward) * (1.0 - threadedShare(in.joints, in.weights)),
    fromLens,
    turnedBy(vec4f(-bone.real.xyz, bone.real.w), -fromLens),
    in.normalShade.xyz,
    in.normalShade.xyz + 2.0 * height * lies,
    turnedBy(bone.real, in.normalShade.xyz + 2.0 * height * lies),
    turnedBy(vec4f(-bone.real.xyz, bone.real.w), frame.sun.xyz),
    soiledAt(place, toward, draws[which].damp, draws[which].aged),
  );
}

fn slidesPerFall(toLens: vec3f, stood: vec3f, leans: vec3f) -> vec3f {
  let sight = normalize(toLens);
  let facing = dot(sight, stood);
  let held = select(-1.0, 1.0, facing >= 0.0) * max(abs(facing), ${f(GIANT_DOWN.flattestSight)});
  return leans - sight * dot(leans, stood) / held;
}

fn bumped(across: vec3f, down: vec3f, n: vec3f, uv: vec2f, bump: vec3f) -> vec3f {
  let uvAcross = dpdx(uv);
  let uvDown = dpdy(uv);
  let first = cross(down, n);
  let second = cross(n, across);
  let tangent = first * uvAcross.x + second * uvDown.x;
  let bitangent = first * uvAcross.y + second * uvDown.y;
  let size = max(max(dot(tangent, tangent), dot(bitangent, bitangent)), 1e-20);
  return normalize((tangent * bump.x - bitangent * bump.y) * inverseSqrt(size) * ${f(GIANT_LOOK.relief)} + n * bump.z);
}

struct Worn {
  toward: f32,
  worn: f32,
  soiled: f32,
}

fn wornAt(place: vec3f, damp: f32, aged: f32) -> Worn {
  let toward = towardHook(place);
  return Worn(toward, wornFrom(toward, aged), soiledAt(place, toward, damp, aged));
}

fn hornPaint(ahead: f32, picture: vec3f) -> vec3f {
  let sunlit = mix(${tint(GIANT_HORN.paints[0])}, ${tint(GIANT_HORN.paints[1])}, smoothstep(${f(GIANT_HORN.turnsAt[0])}, ${f(GIANT_HORN.turnsAt[1])}, ahead));
  let paint = mix(sunlit, ${tint(GIANT_HORN.paints[2])}, smoothstep(${f(GIANT_HORN.turnsAt[1])}, ${f(GIANT_HORN.turnsAt[2])}, ahead));
  return mix(picture, paint, ${f(GIANT_HORN.over)});
}

struct Horn {
  albedo: vec3f,
  climbs: vec2f,
  polish: f32,
}

fn hornOn(spot: Spot, hide: vec3f, worn: Worn, place: vec3f, height: f32, size: f32, picture: vec3f) -> Horn {
  let horny = beakFrom(worn.toward);
  var horn = Grown(vec3f(1.0), vec2f(0.0));
  if (horny > 0.0) {
    horn = beakGrown(spot, threadsRound(spot, vec2f(0.0), ${f(GIANT_BEAK.girth)} * height / size), worn.worn, worn.soiled);
  }
  let soft = mix(picture, ${tint(GIANT_HORN.cere)}, ${f(GIANT_HORN.cereWears)}) * max(1.0 + hide.x, 0.2);
  let clean = mix(soft, hornPaint(worn.toward, picture) * horn.tone, horny);
  let hollow = clamp(1.0 + ${f(GIANT_AGE.toHollows)} * (1.0 - mix(1.0 + hide.x, horn.tone.y, horny)), 0.0, 2.0);
  let dirt = clamp(worn.soiled * hollow * ${f(GIANT_AGE.onHorn)}, 0.0, 1.0);
  let albedo = mix(mix(clean, ${tint(GIANT_AGE.mud)}, dirt), ${tint(GIANT_HORN.nostril)}, nostrilAt(place));
  let polish = mix(${f(GIANT_HORN.polish.cere)}, ${f(GIANT_HORN.polish.horn)}, horny) * (1.0 - ${f(GIANT_HORN.polish.dulls)} * clamp(dirt + 1.0 - horn.tone.x, 0.0, 1.0));
  return Horn(albedo, mix(hide.yz, horn.climbs, horny) * size, polish);
}

fn downPaint(picture: vec3f, tuft: Tuft, high: f32, soiled: f32, cold: f32, aged: f32) -> vec3f {
  let clean = (picture * ${f(GIANT_LOOK.lift)} + ${f(GIANT_LOOK.darkest)}) * tuft.tone * mix(${tint(GIANT_DOWN.root)}, ${tint(GIANT_DOWN.tip)}, high);
  let yellowed = clean * mix(vec3f(1.0), ${tint(GIANT_AGE.old)}, ${f(GIANT_AGE.yellows)} * (1.0 + aged) * tuft.chance * (1.0 - ${f(GIANT_AGE.bleachedOver)} * high));
  let rimed = mix(yellowed, ${tint(GIANT_AGE.rime)} * tuft.tone, ${f(GIANT_AGE.frosts)} * max(cold, 0.0) * high);
  return mix(rimed, ${tint(GIANT_AGE.mud)} * tuft.tone, clamp(soiled * ${f(GIANT_AGE.onDown)} * (1.0 + ${f(GIANT_AGE.clumps)} * (2.0 * tuft.chance - 1.0)), 0.0, 0.95));
}

fn downFromAfar(in: SkinOut, restAcross: vec3f, restDown: vec3f, broad: vec3f, across: vec3f, down: vec3f, picture: vec3f, soiled: f32, owner: f32) -> vec3f {
  let shown = downShown(in.world);
  var tuft = Tuft(1.0, vec3f(1.0), vec3f(0.0), 0.5);
  if (shown < 1.0) {
    tuft = downGrown(in.rest, ${f(GIANT_DOWN.flat.at)}, 0.0, ${f(GIANT_DOWN.blurs)} * pixelOf(restAcross, restDown), soiled);
  }
  let paint = downPaint(picture, tuft, ${f(GIANT_DOWN.flat.paint)} * (1.0 - shown), soiled, draws[in.which].cold, draws[in.which].aged);
  let n = tippedBy(vec2f(dot(tuft.climbs, restAcross), dot(tuft.climbs, restDown)), broad, across, down);
  let strand = Strand(normalize(in.lies), tuft.chance, ${f(GIANT_DOWN.flat.open)}, ${f(GIANT_DOWN.flat.sunned)});
  return furWhereItStands(in.world, n, strand, paint, owner);
}

fn plainColour(shade: f32) -> vec3f {
  return mix(${tint(GIANT_LOOK.shadeTint)}, ${tint(GIANT_LOOK.paleTint)}, shade) * shade;
}

fn hallLit(world: vec3f, n: vec3f, skin: vec3f, light: vec3f) -> vec3f {
  let fromAbove = 0.5 + 0.5 * dot(n, normalize(world));
  let edge = pow(1.0 - clamp(dot(n, normalize(frame.camera.xyz - world)), 0.0, 1.0), 3.0);
  return light * (skin * mix(${f(GIANT_LOOK.hallFromBelow)}, 1.0, fromAbove) + edge * ${f(GIANT_LOOK.hallRim)});
}

fn ownedPixel(pixel: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(floor(pixel), vec2f(0.06711056, 0.00583715))));
}

@fragment
fn giantFragment(in: SkinOut) -> @location(0) vec4f {
  let draw = draws[in.which];
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  let size = sqrt(draw.height / ${f(tallest)});
  let spot = spotOf(in.rest, 1.0 / size);
  let threads = threadsOf(in.threads.xy, 1.0 / size);
  let place = in.rest / draw.height;
  let restAcross = dpdx(in.rest);
  let restDown = dpdy(in.rest);
  let beakSpot = spotOf(inBeak(place) * draw.height, 1.0 / size);
  let bump = textureSample(relief, skinSampler, in.uv).xyz * 2.0 - 1.0;
  let picture = textureSample(colour, skinSampler, in.uv).rgb;
  let smoothNormal = normalize(in.normal);
  let broad = select(bumped(across, down, smoothNormal, in.uv, bump), smoothNormal, draw.plain > 0.5);
  let owner = ownedPixel(in.clip.xy);
  if (owner < draw.owned.x || owner >= draw.owned.y || cutAway(in.world) || dot(draw.cut.xyz, in.world) + draw.cut.w < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let isGreat = draw.height > ${f(tallest / 2)};
  if (isGreat) {
    largeShadowStartsAt = ${f(GIANT_LOOK.ownShadowFrom)} * draw.height;
    smallShadowStartsAt = 0.0;
  } else {
    largeShadowStartsAt = 0.0;
    smallShadowStartsAt = ${f(GIANT_LOOK.littleShadowFrom)} * draw.height;
  }
  let worn = wornAt(place, draw.damp, draw.aged);
  let coat = coatFrom(place, worn.toward);
  let downy = select(0.0, coat * (1.0 - in.threads.z), isGreat);
  if (downy >= 1.0) {
    return vec4f(downFromAfar(in, restAcross, restDown, broad, across, down, picture, worn.soiled, owner), 1.0);
  }
  let grown = surfaceGrown(spot, threads, in.threads.z);
  let n = tippedBy(grown.yz * size, broad, across, down);
  let nearness = 1.0 - smoothstep(${f(GIANT_LOOK.bareFadesFrom)}, ${f(GIANT_LOOK.bareFadesTo)}, distance(in.world, frame.camera.xyz) / size);
  let base = select(picture, plainColour(in.shade), draw.plain > 0.5) * ${f(GIANT_LOOK.lift)} + ${f(GIANT_LOOK.darkest)};
  let bare = mix(${tint(GIANT_LOOK.bareTint)}, vec3f(1.0), max(coat, 1.0 - nearness));
  let skin = base * bare * pow(vec3f(max(1.0 + grown.x, 0.0)), ${tint(GIANT_LOOK.furrowTint)});
  if (draw.hall.w > 0.0) {
    return vec4f(hallLit(in.world, n, skin, draw.hall.rgb), 1.0);
  }
  var lit: vec3f;
  let ball = eyeBallMet(place, turnedBy(vec4f(-in.turned.xyz, in.turned.w), normalize(-in.fromLens)));
  var eye = EyeSeen(0.0, vec3f(0.0), 0.0);
  if (ball.isMet) {
    eye = eyeSeen(ball.at.xy, pixelOf(restAcross, restDown) / (${f(GIANT_EYES.wide)} * draw.height));
  }
  if (eye.share > 0.0) {
    let wet = mix(${f(GIANT_EYE.polish[0])}, ${f(GIANT_EYE.polish[1])}, eye.wet);
    lit = mix(skin, hornWhereItStands(in.world, turnedBy(in.turned, ball.faces), eye.tone, wet, owner), eye.share);
  } else if (cereFrom(worn.toward) > 0.0) {
    let horn = hornOn(beakSpot, grown, worn, place, draw.height, size, picture);
    let under = normalize(mix(broad, smoothNormal, beakFrom(worn.toward)));
    lit = hornWhereItStands(in.world, tippedBy(horn.climbs, under, across, down), horn.albedo, horn.polish, owner);
  } else {
    lit = litWhereItStands(in.world, n, mix(skin, ${tint(GIANT_AGE.mud)}, worn.soiled * ${f(GIANT_AGE.onHorn)}), owner);
  }
  if (downy <= 0.0) {
    return vec4f(lit, 1.0);
  }
  return vec4f(mix(lit, downFromAfar(in, restAcross, restDown, broad, across, down, picture, worn.soiled, owner), downy), 1.0);
}

@fragment
fn giantDownFragment(in: DownOut) -> @location(0) vec4f {
  let draw = draws[in.layer.x];
  let picture = textureSample(colour, skinSampler, in.uv).rgb;
  let restAcross = dpdx(in.rest);
  let restDown = dpdy(in.rest);
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  let owner = ownedPixel(in.clip.xy);
  let soiled = in.soiled;
  let grows = in.grows * downShown(in.world);
  var height = (f32(in.layer.y) + 1.0) / ${f(GIANT_DOWN.shells)};
  if (grows <= 0.0 || owner < draw.owned.x || owner >= draw.owned.y || cutAway(in.world) || dot(draw.cut.xyz, in.world) + draw.cut.w < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let pixel = ${f(GIANT_DOWN.blurs)} * pixelOf(restAcross, restDown);
  let split = stillSeen(${f(DOWN_PELT.layers[2].metres)}, pixel);
  let isUnderLens = stillSeen(${f(DOWN_PELT.layers[4].metres)}, pixel) > 0.0;
  let way = slidesPerFall(in.toLensAtRest, in.stoodAtRest, in.leansAtRest) * select(-1.0, 1.0, dot(in.toLensAtRest, in.stoodAtRest) >= 0.0) * ${f(GIANT_DOWN.metres)};
  let wide = length(way) * split * ${f(1 / GIANT_DOWN.shells)};
  let looks = clamp(ceil(wide / select(${f(GIANT_DOWN.looks.hair.each)}, ${f(GIANT_DOWN.looks.fibre.each)}, isUnderLens)), 1.0, select(${f(GIANT_DOWN.looks.hair.most)}, ${f(GIANT_DOWN.looks.fibre.most)}, isUnderLens));
  let falls = split / (${f(GIANT_DOWN.shells)} * looks);
  let slides = way * falls;
  var rest = in.rest;
  var tuft = downGrown(rest, height, height / grows, pixel, soiled);
  var look = 1.0;
  for (; look < looks && height > tuft.tall * grows; look += 1.0) {
    rest += slides;
    height -= falls;
    tuft = downGrown(rest, height, height / grows, pixel, soiled);
  }
  var back = select(0.0, 0.5, look > 1.0);
  for (var nearer = 0; nearer < ${GIANT_DOWN.nearer} && back > 0.0 && height <= tuft.tall * grows; nearer++) {
    let between = downGrown(rest - back * slides, height + back * falls, (height + back * falls) / grows, pixel, soiled);
    if (height + back * falls <= between.tall * grows) {
      rest -= back * slides;
      height += back * falls;
      tuft = between;
    }
    back *= 0.5;
  }
  if (height > tuft.tall * grows) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  largeShadowStartsAt = ${f(GIANT_LOOK.ownShadowFrom)} * draw.height;
  smallShadowStartsAt = 0.0;
  let n = tippedBy(vec2f(dot(tuft.climbs, restAcross), dot(tuft.climbs, restDown)), normalize(in.normal), across, down);
  let high = clamp(height / max(tuft.tall * grows, 1e-3), 0.0, 1.0);
  let towardSun = downGrown(rest + in.sunAtRest * ${f(GIANT_DOWN.sunReaches)}, height, 0.0, max(pixel, ${f(DOWN_PELT.layers[1].metres / 2)}), soiled);
  let climbsToSun = height + max(dot(in.sunAtRest, in.stoodAtRest), 0.0) * ${f(GIANT_DOWN.sunReaches / GIANT_DOWN.metres)};
  let sunned = exp(-${f(GIANT_DOWN.sunShades)} * max(towardSun.tall * grows - climbsToSun, 0.0));
  let strand = Strand(normalize(in.leans), tuft.chance, mix(${f(GIANT_DOWN.rootOpen)}, 1.0, height), sunned);
  return vec4f(furWhereItStands(in.world, n, strand, downPaint(picture, tuft, high, soiled, draw.cold, draw.aged), owner), 1.0);
}
`;
}
