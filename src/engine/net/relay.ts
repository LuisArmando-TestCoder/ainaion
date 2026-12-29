/** @central One room of the open world: whoever enters gets a seat, and every word a seat says is passed on to all who are near enough to see it. Whoever is farther hears only now and then where the other is, so a crowd spread over the planet costs little. Browsers never learn of each other's internet address, because they speak only to the relay. It keeps nothing. It knows no server either: the live relay and the local run both hand it their lines and their clock. A line that says too much, says nonsense or falls silent is closed. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { Link } from './link.ts';
import { isWordShaped, placeIn, seatedAt } from './person-wire.ts';

export const RELAY = { path: '/company', most: 16, mostRooms: 32, silentAfter: 30, near: 450, farEvery: 2, wordsPerSecond: 30, wordsAtOnce: 90 } as const;

const GONE = 0;

export const goneFrom = (seat: number): Uint8Array<ArrayBuffer> => new Uint8Array([GONE, seat]);
export const whoIsGone = (bytes: Uint8Array): number | undefined => (bytes.length === 2 && bytes[0] === GONE ? bytes[1] : undefined);

export interface Seat {
  readonly hear: (bytes: Uint8Array) => void;
  readonly leave: () => void;
}

export interface Relay {
  readonly hasRoom: () => boolean;
  readonly enter: (link: Link) => Seat | undefined;
}

interface Seated {
  readonly link: Link;
  heardAt: number;
  allowed: number;
  at: Vec3 | undefined;
  toldFarAt: number;
}

export function createRelay(now: () => number): Relay {
  const seated = new Map<number, Seated>();
  const tellOthers = (bytes: Uint8Array<ArrayBuffer>, from: number, isWanted: (listener: Seated) => boolean = () => true): void => {
    for (const [seat, listener] of seated) if (seat !== from && isWanted(listener)) listener.link.say(bytes);
  };
  const passOn = (bytes: Uint8Array, seat: number, who: Seated): void => {
    const at = placeIn(bytes);
    who.at = at;
    const isForAll = now() - who.toldFarAt >= RELAY.farEvery;
    if (isForAll) who.toldFarAt = now();
    tellOthers(seatedAt(bytes, seat), seat, (listener) => isForAll || !listener.at || distanceBetween(listener.at, at) < RELAY.near);
  };
  const rise = (seat: number, who: Seated): void => {
    if (seated.get(seat) !== who) return;
    seated.delete(seat);
    who.link.close();
    tellOthers(goneFrom(seat), seat);
  };
  const riseTheSilent = (): void => {
    for (const [seat, who] of [...seated]) if (now() - who.heardAt > RELAY.silentAfter) rise(seat, who);
  };
  const freeSeat = (): number | undefined => {
    riseTheSilent();
    return Array.from({ length: RELAY.most }, (_, seat) => seat).find((seat) => !seated.has(seat));
  };
  return {
    hasRoom: () => freeSeat() !== undefined,
    enter: (link) => {
      const seat = freeSeat();
      if (seat === undefined) return undefined;
      const who: Seated = { link, heardAt: now(), allowed: RELAY.wordsAtOnce, at: undefined, toldFarAt: -Infinity };
      seated.set(seat, who);
      return {
        hear: (bytes) => {
          if (seated.get(seat) !== who) return;
          who.allowed = Math.min(RELAY.wordsAtOnce, who.allowed + (now() - who.heardAt) * RELAY.wordsPerSecond) - 1;
          who.heardAt = now();
          if (who.allowed < 0 || !isWordShaped(bytes)) rise(seat, who);
          else passOn(bytes, seat, who);
        },
        leave: () => rise(seat, who),
      };
    },
  };
}
