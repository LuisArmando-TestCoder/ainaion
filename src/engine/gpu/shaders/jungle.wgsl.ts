/** @central How the plants of the jungle stand, move and are painted. The feet of the giants bend to the ground that was measured round each of them, so a root follows the hill it grows on. The trunks of the giants stand firm, and their limbs, twigs and leaves give what their own wood lets them (engine/mappings/swaying); a low plant turns over on its stem when the being passes, and nothing shrinks or folds. Bark and moss come from the living wood of engine/mappings/textures in the colours of jungle-wood.ts, the light on leaves from jungle-light.wgsl.ts. What grows glowing shines more in the dark and where the being passes. */
import { livingTreeWgsl } from '../../mappings/textures/index.ts';
import { BOW_WGSL, PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SWAYING_WGSL } from '../../mappings/swaying/index.ts';
import { BREEZE_WGSL } from '../../world/breeze.ts';
import { JUNGLE_MATTER, TREE_SWAYS } from '../../mesh/roots/plant-body.ts';
import { SIGHT_VEIL_WGSL } from './sight-veil.wgsl.ts';
import { giantBarkWgsl, JUNGLE_WOOD } from './jungle-wood.ts';
import { FOLIAGE, FOLIAGE_WGSL } from './jungle-light.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { JUNGLE_STANDS_WGSL } from './jungle-stands.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const JUNGLE_LOOK = {
  turned: { hues: [[0.5, 0.13, 0.02], [0.55, 0.3, 0.035], [0.3, 0.045, 0.02]], from: 0.8 },
  mossClimbsLess: 9,
  leaf: { tipShare: [0.15, 0.7] },
  fern: { tipShare: 0.45 },
  greenGlow: 0.9,
  wet: { darkens: 0.8, sheen: 0.07, glint: 0.25, tight: 64, rim: 4, atMost: 0.1 },
  beard: [0.088, 0.1, 0.058],
  petal: [[0.5, 0.16, 0.03], [0.42, 0.05, 0.03]],
  glows: [[0.9, 0.55, 0.12], [1.1, 0.4, 0.08], [1.0, 0.2, 0.08]],
  shines: { day: 0.32, night: 1.15, touched: 1.5, reach: 2.6 },
  sways: 3.2,
  supple: 0.6,
  stirs: 0.1,
  lives: { shaded: 0.4, ages: [0.45, 1.05], worn: 0.15, dries: 0.45 },
} as const;

const { shines, glows, leaf, lives, petal, turned, wet } = JUNGLE_LOOK;
const isMatter = (which: keyof typeof JUNGLE_MATTER): string => `in.matter == ${JUNGLE_MATTER[which]}u`;

export const JUNGLE_WGSL = `
${ROOTS_COMMON_WGSL}
${SIGHT_VEIL_WGSL}
${FOLIAGE_WGSL}
${livingTreeWgsl({ sampler: 'grainSampler' })}
${giantBarkWgsl(JUNGLE_WOOD)}
${JUNGLE_STANDS_WGSL}
struct PlantOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) @interpolate(flat) own: vec4f,
  @location(5) @interpolate(flat) matter: u32,
  @location(6) over: f32,
  @location(7) grown: vec3f,
  @location(8) aside: f32,
}

${plantMotionWgsl(PLANT_GAITS.frond)}
${BOW_WGSL}
${SWAYING_WGSL}
${BREEZE_WGSL}
const UPWARD = vec3f(0.0, 1.0, 0.0);

fn gustOn(in: PlantIn, upright: vec3f, size: f32) -> vec3f {
  let loose = in.normal.w;
  if (loose <= 0.0) {
    return vec3f(0.0);
  }
  let wind = rootsWind(in.place.xyz);
  if (isTree) {
    let breeze = breezeOf(wind, in.place.xyz, UPWARD, vec3f(cos(in.place.w), 0.0, sin(in.place.w)), in.lies.z, in.own.y, metresToGiant(in, roots.eye.xyz) * in.own.x);
    return swayedBy(upright, loose * ${f(TREE_SWAYS.span)} * size, breeze);
  }
  let beat = frame.camera.w * 0.7 + in.place.x * 0.05 + in.place.z * 0.04;
  let stir = vec3f(sin(beat + upright.y * 0.3), 0.35 * sin(beat * 1.7 + upright.x), cos(beat * 0.8 + upright.z * 0.4)) * ${f(JUNGLE_LOOK.stirs)};
  let blown = leanInWind(wind, frame.camera.w, in.own.y, windWave(in.place.xyz, frame.camera.w)) * ${f(JUNGLE_LOOK.sways)};
  return (stir + blown) * loose * min(size, 1.0);
}

@vertex
fn plantVertex(in: PlantIn) -> PlantOut {
  let matter = matterOf(in);
  let away = distance(in.place.xyz, roots.eye.xyz);
  let size = in.own.x * (1.0 - smoothstep(in.own.w * 0.82, in.own.w, away));
  let isBark = matter == ${JUNGLE_MATTER.bark}u;
  let stands = standsAt(in, size, reliefLeft(metresToGiant(in, roots.eye.xyz)));
  let upright = stands.upright;
  let bend = partFrom(vec3f(roots.being.x, in.place.y, roots.being.z), in.place.xyz, UPWARD) * in.yields;
  let supple = ${f(JUNGLE_LOOK.supple)} * max(size, 0.05);
  let gust = gustOn(in, upright, size);
  let local = in.place.xyz + bowAt(upright + gust, bend, UPWARD, supple);
  let world = rootsWorld(local);
  let normal = turnedAt(stands.normal, bend, UPWARD, supple, max(upright.y, 0.0));
  return PlantOut(frame.viewProjection * vec4f(world, 1.0), world, local, normal, in.paint.yzw * vec3f(select(1.0, 0.0, isBark), 1.0, 1.0), vec4f(in.own.xyz, in.lies.w), matter, in.at.y * size * select(${f(JUNGLE_LOOK.mossClimbsLess)}, 1.0, isTree), select(vec3f(0.0), in.out * size + in.own.y * 41.0, isBark), asideOf(in));
}

@diagnostic(off, derivative_uniformity)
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
    let bark = giantBark(in.world, in.grown, n, in.over, GiantLives(in.own.w, ${f(lives.shaded)}, smoothstep(${lives.ages.map(f).join(', ')}, in.own.x)));
    paint = bark.paint;
    lies = bark.normal;
    lets = 0.0;
    gloss = 0.0;
  } else if (${isMatter('moss')}) {
    paint = ${vec3([...JUNGLE_WOOD.moss.paint])} * mix(vec3f(0.35, 0.42, 0.35), vec3f(1.1, 1.05, 0.7), in.paint.z) * (0.7 + 0.6 * speckle);
    gloss = 0.0;
  } else if (${isMatter('leaf')}) {
    let chance = fract(in.own.y + round(in.paint.y * 255.0) * 0.618034);
    let worn = livingLeaf(leafPlaceOf(vec2f(in.aside, in.paint.z), in.world, n, chance), leafAge(chance, ${f(lives.worn)} + ${f(lives.dries)} * max(-in.own.w, 0.0)));
    if (worn.aged.isEaten) {
      discard;
      return vec4f(0.0);
    }
    lies = worn.normal;
    let tipped = mix(${f(leaf.tipShare[0])}, ${f(leaf.tipShare[1])}, in.own.y * 0.6 + in.paint.y * 0.4);
    paint = wornPaint(worn, mix(greens.deep, sunny, tipped) * (0.8 + 0.4 * speckle));
  } else if (${isMatter('fern')}) {
    let worn = livingNeedle(leafPlaceOf(vec2f(in.aside, in.paint.z), in.world, n, in.own.y), 0.0);
    lies = worn.normal;
    let rib = 1.0 - smoothstep(0.0, 0.5, in.paint.z);
    paint = worn.tone * mix(greens.deep, greens.lit, ${f(JUNGLE_LOOK.fern.tipShare)} * (0.5 + in.paint.y)) * (0.55 + 0.35 * in.own.y + 0.5 * speckle - 0.25 * rib);
  } else if (${isMatter('petal')}) {
    let worn = livingPetal(leafPlaceOf(vec2f(in.aside, in.paint.z), in.world, n, in.own.y), 0.0);
    lies = worn.normal;
    paint = mix(${vec3([...petal[0]])}, ${vec3([...petal[1]])}, step(0.5, in.own.z)) * worn.tone * (0.65 + 0.55 * in.paint.z);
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
  let sheen = sunHued(roots.skyFill.rgb, reflect(-toEye, facing)) * skyOver(in.local) * rim * ${f(wet.sheen)};
  let glint = roots.sunlight.rgb * sun * pow(max(dot(reflect(-toEye, facing), roots.sunWay.xyz), 0.0), ${f(wet.tight)}) * ${f(wet.glint)};
  return vec4f(paint * ${f(wet.darkens)} * lit + min((sheen + glint) * gloss * shade, vec3f(${f(wet.atMost)})) + glowing * glow, 1.0);
}
`;
