/** @central How the plants of the jungle stand, move and are painted. The feet of the giants bend to the ground that was measured round each of them, so a root follows the hill it grows on, and a giant never shrinks out of anyone's way as the low plants do. Bark and moss come from jungle-bark.wgsl.ts, the light on leaves from jungle-light.wgsl.ts. What grows glowing shines more in the dark and where the being passes. Petals fold away from the being and open again behind it. */
import { makesRoomWgsl, PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/plant-body.ts';
import { GROUND_SAMPLES, JUNGLE_LAND } from '../../world/roots/jungle.ts';
import { SIGHT_VEIL_WGSL } from './sight-veil.wgsl.ts';
import { BARK_LOOK, BARK_WGSL } from './jungle-bark.wgsl.ts';
import { FOLIAGE, FOLIAGE_WGSL } from './jungle-light.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const JUNGLE_LOOK = {
  turned: { hues: [[0.5, 0.13, 0.02], [0.55, 0.3, 0.035], [0.3, 0.045, 0.02]], from: 0.8 },
  mossClimbsLess: 9,
  rooted: { full: 1, none: 10 },
  leaf: { tipShare: [0.15, 0.7] },
  fern: { tipShare: 0.45 },
  greenGlow: 0.9,
  cane: { rings: 30, tilts: 0.7, wanders: 1.7, relief: 1.6, scar: [0.035, 0.028, 0.018], old: [0.13, 0.1, 0.05], young: [0.1, 0.14, 0.04] },
  wet: { darkens: 0.8, sheen: 0.07, glint: 0.25, tight: 64, rim: 4, atMost: 0.1 },
  bouquet: { straight: 0.16, curved: 0.045, sinks: 0.25 },
  beard: [0.088, 0.1, 0.058],
  petal: [[0.5, 0.16, 0.03], [0.42, 0.05, 0.03]],
  glows: [[0.9, 0.55, 0.12], [1.1, 0.4, 0.08], [1.0, 0.2, 0.08]],
  shines: { day: 0.32, night: 1.15, touched: 1.5, reach: 2.6 },
  folds: { from: 1.1, to: 3.2, least: 0.16 },
  sways: 3.2,
  treesSway: 0.25,
  stirs: 0.1,
  room: { clearsBeing: 0, clearedBy: 0.05, goneByLens: 0.7, clearOfLens: 2.4, looksFor: 30, behindBeing: 1.6 },
  parts: { fullBy: 1.1, bendsUpTo: 1.3, bows: 0.45, sightWide: 2.1, sightFrom: 0.06, sidesFrom: [0.1, 0.7], giantsSeenFrom: 200 },
} as const;

const { shines, folds, glows, leaf, petal, turned, rooted, wet, cane } = JUNGLE_LOOK;
const isMatter = (which: keyof typeof JUNGLE_MATTER): string => `in.matter == ${JUNGLE_MATTER[which]}u`;

export const JUNGLE_WGSL = `
${ROOTS_COMMON_WGSL}
${SIGHT_VEIL_WGSL}
${FOLIAGE_WGSL}
${BARK_WGSL}
struct PlantIn {
  @location(0) at: vec3f,
  @location(1) out: vec3f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
  @location(4) place: vec4f,
  @location(5) own: vec4f,
  @location(6) bouquet: vec4f,
  @location(7) lies: vec4f,
  @location(8) liesOn: vec4f,
  @location(9) farLies: vec4f,
  @location(10) farLiesOn: vec4f,
}

struct PlantOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) @interpolate(flat) own: vec3f,
  @location(5) @interpolate(flat) matter: u32,
  @location(6) over: f32,
  @location(7) grown: vec3f,
}

${plantMotionWgsl(PLANT_GAITS.frond)}
${makesRoomWgsl(JUNGLE_LOOK.room)}
override isTree: bool = false;

fn heightOnRing(round: f32, lies: vec4f, liesOn: vec4f) -> f32 {
  let heights = array<f32, 8>(lies.x, lies.y, lies.z, lies.w, liesOn.x, liesOn.y, liesOn.z, liesOn.w);
  let before = u32(round) % 8u;
  return mix(heights[before], heights[(before + 1u) % 8u], fract(round));
}

fn groundUnder(spot: vec2f, in: PlantIn) -> f32 {
  let round = fract(atan2(spot.y, spot.x) / 6.2831853 + 1.0) * 8.0;
  let out = length(spot) / (${f(JUNGLE_LAND.rootsReach)} * max(in.own.x, 0.01));
  let near = heightOnRing(round, in.lies, in.liesOn);
  let far = heightOnRing(round, in.farLies, in.farLiesOn);
  return select(mix(near, far, min((out - ${f(GROUND_SAMPLES.rings[0])}) / ${f(GROUND_SAMPLES.rings[1] - GROUND_SAMPLES.rings[0])}, 1.4)), near * out / ${f(GROUND_SAMPLES.rings[0])}, out < ${f(GROUND_SAMPLES.rings[0])});
}

@vertex
fn plantVertex(in: PlantIn) -> PlantOut {
  let matter = u32(round(in.paint.x * 255.0)) / ${MATTER_STEP}u;
  let away = distance(in.place.xyz, roots.eye.xyz);
  let size = in.own.x * (1.0 - smoothstep(in.own.w * 0.82, in.own.w, away));
  let turned = vec2f(cos(in.place.w), sin(in.place.w));
  let isPetal = matter == ${JUNGLE_MATTER.petal}u;
  let toBeing = distance(in.place.xyz + in.at * vec3f(0.0, size, 0.0), roots.being.xyz + vec3f(0.0, 0.9, 0.0));
  let open = select(1.0, mix(${f(folds.least)}, 1.0, smoothstep(${f(folds.from)}, ${f(folds.to)}, toBeing)), isPetal);
  let isBark = matter == ${JUNGLE_MATTER.bark}u;
  let isWhole = isBark || dot(in.out, in.out) == 0.0;
  let body = select(in.at + in.out * open, in.at * vec3f(open, mix(0.3, 1.0, open), open), isWhole) * size;
  let upright = vec3f(body.x * turned.x - body.z * turned.y, body.y, body.x * turned.y + body.z * turned.x);
  let tall = max(upright.y, 0.0);
  let leant = in.bouquet.z * (${f(JUNGLE_LOOK.bouquet.straight)} * tall + ${f(JUNGLE_LOOK.bouquet.curved)} * tall * tall);
  let spun = upright + vec3f(in.bouquet.x * leant, -${f(JUNGLE_LOOK.bouquet.sinks)} * leant * in.bouquet.z, in.bouquet.y * leant);
  var sunk = 0.0;
  if (isTree) {
    sunk = groundUnder(upright.xz, in) * (1.0 - smoothstep(${f(rooted.full)}, ${f(rooted.none)}, in.at.y));
  }
  let beat = frame.camera.w * 0.7 + in.place.x * 0.05 + in.place.z * 0.04;
  let stir = vec3f(sin(beat + spun.y * 0.3), 0.35 * sin(beat * 1.7 + spun.x), cos(beat * 0.8 + spun.z * 0.4)) * ${f(JUNGLE_LOOK.stirs)};
  let blown = leanInWind(rootsWind(in.place.xyz), frame.camera.w, in.own.y, windWave(in.place.xyz, frame.camera.w)) * ${f(JUNGLE_LOOK.sways)};
  let aside = partFrom(vec3f(roots.being.x, in.place.y, roots.being.z), in.place.xyz, vec3f(0.0, 1.0, 0.0));
  let rise = clamp(upright.y / ${f(JUNGLE_LOOK.parts.fullBy)}, 0.0, ${f(JUNGLE_LOOK.parts.bendsUpTo)});
  let yields = rise * rise * select(0.0, 1.0, in.bouquet.w > 0.0);
  let loose = in.normal.w * select(1.0, ${f(JUNGLE_LOOK.treesSway)}, isTree);
  let sightTo = roots.being.xyz + vec3f(0.0, 0.9, 0.0) - roots.eye.xyz;
  let along = dot(in.place.xz - roots.eye.xz, sightTo.xz) / max(dot(sightTo.xz, sightTo.xz), 1e-3);
  let onSight = roots.eye.xyz + sightTo * clamp(along, 0.0, 1.0);
  let across = normalize(vec2f(-sightTo.z, sightTo.x) + vec2f(1e-4, 0.0));
  let beside = dot(in.place.xz - onSight.xz, across);
  let toSide = mix(sign(fract(in.place.x * 3.7 + in.place.z * 1.3) - 0.5), sign(beside), smoothstep(${f(JUNGLE_LOOK.parts.sidesFrom[0])}, ${f(JUNGLE_LOOK.parts.sidesFrom[1])}, abs(beside)));
  let bowsBy = clamp(upright.y / max(onSight.y - in.place.y, 0.6), 0.0, 1.5);
  let inTheWay = smoothstep(${f(JUNGLE_LOOK.parts.sightFrom)}, ${f(JUNGLE_LOOK.parts.sightFrom + 0.1)}, along) * (1.0 - smoothstep(0.86, 0.97, along)) * select(0.0, 1.0, in.own.w < ${f(JUNGLE_LOOK.parts.giantsSeenFrom)});
  let clearsSight = vec3f(across.x, 0.0, across.y) * toSide * max(${f(JUNGLE_LOOK.parts.sightWide)} - abs(beside), 0.0) * bowsBy * bowsBy * inTheWay;
  let gust = (stir + blown) * abs(in.bouquet.w) * loose * min(size, 1.0) + (aside - vec3f(0.0, length(aside) * ${f(JUNGLE_LOOK.parts.bows)}, 0.0)) * yields + clearsSight;
  let chest = roots.being.xyz + vec3f(0.0, 0.9, 0.0);
  let room = select(roomLeftAt(in.place.xyz, roots.eye.xyz, chest + normalize(chest - roots.eye.xyz) * ${f(JUNGLE_LOOK.room.behindBeing)}), 1.0, isTree);
  let local = in.place.xyz + (spun + vec3f(0.0, sunk, 0.0) + gust) * vec3f(room, mix(0.12, 1.0, room), room);
  let world = rootsWorld(local);
  let normal = vec3f(in.normal.x * turned.x - in.normal.z * turned.y, in.normal.y, in.normal.x * turned.y + in.normal.z * turned.x);
  return PlantOut(frame.viewProjection * vec4f(world, 1.0), world, local, normal, in.paint.yzw, in.own.xyz, matter, in.at.y * size * select(${f(JUNGLE_LOOK.mossClimbsLess)}, 1.0, isTree), select(vec3f(0.0), in.out * size + in.own.y * 41.0, isBark));
}

fn caneSwell(ring: f32) -> f32 {
  let within = fract(ring);
  return smoothstep(0.0, 0.16, within) * (1.0 - smoothstep(0.82, 1.0, within));
}

@fragment
fn plantFragment(in: PlantOut) -> @location(0) vec4f {
  if (cutAway(in.world) || hidesBeing(in.local, roots.eye.xyz, roots.being.xyz, vec3f(0.0, 1.0, 0.0), in.clip.xy, frame.screen.z)) {
    discard;
    return vec4f(0.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let close = 1.0 - smoothstep(15.0, 60.0, away);
  var n = normalize(in.normal);
  let speckle = mix(0.5, grainAt(in.local * 0.8) * 0.5 + grainAt(in.local.zxy * 2.9) * 0.5, close);
  let greens = foliageAt(in.local);
  let turnsAt = fract(in.own.y * 7.31 + in.own.z * 3.17);
  let turned = mix(mix(${vec3([...turned.hues[0]])}, ${vec3([...turned.hues[1]])}, smoothstep(0.3, 0.7, greens.patches)), ${vec3([...turned.hues[2]])}, step(0.93, turnsAt));
  let sunny = mix(greens.lit, turned, step(${f(turned.from)}, turnsAt));
  var paint = vec3f(0.0);
  var lets = ${f(FOLIAGE.lets)};
  var lies = n;
  var gloss = 1.0;
  if (${isMatter('bark')}) {
    let bark = barkAt(in.world, in.local, in.grown, n, in.over, away);
    paint = bark.paint;
    lies = bark.normal;
    lets = 0.0;
    gloss = 0.0;
  } else if (${isMatter('cane')}) {
    let ring = in.paint.z * ${f(cane.rings)} + (grainAt(in.local * ${f(cane.wanders)}) - 0.5) * ${f(cane.tilts)};
    let swell = caneSwell(ring);
    n = normalize(n + vec3f(0.0, 1.0, 0.0) * (caneSwell(ring - 0.04) - caneSwell(ring + 0.04)) * ${f(cane.relief)} * mix(0.35, 1.0, close));
    lies = n;
    let fibre = 0.8 + 0.4 * grainAt(in.local * vec3f(9.0, 0.6, 9.0));
    paint = mix(${vec3([...cane.scar])}, mix(${vec3([...cane.old])}, ${vec3([...cane.young])}, smoothstep(0.55, 1.0, in.paint.z)), swell) * fibre * (0.7 + 0.5 * speckle);
    lets = 0.0;
  } else if (${isMatter('moss')}) {
    paint = ${vec3([...BARK_LOOK.moss.paint])} * mix(vec3f(0.35, 0.42, 0.35), vec3f(1.1, 1.05, 0.7), in.paint.z) * (0.7 + 0.6 * speckle);
    gloss = 0.0;
  } else if (${isMatter('leaf')}) {
    let vein = close * (1.0 - smoothstep(0.0, 0.14, abs(fract(in.paint.z * 5.0) - 0.5)));
    let tipped = mix(${f(leaf.tipShare[0])}, ${f(leaf.tipShare[1])}, in.own.y * 0.6 + in.paint.y * 0.4);
    paint = mix(greens.deep, sunny, tipped) * (0.8 + 0.4 * speckle + 0.2 * vein);
  } else if (${isMatter('fern')}) {
    let rib = 1.0 - smoothstep(0.0, 0.5, in.paint.z);
    paint = mix(greens.deep, greens.lit, ${f(JUNGLE_LOOK.fern.tipShare)} * (0.5 + in.paint.y)) * (0.55 + 0.35 * in.own.y + 0.5 * speckle - 0.25 * rib);
  } else if (${isMatter('petal')}) {
    paint = mix(${vec3([...petal[0]])}, ${vec3([...petal[1]])}, step(0.5, in.own.z));
    let lines = abs(fract(in.paint.z * 7.0 + grainAt(in.local * 0.6)) - 0.5) * 2.0;
    paint *= 0.45 + 0.55 * in.paint.z + 0.4 * lines * close;
  } else {
    paint = ${vec3([...JUNGLE_LOOK.beard])} * (0.7 + 0.6 * speckle);
  }
  let shade = in.paint.y;
  let day = roots.across.w;
  let sun = sunAt(in.local);
  let lit = foliageLight(lies, in.local, lets, sun) * shade;
  let hue = mix(mix(${vec3([...glows[0]])}, ${vec3([...glows[1]])}, smoothstep(0.35, 0.6, in.own.z)), ${vec3([...glows[2]])}, smoothstep(0.75, 0.9, in.own.z));
  let glowing = select(hue, greens.lit * ${f(JUNGLE_LOOK.greenGlow)}, ${isMatter('leaf')} || ${isMatter('fern')});
  let touched = exp(-dot(in.local - roots.being.xyz, in.local - roots.being.xyz) / ${f(shines.reach ** 2)});
  let glow = in.paint.x * in.paint.x * (0.45 + 0.55 * in.paint.z) * (mix(${f(shines.night)}, ${f(shines.day)}, day) + ${f(shines.touched)} * touched);
  let toEye = normalize(roots.eye.xyz - in.local);
  let facing = select(-lies, lies, dot(lies, toEye) > 0.0);
  let rim = pow(max(1.0 - dot(facing, toEye), 0.0), ${f(wet.rim)});
  let sheen = roots.skyFill.rgb * skyOver(in.local) * rim * ${f(wet.sheen)};
  let glint = roots.sunlight.rgb * sun * pow(max(dot(reflect(-toEye, facing), roots.sunWay.xyz), 0.0), ${f(wet.tight)}) * ${f(wet.glint)};
  return vec4f(paint * ${f(wet.darkens)} * lit + min((sheen + glint) * gloss * shade, vec3f(${f(wet.atMost)})) + glowing * glow, 1.0);
}
`;
