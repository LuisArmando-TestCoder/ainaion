/** @central The way of the eye from behind the ship into the pilot's seat and back, as one number, `share`: 0 outside, 1 seated. First the camera comes down close over the hull; then it goes through the skin of the ship layer by layer, while the cockpit behind the last one has time to be built; then it settles in the seat. The way out is the same way back, so the inside is still there until the camera is outside again. All of it is in the ship's own metres. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, cross, mix, normalize, scale, smoothstep, type Vec3 } from '../engine/math/index.ts';
import { PASSAGE } from '../engine/world/index.ts';

export const INTO_THE_SHIP = { inSeconds: 3.6, outSeconds: 2, reachesHull: 0.26, hovers: [0, 3.05, 3.7], fades: 0.035, settles: [0.3, 0.85] } as const;

export interface PassageSeen {
  readonly view: CameraPose;
  readonly travelled: number;
  readonly shown: number;
  readonly isThrough: boolean;
}

const eased = (share: number): number => share * share * (3 - 2 * share);
const lookOf = ({ eye, target }: CameraPose): Vec3 => normalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);

export function passageSeen(outside: CameraPose, inside: CameraPose, share: number): PassageSeen {
  const { hovers, reachesHull, fades, settles } = INTO_THE_SHIP;
  const downward = normalize([inside.eye[0] - hovers[0], inside.eye[1] - hovers[1], inside.eye[2] - hovers[2]]);
  const arrives = eased(Math.min(1, share / reachesHull));
  const goes = Math.max(0, (share - reachesHull) / (1 - reachesHull));
  const seated = smoothstep(settles[0], settles[1], goes);
  const eye = goes > 0 ? mix(hovers, inside.eye, seated) : mix(outside.eye, hovers, arrives);
  const look = normalize(goes > 0 ? mix(downward, lookOf(inside), seated) : mix(lookOf(outside), downward, arrives));
  const up = normalize(goes > 0 ? mix([0, 1, 0.3], inside.up, seated) : mix(outside.up, [0, 1, 0.3], arrives));
  const wide = goes > 0 ? inside.fieldOfView : outside.fieldOfView + (inside.fieldOfView - outside.fieldOfView) * arrives;
  return {
    view: { eye, target: add(eye, scale(look, 40)), up, fieldOfView: wide },
    travelled: PASSAGE.starts + (PASSAGE.ends - PASSAGE.starts) * (goes * 0.75 + 0.25 * eased(goes)),
    shown: smoothstep(reachesHull - fades, reachesHull + fades, share),
    isThrough: share > reachesHull + fades,
  };
}

export function passageFrame({ eye, target, up }: CameraPose, travelled: number): Float32Array {
  const ahead = lookOf({ eye, target, up, fieldOfView: 1 });
  const left = normalize(cross(up, ahead));
  return new Float32Array([...left, 0, ...cross(ahead, left), 0, ...ahead, 0, ...add(eye, scale(ahead, -travelled)), 1]);
}
