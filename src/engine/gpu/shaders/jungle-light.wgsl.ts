/** @central The light and the greens that everything growing in the jungle shares, from the crowns down to the flowers of the lawn, so that all of it belongs to one place. A leaf is lit from above, by the mist and by the sun that shines through it. `foliageAt` gives the two greens of a spot, deep and sunlit. */
import { f, vec3 } from './wgsl-values.ts';

export const FOLIAGE = {
  deep: [0.028, 0.05, 0.016],
  lit: [0.15, 0.16, 0.035],
  patch: 0.03,
  lets: 0.85,
  lampsThrough: 0.45,
  letsSun: 1.15,
  ownGain: 1.35,
} as const;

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
  let lamps = lampsOn(local, n, ${f(FOLIAGE.lampsThrough)});
  let deep = deepShare(local);
  if (deep >= 1.0) {
    return deepFoliage(n, local, lets) + lamps;
  }
  let open = ((litByMist(n, 0.9) + above * 0.5 + through + roots.skyFill.rgb * (0.5 + 0.5 * n.y) * skyOver(local)) * skyLeft(local) + shone) * ${f(FOLIAGE.ownGain)};
  return mix(open, deepFoliage(n, local, lets), deep) + lamps;
}
`;
