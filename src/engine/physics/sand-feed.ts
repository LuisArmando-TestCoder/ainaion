import { distanceBetween, mix, normalize, type Vec3 } from '../math/vec3.ts';
import { sandCellOf } from '../world/sand-bed.ts';
import { SAND } from '../world/sand-params.ts';
import { FOOTPRINT, TRAIL } from '../world/terrain-params.ts';
import type { Footprint } from './footprints.ts';

export interface Furrow {
  readonly start: Vec3;
  readonly end: Vec3;
}

export interface SandStamp {
  readonly print: Footprint;
  readonly furrow: Furrow | null;
}

export interface SandFrame {
  readonly face: number;
  readonly centre: readonly [number, number];
  readonly previousCentre: readonly [number, number];
  readonly radius: number;
  readonly keep: number;
  readonly stamps: readonly SandStamp[];
}

export interface SandFeed {
  readonly next: (walker: Vec3, prints: readonly Footprint[], printed: number, seconds: number) => SandFrame;
}

const NOWHERE = [-1e6, -1e6] as const;

export function furrowInto(prints: readonly Footprint[], index: number): Furrow | null {
  const [earlier, before, print] = [prints[index - 2], prints[index - 1], prints[index]];
  if (!earlier || !before || !print) return null;
  const joined = Math.max(distanceBetween(earlier.position, before.position), distanceBetween(before.position, print.position)) < TRAIL.longestGap;
  return joined ? { start: mix(earlier.position, before.position, 0.5), end: mix(before.position, print.position, 0.5) } : null;
}

export function createSandFeed(): SandFeed {
  let stamped = 0;
  let face = -1;
  let centre: readonly [number, number] = NOWHERE;
  let before = 0;
  return {
    next: (walker, prints, printed, seconds) => {
      const cell = sandCellOf(normalize(walker));
      const oldest = printed - prints.length;
      const sameFace = cell.face === face;
      const previousCentre = sameFace ? centre : NOWHERE;
      const first = sameFace ? Math.max(stamped, oldest) : oldest;
      const last = Math.min(first + SAND.stampsPerFrame, printed);
      const stamps = Array.from({ length: last - first }, (_, offset) => {
        const index = first + offset - oldest;
        return { print: prints[index]!, furrow: furrowInto(prints, index) };
      });
      const keep = Math.exp(-Math.max(seconds - before, 0) / FOOTPRINT.fillSeconds);
      stamped = last;
      face = cell.face;
      centre = [Math.floor(cell.x), Math.floor(cell.y)];
      before = seconds;
      return { face, centre, previousCentre, radius: Math.hypot(...walker), keep, stamps };
    },
  };
}

export function packSand(frame: SandFrame, target: Float32Array): Float32Array {
  target.fill(0);
  target.set([...frame.centre, ...frame.previousCentre, frame.face, frame.stamps.length, frame.radius, frame.keep]);
  frame.stamps.forEach(({ print, furrow }, index) => {
    const ends = furrow ? [...furrow.start, 0, ...furrow.end, 0] : [];
    target.set([...print.position, print.strength, ...print.forward, furrow ? 1 : 0, ...ends], SAND.headerFloats + index * SAND.stampFloats);
  });
  return target;
}
