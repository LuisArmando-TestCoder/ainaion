/** @central The light and the greens that everything growing in the jungle shares, from the crowns down to the lawn, so that grass and leaves belong to one place. A leaf is lit from above, by the mist and by the sun that shines through it. `foliageAt` gives the two greens of a spot, deep and sunlit. A blade of grass goes from the colour of the very ground it stands on into those same greens, and takes the `sheen` of a lawn that lies like silk. */
import { SALT_FRINGE } from '../../world/salt-fringe.ts';
import { f, LUMA, vec3 } from './wgsl-values.ts';

export const FOLIAGE = {
  deep: [0.028, 0.05, 0.016],
  lit: [0.15, 0.16, 0.035],
  patch: 0.03,
  lets: 0.85,
  letsSun: 1.15,
  ownGain: 1.35,
} as const;

export const JUNGLE_LAWN = { ofGround: 0.85, greens: [0.08, 0.95], tip: 0.72, shade: [0.52, 1], leansUp: 0.88, sheenTint: [1, 1, 0.78], sheenOfMist: 1, lets: 0.7, hues: [0.8, 0.4], sunnyOlive: 0.9, straw: [0.7, 1.75] } as const;

export const FOLIAGE_WGSL = `
struct Foliage {
  deep: vec3f,
  lit: vec3f,
  patches: f32,
}

fn foliageAt(local: vec3f) -> Foliage {
  let patches = grainAt(vec3f(local.x, 0.0, local.z) * ${f(FOLIAGE.patch)} + 0.3);
  return Foliage(${vec3([...FOLIAGE.deep])} * (0.6 + 0.8 * patches), ${vec3([...FOLIAGE.lit])} * (0.8 + 0.4 * patches), patches);
}

fn deepFoliage(n: vec3f, local: vec3f, lets: f32) -> vec3f {
  return (deepLit(local, n, 0.9, UNSHADED) + deepLit(local, -n, 0.9, UNSHADED) * lets * 0.5) * ${f(FOLIAGE.ownGain)};
}

fn foliageLight(n: vec3f, local: vec3f, lets: f32, sun: f32) -> vec3f {
  let above = vec3f(0.62, 0.5, 0.42) * max(n.y * 0.7 + 0.3, 0.0) * roots.across.w;
  let through = mistToward(-n) * lets * 0.4;
  let toSun = dot(n, roots.sunWay.xyz);
  let shone = roots.sunlight.rgb * sun * (max(toSun, 0.0) + max(-toSun, 0.0) * lets * ${f(FOLIAGE.letsSun)});
  let deep = deepShare(local);
  if (deep >= 1.0) {
    return deepFoliage(n, local, lets);
  }
  let open = ((litByMist(n, 0.9) + above * 0.5 + through + roots.skyFill.rgb * (0.5 + 0.5 * n.y) * skyOver(local)) * skyLeft(local) + shone) * ${f(FOLIAGE.ownGain)};
  return mix(open, deepFoliage(n, local, lets), deep);
}
`;

export const LAWN_PAINT_WGSL = `
fn lawnPaint(local: vec3f, side: vec3f, lying: vec3f, up: f32, own: f32, sheen: f32) -> vec3f {
  let greens = foliageAt(local);
  let sun = sunAt(local);
  let turf = turfAt(local, 1.0, 0.5) * ${f(JUNGLE_LAWN.ofGround)};
  let olive = greens.lit * dot(turf, ${LUMA}) / dot(greens.lit, ${LUMA});
  let ground = mix(turf, olive, ${f(JUNGLE_LAWN.sunnyOlive)} * sun * sqrt(max(up, 0.0)));
  let blade = mix(greens.deep * 1.4, greens.lit, ${f(JUNGLE_LAWN.tip)} * up) * (${f(JUNGLE_LAWN.hues[0])} + ${f(JUNGLE_LAWN.hues[1])} * own);
  let paint = mix(ground, blade, smoothstep(${f(JUNGLE_LAWN.greens[0])}, ${f(JUNGLE_LAWN.greens[1])}, up));
  let n = normalize(mix(side, lying, ${f(JUNGLE_LAWN.leansUp)}));
  let along = (roots.sunlight.rgb * sun + mistToward(vec3f(0.0, 0.0, 1.0)) * ${f(JUNGLE_LAWN.sheenOfMist)} * skyLeft(local)) * sheen * ${vec3([...JUNGLE_LAWN.sheenTint])} * (0.06 + 0.7 * paint);
  return paint * foliageLight(n, local, ${f(JUNGLE_LAWN.lets)} * up, sun) * mix(${f(JUNGLE_LAWN.shade[0])}, ${f(JUNGLE_LAWN.shade[1])}, up) + along;
}

fn strawPaint(local: vec3f, side: vec3f, lying: vec3f, up: f32, own: f32) -> vec3f {
  let straw = mix(${vec3([...SALT_FRINGE.dryShade])}, ${vec3([...SALT_FRINGE.drySunny])}, 0.35 * own + 0.65 * up) * mix(${f(JUNGLE_LAWN.straw[0])}, ${f(JUNGLE_LAWN.straw[1])}, up);
  let n = normalize(mix(side, lying, ${f(JUNGLE_LAWN.leansUp)}));
  return straw * foliageLight(n, local, ${f(JUNGLE_LAWN.lets)} * up, sunAt(local)) * mix(${f(JUNGLE_LAWN.shade[0])}, ${f(JUNGLE_LAWN.shade[1])}, up);
}
`;
