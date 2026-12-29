/** @central A fall kept whole, so that it can be watched again and again. Every step of it is packed small: the body joint by joint, how it moved and which move it was in. The tape goes on a little after the feet are down, and a new fall takes the place of the old one. */
import { type BodyPose, type HandsPose, JOINTS } from '../engine/body/index.ts';
import type { Vec3 } from '../engine/math/index.ts';
import type { FallReading, WalkerState } from '../engine/physics/index.ts';

export const FALL_TAPE = { mostSteps: 21_600, afterLanding: 2.4, worthSeconds: 2.5 } as const;

export interface FallMoment {
  readonly body: BodyPose;
  readonly hands: HandsPose;
  readonly walker: WalkerState;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly density: number;
  readonly move: number;
  readonly above: number;
}

interface Kept {
  readonly numbers: Float64Array;
  readonly hands: HandsPose;
}

export type FallNow = Pick<FallReading, 'velocity' | 'spin' | 'density' | 'above' | 'performing'>;

export interface FallTape {
  readonly record: (being: { readonly walker: WalkerState; readonly body: BodyPose; readonly hands: HandsPose; readonly fall: FallNow | null }, seconds: number) => void;
  readonly isReady: () => boolean;
  readonly steps: () => number;
  readonly at: (step: number) => FallMoment;
  readonly moveAt: (step: number) => number;
  readonly landsAt: () => number;
  readonly clear: () => void;
}

const BODY = JOINTS.length * 3;
const ROW = { position: BODY, forward: BODY + 3, velocity: BODY + 6, spin: BODY + 9, speed: BODY + 12, fallSpeed: BODY + 13, pitch: BODY + 14, density: BODY + 15, move: BODY + 16, above: BODY + 17, floats: BODY + 18 } as const;
const STILL: FallNow = { velocity: [0, 0, 0], spin: [0, 0, 0], density: 0, above: 0, performing: null };

const vectorAt = (numbers: Float64Array, at: number): Vec3 => [numbers[at]!, numbers[at + 1]!, numbers[at + 2]!];

export function createFallTape(stepSeconds: number): FallTape {
  let kept: Kept[] = [];
  let base: WalkerState | null = null;
  let sinceLanding = Infinity;
  let landed = 0;
  let moves = 0;
  let last: string | null = null;
  const clear = (): void => {
    [kept, base, sinceLanding, landed, moves, last] = [[], null, Infinity, 0, 0, null];
  };
  return {
    record: ({ walker, body, hands, fall }, seconds) => {
      if (fall && sinceLanding > 0) {
        clear();
        [base, sinceLanding] = [walker, 0];
      }
      if (!fall) {
        if (kept.length === 0) return;
        if (sinceLanding === 0) landed = kept.length;
        sinceLanding += seconds;
        if (sinceLanding > FALL_TAPE.afterLanding) return;
      }
      if (kept.length >= FALL_TAPE.mostSteps) return;
      const { velocity, spin, density, above, performing } = fall ?? STILL;
      const move = performing?.name ?? null;
      if (move !== null && move !== last) moves += 1;
      last = move;
      const numbers = new Float64Array(ROW.floats);
      JOINTS.forEach((joint, index) => numbers.set(body[joint], index * 3));
      numbers.set([...walker.position, ...walker.forward, ...velocity, ...spin, walker.speed, walker.fallSpeed, walker.pitch, density, move === null ? 0 : moves, above], ROW.position);
      kept.push({ numbers, hands });
    },
    isReady: () => sinceLanding > FALL_TAPE.afterLanding && kept.length * stepSeconds > FALL_TAPE.worthSeconds,
    steps: () => kept.length,
    at: (step) => {
      const { numbers, hands } = kept[Math.max(0, Math.min(kept.length - 1, step))]!;
      const body = Object.fromEntries(JOINTS.map((joint, index) => [joint, vectorAt(numbers, index * 3)])) as BodyPose;
      const walker: WalkerState = { ...base!, position: vectorAt(numbers, ROW.position), forward: vectorAt(numbers, ROW.forward), speed: numbers[ROW.speed]!, fallSpeed: numbers[ROW.fallSpeed]!, pitch: numbers[ROW.pitch]! };
      return { body, hands, walker, velocity: vectorAt(numbers, ROW.velocity), spin: vectorAt(numbers, ROW.spin), density: numbers[ROW.density]!, move: numbers[ROW.move]!, above: numbers[ROW.above]! };
    },
    moveAt: (step) => kept[step]?.numbers[ROW.move] ?? 0,
    landsAt: () => landed,
    clear,
  };
}
