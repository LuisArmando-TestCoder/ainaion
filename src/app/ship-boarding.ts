/** @central Getting into the great ship and out of it on one's own feet. The hatch in the tail comes down first; the being finds its way round the legs to the foot of the ramp, climbs in, and the hatch shuts behind it. Going out is the same the other way. The being is steered, never dragged: it walks with its own legs on the ramp, which is ground for it only while it is led. */
import { distanceBetween, dot, foundIn, length, normalize, placedBy, type Pose, rotateByQuaternion, scale, smoothstep, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { PACES, type WalkerIntent, type WalkerState } from '../engine/physics/index.ts';
import { DECK, deckFloor, type DeckSpot, HATCH_DROP, wayToFoot } from '../engine/world/index.ts';
import { intentToward } from './steering.ts';

export const SHIP_BOARDING = {
  hatchSeconds: 2.8,
  isDown: 0.97,
  tipClears: 0.1,
  turnsFor: 1.5,
  paces: { round: PACES.jog, climb: 1.25, deck: 1.35 },
  arrivesWithin: 0.34,
  footWithin: 0.45,
  longest: { coming: 32, leaving: 26 },
  lostBeyond: 45,
} as const;

export type Led = 'free' | 'round' | 'climbs' | 'leaves' | 'turns';

export interface Boarding {
  readonly led: () => Led;
  readonly hatch: () => number;
  readonly come: (ship: Pose) => void;
  readonly go: (ship: Pose, from: DeckSpot) => void;
  readonly abandon: () => void;
  readonly intent: (walker: WalkerState, ship: Pose, wanted: WalkerIntent) => WalkerIntent;
  readonly step: (being: Vec3, ship: Pose | null, isInFirstPerson: boolean, seconds: number) => 'seated' | 'out' | 'lost' | null;
  readonly topAt: (direction: Vec3, ship: Pose | null) => number;
}

export function deckRadius(ship: Pose, direction: Vec3, openness: number): number {
  const up = rotateByQuaternion(ship.turn, [0, 1, 0]);
  const rises = dot(up, direction);
  if (rises < 0.5) return -Infinity;
  let radius = length(ship.at);
  for (let round = 0; round < 6; round++) {
    const [x, y, z] = foundIn(ship, scale(direction, radius));
    const floor = deckFloor([x, z], openness);
    if (floor === null) return -Infinity;
    radius += ((floor - y) * ship.size) / rises;
  }
  return radius;
}

const metresTo = ([x, , z]: Vec3, [toX, toZ]: DeckSpot): number => Math.hypot(x - toX, z - toZ);

export function steepnessOver(ship: Pose, groundRadius: (direction: Vec3) => number): number {
  const { hinge, reaches, steepest } = DECK.hatch;
  let angle = HATCH_DROP;
  for (let round = 0; round < 5; round++) {
    const tip = placedBy(ship, [0, DECK.floor - reaches * Math.sin(angle), hinge - reaches * Math.cos(angle)]);
    angle += (length(tip) - groundRadius(normalize(tip)) - SHIP_BOARDING.tipClears) / (reaches * ship.size);
  }
  return Math.max(steepest[0], Math.min(steepest[1], angle / HATCH_DROP));
}

export function createBoarding(groundRadius: (direction: Vec3) => number): Boarding {
  let led: Led = 'free';
  let hatch = 0;
  let steepness = 1;
  const opened = (): number => steepness * smoothstep(0, 1, hatch);
  let isOpening = false;
  let spent = 0;
  let route: readonly DeckSpot[] = [];
  let hasStoodStill = false;
  let isCancelled = false;

  const abandon = (): void => {
    [led, hatch, isOpening, route] = ['free', 0, false, []];
  };
  const isOnDeck = (): boolean => led === 'climbs' || led === 'leaves';
  const turnsBack = (walker: WalkerState, ship: Pose): Vec3 => normalize(tangentPart(sub(ship.at, walker.position), normalize(walker.position)));
  const target = (at: Vec3): DeckSpot => (led === 'round' ? wayToFoot([at[0], at[2]]) : (route[0] ?? DECK.spots.foot));

  return {
    led: () => led,
    hatch: opened,
    come: (ship) => {
      steepness = steepnessOver(ship, groundRadius);
      [led, isOpening, spent, hasStoodStill, isCancelled] = ['round', true, 0, false, false];
    },
    go: (ship, [, z]) => {
      steepness = steepnessOver(ship, groundRadius);
      const { landing, sill, foot, away } = DECK.spots;
      route = [...(z > landing[1] + 0.3 ? [landing] : []), ...(z > sill[1] + 0.3 ? [sill] : []), foot, away];
      [led, isOpening, spent] = ['leaves', true, 0];
    },
    abandon,
    intent: (walker, ship, wanted) => {
      if (led === 'free') return wanted;
      const asks = wanted.forward !== 0 || wanted.jump === true;
      hasStoodStill ||= !asks;
      isCancelled ||= led === 'round' && asks && hasStoodStill;
      if (led === 'turns') return intentToward(turnsBack(walker, ship), 0, walker);
      const at = foundIn(ship, walker.position);
      const waits = hatch < SHIP_BOARDING.isDown && (led === 'climbs' || (led === 'leaves' && at[2] < DECK.spots.sill[1] + 0.35));
      if (isCancelled) return wanted;
      const [x, z] = target(at);
      const up = normalize(walker.position);
      const toward = tangentPart(sub(placedBy(ship, [x, at[1], z]), walker.position), up);
      const still = led === 'round' && metresTo(at, DECK.spots.foot) < SHIP_BOARDING.footWithin;
      if ((waits && isOpening) || still) return intentToward(normalize(tangentPart(rotateByQuaternion(ship.turn, [0, 0, led === 'leaves' ? -1 : 1]), up)), 0, walker);
      const pace = led === 'round' ? SHIP_BOARDING.paces.round : at[2] > DECK.hatch.hinge ? SHIP_BOARDING.paces.deck : SHIP_BOARDING.paces.climb;
      return intentToward(normalize(toward), pace * Math.min(1, 0.45 + metresTo(at, [x, z])), walker);
    },
    step: (being, ship, isInFirstPerson, seconds) => {
      const share = seconds / SHIP_BOARDING.hatchSeconds;
      hatch = Math.max(0, Math.min(1, hatch + (isOpening ? share : -share)));
      if (led === 'free') {
        isOpening = false;
        return null;
      }
      if (!ship || distanceBetween(being, ship.at) > SHIP_BOARDING.lostBeyond) {
        abandon();
        return 'lost';
      }
      spent += seconds;
      const at = foundIn(ship, being);
      if (led === 'round') {
        if (isCancelled) {
          [led, isOpening] = ['free', false];
          return null;
        }
        if (metresTo(at, DECK.spots.foot) < SHIP_BOARDING.footWithin && hatch >= SHIP_BOARDING.isDown) [led, route] = ['climbs', [DECK.spots.sill, DECK.spots.landing, DECK.spots.pilot]];
      } else if (led !== 'turns' && metresTo(at, target(at)) < SHIP_BOARDING.arrivesWithin) route = route.slice(1);
      if (led === 'climbs' && at[2] > DECK.spots.sill[1] - 0.25) isOpening = false;
      if (led === 'climbs' && (isInFirstPerson ? route.length === 0 : hatch <= 0)) {
        led = 'free';
        return 'seated';
      }
      if (led === 'turns' && spent > SHIP_BOARDING.turnsFor) {
        led = 'free';
        return 'out';
      }
      if (led === 'leaves' && (route.length === 0 || spent > SHIP_BOARDING.longest.leaving)) [led, isOpening, spent] = [isInFirstPerson ? 'free' : 'turns', false, 0];
      if ((led === 'round' || led === 'climbs') && spent > SHIP_BOARDING.longest.coming) {
        [led, isOpening] = ['free', false];
        return 'seated';
      }
      return null;
    },
    topAt: (direction, ship) => (ship && isOnDeck() ? deckRadius(ship, direction, opened()) : -Infinity),
  };
}
