/** @central The path each ship has just flown, kept so that the light of its engines lies along it: every bend, swirl and spin stays in the trail behind. The faster a ship flies, the more of its path stays lit. */
import type { Restore } from '../math/restore.ts';
import { FLOCK, type ShownShip, shipAxes } from './ship-flock.ts';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const TRAIL_LIGHT = { samples: 24, seconds: 0.85, growsWith: 1.15, briefest: 0.22, longest: 1.9, leap: 30 } as const;
export const TRAIL_FLOATS = TRAIL_LIGHT.samples * 12;

interface Passed {
  readonly seconds: number;
  readonly at: Vec3;
  readonly side: Vec3;
  readonly top: Vec3;
}

export interface ShipTrails {
  readonly keep: () => Restore;
  readonly record: (ships: readonly ShownShip[], seconds: number) => void;
  readonly pack: (ships: readonly ShownShip[], target: Float32Array) => void;
}

export function trailSeconds(speed: number): number {
  return Math.max(TRAIL_LIGHT.briefest, Math.min(TRAIL_LIGHT.longest, TRAIL_LIGHT.seconds * (speed / FLOCK.orbitSpeed) ** TRAIL_LIGHT.growsWith));
}

const between = (a: Vec3, b: Vec3, share: number): Vec3 => add(scale(a, 1 - share), scale(b, share));

function passedAt(path: readonly Passed[], seconds: number): Passed {
  const later = path.findIndex((each) => each.seconds >= seconds);
  if (later <= 0) return path[later === 0 ? 0 : path.length - 1]!;
  const [a, b] = [path[later - 1]!, path[later]!];
  const share = (seconds - a.seconds) / (b.seconds - a.seconds);
  return { seconds, at: between(a.at, b.at, share), side: normalize(between(a.side, b.side, share)), top: normalize(between(a.top, b.top, share)) };
}

export function createShipTrails(): ShipTrails {
  let paths: readonly (readonly Passed[])[] = [];
  return {
    record: (ships, seconds) => {
      paths = ships.map((ship, index) => {
        const { side, top } = shipAxes(ship);
        const before = paths[index] ?? [];
        const last = before.at(-1);
        const isBroken = !last || last.seconds >= seconds || distanceBetween(last.at, ship.at) > TRAIL_LIGHT.leap;
        return [...(isBroken ? [] : before.filter((each) => each.seconds > seconds - TRAIL_LIGHT.longest - 0.1)), { seconds, at: ship.at, side, top }];
      });
    },
    keep: () => {
      const kept = paths;
      return () => (paths = kept);
    },
    pack: (ships, target) => {
      ships.forEach((ship, index) => {
        const path = paths[index]!;
        const now = path.at(-1)!.seconds;
        const lit = trailSeconds(length(ship.velocity));
        for (let sample = 0; sample < TRAIL_LIGHT.samples; sample++) {
          const { at, side, top } = passedAt(path, now - (lit * sample) / (TRAIL_LIGHT.samples - 1));
          target.set([...at, 0, ...scale(side, FLOCK.scale), 0, ...scale(top, FLOCK.scale), 0], index * TRAIL_FLOATS + sample * 12);
        }
      });
    },
  };
}
