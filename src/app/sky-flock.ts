/** @central The flock of ships in the player's sky: steps it beside the simulation, tells it where the player, the whales and the standing landmarks are, and hands its shape to the picture, gliding between steps like everything else that moves. */
import { askedForFormation, askedForStunt, createShipFlock, createShipTrails, FLOCK, type FlockSurroundings, packShips, SHIP_FLOATS, STUNT, type ShipFlock, type ShownShip, stepShipFlock, summoned, TRAIL_FLOATS, TRAIL_LIGHT, without } from '../engine/life/index.ts';
import { type Capsule, once, type Restore, type Vec3 } from '../engine/math/index.ts';
import { type SunAt, sunLine, type Whale, whaleRooms } from '../engine/world/index.ts';
import { createInBetween } from './in-between.ts';

export interface ShipsShown {
  readonly ships: Float32Array;
  readonly shipTrails: Float32Array;
  readonly shipCount: number;
}

export interface SkyFlock {
  readonly step: (viewer: Vec3, now: number, seconds: number, strays?: readonly ShownShip[]) => void;
  readonly summon: (viewer: Vec3, now: number) => Vec3;
  readonly shiftFormation: () => void;
  readonly flyStunt: () => void;
  readonly shown: (blend: number) => ShipsShown;
  readonly flock: () => ShipFlock;
  readonly letGo: (leaving: number) => readonly ShownShip[];
  readonly keep: () => Restore;
}

export function createSkyFlock(viewer: Vec3, now: number, landmarks: readonly Capsule[], whales: readonly Whale[], sunAt: SunAt): SkyFlock {
  const around = (from: Vec3, seconds: number): FlockSurroundings => {
    const closingSoon = once(() => whaleRooms(seconds + STUNT.longestSeconds, whales));
    return {
      seconds,
      viewer: from,
      closed: [...landmarks, ...whaleRooms(seconds, whales)],
      shunned: sunLine(from, seconds, whales, sunAt),
      get closingSoon() {
        return closingSoon();
      },
    };
  };
  let flock = createShipFlock(around(viewer, now));
  let strays: readonly ShownShip[] = [];
  const trails = createShipTrails();
  trails.record(flock.ships, now);
  const ships = new Float32Array(FLOCK.ships * SHIP_FLOATS);
  const shipTrails = new Float32Array(FLOCK.ships * TRAIL_FLOATS);
  const shipsGlide = createInBetween(ships.length, { stride: SHIP_FLOATS, farthestMove: TRAIL_LIGHT.leap });
  const trailsGlide = createInBetween(shipTrails.length, { stride: TRAIL_FLOATS, farthestMove: TRAIL_LIGHT.leap });
  return {
    step: (from, at, seconds, gone = []) => {
      strays = gone;
      flock = stepShipFlock(flock, around(from, at), seconds);
      trails.record([...flock.ships, ...strays], at);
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
      const flying = [...flock.ships, ...strays];
      const shipCount = packShips(flying, ships);
      trails.pack(flying, shipTrails);
      return { ships: shipsGlide.mix(ships, shipCount, stepped, blend), shipTrails: trailsGlide.mix(shipTrails, shipCount, stepped, blend), shipCount };
    },
    flock: () => flock,
    keep: () => {
      const kept = { flock, strays };
      const restoreTrails = trails.keep();
      return () => {
        ({ flock, strays } = kept);
        restoreTrails();
      };
    },
    letGo: (leaving) => {
      strays = flock.ships.slice(-leaving);
      flock = without(flock, leaving);
      return strays;
    },
  };
}
