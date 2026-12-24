/** @central Finds where to stand to watch a flock of night butterflies: on free ground a little to its side, with nothing between the eyes and the flock. A flock drifts anywhere, over the sea and behind hills too, so the nearest one that can really be seen is taken. */
import { distanceBetween, dot, mix, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { ringAround } from '../engine/world/index.ts';

export const NIGHTWING_VIEW = { besideMetres: 21, bearings: 16, eyeMetres: 1.7, looksEveryMetres: 1.5, clearance: 1, lookAbove: 0.12, lookAside: 0.24 } as const;

export interface NightwingView {
  readonly at: Vec3;
  readonly toward: Vec3;
  readonly lookUp: number;
}

export interface ViewLand {
  readonly isFree: (up: Vec3) => boolean;
  readonly groundRadius: (up: Vec3) => number;
  readonly topRadius: (up: Vec3) => number;
}

export function nightwingView(flocks: readonly Vec3[], { isFree, groundRadius, topRadius }: ViewLand): NightwingView | undefined {
  const isOpen = (from: Vec3, to: Vec3): boolean => {
    const looks = Math.ceil(distanceBetween(from, to) / NIGHTWING_VIEW.looksEveryMetres);
    return Array.from({ length: looks - 1 }, (_, look) => mix(from, to, (look + 1) / looks)).every((point) => Math.hypot(...point) > topRadius(normalize(point)) + NIGHTWING_VIEW.clearance);
  };
  for (const flock of flocks) {
    const under = normalize(flock);
    for (const at of ringAround(under, NIGHTWING_VIEW.besideMetres, NIGHTWING_VIEW.bearings)) {
      const eye = scale(at, groundRadius(at) + NIGHTWING_VIEW.eyeMetres);
      if (isFree(at) && isOpen(eye, flock)) return { at, toward: sub(under, at), lookUp: Math.asin(dot(normalize(sub(flock, eye)), at)) + NIGHTWING_VIEW.lookAbove };
    }
  }
  return undefined;
}
