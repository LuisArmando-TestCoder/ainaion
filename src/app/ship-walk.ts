/** @central The pilot out of the seat: walking about the ship in first person while she stands or flies on by herself. Place, height and gaze are kept in the ship's own metres, so she can bank and climb around the one who walks. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, type Vec3 } from '../engine/math/index.ts';
import { DECK, type DeckSpot, GREAT_SHIP, keptAboard, headroom, stairFloor } from '../engine/world/index.ts';

export const ABOARD = { pace: 1.45, hurries: 2.4, quickens: 7, eyeHeight: 1.62, climbs: 9, nodsAtMost: 1.35, risesSeconds: 0.9, bobs: 0.014, stride: 1.4, seatTurns: 2.5, fieldOfView: 1.22 } as const;

export interface DeckHands {
  readonly ahead: number;
  readonly aside: number;
  readonly hurries: boolean;
}

export interface ShipWalk {
  readonly isUp: () => boolean;
  readonly rise: () => void;
  readonly sit: () => void;
  readonly arrive: () => void;
  readonly settle: () => void;
  readonly spot: () => DeckSpot;
  readonly atHand: () => 'seat' | 'hatch' | null;
  readonly look: (turned: readonly [number, number], isLooking: boolean, returns: boolean, seconds: number) => void;
  readonly step: (hands: DeckHands, seconds: number) => void;
  readonly risen: () => number;
  readonly view: (back?: number) => CameraPose;
}

const eased = (share: number): number => share * share * (3 - 2 * share);

export function createShipWalk(): ShipWalk {
  let isUp = false;
  let risen = 0;
  let spot: DeckSpot = DECK.spots.pilot;
  let height: number = DECK.cockpitFloor;
  let [yaw, nod] = [0, 0];
  let going: readonly [number, number] = [0, 0];
  let walked = 0;
  const near = (at: DeckSpot, within: number): boolean => Math.hypot(spot[0] - at[0], spot[1] - at[1]) < within;
  return {
    isUp: () => isUp,
    rise: () => {
      [isUp, spot, height, going] = [true, DECK.spots.pilot, DECK.cockpitFloor, [0, 0]];
    },
    sit: () => {
      isUp = false;
    },
    arrive: () => {
      [isUp, risen, spot, height, yaw, nod] = [false, 1, DECK.spots.pilot, DECK.cockpitFloor, 0, 0];
    },
    settle: () => {
      [isUp, risen, yaw, nod, going] = [false, 0, 0, 0, [0, 0]];
    },
    spot: () => spot,
    atHand: () => (!isUp ? null : near(DECK.spots.pilot, DECK.seatWithin) ? 'seat' : spot[1] < DECK.hatch.hinge + 1.2 ? 'hatch' : null),
    look: ([around, up], isLooking, returns, seconds) => {
      yaw = Math.atan2(Math.sin(yaw + around), Math.cos(yaw + around));
      nod = Math.max(-ABOARD.nodsAtMost, Math.min(ABOARD.nodsAtMost, nod + up));
      if (isLooking || !returns) return;
      const keeps = Math.exp(-ABOARD.seatTurns * seconds);
      [yaw, nod] = [yaw * keeps, nod * keeps];
    },
    step: ({ ahead, aside, hurries }, seconds) => {
      risen = Math.max(0, Math.min(1, risen + (isUp ? seconds : -seconds) / ABOARD.risesSeconds));
      if (!isUp) return;
      const tilt = Math.max(1, Math.hypot(ahead, aside));
      const pace = (hurries ? ABOARD.hurries : ABOARD.pace) / tilt;
      const wanted = [(Math.sin(yaw) * ahead - Math.cos(yaw) * aside) * pace, (Math.cos(yaw) * ahead + Math.sin(yaw) * aside) * pace] as const;
      const quickens = 1 - Math.exp(-ABOARD.quickens * seconds);
      going = [going[0] + (wanted[0] - going[0]) * quickens, going[1] + (wanted[1] - going[1]) * quickens];
      const before = spot;
      spot = keptAboard(spot, [spot[0] + going[0] * seconds, spot[1] + going[1] * seconds]);
      walked += Math.hypot(spot[0] - before[0], spot[1] - before[1]);
      height += (stairFloor(spot[1]) - height) * (1 - Math.exp(-ABOARD.climbs * seconds));
    },
    risen: () => risen,
    view: (back = 0) => {
      const facing = yaw + back;
      const up = eased(risen);
      const stands: Vec3 = [spot[0], Math.min(headroom(spot[1]), height + ABOARD.eyeHeight) + ABOARD.bobs * Math.sin((walked / ABOARD.stride) * 4 * Math.PI), spot[1]];
      const [x, y, z] = GREAT_SHIP.cockpit;
      const eye: Vec3 = [x + (stands[0] - x) * up, y + (stands[1] - y) * up + 0.12 * Math.sin(Math.PI * up), z + (stands[2] - z) * up];
      const look: Vec3 = [Math.sin(facing) * Math.cos(nod), -Math.sin(nod), Math.cos(facing) * Math.cos(nod)];
      return { eye, target: add(eye, [look[0] * 40, look[1] * 40, look[2] * 40]), up: [Math.sin(facing) * Math.sin(nod), Math.cos(nod), Math.cos(facing) * Math.sin(nod)], fieldOfView: ABOARD.fieldOfView };
    },
  };
}
