/** @central What fire makes of wood, in layers: char that has split into blocks across the grain, each with its own grey and a dull shine, glowing seams between the blocks that breathe as air passes, pale ash where it lies undisturbed on top, and bark that is only scorched where the fire has not come. `burnt` says how far the fire has got, so one skin serves a fresh log, a log in the fire and a bed of coals. Every layer fades under the pixel it can no longer fill, and its glow goes into the evenly warm wood it came from. Whoever takes it brings `flameNoise(at)`; one that has the grit of the world at hand takes `GRIT_FLAME_NOISE_WGSL`. */
import { FIRE_COLOURS } from './fire-grammar.ts';

const f = (value: number): string => value.toFixed(5);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const CHARRED = {
  block: [0.021, 0.034],
  seam: 0.1,
  bark: [0.055, 0.038, 0.027],
  char: [[0.006, 0.0055, 0.0055], [0.028, 0.026, 0.026]],
  ash: [0.085, 0.079, 0.075],
  glow: 4.4,
  breathes: 0.92,
  covers: 0.6,
  relief: 0.002,
  fine: [0.0015, 0.006],
} as const;

const C = CHARRED;

export const GRIT_FLAME_NOISE_WGSL = `
fn flameNoise(at: vec3f) -> f32 {
  return textureSampleLevel(grit, gritSampler, at * 0.25, 0.0).w * 1.7;
}
`;

export const CHARRED_WGSL = `
struct Charred {
  colour: vec3f,
  glow: vec3f,
  high: f32,
  gloss: f32,
}

fn charDice(cell: vec3f) -> vec3f {
  let q = fract(cell * vec3f(0.1031, 0.1030, 0.0973));
  let r = q + dot(q, q.yxz + 33.33);
  return fract((r.xxy + r.yxx) * r.zyx);
}

fn charredWood(at: vec3f, grain: vec3f, lies: f32, burnt: f32, wide: f32, seconds: f32) -> Charred {
  let waves = flameNoise(at * 8.0);
  let q = (at + waves * 0.02) / ${f(C.block[0])} + grain * dot(at, grain) * ${f(1 / C.block[1] - 1 / C.block[0])};
  let base = floor(q);
  let spare = q - base;
  var nearest = 9.0;
  var second = 9.0;
  var own = 0.0;
  for (var x = -1; x <= 1; x++) {
    for (var y = -1; y <= 1; y++) {
      for (var z = -1; z <= 1; z++) {
        let step = vec3f(f32(x), f32(y), f32(z));
        let dice = charDice(base + step);
        let apart = step + 0.5 + (dice - 0.5) * 0.62 - spare;
        let metric = max(abs(apart.x), max(abs(apart.y), abs(apart.z))) * 0.55 + length(apart) * 0.45;
        if (metric < nearest) {
          second = nearest;
          nearest = metric;
          own = dice.x;
        } else if (metric < second) {
          second = metric;
        }
      }
    }
  }
  let seen = 1.0 - smoothstep(0.25, 0.8, wide / ${f(C.block[0])});
  let gap = second - nearest;
  let seam = mix(${f(C.seam)}, 1.0 - smoothstep(0.02, ${f(C.seam * 1.5)}, gap), seen);
  let fine = flameNoise(at * 60.0) * (1.0 - smoothstep(${f(C.fine[0])}, ${f(C.fine[1])}, wide));
  let reached = smoothstep(0.25, 0.75, burnt + 0.3 * waves);
  let airs = 0.5 + 0.5 * flameNoise(at * 6.5 + vec3f(0.0, seconds * 0.11, seconds * 0.07));
  let breath = mix(1.0, smoothstep(0.35, 0.85, airs), ${f(C.breathes)});
  let under = mix(1.0, 0.3, smoothstep(0.1, 0.9, lies));
  let hot = reached * breath * under * smoothstep(0.35, 1.0, burnt + 0.25 * fine);
  let ashen = reached * smoothstep(0.15, 0.75, lies + 0.55 * fine + 0.35 * waves) * (1.0 - 0.6 * seam);
  let char = mix(${vec3(C.char[0])}, ${vec3(C.char[1])}, own * seen + 0.5 * (1.0 - seen) + 0.25 * fine);
  let wood = mix(${vec3(C.bark)} * (1.0 + 0.7 * fine), char, reached);
  let skin = hot * (0.035 + 0.16 * smoothstep(0.55, 1.0, own) * seen);
  let heat = hot * seam + skin;
  let glow = mix(${vec3(FIRE_COLOURS.tip)}, ${vec3(FIRE_COLOURS.body)}, smoothstep(0.1, 0.7, heat)) * heat + ${vec3(FIRE_COLOURS.core)} * smoothstep(0.65, 1.0, heat) * 0.5;
  return Charred(mix(wood, ${vec3(C.ash)} * (0.8 + 0.3 * own), ashen * ${f(C.covers)}), glow * ${f(C.glow)}, ${f(C.relief)} * ((1.0 - seam) * seen + 0.3 * fine), 0.25 * reached * (1.0 - ashen));
}
`;
