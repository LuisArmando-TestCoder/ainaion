/** @central The flock of ships in the player's sky: steps it beside the simulation, tells it where the player, the whales and the standing landmarks are, and hands its shape to the picture, gliding between steps like everything else that moves. */
import { askedForFormation, askedForStunt, createShipFlock, createShipTrails, FLOCK, type FlockSurroundings, packShips, SHIP_FLOATS, STUNT, type ShipFlock, stepShipFlock, summoned, TRAIL_FLOATS, TRAIL_LIGHT } from '../engine/life/index.ts';
import type { Capsule, Vec3 } from '../engine/math/index.ts';
import { sunLine, type Whale, whaleRooms } from '../engine/world/index.ts';
import { createInBetween } from './in-between.ts';

export interface ShipsShown {
  readonly ships: Float32Array;
  readonly shipTrails: Float32Array;
  readonly shipCount: number;
}

export interface SkyFlock {
  readonly step: (viewer: Vec3, now: number, seconds: number) => void;
  readonly summon: (viewer: Vec3, now: number) => Vec3;
  readonly shiftFormation: () => void;
  readonly flyStunt: () => void;
  readonly shown: (blend: number) => ShipsShown;
  readonly flock: () => ShipFlock;
}

export function createSkyFlock(viewer: Vec3, now: number, landmarks: readonly Capsule[], whales: readonly Whale[]): SkyFlock {
  const around = (from: Vec3, seconds: number): FlockSurroundings => ({ seconds, viewer: from, closed: [...landmarks, ...whaleRooms(seconds, whales)], shunned: sunLine(from, seconds, whales), closingSoon: whaleRooms(seconds + STUNT.longestSeconds, whales) });
  let flock = createShipFlock(around(viewer, now));
  const trails = createShipTrails();
  trails.record(flock.ships, now);
  const ships = new Float32Array(FLOCK.ships * SHIP_FLOATS);
  const shipTrails = new Float32Array(FLOCK.ships * TRAIL_FLOATS);
  const shipsGlide = createInBetween(ships.length, { stride: SHIP_FLOATS, farthestMove: TRAIL_LIGHT.leap });
  const trailsGlide = createInBetween(shipTrails.length, { stride: TRAIL_FLOATS, farthestMove: TRAIL_LIGHT.leap });
  return {
    step: (from, at, seconds) => {
      flock = stepShipFlock(flock, around(from, at), seconds);
      trails.record(flock.ships, at);
    },
    summon: (from, at) => {
      flock = summoned(flock, around(from, at));
      trails.record(flock.ships, at);
      return flock.ships[0]!.at;
    },
    shiftFormation: () => {
      flock = askedForFormation(flock);
    },
    flyStunt: () => {
      flock = askedForStunt(flock);
    },
    shown: (blend) => {
      const stepped = flock.seconds;
      const shipCount = packShips(flock.ships, ships);
      trails.pack(flock.ships, shipTrails);
      return { ships: shipsGlide.mix(ships, shipCount, stepped, blend), shipTrails: trailsGlide.mix(shipTrails, shipCount, stepped, blend), shipCount };
    },
    flock: () => flock,
  };
}
