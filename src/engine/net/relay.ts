/** @central One room of the open world. It runs in ticks of a fixed length: words come in whenever they come, and at each tick everybody gets at most one packet with whatever is new since the last. Whoever is near is told of at each tick and whoever is far only now and then, so a crowd spread over the planet costs little. A line that is still busy, or has not answered for a while, is left out, and hears the newest state later instead of all the old ones. The relay has the last word on who stands where: it judges each meeting as the one who moved saw it. Browsers never learn of each other's internet address, because they speak only to the relay. What a person has with them goes out with their body whenever it has changed, until it is confirmed, and the relay adds to it the colour it was given for that person. Whoever looks through a portal counts as standing at its other end too, and so does whoever is beside one that somebody holds open. That a portal was opened or closed is told to everybody at once, however far away. A portal that its holder is nowhere near is passed on to nobody. Where things were put is remembered as long as anybody is in the room. It knows no server: the live relay and the local run both hand it their lines, their clock and its ticks. A line that says too much, says nonsense or falls silent is closed. */
import { distanceBetween, length, type Vec3 } from '../math/vec3.ts';
import { createDeltaLine, type DeltaLine, sameRow } from './delta-line.ts';
import type { Link } from './link.ts';
import { heldWayIn, NO_BELONGINGS, wayPartOf, withoutWay, wornColour } from './belongings-wire.ts';
import { behindIn, belongingsSlotOf, browserKnowsBelongings, browserKnowsThings, lengthOf, looksAtIn, NOTE_SLOT, OWN_BELONGINGS_SLOT, OWN_SLOT, OWN_THINGS_SLOT, relayNote, SEATS_MOST } from './notes.ts';
import { NO_COLOUR } from './person-colour.ts';
import { farPlaceIn, forwardIn, isAfootIn, isPerson, isPilotIn, placeIn, frameIn, secondsIn } from './person-wire.ts';
import { NO_PUSH, pushApart } from './standing-apart.ts';
import { createThingsLedger, type SharedThing, type ThingsLedger, thingsIn, thingsRow } from './things-wire.ts';
import { isBesideWay, type SharedWay } from './way-wire.ts';
import { createTrail, type Trail } from './trail.ts';

export const RELAY = { path: '/company', most: SEATS_MOST, mostRooms: 32, ticksPerSecond: 20, silentAfter: 30, near: 450, besideWay: 120, vesselsNear: 20000, farEvery: 2, wordsPerSecond: 45, wordsAtOnce: 90, mostUnanswered: 20, stalledEvery: 1, forgives: 0.1 } as const;

export interface Seat {
  readonly hear: (bytes: Uint8Array) => void;
  readonly leave: () => void;
}

export interface Relay {
  readonly hasRoom: () => boolean;
  readonly enter: (link: Link, colour?: number) => Seat | undefined;
  readonly tick: () => void;
}

interface Passed {
  readonly row: Int32Array;
  readonly at: number;
  readonly way: Int32Array;
}

interface Seated {
  readonly link: Link;
  readonly line: DeltaLine;
  readonly trail: Trail;
  readonly passed: Map<number, Passed>;
  readonly ledger: ThingsLedger;
  readonly colour: number;
  heardAt: number;
  toldAt: number;
  allowed: number;
  isOwedAnswer: boolean;
  row: Int32Array | undefined;
  shift: Vec3;
  belongings: Int32Array;
  shared: Int32Array;
  way: SharedWay | undefined;
  knowsBelongings: boolean;
  knowsThings: boolean;
  looksAt: Vec3 | undefined;
}

const metresBetween = (one: Int32Array, other: Int32Array): number => distanceBetween(farPlaceIn(one), farPlaceIn(other));
const areNear = (one: Int32Array, other: Int32Array): boolean => {
  if (isPilotIn(one) || isPilotIn(other)) return frameIn(one) === frameIn(other) && metresBetween(one, other) < RELAY.vesselsNear;
  return metresBetween(one, other) < RELAY.near;
};
const isLookedAt = (place: Vec3 | undefined, row: Int32Array): boolean => place !== undefined && !isPilotIn(row) && distanceBetween(place, placeIn(row)) < RELAY.near;

export function createRelay(now: () => number): Relay {
  const seated = new Map<number, Seated>();
  const things = new Map<number, SharedThing>();
  const besideOneWay = (one: Int32Array, other: Int32Array): boolean => !isPilotIn(one) && !isPilotIn(other) && [...seated.values()].some(({ way }) => way !== undefined && isBesideWay(way, placeIn(one), RELAY.besideWay) && isBesideWay(way, placeIn(other), RELAY.besideWay));
  const besides = (seat: number): readonly (readonly [number, Seated])[] => [...seated].filter(([other]) => other !== seat);

  const rise = (seat: number, who: Seated): void => {
    if (seated.get(seat) !== who) return;
    seated.delete(seat);
    if (seated.size === 0) things.clear();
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
      const at = seen && trail.afootAt(secondsIn(seen) - behind);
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
    const belongings = heard.rows.get(OWN_BELONGINGS_SLOT);
    const moved = heard.rows.get(OWN_THINGS_SLOT);
    const put = moved ? thingsIn(moved) : [];
    if (!isPerson(row) || !put) return rise(seat, who);
    put.forEach((one) => things.set(one.thing, one));
    const note = heard.rows.get(NOTE_SLOT);
    if (belongings) who.belongings = wornColour(belongings, who.colour);
    [who.knowsBelongings, who.knowsThings, who.looksAt] = [browserKnowsBelongings(note), browserKnowsThings(note), looksAtIn(note)];
    who.row = row;
    who.way = heldWayIn(who.belongings, placeIn(row));
    who.shared = who.way ? who.belongings : withoutWay(who.belongings);
    who.trail.add(row);
    who.shift = shiftOf(seat, who, row, behindIn(note));
    who.isOwedAnswer = true;
    return undefined;
  };
  const newsFor = (seat: number, { row: own, passed, looksAt, knowsBelongings }: Seated): ReadonlyMap<number, Int32Array> => new Map(besides(seat).flatMap(([other, { row, shared }]) => {
    const last = passed.get(other);
    if (!row || row === last?.row) return [];
    const hasWayNews = knowsBelongings && last !== undefined && !sameRow(wayPartOf(shared), last.way);
    const isNear = !own || areNear(own, row) || isLookedAt(looksAt, row) || (knowsBelongings && besideOneWay(own, row));
    return isNear || hasWayNews || !last || now() - last.at >= RELAY.farEvery ? [[other, row] as const] : [];
  }));
  const belongingsFor = (seat: number, { knowsBelongings, line }: Seated, told: Iterable<number>): ReadonlyMap<number, Int32Array> => new Map(!knowsBelongings ? [] : [...told].flatMap((holder) => {
    const [slot, { shared }] = [belongingsSlotOf(holder, seat), seated.get(holder)!];
    return line.isSettled(slot, shared, NO_BELONGINGS) ? [] : [[slot, shared] as const];
  }));
  const thingsFor = (seat: number, { knowsThings, ledger, line }: Seated): ReadonlyMap<number, Int32Array> => {
    ledger.confirm(line.confirmed(seat));
    const missing = knowsThings ? ledger.missing(things) : [];
    return new Map(missing.length > 0 ? [[seat, thingsRow(missing)]] : []);
  };
  const tell = (seat: number, who: Seated): void => {
    const isStalled = who.line.unanswered() >= RELAY.mostUnanswered && now() - who.toldAt < RELAY.stalledEvery;
    if (isStalled || !who.link.isClear()) return;
    const news = newsFor(seat, who);
    const besidesPeople = new Map([...belongingsFor(seat, who, news.keys()), ...thingsFor(seat, who)]);
    const note = relayNote({ here: [...seated.keys()], seat, shift: who.shift, colour: who.colour });
    if (news.size + besidesPeople.size === 0 && !who.isOwedAnswer && sameRow(note, who.line.confirmed(NOTE_SLOT))) return;
    news.forEach((row, other) => who.passed.set(other, { row, at: now(), way: wayPartOf(seated.get(other)!.shared) }));
    who.toldAt = now();
    who.isOwedAnswer = false;
    who.link.say(who.line.pack(new Map([...news, ...besidesPeople, [NOTE_SLOT, note]])));
  };

  return {
    hasRoom: () => freeSeat() !== undefined,
    enter: (link, colour = NO_COLOUR) => {
      const seat = freeSeat();
      if (seat === undefined) return undefined;
      const who: Seated = { link, line: createDeltaLine(lengthOf), trail: createTrail(), passed: new Map(), ledger: createThingsLedger(), colour, heardAt: now(), toldAt: -Infinity, allowed: RELAY.wordsAtOnce, isOwedAnswer: false, row: undefined, shift: NO_PUSH, belongings: wornColour(NO_BELONGINGS, colour), shared: wornColour(NO_BELONGINGS, colour), way: undefined, knowsBelongings: false, knowsThings: false, looksAt: undefined };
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
