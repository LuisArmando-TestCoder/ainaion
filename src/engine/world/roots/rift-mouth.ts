/** @central The mouth of the rift as the land around it sees it, so the rift stays in sight from any height. `offMouth` tells how far a spot of the plain lies outside the gorge. As eyes rise, the land closes over the edges of the land of roots, but only up to this mouth, and the real stone shows through it until `MOUTH.closes`. The same mouth is painted on the land under it, in the mean colours of its haze and of the great roots that cross it, so nothing vanishes when the paint takes over. */
import { GORGE, intoWall } from './gorge.ts';
import { planRoots, type Spot } from './root-plan.ts';

export const MOUTH = {
  lip: 5,
  steep: 5,
  closes: [1900, 2700],
  over: 260,
  painted: [-18, -9],
  crossing: { most: 48, above: 120, stout: 3.2, wider: 1.4, fades: 3 },
  haze: { shade: [0.05, 0.075, 0.095], sunny: [0.058, 0.085, 0.105] },
  roots: { shade: [0.016, 0.018, 0.012], sunny: [0.022, 0.024, 0.014] },
} as const;

const { half, wanders, swells, leans, ledge, rim, ends } = GORGE;
const f = (value: number): string => value.toFixed(5);

export const offMouth = (x: number, z: number): number => intoWall(x, rim, z);

interface Crossing {
  readonly from: Spot;
  readonly to: Spot;
  readonly girth: number;
}

const isCrossing = ({ from, to, girth }: Crossing): boolean => girth > MOUTH.crossing.stout && Math.min(from[1], to[1]) > MOUTH.crossing.above && Math.min(offMouth(from[0], from[2]), offMouth(to[0], to[2])) < 0;

export const crossingRoots = (): readonly Crossing[] => planRoots().roots.flatMap(({ points }) => {
  const every = Math.max(1, Math.ceil((points.length - 1) / 3));
  return points.filter((_, index) => index % every === 0 || index === points.length - 1).map(({ at, girth }, index, kept) => ({ from: kept[Math.max(0, index - 1)]!.at, to: at, girth })).slice(1);
}).filter(isCrossing).sort((one, other) => other.girth - one.girth).slice(0, MOUTH.crossing.most);

const CROSSING = crossingRoots();

const share = (value: number): number => Math.min(1, Math.max(0, value));

export const crossesAt = (x: number, z: number): number => CROSSING.reduce((most, { from, to, girth }) => {
  const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
  const along = share(((x - from[0]) * dx + (z - from[2]) * dz) / Math.max(dx * dx + dz * dz, 1e-6));
  const aside = Math.hypot(x - from[0] - dx * along, z - from[2] - dz * along);
  return Math.max(most, share((girth * MOUTH.crossing.wider - aside) / MOUTH.crossing.fades + 0.5));
}, 0);

export const RIFT_MOUTH_WGSL = `
const CROSSING = array<vec4f, ${CROSSING.length}>(${CROSSING.map(({ from, to }) => `vec4f(${[from[0], from[2], to[0], to[2]].map(f).join(', ')})`).join(', ')});
const CROSSING_GIRTH = array<f32, ${CROSSING.length}>(${CROSSING.map(({ girth }) => f(girth)).join(', ')});

fn riftWave(at: f32, metres: f32, start: f32) -> f32 {
  let turn = at / metres * 6.2831853;
  return 0.65 * sin(turn + start) + 0.35 * sin(turn * 2.3 + start * 1.7);
}

fn mouthHalf(z: f32, side: f32) -> f32 {
  let shuts = smoothstep(${f(ends.far[0])}, ${f(ends.far[1])}, z) + 1.0 - smoothstep(${f(ends.near[0])}, ${f(ends.near[1])}, z);
  let open = ${f(half + leans * rim * 0.6)} + ${f(swells.by)} * riftWave(z, ${f(swells.metres)}, 1.2 + side) + ${f(ledge.by)} * riftWave(${f(rim)} + 9.0 * riftWave(z, 160.0, side), ${f(ledge.every * 2)}, side);
  return mix(open, ${f(-ends.shut)}, shuts);
}

fn offMouth(spot: vec2f) -> f32 {
  let off = spot.x - ${f(wanders.by)} * (riftWave(spot.y, ${f(wanders.metres)}, 0.0) - riftWave(118.0, ${f(wanders.metres)}, 0.0));
  return abs(off) - mouthHalf(spot.y, select(2.4, 0.0, off < 0.0));
}

fn mouthCloses(aloft: f32) -> f32 {
  return smoothstep(${MOUTH.closes.map(f).join(', ')}, aloft);
}

fn crossesAt(spot: vec2f) -> f32 {
  var most = 0.0;
  for (var index = 0u; index < ${CROSSING.length}u; index++) {
    let line = CROSSING[index];
    let way = line.zw - line.xy;
    let along = clamp(dot(spot - line.xy, way) / max(dot(way, way), 1e-6), 0.0, 1.0);
    most = max(most, clamp((CROSSING_GIRTH[index] * ${f(MOUTH.crossing.wider)} - distance(spot, line.xy + way * along)) / ${f(MOUTH.crossing.fades)} + 0.5, 0.0, 1.0));
  }
  return most;
}
`;
