/** @central Everybody else in this world, as one browser knows them. Each frame it says how one's own body stands, moves the others on and tells how far one's own body has to give way: at once by what is on the screen, and by the judgement of the relay when that asks for more. While nobody answers it speaks only once in `aloneEvery` seconds, so an empty world costs the relay next to nothing. When the line is lost it dials again, each time after a longer wait. Nothing here knows a browser: the line is handed in, and time comes only through `step`. */
import { distanceBetween, length, type Vec3 } from '../math/vec3.ts';
import { createDeltaLine } from './delta-line.ts';
import type { Dial, Link } from './link.ts';
import { browserNote, lengthOf, NOTE_SLOT, OWN_SLOT, readRelayNote } from './notes.ts';
import { type Person, personIn, rowOf } from './person-wire.ts';
import { createPlayback, type Playback } from './playback.ts';
import { createReconciling } from './reconciling.ts';
import { NO_PUSH, pushApart, type Standing } from './standing-apart.ts';
import type { Vessel } from './vessel-wire.ts';

export const OPEN_WORLD = { wordsPerSecond: 20, aloneEvery: 1, goneAfter: 5, dialsAgain: { soonest: 2, latest: 20, slower: 2 } } as const;

const NO_SEAT = -1;

export interface Own {
  readonly person: () => Person;
  readonly frame: number;
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly isAfoot: boolean;
  readonly pushed: Vec3;
}

export interface OwnedVessel {
  readonly seat: number;
  readonly vessel: Vessel;
}

export interface Gathering {
  readonly step: (own: Own, seconds: number) => void;
  readonly leave: () => void;
  readonly others: () => readonly Person[];
  readonly vessels: () => readonly OwnedVessel[];
  readonly nearest: (from: Vec3) => Person | undefined;
  readonly push: () => Vec3;
}

interface Other {
  readonly playback: Playback;
  silentFor: number;
}

const createCall = () => ({ line: createDeltaLine(lengthOf), reconciling: createReconciling(), seat: NO_SEAT });

export const nearestFirst = (people: readonly Person[], from: Vec3): readonly Person[] => people.toSorted((a, b) => distanceBetween(a.pose.pelvis, from) - distanceBetween(b.pose.pelvis, from));

export function createGathering(dial: Dial): Gathering {
  const { soonest, latest, slower } = OPEN_WORLD.dialsAgain;
  const seats = new Map<number, Other>();
  let call = createCall();
  let link: Link | undefined;
  let isOpen = false;
  let dialsIn = 0;
  let nextWait: number = soonest;
  let now = 0;
  let sinceWord = 0;
  let push = NO_PUSH;
  let frame = 0;

  const hearOf = (seat: number, row: Int32Array): void => {
    const told = personIn(row);
    if (!told) return;
    const other = seats.get(seat) ?? { playback: createPlayback(), silentFor: 0 };
    seats.set(seat, other);
    other.silentFor = 0;
    other.playback.hear(told);
  };
  const heed = (row: Int32Array, answers: number): void => {
    const { here, seat, shift } = readRelayNote(row);
    call.seat = seat;
    call.reconciling.judged(answers, shift);
    for (const known of [...seats.keys()]) if (!here.includes(known)) seats.delete(known);
  };
  const hear = (bytes: Uint8Array): void => {
    const heard = call.line.open(bytes);
    if (!heard) return;
    nextWait = soonest;
    heard.rows.forEach((row, slot) => (slot === NOTE_SLOT ? heed(row, heard.answers) : hearOf(slot, row)));
  };
  const hangUp = (): void => {
    const ended = link;
    call = createCall();
    [link, isOpen, push] = [undefined, false, NO_PUSH];
    seats.clear();
    ended?.close();
  };
  const dialAnew = (): void => {
    const own = createCall();
    call = own;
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
  const shownWithSeats = (): readonly { readonly seat: number; readonly person: Person; readonly behind: number }[] => [...seats].flatMap(([seat, { playback }]) => {
    const person = playback.shown();
    return person?.isShown && person.frame === frame ? [{ seat, person, behind: playback.behind() }] : [];
  });
  const behindAt = (from: Vec3): number => shownWithSeats().toSorted((a, b) => distanceBetween(a.person.pose.pelvis, from) - distanceBetween(b.person.pose.pelvis, from))[0]?.behind ?? 0;
  const speak = ({ person, at, pushed }: Own, seconds: number): void => {
    sinceWord += seconds;
    const every = seats.size > 0 ? 1 / OPEN_WORLD.wordsPerSecond : OPEN_WORLD.aloneEvery;
    if (!isOpen || !link || sinceWord < every || !link.isClear()) return;
    sinceWord %= every;
    const bytes = call.line.pack(new Map([[OWN_SLOT, rowOf({ seconds: now, person: person() })], [NOTE_SLOT, browserNote(behindAt(at))]]));
    call.reconciling.said(call.line.lastSent(), pushed);
    link.say(bytes);
  };
  const pushOn = ({ at, forward, isAfoot, pushed }: Own): Vec3 => {
    if (!isAfoot || call.seat === NO_SEAT) return NO_PUSH;
    const standing = shownWithSeats().flatMap(({ seat, person }): readonly Standing[] => (person.isAfoot ? [{ seat, at: person.pose.pelvis }] : []));
    const foreseen = pushApart({ seat: call.seat, at, forward }, standing);
    const missing = call.reconciling.missing(pushed);
    return length(missing) > length(foreseen) ? missing : foreseen;
  };
  const others = (): readonly Person[] => shownWithSeats().map(({ person }) => person);

  return {
    step: (own, seconds) => {
      now += seconds;
      ({ frame } = own);
      for (const [seat, other] of [...seats]) {
        other.silentFor += seconds;
        other.playback.step(seconds);
        if (other.silentFor > OPEN_WORLD.goneAfter) seats.delete(seat);
      }
      dialsIn -= seconds;
      if (!link && dialsIn <= 0) dialAnew();
      push = pushOn(own);
      speak(own, seconds);
    },
    leave: () => {
      hangUp();
      [dialsIn, nextWait] = [0, soonest];
    },
    others,
    vessels: () => [...seats].flatMap(([seat, { playback }]) => {
      const vessel = playback.shown()?.vessel;
      return vessel ? [{ seat, vessel }] : [];
    }),
    nearest: (from) => nearestFirst(others(), from)[0],
    push: () => push,
  };
}
