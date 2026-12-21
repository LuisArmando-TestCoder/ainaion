import { distanceBetween, normalize, type Vec3 } from '../math/vec3.ts';
import { ploughFor, type Plough } from '../world/footprint.ts';
import { sandCellOf } from '../world/sand-bed.ts';
import { SAND } from '../world/sand-params.ts';
import { FOOTPRINT, TRAIL } from '../world/terrain-params.ts';
import type { Footprint } from './footprints.ts';

export interface Furrow {
  readonly start: Vec3;
  readonly end: Vec3;
  readonly plough: Plough;
}

export interface SandFrame {
  readonly face: number;
  readonly centre: readonly [number, number];
  readonly previousCentre: readonly [number, number];
  readonly radius: number;
  readonly keep: number;
  readonly prints: readonly Footprint[];
  readonly furrow: Furrow | null;
}

export interface Wader {
  readonly position: Vec3;
  readonly slide: number;
  readonly swim: number;
  readonly wading: number;
}

export interface SandFeed {
  readonly next: (wader: Wader, prints: readonly Footprint[], printed: number, seconds: number) => SandFrame;
}

const NOWHERE = [-1e6, -1e6] as const;

const WADING_SOFTENS = 0.75;

function shallower(plough: Plough, wading: number): Plough {
  return { ...plough, depth: plough.depth * (1 - WADING_SOFTENS * wading) };
}

export function furrowBetween(start: Vec3 | null, wader: Wader): Furrow | null {
  if (start === null || wader.swim > 0) return null;
  const waded = distanceBetween(start, wader.position);
  const joined = waded > TRAIL.shortestStep && waded < TRAIL.longestStep;
  return joined ? { start, end: wader.position, plough: shallower(ploughFor(wader.slide), wader.wading) } : null;
}

export function createSandFeed(): SandFeed {
  let stamped = 0;
  let face = -1;
  let centre: readonly [number, number] = NOWHERE;
  let before = 0;
  let ploughedTo: Vec3 | null = null;
  return {
    next: (wader, prints, printed, seconds) => {
      const cell = sandCellOf(normalize(wader.position));
      const oldest = printed - prints.length;
      const sameFace = cell.face === face;
      const previousCentre = sameFace ? centre : NOWHERE;
      const first = sameFace ? Math.max(stamped, oldest) : oldest;
      const furrow = furrowBetween(ploughedTo, wader);
      const keep = Math.exp(-Math.max(seconds - before, 0) / FOOTPRINT.fillSeconds);
      stamped = printed;
      face = cell.face;
      centre = [Math.floor(cell.x), Math.floor(cell.y)];
      before = seconds;
      if (furrow !== null || ploughedTo === null || distanceBetween(ploughedTo, wader.position) >= TRAIL.longestStep) ploughedTo = wader.position;
      return { face, centre, previousCentre, radius: Math.hypot(...wader.position), keep, prints: prints.slice(first - oldest), furrow };
    },
  };
}

export function packSand(frame: SandFrame, target: Float32Array): Float32Array {
  target.fill(0);
  const stamps = [
    ...frame.prints.map((print) => [...print.position, print.strength, ...print.forward, 0]),
    ...(frame.furrow ? [[...frame.furrow.end, 0, 1, 0, 0, 1, ...frame.furrow.start, frame.furrow.plough.width, ...frame.furrow.end, frame.furrow.plough.depth]] : []),
  ];
  target.set([...frame.centre, ...frame.previousCentre, frame.face, stamps.length, frame.radius, frame.keep]);
  stamps.forEach((stamp, index) => target.set(stamp, SAND.headerFloats + index * SAND.stampFloats));
  return target;
}
