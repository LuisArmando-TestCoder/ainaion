/** @central Broken colour, the Impressionist way of building one colour from many: a surface is laid in separate dabs whose hues sit to either side of the colour they stand for, and here and there one holds a fleck of its complement. The dabs average out to the colour itself, so from afar the eye mixes them back. `brokenLab` is one dab on the CPU; the WGSL twin does it for a whole leaf and for strokes on the ground. */
import type { Colour } from './colour.ts';

export const BROKEN_COLOUR = {
  leafTurnDegrees: 24,
  leafLightness: 0.05,
  stroke: 0.7,
  farStroke: 7,
  nearUntil: 45,
  dabs: 0.75,
  mingled: 0.18,
} as const;

export function brokenLab([lightness, a, b]: Colour, dab: number, lift: number, turnDegrees: number, lightnessReach: number): Colour {
  const turn = ((dab * 2 - 1) * turnDegrees * Math.PI) / 180;
  return [lightness + (lift * 2 - 1) * lightnessReach, a * Math.cos(turn) - b * Math.sin(turn), a * Math.sin(turn) + b * Math.cos(turn)];
}

const f = (value: number): string => value.toFixed(4);
const radians = (degrees: number): string => f((degrees * Math.PI) / 180);

export const BROKEN_COLOUR_WGSL = `
fn oklabOf(color: vec3f) -> vec3f {
  let c = max(color, vec3f(0.0));
  let l = pow(max(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b, 0.0), 1.0 / 3.0);
  let m = pow(max(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b, 0.0), 1.0 / 3.0);
  let s = pow(max(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b, 0.0), 1.0 / 3.0);
  return vec3f(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}

fn brokenLab(lab: vec3f, dab: f32, lift: f32, turnReach: f32, lightnessReach: f32) -> vec3f {
  let turn = (dab * 2.0 - 1.0) * turnReach;
  return vec3f(lab.x + (lift * 2.0 - 1.0) * lightnessReach, lab.y * cos(turn) - lab.z * sin(turn), lab.y * sin(turn) + lab.z * cos(turn));
}

fn brokenInstance(color: vec3f, own: f32, part: f32) -> vec3f {
  return linearOfOklab(brokenLab(oklabOf(color), fract(own * 17.0 + part * 0.618034), fract(own * 5.0 + part * 0.754878), ${radians(BROKEN_COLOUR.leafTurnDegrees)}, ${f(BROKEN_COLOUR.leafLightness)}));
}
`;

export const BROKEN_GROUND_WGSL = `
struct GroundTints {
  light: vec3f,
  shade: vec3f,
}

fn groundTints(p: vec3f, distance: f32, reach: f32) -> GroundTints {
  let near = 1.0 - smoothstep(${f(BROKEN_COLOUR.nearUntil * 0.3)}, ${f(BROKEN_COLOUR.nearUntil)}, distance);
  var dab = gradientNoise3(p * ${f(1 / (BROKEN_COLOUR.stroke * BROKEN_COLOUR.farStroke))}, 211u);
  if (near > 0.0) {
    dab += near * gradientNoise3(p * ${f(1 / BROKEN_COLOUR.stroke)}, 212u);
  }
  dab *= ${f(BROKEN_COLOUR.dabs)};
  let light = mix(frame.lightTint.rgb, frame.shadeTint.rgb, clamp(${f(BROKEN_COLOUR.mingled)} + dab, 0.0, 1.0));
  let shade = mix(frame.shadeTint.rgb, frame.lightTint.rgb, clamp(${f(BROKEN_COLOUR.mingled)} - dab, 0.0, 1.0));
  return GroundTints(mix(vec3f(1.0), light, reach), mix(vec3f(1.0), shade, reach));
}
`;
