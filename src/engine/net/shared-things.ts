/** @central The small things of this browser kept the same as everybody else's. Whatever lies otherwise than it was last known to lie was moved by one's own hand and is told; whatever somebody else moved is laid where they put it, as late as the people are shown, so a cup stays in the hand that carries it. The last one to move a thing decides. While one's own word about a thing is still on its way, older news of it is left aside. Whoever is the first in a room brings along all that they have moved, because nobody is there who knows better. */
import { mix } from '../math/vec3.ts';
import { createThingsLedger, isSameThing, type SharedThing, type ThingsLedger } from './things-wire.ts';

export const SHARED_THINGS = { oneMove: 0.2 } as const;

export interface ThingsHere {
  readonly lying: () => readonly SharedThing[];
  readonly place: (things: readonly SharedThing[]) => void;
}

const NO_THINGS: ThingsHere = { lying: () => [], place: () => undefined };

export interface SharedThings {
  readonly beginAnew: () => void;
  readonly bringAll: () => void;
  readonly news: (confirmed: Int32Array | undefined) => readonly SharedThing[];
  readonly hear: (things: readonly SharedThing[], confirmed: Int32Array | undefined, due: number) => void;
  readonly step: (now: number) => void;
}

interface Due {
  readonly at: number;
  readonly thing: SharedThing;
}

const byNumber = (things: readonly SharedThing[]): Map<number, SharedThing> => new Map(things.map((one) => [one.thing, one]));

function between(from: Due, to: Due, now: number): SharedThing {
  const share = (now - from.at) / (to.at - from.at);
  const [x, y, z] = mix(from.thing.at, to.thing.at, share);
  return { thing: to.thing.thing, at: [Math.round(x), Math.round(y), Math.round(z)], turn: Math.round(from.thing.turn + (to.thing.turn - from.thing.turn) * share) };
}

function lyingAt(now: number, words: readonly Due[]): SharedThing | undefined {
  const [from, to] = [words.findLast(({ at }) => at <= now), words.find(({ at }) => at > now)];
  return from && (to && to.at - from.at < SHARED_THINGS.oneMove ? between(from, to, now) : from.thing);
}

export function createSharedThings({ lying, place }: ThingsHere = NO_THINGS): SharedThings {
  const homes = byNumber(lying());
  const shared = new Map(homes);
  const mine = new Map<number, SharedThing>();
  const coming = new Map<number, readonly Due[]>();
  let ledger: ThingsLedger = createThingsLedger();

  const own = (one: SharedThing): void => {
    mine.set(one.thing, one);
    shared.set(one.thing, one);
    coming.delete(one.thing);
  };
  const takeStock = (): void => lying().filter((one) => !isSameThing(one, shared.get(one.thing))).forEach(own);

  return {
    beginAnew: () => {
      ledger = createThingsLedger();
      coming.clear();
    },
    bringAll: () => lying().filter((one) => !isSameThing(one, homes.get(one.thing))).forEach(own),
    news: (confirmed) => {
      takeStock();
      ledger.confirm(confirmed);
      return ledger.missing(mine);
    },
    hear: (things, confirmed, due) => {
      takeStock();
      ledger.confirm(confirmed);
      const isOnItsWay = byNumber(ledger.missing(mine));
      for (const thing of things) {
        if (!homes.has(thing.thing) || isOnItsWay.has(thing.thing) || isSameThing(thing, coming.get(thing.thing)?.at(-1)?.thing ?? shared.get(thing.thing))) continue;
        mine.delete(thing.thing);
        coming.set(thing.thing, [...(coming.get(thing.thing) ?? []), { at: due, thing }]);
      }
    },
    step: (now) => {
      if (coming.size === 0) return;
      takeStock();
      for (const [number, words] of [...coming]) {
        const thing = lyingAt(now, words);
        if (!thing) continue;
        shared.set(number, thing);
        place([thing]);
        if (words.at(-1)!.at <= now - SHARED_THINGS.oneMove) coming.delete(number);
        else coming.set(number, words.slice(words.findLastIndex(({ at }) => at <= now)));
      }
    },
  };
}
