/** @central The meteorites that ride the gap in Saturn's rings, where the planet's own gravity has swept the fine ring matter away. Each one is a rock on its own orbit: `driftSpeed` of saturn.ts carries it along the strand, and near the planet the strand parts to both sides, so no rock ever falls. Rocks repeat along the strand after `METEORITES.reachMetres` each way, where they are smaller than a pixel and RUBBLE, the unresolved mass of them, has taken over inside the rings. The WGSL twin is held to `strandPlace` by npm run verify:gpu. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { driftSpeed, ORBIT_METRES, RING_AHEAD, TO_SATURN } from './saturn.ts';
import { SKY_FRAME } from './sky.ts';

export const METEORITES = {
  boulders: 420,
  stones: 9000,
  reachMetres: 13000,
  halfWidthMetres: 790,
  partsAt: 625,
  partsOver: 1000,
  thickMetres: 34,
  boulderMetres: [9, 34],
  stoneMetres: [1.2, 9],
  smallShare: 3.2,
  familyOf: 7,
  familySpreadMetres: 75,
  tumbleSeconds: [40, 190],
  leastPixels: 0.8,
  rough: 0.42,
  ice: [0.6, 0.52, 0.43],
  dust: [0.22, 0.17, 0.14],
} as const;

export const RUBBLE = { depth: 0.42, from: 3500, full: 15000 } as const;

export function partedOffset(offset: number, along: number): number {
  const near = Math.exp(-((along / METEORITES.partsOver) ** 2));
  const room = 1 - Math.abs(offset) / METEORITES.halfWidthMetres;
  return offset + (offset < 0 ? -1 : 1) * room * METEORITES.partsAt * near;
}

export function alongAt(offset: number, start: number, seconds: number): number {
  const whole = 2 * METEORITES.reachMetres;
  const along = start + driftSpeed(offset) * seconds + METEORITES.reachMetres;
  return along - whole * Math.floor(along / whole) - METEORITES.reachMetres;
}

export function strandPlace(offset: number, along: number, height: number): Vec3 {
  const radius = ORBIT_METRES + partedOffset(offset, along);
  const angle = along / ORBIT_METRES;
  const outward = radius - ORBIT_METRES - 2 * radius * Math.sin(angle / 2) ** 2;
  return add(add(scale(TO_SATURN, -outward), scale(RING_AHEAD, radius * Math.sin(angle))), scale(SKY_FRAME.axis, height));
}

const f = (value: number): string => value.toFixed(5);

export const STRAND_WGSL = `
fn partedOffset(offset: f32, along: f32) -> f32 {
  let near = exp(-along * along / ${f(METEORITES.partsOver ** 2)});
  let room = 1.0 - abs(offset) / ${f(METEORITES.halfWidthMetres)};
  return offset + select(1.0, -1.0, offset < 0.0) * room * ${f(METEORITES.partsAt)} * near;
}

fn alongAt(offset: f32, start: f32, seconds: f32) -> f32 {
  let whole = ${f(2 * METEORITES.reachMetres)};
  let along = start + driftSpeed(offset) * seconds + ${f(METEORITES.reachMetres)};
  return along - whole * floor(along / whole) - ${f(METEORITES.reachMetres)};
}

fn strandPlace(offset: f32, along: f32, height: f32) -> vec3f {
  let parted = partedOffset(offset, along);
  let outward = parted - along * along * 0.5 / ORBIT_METRES * (1.0 + parted / ORBIT_METRES);
  return RING_AHEAD * (along * (1.0 + parted / ORBIT_METRES) * (1.0 - along * along / ${f((6 * ORBIT_METRES ** 2) / 1e6)} * 1e-6)) - TO_SATURN * outward + RING_NORMAL * height;
}
`;

export const RUBBLE_WGSL = `
fn rubbleThickness(along: f32, grain: f32) -> f32 {
  return ${f(RUBBLE.depth)} * smoothstep(${f(RUBBLE.from)}, ${f(RUBBLE.full)}, abs(along)) * exp(0.9 * grain);
}
`;
export const METEORITE_COUNT = METEORITES.boulders + METEORITES.stones;
export const GONE_WORDS = Math.ceil(METEORITE_COUNT / 32 / 4) * 4;
export const MOST_SHARDS = 160;
