/** @central Watching a fall again. The film is cut from the tape alone: every move gets a shot of its own and is seen slowly, the long fall between moves runs quickly, and the last moments and the landing are slow again. REPLAY holds the shots, each a place round the falling body that wanders a little while it looks, and the pace of every part. The same fall is always cut the same way. */
import type { CameraPose } from '../engine/camera/index.ts';
import { massCentre } from '../engine/body/index.ts';
import { add, cross, length, normalize, rotateAround, scale, tangentPart, type Vec3 } from '../engine/math/index.ts';
import type { FallMoment, FallTape } from './fall-tape.ts';

interface Shot {
  readonly around: number;
  readonly over: number;
  readonly metres: number;
  readonly turns: number;
  readonly closes: number;
  readonly fieldOfView: number;
}

const DEGREE = Math.PI / 180;

export const REPLAY = {
  paces: { move: 0.38, between: 2.2, open: 1, lands: 0.3 },
  slowsAhead: 0.35,
  opensFor: 3,
  slowsBeforeLanding: 1.4,
  easesPerSecond: 5,
  cutsEvery: 7,
  overGround: 0.7,
  aims: 0.2,
  shots: [
    { around: 145 * DEGREE, over: 18 * DEGREE, metres: 5.2, turns: 14 * DEGREE, closes: 0.1, fieldOfView: 0.85 },
    { around: 62 * DEGREE, over: -34 * DEGREE, metres: 4.4, turns: -18 * DEGREE, closes: 0.12, fieldOfView: 0.95 },
    { around: 200 * DEGREE, over: 68 * DEGREE, metres: 6.5, turns: 10 * DEGREE, closes: -0.12, fieldOfView: 0.8 },
    { around: -28 * DEGREE, over: 8 * DEGREE, metres: 4, turns: 22 * DEGREE, closes: 0.05, fieldOfView: 0.75 },
    { around: -95 * DEGREE, over: 4 * DEGREE, metres: 13, turns: 6 * DEGREE, closes: 0.3, fieldOfView: 0.6 },
    { around: 20 * DEGREE, over: -66 * DEGREE, metres: 5, turns: 16 * DEGREE, closes: 0, fieldOfView: 1.05 },
  ],
  landing: { around: 38 * DEGREE, over: 7 * DEGREE, metres: 5.6, turns: -12 * DEGREE, closes: 0.15, fieldOfView: 0.85 },
} as const satisfies { readonly shots: readonly Shot[]; readonly landing: Shot } & Record<string, unknown>;

export interface FallReplay {
  readonly isPlaying: () => boolean;
  readonly begin: () => boolean;
  readonly end: () => void;
  readonly pace: () => number;
  readonly step: (seconds: number) => FallMoment | null;
  readonly now: () => FallMoment | null;
  readonly camera: (floorUnder: (direction: Vec3) => number) => CameraPose;
}

export function seenFrom(shot: Shot, { body, walker }: Pick<FallMoment, 'body' | 'walker'>, seconds: number, floorUnder: (direction: Vec3) => number): CameraPose {
  const centre = massCentre(body);
  const up = normalize(centre);
  const ahead = normalize(tangentPart(walker.forward, up));
  const around = shot.around + shot.turns * Math.min(1.5, seconds / 3);
  const level = rotateAround(ahead, up, around);
  const out = add(scale(level, Math.cos(shot.over)), scale(up, Math.sin(shot.over)));
  const metres = shot.metres * (1 - shot.closes * Math.min(1, seconds / 4));
  const wanted = add(centre, scale(out, metres));
  const direction = normalize(wanted);
  const eye = scale(direction, Math.max(length(wanted), floorUnder(direction) + REPLAY.overGround));
  const aside = scale(cross(up, level), REPLAY.aims);
  return { eye, target: add(centre, aside), up, fieldOfView: shot.fieldOfView };
}

export function createFallReplay(tape: FallTape, stepSeconds: number): FallReplay {
  let step: number | null = null;
  let pace = 1;
  let shot: Shot = REPLAY.shots[0];
  let shotFor = 0;
  let cuts = 0;
  let move = 0;
  const stepsIn = (seconds: number): number => Math.round(seconds / stepSeconds);
  const isLanding = (at: number): boolean => at > tape.landsAt() - stepsIn(REPLAY.slowsBeforeLanding);
  const paceAt = (at: number): number => {
    const { paces, opensFor, slowsAhead } = REPLAY;
    if (isLanding(at)) return at > tape.landsAt() + stepsIn(1) ? 1 : paces.lands;
    if (tape.moveAt(at) > 0 || tape.moveAt(at + stepsIn(slowsAhead)) > 0) return paces.move;
    return at < stepsIn(opensFor) ? paces.open : paces.between;
  };
  const cutTo = (next: Shot): void => {
    if (next === shot) return;
    [shot, shotFor, cuts] = [next, 0, cuts + 1];
  };
  const direct = (at: number): void => {
    if (isLanding(at)) return cutTo(REPLAY.landing);
    const comes = tape.moveAt(at) || tape.moveAt(at + stepsIn(REPLAY.slowsAhead));
    if ((comes > 0 && comes !== move) || shotFor > REPLAY.cutsEvery) cutTo(REPLAY.shots[(cuts + 1) % REPLAY.shots.length]!);
    if (comes > 0) move = comes;
  };
  const now = (): FallMoment | null => (step === null ? null : tape.at(step));
  return {
    isPlaying: () => step !== null,
    begin: () => {
      if (!tape.isReady()) return false;
      [step, pace, shot, shotFor, cuts, move] = [0, 1, REPLAY.shots[0], 0, 0, 0];
      return true;
    },
    end: () => {
      step = null;
    },
    pace: () => (step === null ? 1 : pace),
    step: (seconds) => {
      if (step === null) return null;
      step += 1;
      if (step >= tape.steps()) {
        step = null;
        return null;
      }
      const real = seconds / pace;
      pace += (paceAt(step) - pace) * (1 - Math.exp(-REPLAY.easesPerSecond * real));
      shotFor += real;
      direct(step);
      return now();
    },
    now,
    camera: (floorUnder) => seenFrom(shot, now()!, shotFor, floorUnder),
  };
}
