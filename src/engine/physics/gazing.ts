/** @central Looking round with the whole body. The head turns toward what is looked at until its joint nears its limit; then the chest comes with it, and after the chest the hips, each within the reach GAZE gives it, over feet that stay where they are. The eyes see the little that is left of a straight look back. Nothing here turns the being itself, which goes on the way it was going. */
import { wrapped } from '../math/angle.ts';

const DEGREE = Math.PI / 180;

export const GAZE = {
  reaches: { head: 75 * DEGREE, chest: 35 * DEGREE, pelvis: 30 * DEGREE },
  hipsWhileWalking: 8 * DEGREE,
  spineWithItsSwing: 45 * DEGREE,
  joinsBefore: 25 * DEGREE,
  changesSidePast: 20 * DEGREE,
  eases: 6,
  fastest: 4.5,
} as const;

export interface Gaze {
  readonly around: number;
  readonly speed: number;
}

export interface JointsTurned {
  readonly head: number;
  readonly chest: number;
  readonly pelvis: number;
}

export const LOOKING_AHEAD: Gaze = { around: 0, speed: 0 };

function upTo(most: number, asked: number): number {
  const near = Math.min(GAZE.joinsBefore, most);
  const meeting = Math.max(0, near - Math.abs(asked - most));
  return Math.max(0, Math.min(asked, most) - (meeting * meeting) / (4 * near));
}

export function sharedAmongJoints(around: number, walking: number): JointsTurned {
  const { reaches } = GAZE;
  const asked = Math.abs(around);
  const head = upTo(reaches.head, asked);
  const chest = upTo(reaches.chest, asked - head);
  const hips = reaches.pelvis + (GAZE.hipsWhileWalking - reaches.pelvis) * walking;
  const pelvis = upTo(hips, asked - head - chest);
  const way = Math.sign(around);
  return { head: way * head, chest: way * chest, pelvis: way * pelvis };
}

function onItsSide(asked: number, before: number): number {
  const nearest = before + wrapped(asked - before);
  return Math.abs(nearest) > Math.PI + GAZE.changesSidePast ? wrapped(nearest) : nearest;
}

export function stepGaze({ around, speed }: Gaze, asked: number | null, seconds: number): Gaze {
  const toward = asked === null ? 0 : onItsSide(asked, around);
  const pull = GAZE.eases ** 2 * (toward - around) - 2 * GAZE.eases * speed;
  const next = Math.max(-GAZE.fastest, Math.min(GAZE.fastest, speed + pull * seconds));
  return { around: around + next * seconds, speed: next };
}
