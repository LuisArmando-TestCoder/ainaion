/** @central The great ships of the other people, seen from where one is oneself. A ship may hang over another planet or be halfway between two, so each place goes through the map of space and comes back as a place in the frame that is being drawn. The nearest ones are drawn and solid, and all of them stand on the radar. */
import type { CastingBody, PieceShown } from '../engine/gpu/index.ts';
import type { Puff } from '../engine/life/index.ts';
import { add, distanceBetween, type Pose, sub, type Vec3 } from '../engine/math/index.ts';
import type { OwnedVessel, Vessel } from '../engine/net/index.ts';
import type { LedThing } from '../engine/physics/index.ts';
import { contactAt, GREAT_SHIP, spacePlace } from '../engine/world/index.ts';
import { type Contact, frameNumber, PLANET_NAMES, type PlanetName, type StarMap } from '../game/space.ts';
import { engineLight, enginePower, wholeShade, wholeShip, wholeSolids } from './whole-ship.ts';

export const FLEET = { mostDrawn: 5, drawnWithin: 8000, burnsWithin: 1500, shadesWithin: 150, solidWithin: 40, parksApart: 2 } as const;

export interface Onlooker {
  readonly planet: PlanetName;
  readonly at: Vec3;
  readonly inTheDeep: Vec3 | null;
}

export interface Fleet {
  readonly pieces: (eye: Vec3) => readonly (readonly (PieceShown | undefined)[])[];
  readonly puffs: (eye: Vec3) => readonly Puff[];
  readonly casting: (eye: Vec3) => readonly CastingBody[];
  readonly solids: (near: Vec3) => readonly LedThing[];
  readonly contacts: () => readonly Contact[];
  readonly leavesRoomAt: (planet: PlanetName, at: Vec3) => boolean;
}

interface SeenShip {
  readonly seat: number;
  readonly vessel: Vessel;
  readonly pose: Pose;
}

export function createFleet(map: StarMap, others: () => readonly OwnedVessel[], onlooker: () => Onlooker): Fleet {
  const seen = (): readonly SeenShip[] => {
    const { planet, at: own, inTheDeep } = onlooker();
    const truly = inTheDeep ?? map.seenIn(spacePlace(planet, own), 'terra').at;
    return others().flatMap(({ seat, vessel }) => {
      const over = PLANET_NAMES[vessel.frame];
      if (!over) return [];
      const at = !inTheDeep && over === planet ? vessel.at : add(own, sub(map.seenIn(spacePlace(over, vessel.at), 'terra').at, truly));
      return [{ seat, vessel, pose: { at, turn: vessel.turn, size: GREAT_SHIP.size } }];
    });
  };
  const nearestTo = (eye: Vec3, metres: number, most: number): readonly SeenShip[] => seen()
    .map((ship) => ({ ship, away: distanceBetween(ship.pose.at, eye) }))
    .filter(({ away }) => away < metres)
    .sort((one, other) => one.away - other.away)
    .slice(0, most)
    .map(({ ship }) => ship);
  return {
    pieces: (eye) => nearestTo(eye, FLEET.drawnWithin, FLEET.mostDrawn).map(({ vessel, pose }) => wholeShip(pose, enginePower(vessel), vessel.legs)),
    puffs: (eye) => nearestTo(eye, FLEET.burnsWithin, FLEET.mostDrawn).flatMap(({ vessel, pose }) => (vessel.spool > 0 ? engineLight(pose, vessel) : [])),
    casting: (eye) => nearestTo(eye, FLEET.shadesWithin, 1).map(({ pose }) => wholeShade(pose)),
    solids: (near) => nearestTo(near, FLEET.solidWithin + GREAT_SHIP.room, FLEET.mostDrawn).flatMap(({ seat, pose }) => wholeSolids(`fleet ${seat}`, pose, near, FLEET.solidWithin)),
    contacts: () => {
      const { at: own } = onlooker();
      return seen().map(({ pose, vessel }) => contactAt('ship', sub(pose.at, own), 0, vessel.velocity));
    },
    leavesRoomAt: (planet, at) => others().every(({ vessel }) => vessel.frame !== frameNumber(planet) || vessel.isFlown || distanceBetween(vessel.at, at) > FLEET.parksApart * GREAT_SHIP.room),
  };
}
