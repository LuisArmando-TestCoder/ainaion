/** @central How everything begins. The player stands in the white room and is asked to walk. The first key, whichever it is, starts the whole scene: wherever the camera looks, the Wendigo rises, comes close and opens its door to the world. From that key on the being is led: it goes up to the Wendigo, waits, and walks through the door on its own to the place where the whales will pass before the sun. The camera stays the player's all along, and turns to the whales only until the player looks around alone. Both sides of the door lead out towards them, so nobody comes out behind it. As soon as the body is clear of the door the camera follows it through, the Wendigo closes the door quickly from its own side, and at that moment the player is free and is told how to look around. MEETING holds every number; main.ts gives this the room, the world and the camera. */
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, smoothstep, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { type DoorSpot, type Monster, MONSTER, riseShare } from '../engine/life/index.ts';
import { type Listening, QUIET } from '../engine/music/index.ts';
import { doorPair, type Ground, type WalkerIntent, type WalkerState } from '../engine/physics/index.ts';
import { letsThrough } from '../engine/world/index.ts';
import type { Controls } from './input.ts';
import { intentToward, type Look, type MoveCommand, STILL } from './steering.ts';

export const MEETING = {
  risesAt: 14,
  waitsBefore: 11.5,
  greetsAt: 0.8,
  walksAt: 1.1,
  aimsBeyond: 1.5,
  risesAside: 0.27,
  beyondDoor: 8,
  doorTakes: 13,
  whalesAfterDoor: 9.5,
  slowsWithin: 5,
  slowest: 0.02,
  turnsIn: 3.2,
  looksAlone: 1e-4,
  clearBeyond: 0.6,
  stopsAt: 2.5,
  followsIn: 0.6,
  stepsBackIn: 0.9,
  overShoulder: 0.55,
  eyeBeyond: 0.35,
  brass: 0.45,
} as const;

const STANDS: WalkerIntent = { forward: 0, turn: 0 };

const walkTo = (goal: Vec3, pace: number, walker: WalkerState): WalkerIntent => intentToward(normalize(tangentPart(sub(goal, walker.position), normalize(walker.position))), pace, walker);

export function walksToHost(walker: WalkerState, { errand, door, at }: Pick<Monster, 'errand' | 'door' | 'at'>): WalkerIntent {
  if (errand === 'sink') return STANDS;
  if (!door || !letsThrough(doorPair(door).near)) return walkTo(at, distanceBetween(walker.position, at) > MEETING.waitsBefore ? MEETING.greetsAt : 0, walker);
  const onward = normalize(tangentPart(sub(door.here.ground, at), normalize(door.here.ground)));
  return walkTo(add(door.here.ground, scale(onward, -MEETING.aimsBeyond)), MEETING.walksAt, walker);
}

export interface Lead {
  readonly hear: (move: MoveCommand) => void;
  readonly hasBegun: () => boolean;
  readonly intent: (walker: WalkerState) => WalkerIntent;
}

export function createLead(host: () => Monster): Lead {
  let hasBegun = false;
  return {
    hear: ({ ahead, aside }) => {
      hasBegun ||= ahead !== 0 || aside !== 0;
    },
    hasBegun: () => hasBegun,
    intent: (walker) => walksToHost(walker, host()),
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
  readonly hasLooked: () => boolean;
  readonly step: (now: Passing, seconds: number) => void;
  readonly isClear: () => boolean;
  readonly eyeBefore: (target: Vec3, eye: Vec3, metresOut: (point: Vec3) => number) => Vec3;
  readonly isOver: () => boolean;
}

const LED = { move: STILL, boards: false, wings: false, staff: false, sits: false } as const;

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
      const allowed = isDoorGone ? own : { ...own, ...LED };
      if (hasLooked) return allowed;
      shown = led();
      return { ...allowed, ...shown, looking: true };
    },
    intent: (steered, walker) => (isDoorGone ? steered : intentToward(out, metres < MEETING.stopsAt ? MEETING.walksAt : 0, walker)),
    hasLooked: () => hasLooked,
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

export type Asked = 'walk' | 'look' | 'nothing';

export function askedOf(isReady: boolean, { hasBegun }: Pick<Lead, 'hasBegun'>): Asked {
  return isReady && !hasBegun() ? 'walk' : 'nothing';
}

export function meetingSong(host: Monster, being: Vec3): Listening {
  if (host.errand === 'sink') return QUIET;
  const dread = 1 - smoothstep(MONSTER.startlesWithin, MEETING.risesAt, distanceBetween(host.at, being));
  return { ...QUIET, song: 'wendigo', dread, power: MEETING.brass * riseShare(host) };
}
