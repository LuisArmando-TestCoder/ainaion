/** @central The light on the jungle of the planetoid. Its leaves are lit from above and let the glow of the mist through from behind; moss climbs the bark from every side that looks up; and what grows glowing shines more in the dark and where the being passes. Petals fold away from the being and open again behind it. */
import { makesRoomWgsl, PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/jungle-plants.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const JUNGLE_LOOK = {
  bark: [0.085, 0.05, 0.028],
  moss: [0.055, 0.075, 0.018],
  foliage: { deep: [0.028, 0.05, 0.016], lit: [0.15, 0.16, 0.035], turned: [[0.5, 0.13, 0.02], [0.55, 0.3, 0.035], [0.3, 0.045, 0.02]], turnsFrom: 0.8, patch: 0.03 },
  leaf: { tipShare: [0.15, 0.7] },
  fern: { tipShare: 0.45 },
  greenGlow: 0.9,
  cane: { rings: 30, tilts: 0.7, wanders: 1.7, relief: 1.6, scar: [0.035, 0.028, 0.018], old: [0.13, 0.1, 0.05], young: [0.1, 0.14, 0.04] },
  wet: { darkens: 0.8, sheen: 0.07, glint: 0.25, tight: 64, rim: 4, atMost: 0.1 },
  bouquet: { straight: 0.16, curved: 0.045, sinks: 0.25 },
  beard: [0.1, 0.11, 0.04],
  petal: [[0.5, 0.16, 0.03], [0.42, 0.05, 0.03]],
  glows: [[0.9, 0.55, 0.12], [1.1, 0.4, 0.08], [1.0, 0.2, 0.08]],
  shines: { day: 0.32, night: 1.15, touched: 1.5, reach: 2.6 },
  lets: 0.85,
  folds: { from: 1.1, to: 3.2, least: 0.16 },
  sways: 3.2,
  stirs: 0.1,
  room: { clearsBeing: 0, clearedBy: 0.05, goneByLens: 0.7, clearOfLens: 2.4, looksFor: 30, behindBeing: 1.6 },
  parts: { fullBy: 1.1, bows: 0.45, sightWide: 2.1, sightFrom: 0.06, sidesFrom: [0.1, 0.7], giantsSeenFrom: 200 },
} as const;

const { shines, folds, glows, leaf, petal, foliage, wet, cane } = JUNGLE_LOOK;
const isMatter = (which: keyof typeof JUNGLE_MATTER): string => `in.matter == ${JUNGLE_MATTER[which]}u`;

export const JUNGLE_WGSL = `
${ROOTS_COMMON_WGSL}
struct PlantIn {
  @location(0) at: vec3f,
  @location(1) out: vec3f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
  @location(4) place: vec4f,
  @location(5) own: vec4f,
  @location(6) bouquet: vec4f,
}

struct PlantOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) @interpolate(flat) own: vec3f,
  @location(5) @interpolate(flat) matter: u32,
}

${plantMotionWgsl(PLANT_GAITS.frond)}
${makesRoomWgsl(JUNGLE_LOOK.room)}
@vertex
fn plantVertex(in: PlantIn) -> PlantOut {
  let matter = u32(round(in.paint.x * 255.0)) / ${MATTER_STEP}u;
  let away = distance(in.place.xyz, roots.eye.xyz);
  let size = in.own.x * (1.0 - smoothstep(in.own.w * 0.82, in.own.w, away));
  let turned = vec2f(cos(in.place.w), sin(in.place.w));
  let isPetal = matter == ${JUNGLE_MATTER.petal}u;
  let toBeing = distance(in.place.xyz + in.at * vec3f(0.0, size, 0.0), roots.being.xyz + vec3f(0.0, 0.9, 0.0));
  let open = select(1.0, mix(${f(folds.least)}, 1.0, smoothstep(${f(folds.from)}, ${f(folds.to)}, toBeing)), isPetal);
  let isWhole = dot(in.out, in.out) == 0.0;
  let body = select(in.at + in.out * open, in.at * vec3f(open, mix(0.3, 1.0, open), open), isWhole) * size;
  let upright = vec3f(body.x * turned.x - body.z * turned.y, body.y, body.x * turned.y + body.z * turned.x);
  let tall = max(upright.y, 0.0);
  let leant = in.bouquet.z * (${f(JUNGLE_LOOK.bouquet.straight)} * tall + ${f(JUNGLE_LOOK.bouquet.curved)} * tall * tall);
  let spun = upright + vec3f(in.bouquet.x * leant, -${f(JUNGLE_LOOK.bouquet.sinks)} * leant * in.bouquet.z, in.bouquet.y * leant);
  let beat = frame.camera.w * 0.7 + in.place.x * 0.05 + in.place.z * 0.04;
  let stir = vec3f(sin(beat + spun.y * 0.3), 0.35 * sin(beat * 1.7 + spun.x), cos(beat * 0.8 + spun.z * 0.4)) * ${f(JUNGLE_LOOK.stirs)};
  let blown = leanInWind(rootsWind(in.place.xyz), frame.camera.w, in.own.y, windWave(in.place.xyz, frame.camera.w)) * ${f(JUNGLE_LOOK.sways)};
  let aside = partFrom(roots.being.xyz + vec3f(0.0, 0.9, 0.0), in.place.xyz + spun, vec3f(0.0, 1.0, 0.0));
  let isStem = matter == ${JUNGLE_MATTER.bark}u || matter == ${JUNGLE_MATTER.cane}u;
  let yields = max(min(in.normal.w * 3.0, 1.0), select(clamp(upright.y / ${f(JUNGLE_LOOK.parts.fullBy)}, 0.0, 1.0), 0.0, isStem));
  let sightTo = roots.being.xyz + vec3f(0.0, 0.9, 0.0) - roots.eye.xyz;
  let along = dot(in.place.xz - roots.eye.xz, sightTo.xz) / max(dot(sightTo.xz, sightTo.xz), 1e-3);
  let onSight = roots.eye.xyz + sightTo * clamp(along, 0.0, 1.0);
  let across = normalize(vec2f(-sightTo.z, sightTo.x) + vec2f(1e-4, 0.0));
  let beside = dot(in.place.xz - onSight.xz, across);
  let toSide = mix(sign(fract(in.place.x * 3.7 + in.place.z * 1.3) - 0.5), sign(beside), smoothstep(${f(JUNGLE_LOOK.parts.sidesFrom[0])}, ${f(JUNGLE_LOOK.parts.sidesFrom[1])}, abs(beside)));
  let bowsBy = clamp(upright.y / max(onSight.y - in.place.y, 0.6), 0.0, 1.5);
  let inTheWay = smoothstep(${f(JUNGLE_LOOK.parts.sightFrom)}, ${f(JUNGLE_LOOK.parts.sightFrom + 0.1)}, along) * (1.0 - smoothstep(0.86, 0.97, along)) * select(0.0, 1.0, in.own.w < ${f(JUNGLE_LOOK.parts.giantsSeenFrom)});
  let clearsSight = vec3f(across.x, 0.0, across.y) * toSide * max(${f(JUNGLE_LOOK.parts.sightWide)} - abs(beside), 0.0) * bowsBy * bowsBy * inTheWay;
  let gust = (stir + blown) * in.bouquet.w * in.normal.w * min(size, 1.0) + (aside - vec3f(0.0, length(aside) * ${f(JUNGLE_LOOK.parts.bows)}, 0.0)) * yields + clearsSight;
  let chest = roots.being.xyz + vec3f(0.0, 0.9, 0.0);
  let room = roomLeftAt(in.place.xyz, roots.eye.xyz, chest + normalize(chest - roots.eye.xyz) * ${f(JUNGLE_LOOK.room.behindBeing)});
  let local = in.place.xyz + (spun + gust) * vec3f(room, mix(0.12, 1.0, room), room);
  let world = rootsWorld(local);
  let normal = vec3f(in.normal.x * turned.x - in.normal.z * turned.y, in.normal.y, in.normal.x * turned.y + in.normal.z * turned.x);
  return PlantOut(frame.viewProjection * vec4f(world, 1.0), world, local, normal, in.paint.yzw, in.own.xyz, matter);
}

fn caneSwell(ring: f32) -> f32 {
  let within = fract(ring);
  return smoothstep(0.0, 0.16, within) * (1.0 - smoothstep(0.82, 1.0, within));
}

@fragment
fn plantFragment(in: PlantOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let close = 1.0 - smoothstep(15.0, 60.0, away);
  var n = normalize(in.normal);
  let speckle = mix(0.5, grainAt(in.local * 0.8) * 0.5 + grainAt(in.local.zxy * 2.9) * 0.5, close);
  let patches = grainAt(vec3f(in.local.x, 0.0, in.local.z) * ${f(foliage.patch)} + 0.3);
  let deep = ${vec3([...foliage.deep])} * (0.6 + 0.8 * patches);
  let turns = step(${f(foliage.turnsFrom)}, fract(in.own.y * 7.31 + in.own.z * 3.17));
  let turned = mix(mix(${vec3([...foliage.turned[0]])}, ${vec3([...foliage.turned[1]])}, smoothstep(0.3, 0.7, patches)), ${vec3([...foliage.turned[2]])}, step(0.93, fract(in.own.y * 7.31 + in.own.z * 3.17)));
  let sunny = mix(${vec3([...foliage.lit])}, turned, turns);
  var paint = vec3f(0.0);
  var lets = ${f(JUNGLE_LOOK.lets)};
  if (${isMatter('bark')}) {
    let mossy = smoothstep(0.25, 0.75, n.y * 0.55 + grainAt(in.local * vec3f(0.21, 0.09, 0.21)) + 0.12);
    paint = mix(${vec3([...JUNGLE_LOOK.bark])}, ${vec3([...JUNGLE_LOOK.moss])}, mossy) * (0.35 + 1.3 * speckle);
    lets = 0.0;
  } else if (${isMatter('cane')}) {
    let ring = in.paint.z * ${f(cane.rings)} + (grainAt(in.local * ${f(cane.wanders)}) - 0.5) * ${f(cane.tilts)};
    let swell = caneSwell(ring);
    n = normalize(n + vec3f(0.0, 1.0, 0.0) * (caneSwell(ring - 0.04) - caneSwell(ring + 0.04)) * ${f(cane.relief)} * mix(0.35, 1.0, close));
    let fibre = 0.8 + 0.4 * grainAt(in.local * vec3f(9.0, 0.6, 9.0));
    paint = mix(${vec3([...cane.scar])}, mix(${vec3([...cane.old])}, ${vec3([...cane.young])}, smoothstep(0.55, 1.0, in.paint.z)), swell) * fibre * (0.7 + 0.5 * speckle);
    lets = 0.0;
  } else if (${isMatter('leaf')}) {
    let vein = close * (1.0 - smoothstep(0.0, 0.14, abs(fract(in.paint.z * 5.0) - 0.5)));
    let tipped = mix(${f(leaf.tipShare[0])}, ${f(leaf.tipShare[1])}, in.own.y);
    paint = mix(deep, sunny, tipped) * (0.75 + 0.5 * speckle + 0.3 * vein);
  } else if (${isMatter('fern')}) {
    let rib = 1.0 - smoothstep(0.0, 0.5, in.paint.z);
    paint = mix(deep, ${vec3([...foliage.lit])}, ${f(JUNGLE_LOOK.fern.tipShare)}) * (0.55 + 0.35 * in.own.y + 0.5 * speckle - 0.25 * rib);
  } else if (${isMatter('petal')}) {
    paint = mix(${vec3([...petal[0]])}, ${vec3([...petal[1]])}, step(0.5, in.own.z));
    let lines = abs(fract(in.paint.z * 7.0 + grainAt(in.local * 0.6)) - 0.5) * 2.0;
    paint *= 0.45 + 0.55 * in.paint.z + 0.4 * lines * close;
  } else {
    paint = ${vec3([...JUNGLE_LOOK.beard])};
  }
  let shade = in.paint.y;
  let day = roots.across.w;
  let above = vec3f(0.62, 0.5, 0.42) * max(n.y * 0.7 + 0.3, 0.0) * day;
  let through = mistToward(-n) * lets * 0.4;
  let sun = sunAt(in.local);
  let shone = roots.sunlight.rgb * sun * (max(dot(n, roots.sunWay.xyz), 0.0) + max(-dot(n, roots.sunWay.xyz), 0.0) * lets * 0.45) + roots.skyFill.rgb * (0.5 + 0.5 * n.y) * skyOver(in.local);
  let lit = (litByMist(n, 0.9) + above * 0.5 + through + shone) * shade;
  let hue = mix(mix(${vec3([...glows[0]])}, ${vec3([...glows[1]])}, smoothstep(0.35, 0.6, in.own.z)), ${vec3([...glows[2]])}, smoothstep(0.75, 0.9, in.own.z));
  let glowing = select(hue, ${vec3([...foliage.lit])} * ${f(JUNGLE_LOOK.greenGlow)}, ${isMatter('leaf')} || ${isMatter('fern')});
  let touched = exp(-dot(in.local - roots.being.xyz, in.local - roots.being.xyz) / ${f(shines.reach ** 2)});
  let glow = in.paint.x * in.paint.x * (0.45 + 0.55 * in.paint.z) * (mix(${f(shines.night)}, ${f(shines.day)}, day) + ${f(shines.touched)} * touched);
  let toEye = normalize(roots.eye.xyz - in.local);
  let facing = select(-n, n, dot(n, toEye) > 0.0);
  let rim = pow(max(1.0 - dot(facing, toEye), 0.0), ${f(wet.rim)});
  let sheen = roots.skyFill.rgb * skyOver(in.local) * rim * ${f(wet.sheen)};
  let glint = roots.sunlight.rgb * sun * pow(max(dot(reflect(-toEye, facing), roots.sunWay.xyz), 0.0), ${f(wet.tight)}) * ${f(wet.glint)};
  return vec4f(paint * ${f(wet.darkens)} * lit * 1.35 + min((sheen + glint) * shade, vec3f(${f(wet.atMost)})) + glowing * glow, 1.0);
}
`;
