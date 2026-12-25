/** @central The ground as the giants leave it. Every print still open on the planet follows from how far each giant has walked, so nothing is stored that could drift. From them come the few prints a picture needs, nearest first and fading in with distance, those around the eye kept apart from those seen through a door so that ground far from both asks about neither, and how far the ground under the being has sunk or risen. */
import type { GiantPrintResponse } from '../life/giant/gait.ts';
import type { Giant } from '../life/giant/pair.ts';
import { GIANT, giantSpeed, LEG_NAMES, strideMetres } from '../life/giant/plan.ts';
import { distanceBetween, dot, length, scale, type Vec3 } from '../math/vec3.ts';
import { GIANT_PRINT, GIANT_PRINT_FLOATS, type GiantPrint, packGiantPrints, pressedByAll } from '../world/giant-print.ts';
import { printResponse, type GroundKind } from '../world/ground-kind.ts';
import { metresFromNearest, nearestOf } from '../world/through-doors.ts';

export interface Trodden {
  readonly step: (giants: readonly Giant[], around: Vec3) => void;
  readonly pressAt: (direction: Vec3) => number;
  readonly prints: () => readonly GiantPrint[];
  readonly shown: (eyes: readonly Vec3[]) => Float32Array;
}

const AROUND_BEING = 40;

export function giantPrintIn(kind: GroundKind): GiantPrintResponse {
  const { depth, rim } = printResponse(kind);
  return { depth: Math.min(GIANT_PRINT.deepest, GIANT_PRINT.depth * depth) * GIANT.height, rim };
}

export function printStrength(age: number): number {
  const longest = (GIANT_PRINT.keptSteps * strideMetres) / giantSpeed;
  const ending = Math.max(0, Math.min(1, (1 - age / longest) / GIANT_PRINT.fadesOver));
  return Math.exp(-Math.max(0, age) / GIANT_PRINT.fillSeconds) * ending;
}

function printsOf(giant: Giant): readonly GiantPrint[] {
  return LEG_NAMES.flatMap((sole) => {
    const last = giant.lastStep(sole);
    return Array.from({ length: GIANT_PRINT.keptSteps }, (_, index) => giant.footfall(sole, last - index))
      .filter(({ print }) => print.depth > 0)
      .map(({ at, forward, print, pressed, liftedFor }) => ({ at, forward, sole, rim: print.rim, depth: print.depth * pressed * printStrength(liftedFor) }));
  });
}

export function createTrodden(): Trodden {
  const target = new Float32Array(GIANT_PRINT_FLOATS);
  let prints: readonly GiantPrint[] = [];
  let near: readonly GiantPrint[] = [];
  return {
    step: (giants, around) => {
      prints = giants.flatMap(printsOf);
      near = prints.filter(({ at }) => distanceBetween(at, around) < AROUND_BEING);
    },
    pressAt: (direction) => {
      if (near.length === 0) return 0;
      const over = near.filter(({ at }) => dot(at, direction) > 0);
      return over.length === 0 ? 0 : pressedByAll(over, scale(direction, length(over[0]!.at)), GIANT.height);
    },
    prints: () => prints,
    shown: (eyes) => {
      const nearest = prints
        .map((print) => ({ print, metres: metresFromNearest(eyes, print.at), isHere: nearestOf(eyes, print.at) === 0 }))
        .filter(({ metres }) => metres < GIANT_PRINT.seenWithin)
        .sort((a, b) => a.metres - b.metres);
      const farthest = nearest[GIANT_PRINT.shown]?.metres ?? GIANT_PRINT.seenWithin;
      const drawn = nearest.slice(0, GIANT_PRINT.shown).map(({ print, metres, isHere }) => ({ isHere, print: { ...print, depth: print.depth * Math.min(1, (1 - metres / farthest) / GIANT_PRINT.fadesOver) } }));
      const on = (isHere: boolean): readonly GiantPrint[] => drawn.filter((one) => one.isHere === isHere).map(({ print }) => print);
      return packGiantPrints({ here: on(true), beyond: on(false) }, GIANT.height, target);
    },
  };
}
