/** @central The loose pages of the magic book in the world. A page waits unseen for its place until someone is near it and looks at ground where it can come down; then it enters the picture from above, as large as it is in the book and in the hand, falls like a leaf (page-fall.ts, world/clues/page-spot.ts), and from its first touch on is bent, pushed and trodden as the paper it is (loose-paper.ts). Once it is still it is left alone until a limb stirs beside it. Nothing of it goes on unseen: whoever looks away stops it, and a page that is left hanging for a moment, that came down where nobody can reach it or that was left far behind waits again and falls anew at the next look. So none is ever lost in water or in a hole, and none is ever seen to vanish. A page can be taken in the air as well as on the ground. A gathered page folds and flies to the one who called it; when it has arrived, `step` says so once. Every step remembers how each page was shown the step before, and a picture between two steps shows it on the way from one to the other. PAGE_GATHERING holds the measures. */
import type { Capsule } from '../body/shapes.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { type Pose, poseBetween } from '../math/pose.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { BOOK } from '../world/cave/cave-book.ts';
import { plainSpread } from '../world/cave/page-net.ts';
import type { ShownBook } from '../world/cave/shown-book.ts';
import { type PageSpot, pageSpot, type PageView, raisedOutOfView } from '../world/clues/page-spot.ts';
import { IN_HANDS } from './book-in-hands.ts';
import { isStirred, landedPaper, type LoosePaper, steppedLoose, wokenPaper } from './loose-paper.ts';
import { type PageBed, bedUnder, fallThatLandsOn, isAfloat, landForPage, pagePlan, pushedByAir, type WindAt } from './page-fall.ts';
import type { BodyId, RigidMotion } from './rigid/index.ts';
import { type Company, createRigidBodies } from './rigid-bodies.ts';
import { gravityOf, type Ground } from './walker.ts';

export const PAGE_GATHERING = {
  comesWithin: 45,
  looksEvery: 0.35,
  reach: 2.8,
  patience: 2,
  strays: 9,
  outOfReach: 3.5,
  leftAlone: 6,
  leftBehind: 70,
  settles: { slower: 0.04, seconds: 0.45, longest: 16 },
  paperWithin: 30,
  troddenWithin: 1.6,
  open: { flat: 0.97, curls: 0.16, atSpeed: 1.6, perSecond: 5 },
  flightSeconds: 1.1,
  straightens: [0, 0.3],
  arc: 0.35,
  most: 3,
  ownLight: 0.65,
  apart: 2.5,
} as const;

export interface PagePlaced {
  readonly chapter: string;
  readonly at: Vec3;
  readonly isFree: (direction: Vec3) => boolean;
}

export interface PageWorld {
  readonly groundUnder: (standing: () => Vec3) => Ground;
  readonly windAt: WindAt;
  readonly chance: () => number;
}

export interface PageGathering {
  readonly lay: (page: PagePlaced) => void;
  readonly near: (being: Vec3) => string | undefined;
  readonly gather: (chapter: string) => void;
  readonly isFlying: () => boolean;
  readonly step: (being: Vec3, hold: Pose, view: PageView, seconds: number, limbs?: () => readonly Capsule[]) => string | undefined;
  readonly shown: (eye: Vec3, blend: number) => readonly ShownBook[];
  readonly lying: () => readonly { readonly chapter: string; readonly at: Vec3; readonly isStill: boolean }[];
  readonly waiting: () => readonly PagePlaced[];
  readonly company: Company;
  readonly keep: () => Restore;
}

interface Look {
  readonly pose: Pose;
  readonly open: number;
  readonly spread: Float32Array;
  readonly shaded: number;
}

interface Glide {
  readonly before: Look;
  readonly after: Look;
}

interface LoosePage {
  readonly placed: PagePlaced;
  readonly aimedAt: Vec3;
  readonly ground: Ground;
  readonly bed: PageBed;
  readonly motion: RigidMotion;
  readonly glide: Glide;
  readonly paper: LoosePaper | undefined;
  readonly stage: 'entering' | 'falling' | 'lying' | 'still';
  readonly hasLanded: boolean;
  readonly isHeld: boolean;
  readonly unseen: number;
  readonly calm: number;
  readonly spent: number;
}

interface Flight {
  readonly chapter: string;
  readonly from: Look;
  readonly spent: number;
  readonly glide: Glide;
}

interface GatheringState {
  readonly waiting: readonly PagePlaced[];
  readonly loose: readonly LoosePage[];
  readonly flight: Flight | undefined;
  readonly sinceLooked: number;
}

export const PAGE_SIZE = Math.hypot(BOOK.page.wide, BOOK.page.tall / 2) * IN_HANDS.size;

const bentSpread = (from: Float32Array, to: Float32Array, share: number): Float32Array => (from === to || share <= 0 ? from : share >= 1 ? to : from.map((each, k) => each + (to[k]! - each) * share));

const openAt = (pose: Pose, open: number, shaded: number): Look => ({ pose, open, spread: plainSpread(open), shaded });

function lookOf({ at, turn, velocity }: RigidMotion): Look {
  const { open: { flat, curls, atSpeed }, ownLight } = PAGE_GATHERING;
  const front = rotateByQuaternion(turn, [0, 0, 1]);
  const pressed = Math.max(0, Math.min(1, -dot(velocity, front) / atSpeed));
  return openAt({ at, turn, size: IN_HANDS.size }, flat - curls * pressed, ownLight);
}

function easedLook(before: Look, motion: RigidMotion, seconds: number): Look {
  const after = lookOf(motion);
  return openAt(after.pose, before.open + (after.open - before.open) * (1 - Math.exp(-PAGE_GATHERING.open.perSecond * seconds)), after.shaded);
}

const paperLook = (before: Look, { pose, spread }: LoosePaper): Look => ({ ...before, pose, spread });

function flyingLook(from: Look, to: Pose, share: number): Look {
  const { arc, open: { flat }, straightens, ownLight } = PAGE_GATHERING;
  const pose = poseBetween(from.pose, to, smoothstep(0, 1, share));
  const risen = add(pose.at, scale(normalize(pose.at), arc * Math.sin(Math.PI * share)));
  const folding = openAt({ ...pose, at: risen }, flat * (1 - smoothstep(0, 0.7, share)), ownLight * (1 - smoothstep(0, 1, share)));
  return { ...folding, spread: bentSpread(from.spread, folding.spread, smoothstep(straightens[0], straightens[1], share)) };
}

const atRest = (look: Look): Glide => ({ before: look, after: look });
const glidedTo = ({ after }: Glide, look: Look): Glide => ({ before: after, after: look });

function asBook(chapter: string, { before, after }: Glide, blend: number): ShownBook {
  const { at, turn, size } = poseBetween(before.pose, after.pose, blend);
  const between = (from: number, to: number): number => from + (to - from) * blend;
  return { turn, at, scale: size, open: between(before.open, after.open), sheet: 0, leaves: [], spread: bentSpread(before.spread, after.spread, blend), shown: 1, shaded: between(before.shaded, after.shaded), chapters: [chapter], isBound: false, translated: 0 };
}

function flownOn(flight: Flight, hold: Pose, seconds: number): Flight {
  const spent = Math.min(1, flight.spent + seconds / PAGE_GATHERING.flightSeconds);
  return { ...flight, spent, glide: glidedTo(flight.glide, flyingLook(flight.from, hold, spent)) };
}

const isOnTheMove = ({ stage, isHeld }: LoosePage): boolean => (stage === 'entering' || stage === 'falling') && !isHeld;
const isInReachOfPaper = ({ motion }: LoosePage, being: Vec3): boolean => distanceBetween(motion.at, being) < PAGE_GATHERING.paperWithin;

function watched(page: LoosePage, { sees }: PageView, seconds: number): LoosePage {
  if (sees(page.motion.at, PAGE_SIZE)) return { ...page, stage: page.stage === 'entering' ? 'falling' : page.stage, unseen: 0, isHeld: false };
  return { ...page, unseen: page.unseen + seconds, isHeld: page.stage === 'falling' };
}

function isOutOfReach({ motion, aimedAt }: LoosePage): boolean {
  return distanceBetween(motion.at, aimedAt) > PAGE_GATHERING.strays || length(aimedAt) - length(motion.at) > PAGE_GATHERING.outOfReach;
}

function fallsAnew(page: LoosePage, being: Vec3): boolean {
  const { patience, leftAlone, leftBehind } = PAGE_GATHERING;
  if (page.unseen < patience) return false;
  const away = distanceBetween(page.motion.at, being);
  return !page.hasLanded || away > leftBehind || (away > leftAlone && isOutOfReach(page));
}

function landed(page: LoosePage): LoosePage {
  const { pose, spread } = page.glide.after;
  return { ...page, stage: 'lying', hasLanded: true, calm: 0, spent: 0, paper: landedPaper(page.ground, pose, spread, page.motion) };
}

function settled(page: LoosePage, { isTouched, quickness }: LoosePaper, seconds: number): LoosePage {
  const { slower, seconds: calmFor, longest } = PAGE_GATHERING.settles;
  const spent = page.spent + seconds;
  const calm = isTouched && quickness < slower ? page.calm + seconds : 0;
  const isStill = !isAfloat(page.motion.at, page.bed) && (calm >= calmFor || (isTouched && spent > longest));
  return { ...page, spent, calm, stage: isStill ? 'still' : page.stage };
}

function layingOn(page: LoosePage, limbs: readonly Capsule[], seconds: number): LoosePage {
  const { ground, motion, glide } = page;
  const bed = bedUnder(ground, motion.at);
  const paper = steppedLoose(page.paper!, { ground, bed, gravity: gravityOf(ground, motion.at), limbs }, seconds);
  const { at, turn } = paper.pose;
  return settled({ ...page, bed, paper, motion: { at, turn, velocity: paper.velocity, spin: [0, 0, 0] }, glide: glidedTo(glide, paperLook(glide.after, paper)) }, paper, seconds);
}

const woken = (page: LoosePage, limbs: readonly Capsule[]): LoosePage => ({ ...page, stage: 'lying', calm: 0, spent: 0, paper: wokenPaper(page.paper!, page.ground, limbs) });

export function createPageGathering({ groundUnder, windAt, chance }: PageWorld): PageGathering {
  let state: GatheringState = { waiting: [], loose: [], flight: undefined, sinceLooked: 0 };
  let rigid = createRigidBodies();
  const bodies = new Map<string, BodyId>();
  const pageOf = (chapter: string): LoosePage | undefined => state.loose.find(({ placed }) => placed.chapter === chapter);

  const embodied = (page: LoosePage): BodyId => {
    const { placed: { chapter }, motion } = page;
    const known = bodies.get(chapter);
    if (known !== undefined) {
      rigid.place(known, motion);
      return known;
    }
    const land = landForPage(() => (pageOf(chapter) ?? page).ground, () => (pageOf(chapter) ?? page).bed);
    const body = rigid.add(pagePlan(motion, land));
    bodies.set(chapter, body);
    return body;
  };
  const disembodyAllBut = (moving: ReadonlySet<string>): void => {
    [...bodies].filter(([chapter]) => !moving.has(chapter)).forEach(([chapter, body]) => {
      rigid.remove(body);
      bodies.delete(chapter);
    });
  };
  const moving = (change: (page: LoosePage) => LoosePage): void => {
    if (state.loose.some(isOnTheMove)) state = { ...state, loose: state.loose.map((page) => (isOnTheMove(page) ? change(page) : page)) };
  };
  const company: Company = {
    enter: (shared) => {
      bodies.clear();
      rigid = shared;
    },
    act: ({ at: being }, seconds) => {
      disembodyAllBut(new Set(state.loose.filter(isOnTheMove).map(({ placed }) => placed.chapter)));
      moving((page) => {
        const bed = bedUnder(page.ground, page.motion.at);
        return { ...page, bed, motion: pushedByAir(page.motion, { ground: page.ground, windAt, being }, bed, seconds) };
      });
      state.loose.filter(isOnTheMove).forEach(embodied);
    },
    follow: () => moving((page) => ({ ...page, motion: rigid.motion(bodies.get(page.placed.chapter)!) })),
    heavies: () => [],
  };
  const letFall = (placed: PagePlaced, { ground: aimedAt, from }: PageSpot, view: PageView): void => {
    const standing = (): Vec3 => pageOf(placed.chapter)?.motion.at ?? from;
    const ground = groundUnder(standing);
    const start = fallThatLandsOn({ ground: aimedAt, from }, { ground, windAt }, chance);
    const motion = { ...start, at: raisedOutOfView(start.at, view) };
    const page: LoosePage = { placed, aimedAt, ground, bed: bedUnder(ground, motion.at), motion, glide: atRest(lookOf(motion)), paper: undefined, stage: 'entering', hasLanded: false, isHeld: false, unseen: 0, calm: 0, spent: 0 };
    state = { ...state, waiting: state.waiting.filter((each) => each !== placed), loose: [...state.loose, page] };
  };
  const spotFor = (placed: PagePlaced, being: Vec3, view: PageView): PageSpot | undefined => {
    const ground = groundUnder(() => being);
    const isApart = (spot: Vec3): boolean => state.loose.every(({ motion }) => distanceBetween(motion.at, spot) > PAGE_GATHERING.apart);
    return pageSpot(view, being, { floorAt: (direction) => ground.under(direction).radius, isDry: (spot) => isApart(spot) && !bedUnder(ground, spot).water, isFree: placed.isFree });
  };
  const lookForOne = (being: Vec3, view: PageView, seconds: number): void => {
    const sinceLooked = state.sinceLooked + seconds;
    const isDue = sinceLooked >= PAGE_GATHERING.looksEvery;
    state = { ...state, sinceLooked: isDue ? 0 : sinceLooked };
    if (!isDue || state.loose.some(({ hasLanded }) => !hasLanded)) return;
    for (const placed of state.waiting.filter(({ at }) => distanceBetween(at, being) < PAGE_GATHERING.comesWithin)) {
      const spot = spotFor(placed, being, view);
      if (spot) return letFall(placed, spot, view);
    }
  };
  const tend = (being: Vec3, view: PageView, seconds: number, limbsNow: () => readonly Capsule[]): void => {
    let asked: readonly Capsule[] | undefined;
    const limbs = (): readonly Capsule[] => (asked ??= limbsNow());
    const seen = state.loose.map((page) => {
      if (page.paper && isInReachOfPaper(page, being)) {
        const around = distanceBetween(page.motion.at, being) < PAGE_GATHERING.troddenWithin ? limbs() : [];
        if (page.stage === 'lying') return watched(layingOn(page, around, seconds), view, seconds);
        if (isStirred(page.paper, around)) return watched(layingOn(woken(page, around), around, seconds), view, seconds);
      }
      if (!isOnTheMove(page)) return watched({ ...page, glide: atRest(page.glide.after) }, view, seconds);
      const body = bodies.get(page.placed.chapter);
      const next = { ...page, glide: glidedTo(page.glide, easedLook(page.glide.after, page.motion, seconds)) };
      return watched(body !== undefined && rigid.isTouching(body) ? landed(next) : next, view, seconds);
    });
    const lost = seen.filter((page) => fallsAnew(page, being));
    state = { ...state, loose: seen.filter((page) => !lost.includes(page)), waiting: [...state.waiting, ...lost.map(({ placed }) => placed)] };
  };

  return {
    company,
    lay: (placed) => {
      if (!pageOf(placed.chapter)) state = { ...state, waiting: [...state.waiting.filter(({ chapter }) => chapter !== placed.chapter), placed] };
    },
    near: (being) => state.loose.find(({ stage, motion }) => stage !== 'entering' && distanceBetween(motion.at, being) < PAGE_GATHERING.reach)?.placed.chapter,
    gather: (chapter) => {
      const page = pageOf(chapter);
      if (!page || state.flight) return;
      state = { ...state, loose: state.loose.filter((each) => each !== page), flight: { chapter, from: page.glide.after, spent: 0, glide: page.glide } };
    },
    isFlying: () => state.flight !== undefined,
    step: (being, hold, view, seconds, limbs = () => []) => {
      tend(being, view, seconds, limbs);
      lookForOne(being, view, seconds);
      const flight = state.flight && flownOn(state.flight, hold, seconds);
      const hasArrived = flight !== undefined && flight.spent >= 1;
      state = { ...state, flight: hasArrived ? undefined : flight };
      return hasArrived ? flight.chapter : undefined;
    },
    shown: (eye, blend) => {
      const away = ({ motion }: LoosePage): number => distanceBetween(motion.at, eye);
      const nearest = [...state.loose].sort((a, b) => away(a) - away(b)).slice(0, PAGE_GATHERING.most - (state.flight ? 1 : 0));
      const flying = state.flight ? [asBook(state.flight.chapter, state.flight.glide, blend)] : [];
      return [...flying, ...nearest.map(({ placed, glide }) => asBook(placed.chapter, glide, blend))];
    },
    lying: () => state.loose.map(({ placed: { chapter }, motion: { at }, stage }) => ({ chapter, at, isStill: stage === 'still' })),
    waiting: () => state.waiting,
    keep: () => {
      const kept = state;
      return () => {
        state = kept;
      };
    },
  };
}
