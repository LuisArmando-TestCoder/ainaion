/** @central Where an airship hangs over a country, found once for each seed and asked from then on. It looks round the place it is to be seen from and takes the bearing with the lowest land beneath it from which its long side shows, rises until all of it clears that land, and turns a flank toward what its windows are to look at. The clouds part around it, the planet lies in its shade, and `outlooksOf` names a place to stand for every picture it was built after, the last on the ground before it. It knows no planet: whoever has land can ask for an airship. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { FramedGround } from '../bridges/index.ts';
import type { NamedPlace } from '../planet-recipe.ts';
import { smoothstep } from '../noise.ts';
import { aboard, type Airship, airshipAt, ashore, hullSideAt } from './airship-frame.ts';
import { airshipGround } from './airship-ground.ts';
import { AIRSHIP, type AirshipWish } from './airship-measures.ts';
import { flightsOf } from './airship-plan.ts';
import type { Place } from './airship-pieces.ts';
import { airshipShadeWgsl, sunPastAirship } from './airship-shade.ts';

export const AIRSHIP_MOORING = { away: 560, bearings: 12, altitude: 1150, clears: 160, broadside: 260, looksUnder: [-1100, -550, 0, 550, 1000], parts: { reach: [1300, 520], edge: [0.75, 1.25], share: 0.8 }, eyes: 1.2 } as const;

export interface AirshipCountry {
  readonly radius: number;
  readonly heightAt: (up: Vec3, seed: number) => number;
  readonly seenFrom: Vec3;
  readonly looksAt: Vec3;
  readonly wish?: AirshipWish;
}

export interface AirshipOf {
  readonly airshipOf: (seed: number) => Airship;
  readonly groundOf: (seed: number) => FramedGround;
  readonly sunPast: (at: Vec3, sun: Vec3, seed: number) => number;
  readonly shadeWgsl: (seed: number) => string;
  readonly partsClouds: (up: Vec3, seed: number) => number;
  readonly outlooksOf: (seed: number) => readonly NamedPlace[];
}

const M = AIRSHIP_MOORING;

function moored({ radius, heightAt, seenFrom, looksAt, wish = AIRSHIP }: AirshipCountry, seed: number): Airship {
  const from = normalize(seenFrom);
  const view = normalize(tangentPart(looksAt, from));
  const aside = cross(view, from);
  const spots = Array.from({ length: M.bearings }, (_, index) => {
    const turn = (index / M.bearings) * 2 * Math.PI;
    const up = normalize(add(scale(from, radius), scale(add(scale(view, Math.cos(turn)), scale(aside, Math.sin(turn))), M.away)));
    const ship = airshipAt(up, radius, cross(up, looksAt), wish);
    const highest = Math.max(...M.looksUnder.map((x) => heightAt(normalize(ashore(ship, [x, 0, 0])), seed)));
    const endOn = Math.abs(dot(ship.ahead, normalize(tangentPart(from, ship.up))));
    return { ship, highest, worth: highest + endOn * M.broadside };
  });
  const { ship, highest } = spots.reduce((best, spot) => (spot.worth < best.worth ? spot : best));
  const deep = -(wish.halls.arcade.floor - wish.ramp.long * wish.ramp.falls);
  return { ...ship, radius: radius + Math.max(M.altitude, highest + deep + M.clears) };
}

function outlooksFrom(ship: Airship, planetRadius: number): readonly NamedPlace[] {
  const { wish } = ship;
  const { halls, bay, ramp, rotunda, observatory, promenade } = wish;
  const seen = ([x, y, z]: Place, [ahead, aside]: readonly [number, number], pitch: number): NamedPlace => {
    const at = ashore(ship, [x, y + M.eyes, z]);
    const up = normalize(at);
    const toward = sub(ashore(ship, [x + ahead, y + M.eyes, z + aside]), at);
    return { up, toward: normalize(tangentPart(toward, up)), pitch, above: length(at) - planetRadius, isAloft: true };
  };
  const { grand } = flightsOf(wish);
  const back = halls.arcade.bays[0] * bay;
  const flank = -500 * 0.6;
  return [
    seen([0, halls.terrace.floor, 0], [1, 0], 0),
    seen([grand.to + 24, halls.throne.floor, 0], [1, 0], 0),
    seen([2.5 * bay + 6, halls.gallery.floor, 0], [-1, 0], 0),
    seen([rotunda.at + rotunda.pool + 30, halls.terrace.floor, 0], [-1, 0], 0.3),
    seen([observatory.until - 60, halls.terrace.floor, 0], [1, 0], 0),
    seen([flank, halls.terrace.floor, hullSideAt(wish, flank, halls.terrace.floor) - promenade.off - promenade.wide / 2], [1, 0.1], 0),
    seen([grand.from[0] - 40, halls.arcade.floor + 0.6, 0], [-1, 0], 0),
    seen([back - ramp.long * 0.8, halls.arcade.floor - ramp.long * 0.8 * ramp.falls, 0], [1, 0], 0.1),
  ];
}

export function airshipIn(country: AirshipCountry): AirshipOf {
  const kept = new Map<number, Airship>();
  const airshipOf = (seed: number): Airship => {
    const ship = kept.get(seed) ?? moored(country, seed);
    kept.set(seed, ship);
    return ship;
  };
  return {
    airshipOf,
    groundOf: (seed) => airshipGround(airshipOf(seed)),
    sunPast: (at, sun, seed) => sunPastAirship(airshipOf(seed), at, sun),
    shadeWgsl: (seed) => airshipShadeWgsl(airshipOf(seed)),
    partsClouds: (up, seed) => {
      const ship = airshipOf(seed);
      const [x, , z] = aboard(ship, scale(up, ship.radius));
      return M.parts.share * (1 - smoothstep(M.parts.edge[0], M.parts.edge[1], Math.hypot(x / M.parts.reach[0], z / M.parts.reach[1])));
    },
    outlooksOf: (seed) => {
      const ship = airshipOf(seed);
      const up = normalize(country.seenFrom);
      const beneath: NamedPlace = { up, toward: normalize(tangentPart(ship.up, up)), pitch: 0.6, above: country.heightAt(up, seed) + 0.15 };
      return [...outlooksFrom(ship, country.radius), beneath];
    },
  };
}
