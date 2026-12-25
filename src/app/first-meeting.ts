/** @central How everything begins. The player stands in the white room and is asked to look around. Where the camera then rests, the Wendigo rises, comes close and opens its door to the world. The being goes through alone to the place where the whales will pass before the sun. Both sides of the door lead out towards them, so nobody comes out behind it. The player is free at once: the camera turns to the whales only until the player looks around alone. As soon as the body is clear of the door the camera follows it through, the Wendigo closes the door quickly from its own side, and nobody can go back. MEETING holds every number; main.ts gives this the room, the world and the camera. */
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, smoothstep, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { type DoorSpot, type Monster, MONSTER, riseShare } from '../engine/life/index.ts';
import { type Listening, QUIET } from '../engine/music/index.ts';
import type { Ground, WalkerIntent, WalkerState } from '../engine/physics/index.ts';
import type { Controls } from './input.ts';
import type { Look } from './steering.ts';

export const MEETING = {
  looksBy: 0.15,
  walksBy: 2.5,
  staysWithin: 0.04,
  restsFor: 0.5,
  risesAt: 20,
  risesAside: 0.2,
  beyondDoor: 8,
  doorTakes: 13,
  whalesAfterDoor: 9.5,
  slowsWithin: 5,
  slowest: 0.02,
  turnsIn: 3.2,
  looksAlone: 1e-4,
  clearBeyond: 0.6,
  turnsBackAt: 1,
  endsStepAt: 1,
  followsIn: 0.6,
  stepsBackIn: 0.9,
  overShoulder: 0.55,
  eyeBeyond: 0.35,
  remindsAfter: 4,
  brass: 0.45,
} as const;

const angleBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

export interface Gaze {
  readonly step: (toward: Vec3, being: Vec3, seconds: number) => void;
  readonly hasBegun: () => boolean;
  readonly restsOn: () => Vec3 | null;
}

export function createGaze(): Gaze {
  let first: { readonly toward: Vec3; readonly being: Vec3 } | undefined;
  let held: Vec3 | undefined;
  let heldFor = 0;
  let hasBegun = false;
  return {
    step: (toward, being, seconds) => {
      first ??= { toward, being };
      hasBegun ||= angleBetween(toward, first.toward) > MEETING.looksBy || distanceBetween(being, first.being) > MEETING.walksBy;
      const isHeld = held !== undefined && angleBetween(toward, held) < MEETING.staysWithin;
      heldFor = isHeld ? heldFor + seconds : 0;
      if (!isHeld) held = toward;
    },
    hasBegun: () => hasBegun,
    restsOn: () => (hasBegun && held && heldFor >= MEETING.restsFor ? held : null),
  };
}

export function risesBefore(being: Vec3, toward: Vec3, ground: Pick<Ground, 'under'>): Vec3 {
  const up = normalize(being);
  const onward = rotateAround(normalize(tangentPart(toward, up)), up, MEETING.risesAside);
  const there = sub(being, scale(onward, -MEETING.risesAt));
  return scale(normalize(there), ground.under(there).radius);
}

export interface Destination {
  readonly direction: Vec3;
  readonly toward: Vec3;
  readonly look: Look;
  readonly whalesAt: number | null;
}

export function gateBefore({ direction, toward }: Destination, ground: Pick<Ground, 'under'>): DoorSpot {
  const mark = scale(direction, ground.under(direction).radius);
  const there = sub(mark, scale(normalize(tangentPart(toward, direction)), MEETING.beyondDoor));
  const up = normalize(there);
  return { ground: scale(up, ground.under(up).radius), facing: normalize(tangentPart(scale(toward, -1), up)) };
}

export function paceBefore(limit: number | null, now: number): number {
  return limit === null ? 1 : Math.max(MEETING.slowest, Math.min(1, (limit - now) / MEETING.slowsWithin));
}

export interface Passing {
  readonly metresOut: number;
  readonly isFollowing: boolean;
  readonly isDoorGone: boolean;
}

export interface Arrival {
  readonly heading: Vec3;
  readonly looks: { readonly orbit: number; readonly pitch: number };
  readonly controls: (own: Controls) => Controls;
  readonly intent: (steered: WalkerIntent, walker: WalkerState) => WalkerIntent;
  readonly step: (now: Passing, seconds: number) => void;
  readonly isClear: () => boolean;
  readonly eyeBefore: (target: Vec3, eye: Vec3, metresOut: (point: Vec3) => number) => Vec3;
  readonly isOver: () => boolean;
}

const roundTo = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createArrival({ direction, toward, look }: Destination, out: Vec3, seen: { readonly heading: Vec3; readonly orbit: number; readonly pitch: number }): Arrival {
  const heading = normalize(tangentPart(toward, direction));
  const from = normalize(tangentPart(seen.heading, direction));
  const aside = roundTo(seen.orbit + Math.atan2(dot(cross(heading, from), direction), dot(heading, from)) - look.aside);
  let seconds = 0;
  let metres = 0;
  let pull = 0;
  let isDoorGone = false;
  let hasLooked = false;
  const led = (): { readonly orbit: number; readonly pitch: number } => {
    const left = 1 - smoothstep(0, MEETING.turnsIn, seconds);
    return { orbit: look.aside + aside * left, pitch: -look.up + (seen.pitch + look.up) * left };
  };
  let shown = led();
  const isClear = (): boolean => metres > MEETING.clearBeyond;
  return {
    heading,
    looks: shown,
    controls: (own) => {
      hasLooked ||= Math.abs(own.orbit - shown.orbit) + Math.abs(own.pitch - shown.pitch) > MEETING.looksAlone;
      if (hasLooked) return own;
      shown = led();
      return { ...own, ...shown, looking: true };
    },
    intent: (steered, walker) => {
      if (isDoorGone || metres > MEETING.turnsBackAt) return steered;
      if (dot(walker.forward, out) < 0) return { ...steered, forward: 0, slide: false, jump: false };
      return isClear() || steered.forward > 0 ? steered : { ...steered, forward: MEETING.endsStepAt };
    },
    step: (now, passed) => {
      seconds += passed;
      metres = now.metresOut;
      isDoorGone = now.isDoorGone;
      const goal = isClear() && now.isFollowing ? 1 : 0;
      const most = passed / (goal === 1 ? MEETING.followsIn : MEETING.stepsBackIn);
      pull = Math.max(0, Math.min(1, pull + Math.max(-most, Math.min(most, goal - pull))));
    },
    isClear,
    eyeBefore: (target, eye, metresOut) => {
      const [being, behind] = [metresOut(target), metresOut(eye)];
      if (behind >= MEETING.eyeBeyond || being <= MEETING.eyeBeyond) return eye;
      const share = (being - MEETING.eyeBeyond) / (being - behind);
      const eased = smoothstep(0, 1, pull);
      const boom = sub(eye, target);
      const up = normalize(target);
      const shoulder = scale(normalize(cross(up, boom)), MEETING.overShoulder * eased);
      return add(add(target, shoulder), scale(boom, 1 - (1 - share) * eased));
    },
    isOver: () => isDoorGone && pull === 0,
  };
}

export type Asked = 'look' | 'enter' | 'nothing';

export function askedOf(isSteered: boolean, gaze: Pick<Gaze, 'hasBegun'>, host: Pick<Monster, 'errand' | 'spent'>): Asked {
  if (host.errand === 'host') return host.spent > MEETING.remindsAfter ? 'enter' : 'nothing';
  return isSteered && !gaze.hasBegun() ? 'look' : 'nothing';
}

export function meetingSong(host: Monster, being: Vec3): Listening {
  if (host.errand === 'sink') return QUIET;
  const dread = 1 - smoothstep(MONSTER.startlesWithin, MEETING.risesAt, distanceBetween(host.at, being));
  return { ...QUIET, song: 'wendigo', dread, power: MEETING.brass * riseShare(host) };
}
