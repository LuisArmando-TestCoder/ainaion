/** @central Everybody else in this world, as one browser knows them. Each frame it says how one's own body stands and moves the others on. While nobody answers it speaks only once in `aloneEvery` seconds, so an empty world costs the relay next to nothing. When the line is lost it dials again, each time after a longer wait. Nothing here knows a browser: the line is handed in, and time comes only through `step`. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { Dial, Link } from './link.ts';
import { type Person, readWord, writeWord } from './person-wire.ts';
import { createPlayback, type Playback } from './playback.ts';
import { whoIsGone } from './relay.ts';

export const OPEN_WORLD = { wordsPerSecond: 10, aloneEvery: 1, goneAfter: 5, dialsAgain: { soonest: 2, latest: 20, slower: 2 } } as const;

const ANY_SEAT = 0;

export interface Gathering {
  readonly step: (own: () => Person, seconds: number) => void;
  readonly leave: () => void;
  readonly others: () => readonly Person[];
  readonly nearest: (from: Vec3) => Person | undefined;
}

interface Other {
  readonly playback: Playback;
  silentFor: number;
}

export const nearestFirst = (people: readonly Person[], from: Vec3): readonly Person[] => people.toSorted((a, b) => distanceBetween(a.pose.pelvis, from) - distanceBetween(b.pose.pelvis, from));

export function createGathering(dial: Dial): Gathering {
  const { soonest, latest, slower } = OPEN_WORLD.dialsAgain;
  const seats = new Map<number, Other>();
  let link: Link | undefined;
  let call = 0;
  let isOpen = false;
  let dialsIn = 0;
  let nextWait: number = soonest;
  let now = 0;
  let sinceWord = 0;

  const hear = (bytes: Uint8Array): void => {
    const gone = whoIsGone(bytes);
    if (gone !== undefined) seats.delete(gone);
    const word = readWord(bytes);
    if (!word) return;
    const other = seats.get(word.seat) ?? { playback: createPlayback(), silentFor: 0 };
    seats.set(word.seat, other);
    other.silentFor = 0;
    other.playback.hear(word.seconds, word.person);
    nextWait = soonest;
  };
  const hangUp = (): void => {
    const ended = link;
    call += 1;
    [link, isOpen] = [undefined, false];
    seats.clear();
    ended?.close();
  };
  const dialAnew = (): void => {
    call += 1;
    const own = call;
    const whileMine = <Told extends readonly unknown[]>(act: (...told: Told) => void) => (...told: Told): void => {
      if (own === call) act(...told);
    };
    link = dial({
      opened: whileMine(() => {
        isOpen = true;
        sinceWord = OPEN_WORLD.aloneEvery;
      }),
      heard: whileMine(hear),
      closed: whileMine(() => {
        hangUp();
        dialsIn = nextWait;
        nextWait = Math.min(latest, nextWait * slower);
      }),
    });
  };
  const speak = (own: () => Person, seconds: number): void => {
    sinceWord += seconds;
    if (!isOpen || sinceWord < (seats.size > 0 ? 1 / OPEN_WORLD.wordsPerSecond : OPEN_WORLD.aloneEvery)) return;
    sinceWord = 0;
    link?.say(writeWord({ seat: ANY_SEAT, seconds: now, person: own() }));
  };
  const others = (): readonly Person[] => [...seats.values()].flatMap(({ playback }) => playback.shown() ?? []).filter(({ isShown }) => isShown);

  return {
    step: (own, seconds) => {
      now += seconds;
      for (const [seat, other] of [...seats]) {
        other.silentFor += seconds;
        other.playback.step(seconds);
        if (other.silentFor > OPEN_WORLD.goneAfter) seats.delete(seat);
      }
      dialsIn -= seconds;
      if (!link && dialsIn <= 0) dialAnew();
      speak(own, seconds);
    },
    leave: () => {
      hangUp();
      [dialsIn, nextWait] = [0, soonest];
    },
    others,
    nearest: (from) => nearestFirst(others(), from)[0],
  };
}
