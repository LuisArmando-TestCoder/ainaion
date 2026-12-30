/** @central Dew: water standing in beads on anything that has a direction to run along. `DEW` is a short list of sizes from the few great beads to the mist that silvers a leaf, each a true width in metres, and `like` says what it was drawn from. A place on the surface is told by its metres across and along, the same `Threads` a material grammar is laid on, so a new wet thing brings no new code. `dewWgsl` finds the bead a pixel lies in, `beadLit` lights it as a small lens: the sky stands upside down in it, the sun leaves one hard point on its brow and a soft glow at its foot, and its rim is dark. A bead shows only while a pixel is narrower than it and settles into its share of the silver before that. */
import { f } from '../math/wgsl-values.ts';

export interface BeadSize {
  readonly name: string;
  readonly like: string;
  readonly metres: number;
  readonly fills: readonly [number, number];
  readonly share: number;
}

export const DEW = {
  sizes: [
    { name: 'bead', like: 'the few round lenses that sit on the rib of a leaf', metres: 0.0068, fills: [0.2, 0.34], share: 0.26 },
    { name: 'drop', like: 'the small drops between them', metres: 0.0026, fills: [0.16, 0.36], share: 0.42 },
    { name: 'mist', like: 'the fine beads that silver the upper side of a leaf', metres: 0.0009, fills: [0.18, 0.4], share: 0.7 },
  ],
  silvers: 0.3,
  lens: { day: 0.3, dark: 0.45, glow: 0.7, brow: 14, tight: 180 },
} as const satisfies { readonly sizes: readonly BeadSize[]; readonly silvers: number; readonly lens: Readonly<Record<string, number>> };

const fillOf = ({ fills: [least, most], share }: BeadSize): number => (share * Math.PI * (least ** 2 + least * most + most ** 2)) / 3;

const beadWgsl = (size: BeadSize, index: number): string => {
  const [least, most] = size.fills;
  return `  beads = overlaid(beads, beadOf(threads, ${f(size.metres)}, vec2f(${f(least)}, ${f(most)}), ${f(size.share)}, ${f(fillOf(size))}, seed + ${f(index * 17.31)}));
`;
};

export const DEW_WGSL = `
struct Beads {
  place: vec2f,
  covers: f32,
  silver: f32,
}

fn beadChance(cell: vec2f, seed: f32) -> vec4f {
  let mixed = fract(vec4f(cell.xyxy + seed) * vec4f(0.1031, 0.1030, 0.0973, 0.1099));
  let stirred = mixed + dot(mixed, mixed.wzxy + 33.33);
  return fract((stirred.xxyz + stirred.yzzw) * stirred.zywx);
}

fn beadOf(threads: Threads, metres: f32, fills: vec2f, share: f32, mean: f32, seed: f32) -> Beads {
  let pixel = length(threads.acrossGoes) / metres;
  let shown = stillSeen(fills.x * 2.0, pixel);
  if (shown <= 0.0) {
    return Beads(vec2f(0.0), 0.0, mean);
  }
  let spot = vec2f(threads.across, threads.along) / metres;
  let cell = floor(spot);
  let chance = beadChance(cell, seed);
  let wide = mix(fills.x, fills.y, chance.z * chance.z);
  let middle = 0.5 + (chance.xy - 0.5) * (1.0 - 2.0 * wide);
  let place = (spot - cell - middle) / wide;
  let inside = 1.0 - smoothstep(1.0 - min(1.5 * pixel / wide, 0.9), 1.0, length(place));
  return Beads(place, inside * step(chance.w, share) * shown, mean * (1.0 - shown));
}

fn overlaid(over: Beads, under: Beads) -> Beads {
  let isOver = over.covers >= under.covers;
  return Beads(select(under.place, over.place, isOver), max(over.covers, under.covers), over.silver + under.silver * (1.0 - over.covers));
}

fn dewOn(threads: Threads, seed: f32) -> Beads {
  var beads = Beads(vec2f(0.0), 0.0, 0.0);
${DEW.sizes.map(beadWgsl).join('')}  return beads;
}

fn beadLit(place: vec2f, right: vec3f, over: vec3f, out: vec3f, up: vec3f, view: vec3f, sun: vec3f, sunLight: vec3f, sky: vec3f, behind: vec3f) -> vec3f {
  let inside = min(dot(place, place), 0.98);
  let n = normalize(right * place.x + over * place.y + out * sqrt(1.0 - inside));
  let turnedOver = smoothstep(-0.35, 0.65, -dot(n, up) + 0.3 * inside);
  let rim = smoothstep(0.55, 0.98, inside);
  let daylight = sky + sunLight * ${f(DEW.lens.day)};
  let through = mix(behind * ${f(DEW.lens.dark)}, 0.5 * behind + daylight, turnedOver) * (1.0 - 0.6 * rim);
  let glow = pow(max(-dot(n, sun), 0.0), 3.0) * ${f(DEW.lens.glow)};
  let brow = pow(max(dot(n, normalize(sun + view)), 0.0), ${f(DEW.lens.tight)}) * ${f(DEW.lens.brow)};
  let mirrored = pow(1.0 - max(dot(n, view), 0.0), 4.0) * 0.5;
  return through + daylight * mirrored + sunLight * (behind * glow + brow);
}
`;
