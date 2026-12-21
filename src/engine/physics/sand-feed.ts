import type { Side } from '../body/anatomy.ts';
import { distanceBetween, normalize, type Vec3 } from '../math/vec3.ts';
import { ploughFor, type Plough } from '../world/footprint.ts';
import { sandCellOf } from '../world/sand-bed.ts';
import { SAND } from '../world/sand-params.ts';
import { printResponse, type GroundKind, type PrintResponse } from '../world/ground-kind.ts';
import { FOOTPRINT, TRAIL } from '../world/terrain-params.ts';
import type { FootDrag, Footprint } from './footprints.ts';

export interface Furrow {
  readonly start: Vec3;
  readonly end: Vec3;
  readonly plough: Plough;
  readonly rim: number;
}

export interface PressedPrint extends Footprint {
  readonly rim: number;
}

export type KindAt = (position: Vec3) => GroundKind;

const ALL_SAND: KindAt = () => 'sand';

export interface SandFrame {
  readonly face: number;
  readonly centre: readonly [number, number];
  readonly previousCentre: readonly [number, number];
  readonly radius: number;
  readonly keep: number;
  readonly creep: number;
  readonly prints: readonly PressedPrint[];
  readonly furrows: readonly Furrow[];
}

export interface Wader {
  readonly position: Vec3;
  readonly slide: number;
  readonly swim: number;
  readonly wading: number;
  readonly feet: readonly FootDrag[];
}

export interface SandFeed {
  readonly next: (wader: Wader, prints: readonly Footprint[], printed: number, seconds: number, kindAt?: KindAt) => SandFrame;
}

const NOWHERE = [-1e6, -1e6] as const;
const WADING_SOFTENS = 0.75;

export function pressedInto(print: Footprint, response: PrintResponse): PressedPrint {
  return { ...print, strength: print.strength * response.depth, rim: response.rim };
}

export function furrowBehind(start: Vec3 | undefined, foot: FootDrag, wader: Wader, response: PrintResponse = printResponse('sand')): Furrow | null {
  if (start === undefined || wader.swim > 0) return null;
  const dragged = distanceBetween(start, foot.position);
  const plough = ploughFor(wader.slide, foot.lift);
  const depth = plough.depth * response.depth * (1 - WADING_SOFTENS * wader.wading);
  const joined = dragged > TRAIL.shortestStep && dragged < TRAIL.longestStep && depth > 0;
  return joined ? { start, end: foot.position, plough: { ...plough, depth }, rim: response.rim } : null;
}

export function createSandFeed(): SandFeed {
  let stamped = 0;
  let face = -1;
  let centre: readonly [number, number] = NOWHERE;
  let before = 0;
  const draggedTo = new Map<Side, Vec3>();
  return {
    next: (wader, prints, printed, seconds, kindAt = ALL_SAND) => {
      const cell = sandCellOf(normalize(wader.position));
      const oldest = printed - prints.length;
      const sameFace = cell.face === face;
      const previousCentre = sameFace ? centre : NOWHERE;
      const first = sameFace ? Math.max(stamped, oldest) : oldest;
      const furrows = wader.feet.flatMap((foot) => {
        const start = draggedTo.get(foot.side);
        const furrow = furrowBehind(start, foot, wader, printResponse(kindAt(foot.position)));
        const stoodStill = start !== undefined && distanceBetween(start, foot.position) <= TRAIL.shortestStep;
        if (!stoodStill) draggedTo.set(foot.side, foot.position);
        return furrow ? [furrow] : [];
      });
      const keep = Math.exp(-Math.max(seconds - before, 0) / FOOTPRINT.fillSeconds);
      stamped = printed;
      face = cell.face;
      centre = [Math.floor(cell.x), Math.floor(cell.y)];
      before = seconds;
      const fresh = prints.slice(first - oldest).map((print) => pressedInto(print, printResponse(kindAt(print.position))));
      return { face, centre, previousCentre, radius: Math.hypot(...wader.position), keep, creep: printResponse(kindAt(wader.position)).creep, prints: fresh, furrows };
    },
  };
}

export function packSand(frame: SandFrame, target: Float32Array): Float32Array {
  target.fill(0);
  const stamps = [
    ...frame.prints.map((print) => [...print.position, print.strength, ...print.forward, 0, 0, 0, 0, print.rim]),
    ...frame.furrows.map((furrow) => [...furrow.end, furrow.rim, 1, 0, 0, 1, ...furrow.start, furrow.plough.width, ...furrow.end, furrow.plough.depth]),
  ];
  target.set([...frame.centre, ...frame.previousCentre, frame.face, stamps.length, frame.radius, frame.keep, frame.creep, 0, 0, 0]);
  stamps.forEach((stamp, index) => target.set(stamp, SAND.headerFloats + index * SAND.stampFloats));
  return target;
}
