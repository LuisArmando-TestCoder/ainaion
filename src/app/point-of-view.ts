/** @central The being's two points of view and the switch between them. Third person is the follow camera untouched; first person puts the eye at the being's own eyes. There a drag turns the look all the way around, and from straight up to straight down, and the look stays where it was left until the being has walked on for a moment; without a drag it eases to where the body faces. The menu or V toggles between them, and the camera eases over, passing beside the head and never through it. On the way in the being's body fades from this one picture, so it never stands in its own sight; its pose, its shadow and what anyone else sees of it know nothing of that. In first person the follow camera waits close behind, however far out it stood, and goes back out to the zoom that was asked for on return. The two gardens of a portal stand on different places of the round planet, so upright differs a little between them; whoever steps through keeps the upright he came with and levels out over a moment, and the picture never nods. */
import { type CameraPose, topOver } from '../engine/camera/index.ts';
import { add, cross, dot, mix, normalize, rotateAround, scale, smoothstep, sub, tangentPart, type Vec3, wrapped } from '../engine/math/index.ts';

export const POINT_OF_VIEW = {
  switchSeconds: 0.7,
  eyeHeight: 1.62,
  eyeAhead: 0.18,
  looksAhead: 12,
  roundTheHead: 0.45,
  roundsLate: 3,
  gazeTurnsPerSecond: 1.6,
  gazeEases: 1,
  nodsAtMost: 1.5,
  returnsAfter: 1.5,
  headTurnsPerSecond: 12,
  zoom: 1,
  tiltsBetween: [0.002, 0.06],
  levelsPerSecond: 3,
  bodyFades: [0.25, 0.7],
} as const;

const LEVEL: Vec3 = [0, 0, 0];

function eased(share: number): number {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
}

const within = (angle: number, most: number): number => Math.max(-most, Math.min(most, angle));
const angleBetween = (from: Vec3, to: Vec3, up: Vec3): number => Math.atan2(dot(up, cross(from, to)), dot(from, to));

export function towardTheBeingsEyes(pose: CameraPose, being: Vec3, facing: Vec3, gaze: Vec3, share: number, nod = 0, up = normalize(being)): CameraPose {
  if (share <= 0) {
    return pose;
  }
  const eyes = add(being, add(scale(up, POINT_OF_VIEW.eyeHeight), scale(facing, POINT_OF_VIEW.eyeAhead)));
  const pastTheShoulder = scale(cross(up, facing), POINT_OF_VIEW.roundTheHead * Math.sin(Math.PI * share ** POINT_OF_VIEW.roundsLate));
  const looking = add(scale(gaze, Math.cos(nod)), scale(up, -Math.sin(nod)));
  return {
    ...pose,
    eye: add(mix(pose.eye, eyes, share), pastTheShoulder),
    target: mix(pose.target, add(eyes, scale(looking, POINT_OF_VIEW.looksAhead)), share),
    up: normalize(mix(pose.up, topOver(nod, scale(gaze, -1), up), share)),
  };
}

export const ownBodyShownAt = (share: number): number => 1 - smoothstep(...POINT_OF_VIEW.bodyFades, share);

export interface EyesTurned {
  readonly turned: readonly [around: number, up: number];
  readonly isLooking: boolean;
  readonly isMoving: boolean;
  readonly isCarried: boolean;
}

export const EYES_LEFT_ALONE: EyesTurned = { turned: [0, 0], isLooking: false, isMoving: false, isCarried: false };

export interface PointOfView {
  readonly toggle: () => void;
  readonly isFirstPerson: () => boolean;
  readonly zoom: (asked: number) => number;
  readonly ownBodyShown: () => number;
  readonly atTheEyes: () => number;
  readonly view: (pose: CameraPose, being: Vec3, facing: Vec3, seconds: number, lowered?: number, eyes?: EyesTurned) => CameraPose;
  readonly carry: (direction: (world: Vec3) => Vec3) => void;
  readonly lookAhead: () => void;
}

export function createPointOfView(): PointOfView {
  let gaze: Vec3 | null = null;
  let firstPerson = false;
  let switched = 0;
  let nod = 0;
  let headTurn = 0;
  let isHeld = false;
  let sinceLook = 0;
  let stood: Vec3 | null = null;
  let tilt: Vec3 = LEVEL;
  const uprightAt = (being: Vec3, seconds: number): Vec3 => {
    const upright = normalize(being);
    const jumped = stood ? sub(stood, upright) : LEVEL;
    const by = Math.hypot(...jumped);
    const [least, most] = POINT_OF_VIEW.tiltsBetween;
    if (by > most) tilt = LEVEL;
    else if (by > least) tilt = add(tilt, jumped);
    tilt = scale(tilt, Math.exp(-POINT_OF_VIEW.levelsPerSecond * seconds));
    stood = upright;
    return normalize(add(upright, tilt));
  };
  const alongTheGround = (direction: Vec3, up: Vec3): Vec3 => normalize(tangentPart(direction, normalize(up)));
  const lookAhead = (): void => {
    gaze = null;
    nod = 0;
    headTurn = 0;
    isHeld = false;
  };
  return {
    toggle: () => {
      firstPerson = !firstPerson;
    },
    isFirstPerson: () => firstPerson,
    zoom: (asked) => (firstPerson ? Math.min(asked, POINT_OF_VIEW.zoom) : asked),
    ownBodyShown: () => ownBodyShownAt(eased(switched)),
    atTheEyes: () => eased(switched),
    lookAhead,
    view: (pose, being, facing, seconds, lowered = 0, { turned, isLooking, isMoving, isCarried } = EYES_LEFT_ALONE) => {
      const step = seconds / POINT_OF_VIEW.switchSeconds;
      switched = Math.min(1, Math.max(0, switched + (firstPerson ? step : -step)));
      const share = eased(switched);
      const up = uprightAt(being, seconds);
      if (share <= 0) {
        lookAhead();
        gaze = alongTheGround(sub(pose.target, pose.eye), being);
        return pose;
      }
      const ahead = alongTheGround(facing, up);
      sinceLook = isLooking ? 0 : sinceLook + seconds;
      isHeld = !isCarried && (isLooking || (isHeld && !(isMoving && sinceLook > POINT_OF_VIEW.returnsAfter)));
      const seen = rotateAround(alongTheGround(gaze ?? ahead, up), up, turned[0]);
      const back = within(angleBetween(seen, ahead, up), POINT_OF_VIEW.gazeEases) * (1 - Math.exp(-POINT_OF_VIEW.gazeTurnsPerSecond * seconds));
      gaze = isHeld || isLooking ? seen : rotateAround(seen, up, back);
      nod = within(nod + turned[1], POINT_OF_VIEW.nodsAtMost);
      const wanted = isHeld ? angleBetween(ahead, gaze, up) : 0;
      const swung = headTurn + (isHeld ? turned[0] : 0);
      headTurn = wrapped(swung + wrapped(wanted - swung) * (1 - Math.exp(-POINT_OF_VIEW.headTurnsPerSecond * seconds)));
      const leaning = within(nod + Math.atan(lowered), POINT_OF_VIEW.nodsAtMost);
      return towardTheBeingsEyes(pose, being, rotateAround(ahead, up, headTurn), gaze, share, leaning, up);
    },
    carry: (direction) => {
      gaze = gaze === null ? null : direction(gaze);
      stood = stood && direction(stood);
      tilt = direction(tilt);
    },
  };
}
