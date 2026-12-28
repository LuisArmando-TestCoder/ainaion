/** @central The inside of a dome as one smooth round wall, for whatever is written on it. Its profile is felt from the axis, so a line of writing keeps its height and leans in with the wall. `along` counts metres up the wall from the floor, and an angle turns from the way inward toward the side; signs that follow each other stand at falling angles, as one reads them from within. */
import { FULL_TURN } from '../turns.ts';
import { CHAMBERS } from './cave-look.ts';
import type { CavePlace } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';
import type { WallSign } from './cave-writing.ts';

export const WALL_FEELS = { from: 1, up: 0.5, out: 0.1, strides: 0.4, ways: 24, turns: 240, beyond: 1.12 } as const;

interface WallHeight {
  readonly along: number;
  readonly radius: number;
  readonly up: number;
}

export interface Dome {
  readonly place: CavePlace;
  readonly profile: readonly WallHeight[];
}

export interface WallPoint {
  readonly radius: number;
  readonly up: number;
  readonly leans: number;
}

export function metresToRock(shape: CaveShape, { at, radius }: CavePlace, angle: number, up: number): number {
  const { out, strides, beyond } = WALL_FEELS;
  for (let metres = radius * 0.3; metres < radius * beyond; ) {
    const column = shape.column(at[0] + metres * Math.sin(angle), at[2] + metres * Math.cos(angle));
    const rock = column ? shape.rock(column, at[1] + up) : Infinity;
    if (rock > 0) return metres;
    metres += Math.max(out, -strides * rock);
  }
  return Infinity;
}

const middleOf = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

export function domeOf(shape: CaveShape, name: string, upTo: number): Dome {
  const place = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === name)!;
  const profile: WallHeight[] = [];
  for (let up: number = WALL_FEELS.from; (profile.at(-1)?.along ?? 0) < upTo + 1; up += WALL_FEELS.up) {
    const radius = middleOf(Array.from({ length: WALL_FEELS.ways }, (_, way) => metresToRock(shape, place, (way / WALL_FEELS.ways) * FULL_TURN, up)));
    const last = profile.at(-1);
    profile.push({ along: last ? last.along + Math.hypot(radius - last.radius, up - last.up) : up, radius, up });
  }
  return { place, profile };
}

export function domeWallAt({ profile }: Dome, along: number): WallPoint {
  const next = Math.max(1, profile.findIndex((height) => height.along >= along));
  const [low, high] = [profile[next - 1]!, profile[next]!];
  const share = (along - low.along) / (high.along - low.along);
  return { radius: low.radius + (high.radius - low.radius) * share, up: low.up + (high.up - low.up) * share, leans: Math.atan2(low.radius - high.radius, high.up - low.up) };
}

export function setOnDome(dome: Dome, sign: Pick<WallSign, 'sign' | 'size' | 'phase' | 'message'>, along: number, angle: number): WallSign {
  const { radius, up, leans } = domeWallAt(dome, along);
  const { at: [x, floor, z] } = dome.place;
  const [east, north] = [Math.sin(angle), Math.cos(angle)];
  const [sine, cosine] = [Math.sin(leans), Math.cos(leans)];
  return {
    ...sign,
    at: [x + radius * east, floor + up, z + radius * north],
    across: [-north, 0, east],
    up: [-sine * east, cosine, -sine * north],
    out: [-cosine * east, -sine, -cosine * north],
  };
}
