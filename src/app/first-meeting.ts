/** @central How everything begins. The player stands in the white room and is asked to look around. Where the camera then rests, the Wendigo rises, comes close and opens its door to the world. The being goes through alone to the place where the whales will pass before the sun; there it is led to its mark, the camera is turned to the whales, and nobody can go back while the Wendigo closes the door from its own side. Then the player is free. MEETING holds every number; main.ts gives this the room, the world and the camera. */
import { cross, distanceBetween, dot, normalize, rotateAround, scale, smoothstep, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { type DoorSpot, type Monster, MONSTER, riseShare } from '../engine/life/index.ts';
import { type Listening, QUIET } from '../engine/music/index.ts';
import type { Ground, WalkerIntent, WalkerState } from '../engine/physics/index.ts';
import { createEntrance } from './entrance.ts';
import type { Controls } from './input.ts';
import { type Look, STILL } from './steering.ts';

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
  staysAfterWhales: 2.5,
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

export interface Arrival {
  readonly heading: Vec3;
  readonly controls: (own: Controls) => Controls;
  readonly intent: (walker: WalkerState) => WalkerIntent;
  readonly step: (walker: WalkerState, seconds: number) => void;
  readonly isOver: (now: number) => boolean;
}

const roundTo = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createArrival({ direction, toward, look, whalesAt }: Destination, ground: Pick<Ground, 'under'>, seen: { readonly heading: Vec3; readonly orbit: number; readonly pitch: number }): Arrival {
  const mark = scale(direction, ground.under(direction).radius);
  const way = createEntrance(mark, toward, look);
  const heading = way.facing;
  const from = normalize(tangentPart(seen.heading, direction));
  const aside = roundTo(seen.orbit + Math.atan2(dot(cross(heading, from), direction), dot(heading, from)) - look.aside);
  let seconds = 0;
  const left = (): number => 1 - smoothstep(0, MEETING.turnsIn, seconds);
  return {
    heading,
    controls: (own) => ({
      ...own,
      move: STILL,
      boards: false,
      wings: false,
      staff: false,
      portal: false,
      turns: 0,
      sits: false,
      isUsing: false,
      fires: false,
      looking: true,
      orbit: look.aside + aside * left(),
      pitch: -look.up + (seen.pitch + look.up) * left(),
    }),
    intent: way.intent,
    step: (walker, passed) => {
      seconds += passed;
      way.step(walker, passed);
    },
    isOver: (now) => way.isOver() && seconds >= MEETING.turnsIn && now >= (whalesAt ?? -Infinity) + MEETING.staysAfterWhales,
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
