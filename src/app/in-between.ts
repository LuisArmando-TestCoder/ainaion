/** @central Smooths what only moves once a step. It remembers the numbers it showed last and shows them on their way to the newest, so everything glides at any rate of pictures, in slow motion as on slow and fast screens. When one picture spans several steps, the way is shared out among them and only the last share is mixed, so whatever is drawn here keeps pace with the body and the camera; when time goes back, several steps are one move and are mixed whole, and what counts as a jump is still measured for one step. It shows the newest numbers as they are when more steps passed than a picture may span or something jumped. Numbers that only mean something for the same things, as the way of a leaf does for one sheet, are mixed only while `sameWhile` names the same things in both steps. */
import { MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../engine/clock/index.ts';

export interface InBetween {
  readonly mix: (fresh: Float32Array, used: number, seconds: number, blend: number) => Float32Array;
}

export interface Layout {
  readonly stride: number;
  readonly turnsAt?: number;
  readonly farthestMove: number;
  readonly sameWhile?: { readonly named: readonly number[]; readonly from: number; readonly to: number };
}

const QUATERNION = 4;

function signBetween(before: Float32Array, after: Float32Array, at: number): number {
  let along = 0;
  for (let index = at; index < at + QUATERNION; index++) along += before[index]! * after[index]!;
  return along < 0 ? -1 : 1;
}

export function createInBetween(size: number, { stride, turnsAt, farthestMove, sameWhile }: Layout): InBetween {
  let before = new Float32Array(size);
  let after = new Float32Array(size);
  const shown = new Float32Array(size);
  let steppedAt = -Infinity;
  let stepsApart = 1;
  let stepsShown = 1;
  let isJoined = false;
  let usedBefore = 0;

  const remember = (fresh: Float32Array, used: number, seconds: number): void => {
    [before, after] = [after, before];
    after.set(fresh);
    const steps = Math.round((seconds - steppedAt) / STEP_SECONDS);
    stepsApart = Math.max(1, Math.abs(steps));
    stepsShown = steps < 0 ? stepsApart : 1;
    isJoined = stepsApart <= MAX_STEPS_PER_FRAME && used === usedBefore;
    steppedAt = seconds;
    usedBefore = used;
  };
  const isNewest = (from: number): ((column: number) => boolean) => {
    const isAnother = sameWhile?.named.some((column) => before[from + column] !== after[from + column]) === true;
    return (column) => isAnother && column >= sameWhile!.from && column < sameWhile!.to;
  };
  const mixPart = (from: number, blend: number): void => {
    const sign = turnsAt === undefined ? 1 : signBetween(before, after, from + turnsAt);
    const staysNewest = isNewest(from);
    let farthest = 0;
    for (let index = from; index < from + stride; index++) {
      if (staysNewest(index - from)) continue;
      const step = (after[index]! - before[index]! * sign) / stepsApart;
      farthest = Math.max(farthest, Math.abs(step));
      shown[index] = after[index]! - step * stepsShown * (1 - blend);
    }
    if (farthest > farthestMove) shown.set(after.subarray(from, from + stride), from);
  };

  return {
    mix: (fresh, used, seconds, blend) => {
      if (seconds !== steppedAt) remember(fresh, used, seconds);
      if (!isJoined || blend >= 1) return fresh;
      shown.set(after);
      for (let from = 0; from < used * stride; from += stride) mixPart(from, blend);
      return shown;
    },
  };
}
