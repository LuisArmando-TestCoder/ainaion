/** @central How the great ship flies with nobody aboard. It climbs above the clouds, circles there round the one it keeps company, and glides down again to the place it is called to. It always goes round the curve of the world, climbs clear of the land before it hurries, turns its nose before it follows it, and slows down in time. A ship left on the far side of the world takes the hidden part of its way in one step, just beyond the horizon. */
import { facingTurn } from '../math/pose.ts';
import { gapTo, nearestOn } from '../math/capsule.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, anyPerpendicular, cross, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { PLANET } from '../world/terrain-params.ts';
import { type Craft, type FlightSpace, heightOver, noseOf, SPACEFLIGHT, topOf } from './spaceflight.ts';
import { angleBetween } from './thrown-stone.ts';

export const COMPANY = {
  height: 175,
  ringMetres: 110,
  leadsBy: 0.7,
  paces: { circling: 9, catchesUp: 0.35, hurries: 110 },
  climbs: 34,
  sinks: 40,
  slows: 11,
  settles: 0.55,
  grip: 1.5,
  turns: 0.85,
  turnEases: 1.7,
  topEases: 1.6,
  bank: 0.8,
  steepest: { up: 0.62, down: 0.32 },
  freeFrom: [10, 45],
  hiddenMetres: 520,
  lostBeyond: 600,
  approach: { above: 44, behind: 30, comesDownWithin: [70, 260], facesWithin: [15, 110], starts: 12, evenWithin: 7, slowerThan: 20, aligned: 0.9 },
  landsForSeconds: 6.5,
} as const;

export interface Aim {
  readonly direction: Vec3;
  readonly radius: number;
  readonly fastest: number;
  readonly faces: Vec3 | null;
}

const easing = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);
const clamped = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const inTime = (metres: number): number => Math.min(metres * COMPANY.settles, Math.sqrt(2 * COMPANY.slows * metres));

export const groundMetres = (from: Vec3, to: Vec3): number => angleBetween(normalize(from), normalize(to)) * PLANET.radius;

function wayTo(from: Vec3, to: Vec3): Vec3 {
  const way = tangentPart(to, from);
  return length(way) > 1e-6 ? normalize(way) : anyPerpendicular(from);
}

export function travelled(from: Vec3, to: Vec3, metres: number): Vec3 {
  const up = normalize(from);
  return normalize(rotateAround(up, normalize(cross(up, wayTo(up, normalize(to)))), metres / PLANET.radius));
}

export function keptNear(craft: Craft, being: Vec3, radius: number): Craft {
  if (groundMetres(being, craft.at) <= COMPANY.lostBeyond) return craft;
  const up = travelled(being, craft.at, COMPANY.hiddenMetres);
  const nose = wayTo(up, normalize(being));
  return { ...craft, mode: 'flying', at: scale(up, radius), turn: facingTurn(nose, up), velocity: scale(nose, COMPANY.paces.hurries), bank: 0, spool: 1, descent: null };
}

export function circlingAim(craft: Craft, being: Vec3, radius: number): Aim {
  const middle = normalize(being);
  const bearing = wayTo(middle, normalize(craft.at));
  const onRing = rotateAround(middle, normalize(cross(middle, rotateAround(bearing, middle, COMPANY.leadsBy))), COMPANY.ringMetres / PLANET.radius);
  const off = Math.abs(groundMetres(middle, craft.at) - COMPANY.ringMetres);
  const { circling, catchesUp, hurries } = COMPANY.paces;
  return { direction: normalize(onRing), radius, fastest: Math.min(hurries, circling + off * catchesUp), faces: null };
}

export function approachAim(craft: Craft, spot: Vec3, ahead: Vec3, cruise: number): Aim {
  const { above, behind, comesDownWithin } = COMPANY.approach;
  const up = normalize(spot);
  const direction = travelled(up, sub(up, scale(tangentPart(ahead, up), 0.1)), behind);
  const low = length(spot) + above;
  return { direction, radius: low + (Math.max(low, cruise) - low) * smoothstep(comesDownWithin[0], comesDownWithin[1], groundMetres(direction, craft.at)), fastest: COMPANY.paces.hurries, faces: ahead };
}

export function isReadyToLand(craft: Craft, { direction, radius, faces }: Aim): boolean {
  const { starts, evenWithin, slowerThan, aligned } = COMPANY.approach;
  const up = normalize(craft.at);
  return groundMetres(direction, craft.at) < starts && Math.abs(length(craft.at) - radius) < evenWithin && length(craft.velocity) < slowerThan && (!faces || dot(normalize(tangentPart(noseOf(craft), up)), normalize(tangentPart(faces, up))) > aligned);
}

export function flownAlone(craft: Craft, aim: Aim, space: FlightSpace, seconds: number): Craft {
  const up = normalize(craft.at);
  const far = length(craft.at);
  const metres = angleBetween(up, aim.direction) * far;
  const toward = wayTo(up, aim.direction);
  const nose = noseOf(craft);
  const flatNose = normalize(tangentPart(nose, up));
  const isClear = smoothstep(COMPANY.freeFrom[0], COMPANY.freeFrom[1], heightOver(craft, space));
  const facesWay = 0.25 + 0.75 * clamped(dot(flatNose, toward), 0, 1);
  const pace = Math.min(aim.fastest, inTime(metres)) * isClear * facesWay;
  const rises = aim.radius - far;
  const climb = Math.sign(rises) * Math.min(rises > 0 ? COMPANY.climbs : COMPANY.sinks, inTime(Math.abs(rises)));
  const wanted = add(scale(toward, pace), scale(up, climb));
  let velocity = add(craft.velocity, scale(sub(wanted, craft.velocity), easing(COMPANY.grip, seconds)));
  for (const room of space.rooms) {
    const close = clamped(1 - gapTo(room, craft.at) / SPACEFLIGHT.roomCushion, 0, 1);
    if (close <= 0) continue;
    const away = normalize(sub(craft.at, nearestOn(room, craft.at)));
    velocity = add(velocity, scale(away, (Math.max(0, -dot(velocity, away)) + SPACEFLIGHT.roomLift) * close * close * easing(SPACEFLIGHT.turnEases, seconds)));
  }
  const moved = add(craft.at, scale(velocity, seconds));
  const below = normalize(moved);
  const lowest = Math.max(space.seaRadius, space.surfaceRadius(below)) + SPACEFLIGHT.clearance;
  const at = length(moved) < lowest ? scale(below, Math.min(lowest, length(moved) + COMPANY.climbs * seconds)) : moved;

  const { facesWithin } = COMPANY.approach;
  const settles = aim.faces ? 1 - smoothstep(facesWithin[0], facesWithin[1], metres) : 0;
  const wishedWay = aim.faces ? normalize(add(scale(toward, 1 - settles), scale(normalize(tangentPart(aim.faces, up)), settles + 1e-3))) : toward;
  const apart = Math.atan2(dot(cross(flatNose, wishedWay), up), dot(flatNose, wishedWay));
  const turning = clamped(apart * COMPANY.turnEases, -COMPANY.turns, COMPANY.turns) * isClear;
  const speed = length(velocity);
  const slope = clamped(dot(velocity, up) / Math.max(speed, SPACEFLIGHT.landing.metresPerSecond), -COMPANY.steepest.down, COMPANY.steepest.up);
  const pitch = Math.asin(clamped(dot(nose, up), -1, 1));
  const pitched = pitch + (slope - pitch) * easing(COMPANY.turnEases, seconds);
  const newUp = normalize(at);
  const newFlat = normalize(tangentPart(rotateAround(flatNose, up, turning * seconds), newUp));
  const newNose = add(scale(newFlat, Math.cos(pitched)), scale(newUp, Math.sin(pitched)));
  const rights = easing(COMPANY.topEases, seconds);
  const top = mix(topOf(craft), newUp, rights);
  const bank = craft.bank + ((-turning / COMPANY.turns) * COMPANY.bank * Math.min(1, speed / SPACEFLIGHT.landing.metresPerSecond) - craft.bank) * easing(SPACEFLIGHT.bankEases, seconds);
  const works = clamped(Math.max(speed / COMPANY.paces.hurries, climb / COMPANY.climbs), 0, 1);
  return { ...craft, mode: 'flying', at, velocity, turn: facingTurn(newNose, top), rates: [0, turning, 0], bank, throttle: craft.throttle + (0.2 + 0.8 * works - craft.throttle) * easing(SPACEFLIGHT.boostEases, seconds), boost: craft.boost + (0.6 * smoothstep(0.55, 1, works) - craft.boost) * easing(SPACEFLIGHT.boostEases, seconds), leap: 0, spool: 1, pace: speed, floor: length(at) - SPACEFLIGHT.liftMetres, since: craft.since + seconds, descent: null };
}
