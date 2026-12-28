/** @central Spores that drift in the air around the eye. Only the air around the eye is drawn, but every spore keeps its own place in the land, so none is swept along. They come in shells: a close group fills the box near the eye, and each farther shell strews its own more thinly over a box `wide` times as large, so the far ones never fill the picture. A shell that `begins` takes over where the one of that width fades. A spore shrinks with distance all the way to where it fades: the smallest size on the screen only keeps it from flickering. Those of the far shells also ease down to `afar.size` of their size, so a beam seen from afar holds fine dust and the same beam seen from near holds whole spores, and one that would be smaller than the smallest size grows fainter instead. The caller brings the light: a cave full of light shows them all, and the rift only those that hang in a ray. */
import { f } from '../math/wgsl-values.ts';

export const SPORES = { twinkles: 0.45, leastPixels: 0.9, afar: { size: 0.3, from: 10, to: 34 }, close: 1500, shells: [
  { until: 1500, wide: 1, begins: 0 },
  { until: 6600, wide: 2.4, begins: 0 },
  { until: 12600, wide: 6, begins: 2.4 },
  { until: 19600, wide: 13, begins: 6 },
], box: [15, 9, 15], shows: [0.5, 1.4] } as const;

export const FARTHEST_SHELL = SPORES.shells[SPORES.shells.length - 1]!;

const byShell = (value: (shell: (typeof SPORES.shells)[number]) => number): string =>
  SPORES.shells.slice(0, -1).reduceRight((farther, shell) => `select(${farther}, ${f(value(shell))}, index < ${shell.until}u)`, f(value(FARTHEST_SHELL)));

export const SPORE_PLACE_WGSL = `
fn dice(index: u32, salt: u32) -> f32 {
  var h = index * 747796405u + salt * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return f32((h >> 22u) ^ h) / 4294967296.0;
}

fn sporeOwn(index: u32) -> vec3f {
  return vec3f(dice(index, 1u), dice(index, 2u), dice(index, 3u));
}

fn sporeWide(index: u32) -> f32 {
  return ${byShell(({ wide }) => wide)};
}

fn sporeBegins(index: u32) -> f32 {
  return ${byShell(({ begins }) => begins)};
}

fn sporeTakesOver(away: f32, begins: f32) -> f32 {
  return select(smoothstep(${f(SPORES.box[0] * 0.3)}, ${f(SPORES.box[0] * 0.5)}, away / max(begins, 1.0)), 1.0, begins <= 0.0);
}

fn sporeFades(start: vec3f, away: f32, wide: f32) -> f32 {
  return smoothstep(${SPORES.shows.map(f).join(', ')}, away) * (1.0 - smoothstep(${f(SPORES.box[0] * 0.3)}, ${f(SPORES.box[0] * 0.5)}, away / wide)) * (1.0 - smoothstep(${f(SPORES.box[1] * 0.4)}, ${f(SPORES.box[1] * 0.5)}, abs(start.y) / wide));
}

fn sporeFromEye(own: vec3f, eye: vec3f, fallen: f32, drift: f32, seconds: f32, wide: f32) -> vec3f {
  let box = vec3f(${SPORES.box.map(f).join(', ')});
  let wander = vec3f(sin(seconds * 0.23 + own.x * 40.0), 0.4 * sin(seconds * 0.31 + own.y * 40.0), cos(seconds * 0.19 + own.z * 40.0)) * drift / wide;
  let spread = own * box - vec3f(0.0, fallen / wide * (0.7 + 0.6 * own.x), 0.0) + wander - eye / wide;
  return (fract(spread / box + 0.5) - 0.5) * box * wide;
}
`;

export const SPORE_LOOK_WGSL = `
fn sporeMeant(metres: f32, own: vec3f, wide: f32, away: f32) -> f32 {
  let eased = select(1.0, mix(1.0, ${f(SPORES.afar.size)}, smoothstep(${f(SPORES.afar.from)}, ${f(SPORES.afar.to)}, away)), wide > ${f(SPORES.shells[1].wide)});
  return metres * (0.6 + 0.8 * own.z) * sqrt(wide) * eased;
}

fn sporeLeast(away: f32, linesTall: f32) -> f32 {
  return away / linesTall * ${f(SPORES.leastPixels)};
}

fn sporeSize(metres: f32, own: vec3f, wide: f32, away: f32, linesTall: f32) -> f32 {
  return max(sporeMeant(metres, own, wide, away), sporeLeast(away, linesTall));
}

fn sporeFaint(metres: f32, own: vec3f, wide: f32, away: f32, linesTall: f32) -> f32 {
  return min(1.0, sporeMeant(metres, own, wide, away) / max(sporeLeast(away, linesTall), 1e-6));
}

fn sporeTwinkle(own: vec3f, seconds: f32) -> f32 {
  return ${f(1 - SPORES.twinkles)} + ${f(SPORES.twinkles)} * sin(seconds * (0.8 + own.x * 2.0) + own.y * 30.0);
}
`;
