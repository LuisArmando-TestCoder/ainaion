/** @central The being gets out of the way of what flies at him. `beware` tells him of everything on its way; a moment before one arrives he chooses the posture that lets it pass and moves into it like a body with weight, holds it until it is by, and rises again. Things that arrive close together are dodged as one. He only does so with his feet on the ground, and only his posture changes: where he walks stays his own. */
import { AT_EASE, chosenPosture, dodgedPose, type FlightPath, isAtEase, type Posture, standingFrame, withinRange } from '../anim/dodging.ts';
import { type Motion, type SecondOrder, settleAt, stepSecondOrder } from '../anim/second-order.ts';
import type { BodyPose } from '../body/anatomy.ts';
import { enforceLimits } from '../body/joint-limits.ts';
import type { Restore } from '../math/restore.ts';
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { aloft, swimming, type WalkerState } from './walker.ts';

export interface Oncoming {
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly reach: number;
}

export const DODGING = {
  seesFor: 0.65,
  togetherWithin: 0.22,
  rethinksEvery: 0.1,
  passedBy: 0.08,
  nearMetres: 1.6,
  moves: { frequency: 1.9, damping: 0.95, response: 0 },
  rises: { frequency: 1.05, damping: 1, response: 0 },
} as const satisfies Record<string, number | Motion>;

export interface Dodging {
  readonly beware: (oncoming: readonly Oncoming[]) => void;
  readonly hold: (pose: BodyPose, walker: WalkerState, seconds: number) => BodyPose;
  readonly posture: () => Posture;
  readonly keep: () => Restore;
}

interface Arrival {
  readonly seconds: number;
  readonly path: FlightPath;
}

interface Going {
  readonly velocity: Vec3;
  readonly up: Vec3;
  readonly turns: number;
}

function arrivalOf({ at, velocity, reach }: Oncoming, pose: BodyPose, going: Going): Arrival | undefined {
  const away = sub(at, pose.chest);
  const turnedIn = Math.min(DODGING.seesFor, length(away) / Math.max(1e-6, length(sub(velocity, going.velocity)))) * going.turns;
  const closing = sub(velocity, rotateAround(going.velocity, going.up, turnedIn / 2));
  const seconds = -dot(away, closing) / Math.max(1e-6, dot(closing, closing));
  const nearest = add(at, scale(closing, seconds));
  if (seconds < -DODGING.passedBy || seconds > DODGING.seesFor || distanceBetween(nearest, pose.chest) > DODGING.nearMetres) return undefined;
  const seenAfterTurn = (point: Vec3): Vec3 => add(pose.chest, rotateAround(sub(point, pose.chest), going.up, -turnedIn));
  const along = 1 / Math.max(1e-6, length(closing));
  return { seconds, path: { from: seenAfterTurn(add(nearest, scale(closing, -along))), to: seenAfterTurn(add(nearest, scale(closing, along))), reach } };
}

function reachedIn(seconds: number): number {
  const turns = 2 * Math.PI * DODGING.moves.frequency * seconds;
  return 1 - (1 + turns) * Math.exp(-turns);
}

export function createDodging(): Dodging {
  let oncoming: readonly Oncoming[] = [];
  let aim: Posture = AT_EASE;
  let sinceThought = Infinity;
  let faced: Vec3 | undefined;
  let trunk: SecondOrder = settleAt([0, 0, 0]);
  let hips: SecondOrder = settleAt([0, 0, 0]);
  const posture = (): Posture => ({ bow: trunk.value[0], bend: trunk.value[1], twist: trunk.value[2], sink: hips.value[0], shift: hips.value[1] });
  return {
    beware: (coming) => {
      oncoming = coming;
    },
    posture,
    hold: (pose, walker, seconds) => {
      const isFooted = walker.grounded && !aloft(walker) && !swimming(walker) && walker.feat === 'none' && walker.landing === null && walker.leap.stage === 'none';
      const up = normalize(walker.position);
      const turns = faced ? dot(cross(faced, walker.forward), up) / seconds : 0;
      faced = walker.forward;
      const going = { velocity: scale(walker.forward, walker.speed), up, turns };
      const arriving = isFooted ? oncoming.flatMap((each) => arrivalOf(each, pose, going) ?? []).sort((a, b) => a.seconds - b.seconds) : [];
      if (arriving.length === 0 && isAtEase(aim) && isAtEase(posture())) return pose;
      const frame = standingFrame(walker.position, walker.forward);
      sinceThought += seconds;
      if (arriving.length === 0) [aim, sinceThought] = [AT_EASE, Infinity];
      else if (sinceThought >= DODGING.rethinksEvery) {
        const together = arriving.filter((each) => each.seconds < arriving[0]!.seconds + DODGING.togetherWithin);
        aim = chosenPosture(pose, frame, together.map(({ path }) => path), { from: posture(), aim, reached: reachedIn(Math.max(0, arriving[0]!.seconds)) });
        sinceThought = 0;
      }
      const motion = arriving.length === 0 ? DODGING.rises : DODGING.moves;
      trunk = stepSecondOrder(trunk, motion, [aim.bow, aim.bend, aim.twist], seconds);
      hips = stepSecondOrder(hips, motion, [aim.sink, aim.shift, 0], seconds);
      const jointed = { ...dodgedPose(pose, frame, withinRange(posture())) };
      enforceLimits(jointed);
      return jointed;
    },
    keep: () => {
      const kept = { faced, aim, sinceThought, trunk, hips };
      return () => {
        ({ faced, aim, sinceThought, trunk, hips } = kept);
        oncoming = [];
      };
    },
  };
}
