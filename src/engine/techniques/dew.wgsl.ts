/** @central Dew: water standing in beads on anything that has a direction to run along. `DEW.sizes` is a short list from the few great beads to the mist that silvers a leaf, each a true width in metres, and `like` says what it was drawn from. A place on the surface is told by its metres across and along, the same `Threads` a material grammar is laid on, so a new wet thing brings no new code. Perlin noise shifts the beads out of their rows and gathers them (`DEW.strays`), so no lattice shows. `dewOn` finds the bead a pixel lies in. `beadLit` sends light through it by the laws the crystals use (LIGHT_LAWS_WGSL): each colour is bent for itself at the round skin, meets the leaf and shows it enlarged, with the sun gathered on the far side, or is thrown back there and leaves toward the sky. `dropLit` is the same for a free drop, which shows the world upside down. Everything fades by the width of a pixel: far off a bead is traced in one colour, then it settles into its share of the silver, and then not even the noise is asked. The shader brings `gradientNoise3`, THREADS_WGSL and LIGHT_LAWS_WGSL. */
import { f } from '../math/wgsl-values.ts';
import { cauchyOf } from '../world/crystal/crystal-matter.ts';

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
  strays: { over: 0.0075, by: 0.0019, gathersOver: 0.017, gathers: [-0.4, 0.45], fullest: 0.66 },
  water: { blue: 1.3371, red: 1.3311 },
  lens: { fire: 10, day: 0.24, sky: 2.6, leaf: 0.9, hollow: 0.6, gathered: 4.2, tight: 8, sun: 130, sharp: 130, halo: 1.4, traced: 0.16, brightest: 0.06 },
  foot: { wide: 0.3, dark: 0.3 },
} as const satisfies { readonly sizes: readonly BeadSize[] } & Record<string, unknown>;

const fillOf = ({ fills: [least, most], share }: BeadSize): number => (share * Math.PI * (least ** 2 + least * most + most ** 2)) / 3;

const [WIDEST] = DEW.sizes;
const { rests, spreads } = cauchyOf({ bends: DEW.water });

const beadWgsl = (size: BeadSize, index: number): string => {
  const [least, most] = size.fills;
  return `  beads = overlaid(beads, beadOf(strayed, ${f(size.metres)}, vec2f(${f(least)}, ${f(most)}), ${f(size.share)} * gathered, ${f(fillOf(size))}, seed + ${f(index * 17.31)}));
`;
};

export const DEW_WGSL = `
struct Beads {
  place: vec2f,
  covers: f32,
  silver: f32,
  foot: f32,
  traced: f32,
}

struct Around {
  up: vec3f,
  sun: vec3f,
  sunLight: vec3f,
  sky: vec3f,
  ground: vec3f,
}

fn beadChance(cell: vec2f, seed: f32) -> vec4f {
  let mixed = fract(vec4f(cell.xyxy + seed) * vec4f(0.1031, 0.1030, 0.0973, 0.1099));
  let stirred = mixed + dot(mixed, mixed.wzxy + 33.33);
  return fract((stirred.xxyz + stirred.yzzw) * stirred.zywx);
}

fn widestPixel(threads: Threads) -> f32 {
  return max(length(threads.acrossGoes), length(threads.alongGoes));
}

fn beadOf(threads: Threads, metres: f32, fills: vec2f, share: f32, mean: f32, seed: f32) -> Beads {
  let pixel = widestPixel(threads) / metres;
  let shown = stillSeen(fills.x * 2.0, pixel);
  if (shown <= 0.0) {
    return Beads(vec2f(0.0), 0.0, mean, 0.0, 0.0);
  }
  let column = floor(threads.across / metres);
  let spot = vec2f(threads.across / metres, threads.along / metres + beadChance(vec2f(column, 7.0), seed).x);
  let cell = floor(spot);
  let chance = beadChance(cell, seed);
  let wide = mix(fills.x, fills.y, chance.z * chance.z);
  let middle = 0.5 + (chance.xy - 0.5) * (1.0 - 2.0 * wide);
  let place = (spot - cell - middle) / wide;
  let away = length(place);
  let toward = place / max(away, 1e-4);
  let grows = (toward.x * threads.acrossGoes + toward.y * threads.alongGoes) / (metres * wide);
  let edge = clamp(1.5 * length(grows), 0.02, 0.9);
  let stands = step(chance.w, min(share, ${f(DEW.strays.fullest)})) * shown;
  let foot = (1.0 - smoothstep(1.0, 1.0 + ${f(DEW.foot.wide)}, away)) * stands;
  return Beads(place, (1.0 - smoothstep(1.0 - edge, 1.0, away)) * stands, mean * (1.0 - shown), foot, stillSeen(wide * ${f(DEW.lens.traced * 2)}, pixel));
}

fn overlaid(over: Beads, under: Beads) -> Beads {
  let isOver = over.covers >= under.covers;
  return Beads(select(under.place, over.place, isOver), max(over.covers, under.covers), over.silver + under.silver * (1.0 - over.covers), max(over.foot, under.foot), select(under.traced, over.traced, isOver));
}

fn dewOn(threads: Threads, seed: f32) -> Beads {
  var beads = Beads(vec2f(0.0), 0.0, 0.0, 0.0, 0.0);
  var strayed = threads;
  var gathered = 1.0;
  if (stillSeen(${f(WIDEST.metres * WIDEST.fills[0] * 2)}, widestPixel(threads)) > 0.0) {
    let at = vec3f(threads.across, threads.along, seed * ${f(DEW.strays.over)});
    let shifts = at / ${f(DEW.strays.over)};
    strayed.across += gradientNoise3(shifts, 71u) * ${f(DEW.strays.by)};
    strayed.along += gradientNoise3(shifts + 17.3, 72u) * ${f(DEW.strays.by)};
    gathered = 1.8 * smoothstep(${DEW.strays.gathers.map(f).join(', ')}, gradientNoise3(at / ${f(DEW.strays.gathersOver)}, 73u));
  }
${DEW.sizes.map(beadWgsl).join('')}  return beads;
}

fn seenAround(way: vec3f, around: Around) -> vec3f {
  let high = dot(way, around.up);
  let sky = around.sky * ${f(DEW.lens.sky)} + around.sunLight * ${f(DEW.lens.day)} * (1.0 + exp(-6.0 * max(high, 0.0)));
  let halo = around.sunLight * pow(max(dot(way, around.sun), 0.0), 24.0) * ${f(DEW.lens.halo)};
  return mix(around.ground, sky + halo, smoothstep(-0.12, 0.2, high));
}

fn mirroredOn(n: vec3f, view: vec3f, around: Around) -> vec4f {
  let back = reflect(-view, n);
  let share = thrownBack(clamp(dot(n, view), 0.001, 1.0), 1.0, ${f(rests + spreads / 0.549 ** 2)});
  let sun = around.sunLight * pow(max(dot(back, around.sun), 0.0), ${f(DEW.lens.sharp)}) * ${f(DEW.lens.sun)};
  return vec4f(seenAround(back, around) * share + sun * min(share, ${f(DEW.lens.brightest)}), share);
}

fn leavesDrop(at: vec3f, way: vec3f, index: f32) -> vec3f {
  let far = normalize(at - way * 2.0 * dot(at, way));
  let onward = refract(way, -far, index);
  return select(onward, reflect(way, -far), dot(onward, onward) < 0.5);
}

fn waveOf(wave: i32, traced: f32) -> f32 {
  return indexFor(${f(rests)}, ${f(spreads)}, WAVES[wave], ${f(DEW.lens.fire)} * traced);
}

fn beadLit(bead: Beads, right: vec3f, over: vec3f, out: vec3f, view: vec3f, around: Around) -> vec3f {
  let inside = min(dot(bead.place, bead.place), 0.985);
  let at = vec3f(bead.place, sqrt(max(1.0 - inside, 0.0)));
  let axes = mat3x3f(right, over, out);
  let n = normalize(axes * at);
  let sight = -view * axes;
  let toSun = around.sun * axes;
  let gathers = -toSun.xy * 0.55;
  let sunny = max(toSun.z, -0.6 * toSun.z);
  var light = vec3f(0.0);
  for (var wave = 0; wave < 3; wave++) {
    if (wave > 0 && bead.traced <= 0.0) {
      break;
    }
    let index = waveOf(select(1, wave, bead.traced > 0.0), bead.traced);
    let way = refract(sight, normalize(at), 1.0 / index);
    let meets = at + way * (at.z / max(-way.z, 0.05));
    let gathered = exp(-${f(DEW.lens.tight)} * dot(meets.xy - gathers, meets.xy - gathers)) * sunny * ${f(DEW.lens.gathered)};
    let leaf = around.ground * (${f(DEW.lens.leaf)} * (1.0 - ${f(DEW.lens.hollow)} * dot(meets.xy, meets.xy)) + gathered);
    let share = select(1.0, thrownBack(clamp(-way.z, 0.0, 1.0), index, 1.0), way.z < 0.0);
    let up = vec3f(way.xy, abs(way.z));
    let beyond = seenAround(axes * leavesDrop(normalize(meets + vec3f(0.0, 0.0, 1e-3)), up, index), around);
    let seen = mix(max(leaf, vec3f(0.0)), beyond, share);
    if (bead.traced <= 0.0) {
      light = seen;
    } else {
      light[wave] = seen[wave];
    }
  }
  let mirrored = mirroredOn(n, view, around);
  return light * (1.0 - mirrored.a) + mirrored.rgb;
}

fn dropLit(place: vec2f, right: vec3f, over: vec3f, view: vec3f, around: Around) -> vec3f {
  let at = vec3f(place, sqrt(max(1.0 - dot(place, place), 0.0)));
  let n = normalize(right * at.x + over * at.y + view * at.z);
  var light = vec3f(0.0);
  for (var wave = 0; wave < 3; wave++) {
    let index = waveOf(wave, 1.0);
    light[wave] = seenAround(leavesDrop(n, refract(-view, n, 1.0 / index), index), around)[wave];
  }
  let mirrored = mirroredOn(n, view, around);
  return light * (1.0 - mirrored.a) + mirrored.rgb;
}
`;
