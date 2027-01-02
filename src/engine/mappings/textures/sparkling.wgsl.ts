/** @central Sparkling water behind clear glass, as layers that feed each other. Strings of bubbles rise from fixed spots low in the glass (`strings`), each bubble grows as it climbs and is carried by its string; beads cling to the glass between them (`beads`), fewer where a string has swept them off. `sparkleAt(on, pixel, seconds)` takes the place on the glass in metres, x up and y round, and answers how bright the gas shines there and how its skin bends the look through it. Each layer fades before a pixel is as wide as what it draws. SPARKLING_LAYERS holds the true sizes in metres. Needs SEEN_FROM_AFAR_WGSL. */
import { f } from '../../math/wgsl-values.ts';

export const SPARKLING_LAYERS = {
  strings: { apart: 0.0115, every: 0.0125, rises: 0.052, least: 0.00045, most: 0.0015, grownBy: 0.1, sways: 0.0011 },
  beads: { apart: 0.0046, radius: 0.00062, share: 0.34, swept: 0.0026 },
} as const;

const { strings: S, beads: B } = SPARKLING_LAYERS;

export const SPARKLING_WGSL = `
fn sparkDice(at: vec2f) -> f32 {
  return fract(sin(dot(at, vec2f(127.1, 311.7))) * 43758.5453);
}

fn bubbleSeen(away: vec2f, radius: f32) -> vec3f {
  let out = length(away) / radius;
  if (out >= 1.0) {
    return vec3f(0.0);
  }
  let rim = smoothstep(0.45, 0.95, out);
  let glint = 1.0 - smoothstep(0.0, 0.35, length(away / radius - vec2f(0.4, -0.3)));
  return vec3f(away / radius * out, max(rim, glint));
}

fn sparkleAt(on: vec2f, pixel: f32, seconds: f32) -> vec3f {
  let column = floor(on.y / ${f(S.apart)});
  let own = sparkDice(vec2f(column, 3.0));
  let sways = ${f(S.sways)} * sin(on.x * 150.0 + seconds * 1.7 + own * 40.0);
  let beside = (fract(on.y / ${f(S.apart)}) - 0.5 - (own - 0.5) * 0.5) * ${f(S.apart)} - sways;
  let pace = ${f(S.rises)} * (0.75 + 0.5 * own);
  let climbed = on.x - seconds * pace;
  let nth = floor(climbed / ${f(S.every)});
  let along = (fract(climbed / ${f(S.every)}) - 0.5) * ${f(S.every)};
  let size = mix(${f(S.least)}, ${f(S.most)}, clamp(on.x / ${f(S.grownBy)}, 0.0, 1.0)) * (0.7 + 0.5 * sparkDice(vec2f(nth, column)));
  let string = bubbleSeen(vec2f(along, beside), size) * stillSeen(size, pixel);
  let swept = smoothstep(${f(B.swept * 0.5)}, ${f(B.swept)}, abs(beside));
  let cell = floor(on / ${f(B.apart)});
  let chance = sparkDice(cell + 17.0);
  let spot = (fract(on / ${f(B.apart)}) - 0.5 - 0.5 * (vec2f(sparkDice(cell + 5.0), sparkDice(cell + 9.0)) - 0.5)) * ${f(B.apart)};
  let bead = bubbleSeen(spot, ${f(B.radius)} * (0.6 + chance)) * step(chance, ${f(B.share)}) * swept * stillSeen(${f(B.radius)}, pixel);
  return string + bead;
}
`;
