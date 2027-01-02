/** @central The lift of an airship: one closed shaft that passes every storey, a cab in it and a door at each floor. The plan of it, `liftPlan`, is told by the wish alone, so the floors part around the shaft wherever the wish puts it. It begins under whoever wakes in the shaft. The cab comes by itself to whoever waits before a door, stands open there, and goes to the floor its rider chooses with `rideTo`. It never leaves while anybody stands in the doorway, a door is open only where the cab stands, and the feet, the camera and the picture read the same height. `roomIn` says whether a place is within the shaft. */
import type { Restore } from '../../math/restore.ts';
import { smoothstep } from '../noise.ts';
import { metresToBox, type Span } from '../bridges/index.ts';
import type { AirshipWish, HallName } from './airship-measures.ts';
import type { Place } from './airship-pieces.ts';

export const LIFT_STOPS = ['arcade', 'throne', 'gallery', 'terrace'] as const satisfies readonly HallName[];

export interface LiftPlan {
  readonly at: readonly [x: number, z: number];
  readonly floors: readonly number[];
  readonly foot: number;
  readonly head: number;
}

export function liftPlan({ bay, halls, lift }: AirshipWish): LiftPlan {
  const floors = LIFT_STOPS.map((hall) => halls[hall].floor + (hall === 'arcade' ? lift.dry : 0));
  return { at: [lift.bay * bay + lift.ahead, lift.aside], floors, foot: halls.arcade.floor, head: floors.at(-1)! + lift.head };
}

export function roomIn(wish: AirshipWish, [x, y, z]: Place): boolean {
  const { at, foot, head } = liftPlan(wish);
  return y > foot && y < head && Math.abs(x - at[0]) < wish.lift.half && Math.abs(z - at[1]) < wish.lift.half;
}

export interface LiftShown {
  readonly foot: Place;
  readonly doors: readonly Place[];
}

export interface AirshipLift {
  readonly step: (feet: readonly Place[], seconds: number) => void;
  readonly rideTo: (stop: number) => void;
  readonly risen: () => number;
  readonly goesTo: () => number;
  readonly isAboard: (feet: Place) => boolean;
  readonly waitsBefore: (feet: Place) => number;
  readonly spansAt: (x: number, z: number) => readonly Span[];
  readonly metresTo: (spot: Place) => number;
  readonly shown: (blend: number) => LiftShown;
  readonly keep: () => Restore;
}

interface Moment {
  readonly height: number;
  readonly opened: readonly number[];
}

export function createLift(wish: AirshipWish): AirshipLift {
  const { half, wall, door, cab, rides, calls } = wish.lift;
  const { at: [atX, atZ], floors } = liftPlan(wish);
  const within = half - wall;
  const doorZ = atZ - half + wall / 2;
  let goal = floors.length - 1;
  let speed = 0;
  let now: Moment = { height: floors[goal]!, opened: floors.map(() => 0) };
  let before = now;
  let hasStarted = false;

  const isAboard = ([x, y, z]: Place): boolean => Math.abs(x - atX) < within && Math.abs(z - atZ) < within && y > now.height - cab.thick && y < now.height + cab.tall;
  const isBeforeDoor = ([x, y, z]: Place, floor: number): boolean => Math.abs(y - floor) < calls.level && Math.hypot(x - atX, z - doorZ) < calls.within;
  const waitsBefore = (feet: Place): number => (isAboard(feet) ? -1 : floors.findIndex((floor) => isBeforeDoor(feet, floor)));
  const isInDoorway = ([x, y, z]: Place): boolean => Math.abs(x - atX) < door.half + calls.shoulder && Math.abs(z - doorZ) < calls.shoulder + wall && Math.abs(y - now.height) < calls.level;

  const isInShaft = ([x, y, z]: Place): boolean => Math.abs(x - atX) < within && Math.abs(z - atZ) < within && y > floors[0]! - calls.level && y < floors.at(-1)! + calls.level;
  const startUnder = (rider: Place | undefined): void => {
    hasStarted = true;
    if (!rider) return;
    now = { ...now, height: Math.max(floors[0]!, Math.min(floors.at(-1)!, rider[1])) };
    goal = floors.reduce((nearest, floor, stop) => (Math.abs(floor - now.height) < Math.abs(floors[nearest]! - now.height) ? stop : nearest), 0);
  };

  const nextHeight = (seconds: number): number => {
    const left = floors[goal]! - now.height;
    const wanted = Math.sign(left) * Math.min(rides.fastest, Math.sqrt(2 * rides.eases * Math.abs(left)));
    speed += Math.max(-rides.eases * seconds, Math.min(rides.eases * seconds, wanted - speed));
    const moves = speed * seconds;
    if (Math.abs(left) > Math.max(rides.settles, Math.sign(left) * moves)) return now.height + moves;
    speed = 0;
    return floors[goal]!;
  };

  return {
    isAboard,
    waitsBefore,
    rideTo: (stop) => {
      if (floors[stop] !== undefined) goal = stop;
    },
    risen: () => now.height - before.height,
    goesTo: () => goal,
    step: (feet, seconds) => {
      if (!hasStarted) startUnder(feet.find(isInShaft));
      before = now;
      const isRidden = feet.some(isAboard);
      const called = feet.map(waitsBefore).find((stop) => stop >= 0);
      if (!isRidden && called !== undefined) goal = called;
      const isThere = now.height === floors[goal];
      const isWanted = isRidden || called === goal;
      const isHeld = feet.some(isInDoorway);
      const opened = now.opened.map((share, stop) => {
        const isOpening = floors[stop] === now.height && ((isThere && isWanted) || (share > 0 && isHeld));
        return Math.max(0, Math.min(1, share + (isOpening ? 1 : -1) * (seconds / door.seconds)));
      });
      const isShut = now.opened.every((share) => share === 0) && opened.every((share) => share === 0);
      now = { opened, height: !isThere && isShut ? nextHeight(seconds) : now.height };
    },
    spansAt: (x, z) => {
      if (Math.abs(x - atX) <= within && Math.abs(z - atZ) <= within) {
        return [{ low: now.height - cab.thick, top: now.height }, { low: now.height + cab.tall, top: now.height + cab.tall + cab.roof }];
      }
      if (Math.abs(x - atX) > door.half || Math.abs(z - doorZ) > wall / 2) return [];
      return floors.map((floor, stop) => ({ low: floor + now.opened[stop]! * door.tall, top: floor + door.tall }));
    },
    metresTo: ([x, y, z]) => Math.min(
      metresToBox([[atX - within, now.height - cab.thick, atZ - within], [atX + within, now.height, atZ + within]], x, y, z),
      metresToBox([[atX - within, now.height + cab.tall, atZ - within], [atX + within, now.height + cab.tall + cab.roof, atZ + within]], x, y, z),
      ...floors.map((floor) => metresToBox([[atX - door.half, floor, doorZ - wall / 2], [atX + door.half, floor + door.tall, doorZ + wall / 2]], x, y, z)),
    ),
    keep: () => {
      const kept = { goal, speed, now, hasStarted };
      return () => {
        before = now;
        ({ goal, speed, now, hasStarted } = kept);
      };
    },
    shown: (blend) => ({
      foot: [atX, before.height + (now.height - before.height) * blend, atZ],
      doors: floors.map((floor, stop) => [atX, floor + smoothstep(0, 1, before.opened[stop]! + (now.opened[stop]! - before.opened[stop]!) * blend) * door.tall, doorZ]),
    }),
  };
}
