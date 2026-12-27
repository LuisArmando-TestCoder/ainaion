/** @central Where every point of a jungle plant stands before the wind and the being move it: turned and sized by its own row, leaning out of its clump, and with the feet of the giants bent to the ground measured round each of them. The picture of the jungle and its shade both stand their plants here, so a shadow always lies under what casts it. */
import { GROUND_SAMPLES, JUNGLE_LAND } from '../../world/roots/jungle.ts';
import { JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/plant-body.ts';
import { f } from './wgsl-values.ts';

export const JUNGLE_STANDS = {
  rooted: { full: 1, none: 10 },
  bouquet: { straight: 0.16, curved: 0.045, sinks: 0.25 },
} as const;

const S = JUNGLE_STANDS;

export const JUNGLE_STANDS_WGSL = `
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

override isTree: bool = false;

struct Stands {
  upright: vec3f,
  spun: vec3f,
  sunk: f32,
}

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

fn matterOf(in: PlantIn) -> u32 {
  return u32(round(in.paint.x * 255.0)) / ${MATTER_STEP}u;
}

fn standsAt(in: PlantIn, size: f32) -> Stands {
  let turned = vec2f(cos(in.place.w), sin(in.place.w));
  let isBark = matterOf(in) == ${JUNGLE_MATTER.bark}u;
  let body = (in.at + select(in.out, vec3f(0.0), isBark)) * size;
  let upright = vec3f(body.x * turned.x - body.z * turned.y, body.y, body.x * turned.y + body.z * turned.x);
  let tall = max(upright.y, 0.0);
  let leant = in.bouquet.z * (${f(S.bouquet.straight)} * tall + ${f(S.bouquet.curved)} * tall * tall);
  let spun = upright + vec3f(in.bouquet.x * leant, -${f(S.bouquet.sinks)} * leant * in.bouquet.z, in.bouquet.y * leant);
  var sunk = 0.0;
  if (isTree) {
    sunk = groundUnder(upright.xz, in) * (1.0 - smoothstep(${f(S.rooted.full)}, ${f(S.rooted.none)}, in.at.y));
  }
  return Stands(upright, spun, sunk);
}
`;
