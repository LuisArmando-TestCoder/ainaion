/** @central Everybody else in this world, as one browser knows them. Each frame it says how one's own body stands, moves the others on and tells how far one's own body has to give way: at once by what is on the screen, and by the judgement of the relay when that asks for more. While nobody answers it speaks only once in `aloneEvery` seconds, so an empty world costs the relay next to nothing. When the line is lost it dials again, each time after a longer wait. What others have with them is kept by seat, a portal the same object for as long as it stands unchanged, and whoever stands in a doorway is solid at both of its ends. People on foot share one space over all planets; only a pilot, whose place is counted from one planet, sees no others than those of that planet. Nothing here knows a browser: the line is handed in, and time comes only through `step`. */
import { distanceBetween, length, type Vec3 } from '../math/vec3.ts';
import { createDeltaLine, sameRow } from './delta-line.ts';
import { type GatesAt, NO_GATES } from './gates.ts';
import type { Dial, Link } from './link.ts';
import { type Belongings, type SharedBoard, belongingsIn, belongingsRow, colourIn, NO_BELONGINGS, wayPartOf } from './belongings-wire.ts';
import { belongingsHolderIn, browserNote, lengthOf, NOTE_SLOT, OWN_BELONGINGS_SLOT, OWN_SLOT, OWN_THINGS_SLOT, readRelayNote, relayKnowsBelongings, relayKnowsThings, SEATS_MOST } from './notes.ts';
import { NO_COLOUR } from './person-colour.ts';
import { type Person, personIn, rowOf } from './person-wire.ts';
import { createPlayback, type Playback } from './playback.ts';
import { createReconciling } from './reconciling.ts';
import { createSharedThings, type ThingsHere } from './shared-things.ts';
import { thingsIn, thingsRow } from './things-wire.ts';
import { NO_PUSH, pushApart, type Standing } from './standing-apart.ts';
import type { Vessel } from './vessel-wire.ts';
import type { SharedWay } from './way-wire.ts';

export const OPEN_WORLD = { wordsPerSecond: 20, aloneEvery: 1, goneAfter: 5, dialsAgain: { soonest: 2, latest: 20, slower: 2 } } as const;

const NO_SEAT = -1;

export interface Own {
  readonly person: () => Person;
  readonly frame: number;
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly isAfoot: boolean;
  readonly pushed: Vec3;
  readonly isPilot: boolean;
  readonly belongings: Belongings;
  readonly looksAt: Vec3 | undefined;
}

export interface OwnedVessel {
  readonly seat: number;
  readonly vessel: Vessel;
}

export interface OwnedBoard extends SharedBoard {
  readonly seat: number;
}

export interface Gathering {
  readonly step: (own: Own, seconds: number) => void;
  readonly leave: () => void;
  readonly others: () => readonly Person[];
  readonly places: () => readonly Vec3[];
  readonly vessels: () => readonly OwnedVessel[];
  readonly boards: () => readonly OwnedBoard[];
  readonly ways: () => ReadonlyMap<number, SharedWay>;
  readonly nearest: (from: Vec3) => Person | undefined;
  readonly push: () => Vec3;
  readonly ownColour: () => number;
}

interface Belonging {
  readonly row: Int32Array;
  readonly way: SharedWay | undefined;
}

const NOTHING_WITH_THEM: Belonging = { row: NO_BELONGINGS, way: undefined };

interface Other {
  readonly playback: Playback;
  silentFor: number;
}

const createCall = () => ({ line: createDeltaLine(lengthOf), reconciling: createReconciling(), seat: NO_SEAT, knowsBelongings: false, knowsThings: false });

export const nearestFirst = (people: readonly Person[], from: Vec3): readonly Person[] => people.toSorted((a, b) => distanceBetween(a.pose.pelvis, from) - distanceBetween(b.pose.pelvis, from));

export function createGathering(dial: Dial, gatesAt: GatesAt = NO_GATES, thingsHere?: ThingsHere): Gathering {
  const { soonest, latest, slower } = OPEN_WORLD.dialsAgain;
  const seats = new Map<number, Other>();
  const belonging = new Map<number, Belonging>();
  const things = createSharedThings(thingsHere);
  let call = createCall();
  let link: Link | undefined;
  let isOpen = false;
  let dialsIn = 0;
  let nextWait: number = soonest;
  let now = 0;
  let sinceWord = 0;
  let lastBehind = 0;
  let push = NO_PUSH;
  let ownColour = NO_COLOUR;
  let isHere: (person: Person) => boolean = () => true;

  const hearOf = (seat: number, row: Int32Array, withThem: Int32Array | undefined): void => {
    const told = personIn(row);
    if (!told) return;
    const other = seats.get(seat) ?? { playback: createPlayback(gatesAt), silentFor: 0 };
    seats.set(seat, other);
    other.silentFor = 0;
    const { pelvis } = told.person.pose;
    if (withThem) hearOfBelongings(seat, withThem, pelvis);
    const { row: has } = belonging.get(seat) ?? NOTHING_WITH_THEM;
    const { board, burning, outfit } = belongingsIn(has, pelvis);
    other.playback.hear({ ...told, person: { ...told.person, board, burning, outfit, seat, colour: colourIn(has) } });
  };
  const hearOfBelongings = (holder: number, row: Int32Array, pelvis: Vec3): void => {
    const before = belonging.get(holder) ?? NOTHING_WITH_THEM;
    const way = sameRow(wayPartOf(row), wayPartOf(before.row)) ? before.way : belongingsIn(row, pelvis).way;
    belonging.set(holder, { row, way });
  };
  const heed = (row: Int32Array, answers: number): void => {
    const { here, seat, shift, colour } = readRelayNote(row);
    ownColour = colour;
    if (call.seat === NO_SEAT && here.every((one) => one === seat)) things.bringAll();
    [call.seat, call.knowsBelongings, call.knowsThings] = [seat, relayKnowsBelongings(row), relayKnowsThings(row)];
    call.reconciling.judged(answers, shift);
    for (const known of [...seats.keys()]) if (!here.includes(known)) seats.delete(known);
  };
  const hear = (bytes: Uint8Array): void => {
    const heard = call.line.open(bytes);
    if (!heard) return;
    nextWait = soonest;
    const note = heard.rows.get(NOTE_SLOT);
    if (note) heed(note, heard.answers);
    const withThem = new Map([...heard.rows].flatMap(([slot, row]) => (slot < SEATS_MOST || slot === NOTE_SLOT ? [] : [[belongingsHolderIn(slot, call.seat), row] as const])));
    heard.rows.forEach((row, slot) => {
      if (slot === call.seat) things.hear(thingsIn(row) ?? [], call.line.confirmed(OWN_THINGS_SLOT), now + lastBehind);
      else if (slot < SEATS_MOST) hearOf(slot, row, withThem.get(slot));
    });
  };
  const hangUp = (): void => {
    const ended = link;
    call = createCall();
    [link, isOpen, push] = [undefined, false, NO_PUSH];
    seats.clear();
    belonging.clear();
    things.beginAnew();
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
    return person?.isShown && isHere(person) ? [{ seat, person, behind: playback.behind() }] : [];
  });
  const behindAt = (from: Vec3): number => shownWithSeats().toSorted((a, b) => distanceBetween(a.person.pose.pelvis, from) - distanceBetween(b.person.pose.pelvis, from))[0]?.behind ?? 0;
  const belongingsNews = (own: Belongings, pelvis: Vec3): readonly (readonly [number, Int32Array])[] => {
    const row = belongingsRow(own, pelvis);
    return !call.knowsBelongings || call.line.isSettled(OWN_BELONGINGS_SLOT, row, NO_BELONGINGS) ? [] : [[OWN_BELONGINGS_SLOT, row]];
  };
  const thingsNews = (): readonly (readonly [number, Int32Array])[] => {
    const news = call.knowsThings ? things.news(call.line.confirmed(OWN_THINGS_SLOT)) : [];
    return news.length > 0 ? [[OWN_THINGS_SLOT, thingsRow(news)]] : [];
  };
  const speak = ({ person, at, pushed, belongings, looksAt }: Own, seconds: number): void => {
    sinceWord += seconds;
    const every = seats.size > 0 ? 1 / OPEN_WORLD.wordsPerSecond : OPEN_WORLD.aloneEvery;
    if (!isOpen || !link || sinceWord < every || !link.isClear()) return;
    sinceWord %= every;
    lastBehind = behindAt(at);
    const shown = person();
    const bytes = call.line.pack(new Map([[OWN_SLOT, rowOf({ seconds: now, person: shown })], ...belongingsNews(belongings, shown.pose.pelvis), ...thingsNews(), [NOTE_SLOT, browserNote({ behind: lastBehind, looksAt })]]));
    call.reconciling.said(call.line.lastSent(), pushed);
    link.say(bytes);
  };
  const placesOf = (at: Vec3): readonly Vec3[] => [at, ...gatesAt(at).map(({ there }) => there.point(at))];
  const pushOn = ({ at, forward, isAfoot, pushed }: Own): Vec3 => {
    if (!isAfoot || call.seat === NO_SEAT) return NO_PUSH;
    const standing = shownWithSeats().flatMap(({ seat, person }): readonly Standing[] => (person.isAfoot ? placesOf(person.pose.pelvis).map((place) => ({ seat, at: place })) : []));
    const foreseen = pushApart({ seat: call.seat, at, forward }, standing);
    const missing = call.reconciling.missing(pushed);
    return length(missing) > length(foreseen) ? missing : foreseen;
  };
  const places = (): readonly Vec3[] => shownWithSeats().flatMap(({ seat, person }) => [person.pose.pelvis, ...seats.get(seat)!.playback.toCome()]);
  const others = (): readonly Person[] => shownWithSeats().map(({ person }) => person);

  return {
    step: (own, seconds) => {
      now += seconds;
      isHere = ({ frame }) => !own.isPilot || frame === own.frame;
      for (const [seat, other] of [...seats]) {
        other.silentFor += seconds;
        other.playback.step(seconds);
        if (other.silentFor > OPEN_WORLD.goneAfter) seats.delete(seat);
      }
      dialsIn -= seconds;
      if (!link && dialsIn <= 0) dialAnew();
      things.step(now);
      push = pushOn(own);
      speak(own, seconds);
    },
    leave: () => {
      hangUp();
      [dialsIn, nextWait] = [0, soonest];
    },
    others,
    places,
    vessels: () => [...seats].flatMap(([seat, { playback }]) => {
      const vessel = playback.shown()?.vessel;
      return vessel ? [{ seat, vessel }] : [];
    }),
    boards: () => shownWithSeats().flatMap(({ seat, person: { board } }) => (board ? [{ seat, ...board }] : [])),
    ways: () => new Map([...belonging].flatMap(([holder, { way }]) => (way && seats.has(holder) ? [[holder, way] as const] : []))),
    nearest: (from) => nearestFirst(others(), from)[0],
    push: () => push,
    ownColour: () => ownColour,
  };
}
