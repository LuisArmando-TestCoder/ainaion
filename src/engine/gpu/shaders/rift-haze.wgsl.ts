/** @central The haze of the rift as the picture sees it: how much of it lies before a spot, uneven and slowly drifting, in the light of the mist with the warmth of the sun through it. */
import { GORGE } from '../../world/roots/gorge.ts';
import { GOLDEN_MIST_WGSL, mistPhaseWgsl } from '../../techniques/index.ts';
import { RIFT_HAZE } from '../../world/roots/rift-haze.ts';
import { f, vec3 } from './wgsl-values.ts';

const { fills, within, light, drifts } = RIFT_HAZE;
const { near, far } = GORGE.ends;
const range = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

export const RIFT_HAZE_WGSL = `
fn hazeFilledTo(y: f32, lowest: f32, highest: f32) -> f32 {
  let share = clamp((y - lowest) / (highest - lowest), 0.0, 1.0);
  return share * share * (highest - lowest) * 0.5 + max(y - highest, 0.0);
}

fn hazeFilledUnder(y: f32) -> f32 {
  return hazeFilledTo(y, ${range(fills.from)}) - hazeFilledTo(y, ${range(fills.to)});
}

fn hazeFullness(low: f32, high: f32) -> f32 {
  if (abs(high - low) < 0.5) {
    let y = 0.5 * (low + high);
    return clamp((y - ${f(fills.from[0])}) / ${f(fills.from[1] - fills.from[0])}, 0.0, 1.0) - clamp((y - ${f(fills.to[0])}) / ${f(fills.to[1] - fills.to[0])}, 0.0, 1.0);
  }
  return (hazeFilledUnder(high) - hazeFilledUnder(low)) / (high - low);
}

fn inRift(spot: vec3f) -> f32 {
  return (1.0 - farShare(spot)) * (1.0 - smoothstep(${range(within.past)}, abs(spot.x))) * smoothstep(${range([near[0] - within.ends, near[0]])}, spot.z) * (1.0 - smoothstep(${range([far[1], far[1] + within.ends])}, spot.z));
}

fn hazeBefore(there: vec3f) -> f32 {
  let eye = roots.eye.xyz;
  let share = max(inRift(eye), inRift(there));
  if (share <= 0.0) {
    return 0.0;
  }
  let across = distance(there.xz, eye.xz);
  let ahead = hazeFullness(eye.y, eye.y) * (1.0 - smoothstep(${range(RIFT_HAZE.opensOverhead)}, (there.y - eye.y) / max(across, 1.0)));
  let level = across * max(hazeFullness(eye.y, there.y), ahead) * share;
  let closed = level / ${f(RIFT_HAZE.closes)};
  let even = level * level / (level + ${f(RIFT_HAZE.clearNear)}) / ${f(RIFT_HAZE.metres)};
  let veil = ${f(RIFT_HAZE.mostFromAbove)} * (1.0 - exp(-even / ${f(RIFT_HAZE.mostFromAbove)}));
  return mix(veil, even + closed * closed * closed * closed, inRift(eye) * hazeFullness(eye.y, eye.y));
}
`;

export const RIFT_HAZE_PAINT_WGSL = `
${GOLDEN_MIST_WGSL}
fn riftHaze(there: vec3f, way: vec3f, thick: f32) -> vec4f {
  if (thick <= 0.002) {
    return vec4f(0.0);
  }
  let eye = roots.eye.xyz;
  let reaches = min(1.0, ${f(drifts.reach)} / max(distance(there, eye), 1.0));
  let drift = ${vec3([...drifts.perSecond])} * frame.camera.w;
  var billow = 0.0;
${drifts.looksAt.map((share) => `  billow += grainAt((mix(eye, there, reaches * ${f(share)}) + drift) / ${vec3([...drifts.metres])}) * ${f(1 / drifts.looksAt.length)};`).join('\n')}
  let veil = 1.0 + clamp((billow - 0.5) * 4.0, -1.0, 1.0) * ${f(RIFT_HAZE.uneven)};
  let height = mix(eye.y, there.y, 0.5 * reaches);
  let toward = normalize(vec3f(way.x, way.y * ${f(light.tilts)}, way.z));
  let glow = pow(max(dot(way, roots.sunWay.xyz), 0.0), ${f(light.narrow)});
  let lit = mistToward(toward) * ${f(light.share)} + roots.sunlight.rgb * (${f(light.sunlit)} + ${f(light.toward)} * glow);
  let gold = roots.sunlight.rgb * ${mistPhaseWgsl(RIFT_HAZE.golden, 'dot(way, roots.sunWay.xyz)')} * goldenHour(roots.sunWay.y) * mix(${f(RIFT_HAZE.golden.below)}, 1.0, smoothstep(${range(RIFT_HAZE.golden.lights)}, height));
  return vec4f((lit + gold) * ${vec3([...light.hue])} * mix(${f(light.deep)}, 1.0, smoothstep(${range(light.fades)}, height)) * (0.82 + 0.36 * billow), 1.0 - exp(-thick * veil));
}
`;
