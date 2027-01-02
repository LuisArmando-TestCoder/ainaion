/** @central A trick that the board does by itself once it has left the ground. `forecast` flies on ahead through the same pull and over the same land as the ride and says how long the air lasts, how much room there is to every side, and whether the landing is one to be ridden. `chosen` takes the best row of anim/board-tricks.ts that surely ends before that, and not one of the last few. `flownOn` turns rider and board about the row's own axes as a share of the time that is left, asks ahead again and again, and so goes faster or slower when the landing moves; when the rest no longer fits it lets go, and physics/hover-ride.ts brings the rider upright. Whatever it does it also tells as a spin, so a rider who takes over goes on from the very turn they are in. */
import { BOARD_TRICKS, type BoardTrick, type BoardTrickName, trickAt, turnsTheDeck } from '../anim/board-tricks.ts';
import { type Quaternion, rotateByQuaternion } from '../math/dual-quaternion.ts';
import { joined, turnedApart, turnToBasis } from '../math/quaternion.ts';
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { RideLand } from './hover-ride.ts';

export const TRICK_FLIGHT = {
  forecast: { step: 1 / 20, longest: 5, landsAt: 1.35, wallFrom: 1.4, middle: 0.95, feels: 0.8 },
  rides: { flattest: 0.72, hardest: 26 },
  rooms: [0.4, 0.6, 1.3],
  spares: 0.06,
  looksAgainIn: 0.12,
  rates: { slowest: 0.62, quickest: 1.45 },
  follows: 5,
  remembers: 2,
  highPoints: 4000,
} as const;

export interface Forecast {
  readonly seconds: number;
  readonly room: number;
  readonly isRidden: boolean;
}

export interface TrickFlight {
  readonly name: BoardTrickName;
  readonly share: number;
  readonly lead: 1 | -1;
  readonly base: Quaternion;
  readonly up: Vec3;
  readonly nose: Vec3;
  readonly left: number;
  readonly looked: number;
}

export interface Flown {
  readonly flight: TrickFlight | null;
  readonly up: Vec3;
  readonly nose: Vec3;
  readonly spin: Vec3;
  readonly turnsDeck: boolean;
}

export const frameTurn = (up: Vec3, nose: Vec3): Quaternion => turnToBasis(cross(up, nose), up, nose);

const ridesAt = (at: Vec3, velocity: Vec3, { heightAt }: RideLand): boolean => {
  const { feels } = TRICK_FLIGHT.forecast;
  const up = normalize(at);
  const way = normalize(tangentPart(velocity, up));
  const side = cross(up, way);
  const slope = (along: Vec3): number => (heightAt(normalize(add(at, scale(along, feels)))) - heightAt(normalize(add(at, scale(along, -feels))))) / (2 * feels);
  const normal = normalize(add(up, add(scale(way, -slope(way)), scale(side, -slope(side)))));
  return dot(normal, up) > TRICK_FLIGHT.rides.flattest && -dot(velocity, normal) < TRICK_FLIGHT.rides.hardest;
};

export function forecast(from: Vec3, velocity: Vec3, land: RideLand): Forecast {
  const { step, longest, landsAt, wallFrom, middle } = TRICK_FLIGHT.forecast;
  const { rooms } = TRICK_FLIGHT;
  let [at, moving, widest] = [from, velocity, rooms.length];
  const isFree = (point: Vec3, up: Vec3, room: number): boolean => {
    const side = cross(up, normalize(tangentPart(moving, up)));
    const heart = add(point, scale(up, middle));
    return [1, -1].every((sign) => {
      const beside = add(heart, scale(side, sign * room));
      return land.heightAt(normalize(beside)) < length(beside) && land.isTrunk?.(beside) !== true;
    }) && land.isTrunk?.(heart) !== true && (land.roomOver?.(point, middle + room) ?? Infinity) >= middle + room;
  };
  const ended = (seconds: number, isRidden: boolean): Forecast => ({ seconds, room: widest > 0 ? rooms[widest - 1]! : 0, isRidden });
  for (let seconds = step; seconds < longest; seconds += step) {
    const up = normalize(at);
    moving = add(moving, scale(up, -land.gravity * step));
    at = add(at, scale(moving, step));
    const clearance = length(at) - land.heightAt(normalize(at));
    if (clearance < landsAt) return ended(seconds, clearance > landsAt - wallFrom && ridesAt(at, moving, land));
    while (widest > 0 && !isFree(at, normalize(at), rooms[widest - 1]!)) widest--;
  }
  return ended(longest, true);
}

const worth = ({ points }: BoardTrick): number => (points === 'high' ? TRICK_FLIGHT.highPoints : points);

export function chosen({ seconds, room, isRidden }: Forecast, mayDo: readonly BoardTrickName[], lately: readonly BoardTrickName[]): BoardTrickName | null {
  if (!isRidden) return null;
  const fitting = mayDo.filter((name) => BOARD_TRICKS[name].seconds + TRICK_FLIGHT.spares <= seconds && BOARD_TRICKS[name].room <= room);
  const fresh = fitting.filter((name) => !lately.includes(name));
  return [...(fresh.length > 0 ? fresh : fitting)].sort((one, other) => worth(BOARD_TRICKS[other]) - worth(BOARD_TRICKS[one]))[0] ?? null;
}

export const remembered = (lately: readonly BoardTrickName[], name: BoardTrickName): readonly BoardTrickName[] => [name, ...lately].slice(0, TRICK_FLIGHT.remembers);

export const begun = (name: BoardTrickName, { seconds }: Forecast, { up, nose }: { readonly up: Vec3; readonly nose: Vec3 }, lead: 1 | -1): TrickFlight => ({ name, share: 0, lead, base: frameTurn(up, nose), up, nose, left: seconds, looked: 0 });

export function flownOn(flight: TrickFlight, level: { readonly up: Vec3; readonly nose: Vec3 }, lookAhead: () => Forecast, seconds: number): Flown | null {
  const { spares, looksAgainIn, rates, follows } = TRICK_FLIGHT;
  const looks = flight.looked + seconds >= looksAgainIn;
  const left = looks ? lookAhead().seconds : flight.left - seconds;
  const { seconds: least } = BOARD_TRICKS[flight.name];
  const wanted = (1 - flight.share) / Math.max(1e-3, left - spares);
  if (wanted > rates.quickest / least && flight.share < 0.97) return null;
  const share = Math.min(1, flight.share + Math.max(rates.slowest / least, wanted) * seconds);
  const settles = 1 - Math.exp(-follows * seconds);
  const up = normalize(add(flight.up, scale(sub(level.up, flight.up), settles)));
  const nose = normalize(tangentPart(add(flight.nose, scale(sub(level.nose, flight.nose), settles)), up));
  const base = frameTurn(up, nose);
  const [before, now] = [joined(flight.base, trickAt(flight.name, flight.share, flight.lead).turn), joined(base, trickAt(flight.name, share, flight.lead).turn)];
  const [side, top, ahead] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => rotateByQuaternion(now, axis)) as [Vec3, Vec3, Vec3];
  const turning = scale(turnedApart(before, now), 1 / seconds);
  const isOver = share >= 1;
  return {
    flight: isOver ? null : { ...flight, share, base, up, nose, left, looked: looks ? 0 : flight.looked + seconds },
    up: normalize(top),
    nose: normalize(ahead),
    spin: isOver ? [0, 0, 0] : [dot(turning, side), dot(turning, top), dot(turning, ahead)],
    turnsDeck: isOver && turnsTheDeck(flight.name),
  };
}
