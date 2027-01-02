/** @central The hyperdrive between the planets. Whoever leaps far enough out with the nose toward another planet is taken across: the ship changes to the first planet's space for the way, because the deep is drawn from there, and to the space of the planet it reaches at the end. While the land it flies to is still being made it waits in the middle of the way. The route and its speeds are engine/world/space/crossing.ts. */
import { add, dot, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { type Craft, isLeaping, noseOf, SPACEFLIGHT, turnedToward } from '../engine/physics/index.ts';
import { type Adrift, adriftAt, DEEP_CROSSING, spaceGate, progressAt, rateFor, type Route, routeBetween, spacePlace, wayToPlanet } from '../engine/world/index.ts';
import { PLANET_NAMES, type PlanetName, SPACE_GATES, type StarMap } from '../game/space.ts';

export const SHIP_CROSSING = { flash: { rises: 0.28, falls: 0.9, white: 0.92 }, turnsPerSecond: 1.8 } as const;

const DEEP: PlanetName = 'terra';

export interface Flown {
  readonly craft: Craft;
  readonly planet: PlanetName;
}

export interface CrossingNow {
  readonly to: PlanetName;
  readonly metresLeft: number;
  readonly metresPerSecond: number;
  readonly secondsLeft: number;
}

export interface CrossingParts {
  readonly map: StarMap;
  readonly seconds: () => number;
  readonly awaits: (planet: PlanetName) => boolean;
}

export interface ShipCrossing {
  readonly step: (flown: Flown, seconds: number) => Flown | null;
  readonly now: () => CrossingNow | null;
  readonly adrift: (eye: Vec3) => Adrift | undefined;
  readonly place: () => Vec3 | null;
  readonly flash: () => number;
  readonly abandon: () => void;
}

interface Underway {
  readonly to: PlanetName;
  readonly route: Route;
  readonly rate: number;
  readonly drawnAt: Vec3;
  readonly since: number;
}

export const otherPlanets = (planet: PlanetName): readonly PlanetName[] => PLANET_NAMES.filter((name) => name !== planet);

export function createShipCrossing({ map, seconds: now, awaits }: CrossingParts): ShipCrossing {
  let underway: Underway | null = null;
  let light = 0;

  const aimedAt = ({ craft, planet }: Flown): PlanetName | undefined => {
    if (craft.mode !== 'flying' || !isLeaping(craft) || Math.hypot(...craft.at) < SPACE_GATES[planet].leavesAt) return undefined;
    return otherPlanets(planet).find((name) => dot(noseOf(craft), wayToPlanet(map, spacePlace(planet, craft.at), name)) > Math.cos(DEEP_CROSSING.alignedWithin));
  };
  const setOut = ({ craft, planet }: Flown, to: PlanetName): Underway => {
    const from = spacePlace(planet, craft.at);
    const gate = spaceGate(map, to, SPACE_GATES[to].arrivesAt, from);
    const [start, end] = [from, gate].map((place) => map.seenIn(place, DEEP).at) as [Vec3, Vec3];
    const route = routeBetween(start, end, map.bodiesAt(now()).filter(({ name }) => name !== planet && name !== to));
    return { to, route, rate: rateFor(route.metres), drawnAt: planet === DEEP ? start : end, since: 0 };
  };
  const arrived = ({ craft }: Flown, { to, route, drawnAt }: Underway): Flown => {
    const nose = route.wayAt(route.metres);
    const metresPerSecond = to === DEEP ? DEEP_CROSSING.metresPerSecond : SPACEFLIGHT.speed.spaceBoost;
    const at = to === DEEP ? drawnAt : map.seenIn(spacePlace(DEEP, route.placeAt(route.metres)), to).at;
    return { planet: to, craft: { ...craft, at, velocity: scale(nose, metresPerSecond), pace: metresPerSecond, leap: to === DEEP ? 1 : 0, throttle: 1, floor: Math.hypot(...at) - SPACEFLIGHT.liftMetres } };
  };

  const place = (): Vec3 | null => underway && underway.route.placeAt(progressAt(underway.route.metres, underway.rate, underway.since).metres);

  return {
    step: (flown, seconds) => {
      const { flash } = SHIP_CROSSING;
      light = Math.max(0, light - (flash.white * seconds) / flash.falls);
      if (!underway) {
        const to = aimedAt(flown);
        if (!to) return null;
        underway = setOut(flown, to);
        if (flown.planet !== DEEP) light = flash.white;
      }
      const isWaiting = awaits(underway.to) && underway.since >= DEEP_CROSSING.seconds / 2 - seconds;
      underway = { ...underway, since: underway.since + (isWaiting ? 0 : seconds) };
      const left = DEEP_CROSSING.seconds - underway.since;
      if (underway.to !== DEEP) light = Math.max(light, flash.white * (1 - left / flash.rises));
      if (left <= 0) {
        const there = arrived(flown, underway);
        underway = null;
        return there;
      }
      const { route, rate, since, drawnAt } = underway;
      const way = route.wayAt(progressAt(route.metres, rate, since).metres);
      const turn = turnedToward(flown.craft, way, 1 - Math.exp(-SHIP_CROSSING.turnsPerSecond * seconds));
      return { planet: DEEP, craft: { ...flown.craft, at: drawnAt, turn, rates: [0, 0, 0], bank: flown.craft.bank * Math.exp(-SPACEFLIGHT.bankEases * seconds), velocity: scale(way, DEEP_CROSSING.metresPerSecond), pace: DEEP_CROSSING.metresPerSecond, leap: 1, spool: 1 } };
    },
    now: () => {
      if (!underway) return null;
      const { route, rate, since, to } = underway;
      const { metres, metresPerSecond } = progressAt(route.metres, rate, since);
      return { to, metresLeft: route.metres - metres, metresPerSecond, secondsLeft: DEEP_CROSSING.seconds - since };
    },
    place,
    adrift: (eye) => {
      const at = place();
      return at && underway ? adriftAt(add(at, sub(eye, underway.drawnAt)), eye, map.bodiesAt(now())) : undefined;
    },
    flash: () => Math.max(0, light),
    abandon: () => {
      [underway, light] = [null, 0];
    },
  };
}

export const wayBetween = (map: StarMap, from: PlanetName, at: Vec3, to: PlanetName): { readonly toward: Vec3; readonly metres: number } => {
  const there = map.seenIn(spacePlace(to, [0, 0, 0]), from).at;
  return { toward: normalize(sub(there, at)), metres: Math.hypot(...sub(there, at)) };
};
