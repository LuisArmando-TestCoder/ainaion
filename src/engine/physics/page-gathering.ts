/** @central The loose pages of the magic book in the world. Each is a folded sheet that hovers where it was laid, sways a little and turns to whoever comes near. It is a light body on a soft spring: whoever walks into it pushes it aside, so paper and skin never cross, and it drifts back when they have gone. A gathered page leaves its place, folds and flies to the one who called it; when it has arrived, `step` says so once. What was gathered is known only by who carries it, so a page is laid here only while nobody has it. PAGE_GATHERING holds the measures. */
import { type Pose, poseBetween } from '../math/pose.ts';
import type { Restore } from '../math/restore.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { ShownBook } from '../world/cave/shown-book.ts';

export const PAGE_GATHERING = {
  hovers: 1.35,
  reach: 2.8,
  notices: 18,
  turnsPerSecond: 2.4,
  idleTurn: 0.25,
  bob: 0.05,
  bobSeconds: 5.6,
  leans: 0.3,
  open: 0.86,
  breathes: 0.05,
  flightSeconds: 1.1,
  arc: 0.35,
  seenWithin: 120,
  most: 3,
  ownLight: 0.65,
  keepsOff: 0.75,
  spring: 9,
  apart: 2.5,
} as const;

export interface PageGathering {
  readonly lay: (chapter: string, ground: Vec3) => void;
  readonly isClear: (ground: Vec3) => boolean;
  readonly near: (being: Vec3) => string | undefined;
  readonly gather: (chapter: string) => void;
  readonly isFlying: () => boolean;
  readonly step: (being: Vec3, hold: Pose, seconds: number) => string | undefined;
  readonly shown: (eye: Vec3, late: number) => readonly ShownBook[];
  readonly lying: () => readonly { readonly chapter: string; readonly at: Vec3 }[];
  readonly keep: () => Restore;
}

interface LoosePage {
  readonly chapter: string;
  readonly at: Vec3;
  readonly ahead: Vec3;
  readonly turned: number;
  readonly aside: Vec3;
  readonly drift: Vec3;
}

interface Flight {
  readonly chapter: string;
  readonly from: Pose;
  readonly to: Pose;
  readonly spent: number;
}

interface GatheringState {
  readonly now: number;
  readonly loose: readonly LoosePage[];
  readonly flight: Flight | undefined;
}

const STILL: Vec3 = [0, 0, 0];
const anyAhead = (up: Vec3): Vec3 => normalize(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
const nearestTurn = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

const placeOf = ({ at, aside }: LoosePage): Vec3 => add(at, aside);

function pushedAside(page: LoosePage, being: Vec3, seconds: number): Pick<LoosePage, 'aside' | 'drift'> {
  const { spring, keepsOff } = PAGE_GATHERING;
  const up = normalize(page.at);
  const drift = scale(sub(page.drift, scale(page.aside, spring * spring * seconds)), 1 / (1 + spring * seconds) ** 2);
  const aside = add(page.aside, scale(drift, seconds));
  const away = tangentPart(sub(add(page.at, aside), being), up);
  const metres = length(away);
  if (metres >= keepsOff) return { aside, drift };
  const outward = metres > 1e-3 ? scale(away, 1 / metres) : page.ahead;
  const intoBody = Math.min(0, dot(drift, outward));
  return { aside: add(aside, scale(outward, keepsOff - metres)), drift: sub(drift, scale(outward, intoBody)) };
}

function lived(page: LoosePage, being: Vec3, seconds: number): LoosePage {
  const { notices, turnsPerSecond, idleTurn } = PAGE_GATHERING;
  const { at, ahead, turned } = page;
  if (distanceBetween(at, being) > notices) return { ...page, turned: turned + idleTurn * seconds, aside: STILL, drift: STILL };
  const up = normalize(at);
  const toBeing = tangentPart(sub(being, at), up);
  const wanted = Math.atan2(dot(toBeing, cross(up, ahead)), dot(toBeing, ahead));
  return { ...page, ...pushedAside(page, being, seconds), turned: turned + nearestTurn(wanted - turned) * (1 - Math.exp(-turnsPerSecond * seconds)) };
}

function hovering(page: LoosePage, now: number): Pose {
  const { at, ahead, turned } = page;
  const { bob, bobSeconds, leans } = PAGE_GATHERING;
  const up = normalize(at);
  const facing = rotateAround(ahead, up, turned);
  const across = cross(up, facing);
  const toReader = add(scale(facing, Math.cos(leans)), scale(up, Math.sin(leans)));
  return { at: add(placeOf(page), scale(up, bob * Math.sin((now / bobSeconds) * 2 * Math.PI + at[0]))), turn: turnToBasis(across, cross(toReader, across), toReader), size: 1 };
}

const openAt = ({ at }: Pick<LoosePage, 'at'>, now: number): number => PAGE_GATHERING.open + PAGE_GATHERING.breathes * Math.sin(now * 0.7 + at[2]);

const asBook = (chapter: string, { at, turn, size }: Pose, open: number): ShownBook => ({ turn, at, scale: size, open, sheet: 0, leaves: [], shown: 1, shaded: PAGE_GATHERING.ownLight, chapters: [chapter], isBound: false, translated: 0 });

function flown({ chapter, from, to, spent }: Flight, late: number): ShownBook {
  const share = Math.max(0, spent - late / PAGE_GATHERING.flightSeconds);
  const pose = poseBetween(from, to, smoothstep(0, 1, share));
  return asBook(chapter, { ...pose, at: add(pose.at, scale(normalize(pose.at), PAGE_GATHERING.arc * Math.sin(Math.PI * share))) }, PAGE_GATHERING.open * (1 - smoothstep(0, 0.7, share)));
}

export function createPageGathering(): PageGathering {
  let state: GatheringState = { now: 0, loose: [], flight: undefined };
  return {
    lay: (chapter, ground) => {
      const up = normalize(ground);
      const page: LoosePage = { chapter, at: add(ground, scale(up, PAGE_GATHERING.hovers)), ahead: anyAhead(up), turned: 0, aside: STILL, drift: STILL };
      state = { ...state, loose: [...state.loose.filter((each) => each.chapter !== chapter), page] };
    },
    isClear: (ground) => state.loose.every(({ at }) => distanceBetween(at, ground) > PAGE_GATHERING.apart + PAGE_GATHERING.hovers),
    near: (being) => state.loose.find((page) => distanceBetween(placeOf(page), being) < PAGE_GATHERING.reach)?.chapter,
    gather: (chapter) => {
      const page = state.loose.find((each) => each.chapter === chapter);
      if (!page || state.flight) return;
      const from = hovering(page, state.now);
      state = { ...state, loose: state.loose.filter((each) => each !== page), flight: { chapter, from, to: from, spent: 0 } };
    },
    isFlying: () => state.flight !== undefined,
    step: (being, hold, seconds) => {
      const now = state.now + seconds;
      const loose = state.loose.map((page) => lived(page, being, seconds));
      const flight = state.flight && { ...state.flight, to: hold, spent: state.flight.spent + seconds / PAGE_GATHERING.flightSeconds };
      const hasArrived = flight !== undefined && flight.spent >= 1;
      state = { now, loose, flight: hasArrived ? undefined : flight };
      return hasArrived ? flight.chapter : undefined;
    },
    shown: (eye, late) => {
      const { seenWithin, most } = PAGE_GATHERING;
      const now = state.now - late;
      const away = new Map(state.loose.map((page) => [page, distanceBetween(page.at, eye)]));
      const nearest = state.loose.filter((page) => away.get(page)! < seenWithin).sort((a, b) => away.get(a)! - away.get(b)!);
      const hovers = nearest.slice(0, state.flight ? most - 1 : most).map((page) => asBook(page.chapter, hovering(page, now), openAt(page, now)));
      return state.flight ? [flown(state.flight, late), ...hovers] : hovers;
    },
    lying: () => state.loose.map(({ chapter, at }) => ({ chapter, at })),
    keep: () => {
      const kept = state;
      return () => {
        state = kept;
      };
    },
  };
}
