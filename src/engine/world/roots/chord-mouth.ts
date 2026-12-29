/** @central Where the straight tunnel meets the land it leads through. At the hall it is one more carver of the density of the world, a passage a hand wider than the tunnel itself, whose floor comes down from the hall. At the far wood the land lies level round the mouth and is not drawn over it, and no tree stands close enough to fall in. */
import { dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Carver } from '../density/density-field.ts';
import { smoothMin } from '../noise.ts';
import type { Frame } from '../planet-sky.ts';
import { type Reading, type Reshape, type Shaft, twin } from '../planet-recipe.ts';
import { CHORD, chordIn, troughAt } from './chord.ts';
import { PLATEAU_BALL, RIFT_FRAME, SALAR, wayTo } from './salar.ts';

export const CHORD_MOUTH = {
  hall: { box: { min: [-207, -318, -414], max: [-66, -204, -316] }, wider: 1.4, lower: 0.4, reaches: [-34, 82], flares: { by: 5, over: [-30, 4] }, soft: 2.5 },
  wood: { level: [34, 95], clear: [22, 40], past: 60 },
} as const;

const SOLID = -9;
const { hall, wood } = CHORD_MOUTH;
const HERE = chordIn(RIFT_FRAME);

export function chordAir(x: number, y: number, z: number): number {
  const { aside, over, along } = HERE.spotOf(scale(wayTo(RIFT_FRAME, x, z), PLATEAU_BALL + y));
  const reach = CHORD.radius + hall.wider + hall.flares.by * (1 - smoothstep(hall.flares.over[0], hall.flares.over[1], along));
  const trough = troughAt(Math.min(Math.abs(aside), CHORD.radius)) - hall.lower;
  const hollow = smoothMin((reach - Math.hypot(aside, over)) * 0.9, (over - trough) * 0.8, 1);
  return Math.max(SOLID, Math.min(hollow, along - hall.reaches[0], hall.reaches[1] - along));
}

export const chordCarver: Carver = { name: 'the way into the straight tunnel', box: hall.box, air: chordAir, soft: hall.soft };

export interface ChordLand {
  readonly level: Reshape;
  readonly shaft: Shaft;
  readonly offMouth: Reading;
}

const f = (value: number): string => value.toFixed(7);
const written = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export function chordLandIn(frame: Frame): ChordLand {
  const { start, end, way, side, over, metres } = chordIn(frame);
  const ball = PLATEAU_BALL + CHORD.exit.level;
  const height = CHORD.exit.level - SALAR.level;
  const away = (up: Vec3): number => ball * Math.hypot(...up.map((value, axis) => value - end[axis]! / ball));
  const wgsl = (): string => `
fn metresFromChord(up: vec3f) -> f32 {
  return ${f(ball)} * distance(up, ${written(scale(end, 1 / ball))});
}

fn ontoChordLevel(height: f32, up: vec3f) -> f32 {
  return mix(${f(height)}, height, smoothstep(${wood.level.map(f).join(', ')}, metresFromChord(up)));
}

fn offChordMouth(up: vec3f) -> f32 {
  return smoothstep(${wood.clear.map(f).join(', ')}, metresFromChord(up));
}

fn insideTheChord(world: vec3f) -> f32 {
  let apart = world - ${written(start)};
  let isBy = abs(dot(apart, ${written(way)}) - ${f(metres)}) < ${f(wood.past)};
  let round = vec2f(dot(apart, ${written(side)}), dot(apart, ${written(over)}));
  let floor = ${f(-CHORD.trough.under)} + ${f(CHORD.trough.curls)} * round.x * round.x;
  return select(0.0, 1.0, isBy && length(round) < ${f(CHORD.radius)} && round.y > floor);
}

fn overTheChord(up: vec3f) -> f32 {
  return insideTheChord(up * ${f(ball)});
}
`;
  const isInside = (world: Vec3): boolean => {
    const apart = sub(world, start);
    const [aside, high] = [dot(apart, side), dot(apart, over)];
    return Math.abs(dot(apart, way) - metres) < wood.past && Math.hypot(aside, high) < CHORD.radius && high > troughAt(aside);
  };
  return {
    level: twin('ontoChordLevel', (land: number, up: Vec3) => height + (land - height) * smoothstep(wood.level[0], wood.level[1], away(up)), wgsl),
    shaft: {
      mouth: twin('overTheChord', (up: Vec3) => Number(isInside(scale(up, ball))), wgsl),
      hollow: twin('insideTheChord', (world: Vec3) => Number(isInside(world)), wgsl),
    },
    offMouth: twin('offChordMouth', (up: Vec3) => smoothstep(wood.clear[0], wood.clear[1], away(up)), wgsl),
  };
}
