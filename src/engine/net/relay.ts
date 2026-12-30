/** @central One room of the open world. It runs in ticks of a fixed length: words come in whenever they come, and at each tick everybody gets at most one packet with whatever is new since the last. Whoever is near is told of at each tick and whoever is far only now and then, so a crowd spread over the planet costs little. A line that is still busy, or has not answered for a while, is left out, and hears the newest state later instead of all the old ones. The relay has the last word on who stands where: it judges each meeting as the one who moved saw it. Browsers never learn of each other's internet address, because they speak only to the relay. It knows no server: the live relay and the local run both hand it their lines, their clock and its ticks. A line that says too much, says nonsense or falls silent is closed. */
import { distanceBetween, length, type Vec3 } from '../math/vec3.ts';
import { createDeltaLine, type DeltaLine } from './delta-line.ts';
import type { Link } from './link.ts';
import { behindIn, lengthOf, NOTE_SLOT, OWN_SLOT, relayNote, SEATS_MOST } from './notes.ts';
import { farPlaceIn, forwardIn, isAfootIn, isPerson, isPilotIn, placeIn, frameIn, secondsIn } from './person-wire.ts';
import { NO_PUSH, pushApart } from './standing-apart.ts';
import { createTrail, type Trail } from './trail.ts';

export const RELAY = { path: '/company', most: SEATS_MOST, mostRooms: 32, ticksPerSecond: 20, silentAfter: 30, near: 450, vesselsNear: 20000, farEvery: 2, wordsPerSecond: 45, wordsAtOnce: 90, mostUnanswered: 20, stalledEvery: 1, forgives: 0.1 } as const;

export interface Seat {
  readonly hear: (bytes: Uint8Array) => void;
  readonly leave: () => void;
}

export interface Relay {
  readonly hasRoom: () => boolean;
  readonly enter: (link: Link) => Seat | undefined;
  readonly tick: () => void;
}

interface Passed {
  readonly row: Int32Array;
  readonly at: number;
}

interface Seated {
  readonly link: Link;
  readonly line: DeltaLine;
  readonly trail: Trail;
  readonly passed: Map<number, Passed>;
  heardAt: number;
  toldAt: number;
  allowed: number;
  isOwedAnswer: boolean;
  row: Int32Array | undefined;
  shift: Vec3;
}

const inOneFrame = (one: Int32Array, other: Int32Array): boolean => frameIn(one) === frameIn(other);
const areNear = (one: Int32Array, other: Int32Array): boolean => inOneFrame(one, other) && distanceBetween(farPlaceIn(one), farPlaceIn(other)) < (isPilotIn(one) || isPilotIn(other) ? RELAY.vesselsNear : RELAY.near);
const sameRow = (a: Int32Array, b: Int32Array | undefined): boolean => b !== undefined && a.every((value, index) => value === b[index]);

export function createRelay(now: () => number): Relay {
  const seated = new Map<number, Seated>();
  const besides = (seat: number): readonly (readonly [number, Seated])[] => [...seated].filter(([other]) => other !== seat);

  const rise = (seat: number, who: Seated): void => {
    if (seated.get(seat) !== who) return;
    seated.delete(seat);
    who.link.close();
    for (const listener of seated.values()) listener.passed.delete(seat);
  };
  const riseTheSilent = (): void => {
    for (const [seat, who] of [...seated]) if (now() - who.heardAt > RELAY.silentAfter) rise(seat, who);
  };
  const freeSeat = (): number | undefined => {
    riseTheSilent();
    return Array.from({ length: RELAY.most }, (_, seat) => seat).find((seat) => !seated.has(seat));
  };
  const shiftOf = (seat: number, { line, passed }: Seated, row: Int32Array, behind: number): Vec3 => {
    if (!isAfootIn(row)) return NO_PUSH;
    const asSeen = besides(seat).flatMap(([other, { trail }]) => {
      const seen = passed.has(other) ? line.confirmed(other) : undefined;
      const at = seen && inOneFrame(seen, row) && trail.afootAt(secondsIn(seen) - behind);
      return at ? [{ seat: other, at }] : [];
    });
    const push = pushApart({ seat, at: placeIn(row), forward: forwardIn(row) }, asSeen);
    return length(push) > RELAY.forgives ? push : NO_PUSH;
  };
  const hear = (seat: number, who: Seated, bytes: Uint8Array): void => {
    const heard = who.line.open(bytes);
    if (!heard) return rise(seat, who);
    const row = heard.rows.get(OWN_SLOT);
    if (!row) return undefined;
    if (!isPerson(row)) return rise(seat, who);
    who.row = row;
    who.trail.add(row);
    who.shift = shiftOf(seat, who, row, behindIn(heard.rows.get(NOTE_SLOT)));
    who.isOwedAnswer = true;
    return undefined;
  };
  const newsFor = (seat: number, { row: own, passed }: Seated): ReadonlyMap<number, Int32Array> => new Map(besides(seat).flatMap(([other, { row }]) => {
    const last = passed.get(other);
    if (!row || row === last?.row) return [];
    const isNear = !own || areNear(own, row);
    return isNear || !last || now() - last.at >= RELAY.farEvery ? [[other, row] as const] : [];
  }));
  const tell = (seat: number, who: Seated): void => {
    const isStalled = who.line.unanswered() >= RELAY.mostUnanswered && now() - who.toldAt < RELAY.stalledEvery;
    if (isStalled || !who.link.isClear()) return;
    const news = newsFor(seat, who);
    const note = relayNote({ here: [...seated.keys()], seat, shift: who.shift });
    if (news.size === 0 && !who.isOwedAnswer && sameRow(note, who.line.confirmed(NOTE_SLOT))) return;
    news.forEach((row, other) => who.passed.set(other, { row, at: now() }));
    who.toldAt = now();
    who.isOwedAnswer = false;
    who.link.say(who.line.pack(new Map([...news, [NOTE_SLOT, note]])));
  };

  return {
    hasRoom: () => freeSeat() !== undefined,
    enter: (link) => {
      const seat = freeSeat();
      if (seat === undefined) return undefined;
      const who: Seated = { link, line: createDeltaLine(lengthOf), trail: createTrail(), passed: new Map(), heardAt: now(), toldAt: -Infinity, allowed: RELAY.wordsAtOnce, isOwedAnswer: false, row: undefined, shift: NO_PUSH };
      seated.set(seat, who);
      return {
        hear: (bytes) => {
          if (seated.get(seat) !== who) return;
          who.allowed = Math.min(RELAY.wordsAtOnce, who.allowed + (now() - who.heardAt) * RELAY.wordsPerSecond) - 1;
          who.heardAt = now();
          if (who.allowed < 0) rise(seat, who);
          else hear(seat, who, bytes);
        },
        leave: () => rise(seat, who),
      };
    },
    tick: () => {
      riseTheSilent();
      for (const [seat, who] of [...seated]) tell(seat, who);
    },
  };
}
