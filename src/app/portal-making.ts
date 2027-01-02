/** @central The power to make portals, once the pink tree has given it. One press opens an entrance in front of the being; while the being stands before it, the ways are turned through and the round mouth shows each one live; walking in crosses, and there is nothing to confirm. One pair stands at a time. A press beside it closes it, a press elsewhere moves the entrance, and it closes by itself once left far behind. Nothing changes while the being or the camera is passing through, and a portal with somebody else in it waits for them, though never longer than `waitsFor`, so nobody can keep it from its maker. */
import { distanceBetween, type Vec3 } from '../engine/math/index.ts';
import { type Footing, footOf, inDoorway, isInUse, type Maker, type Portal, portalBefore, type PortalPair, PORTAL, turnedToward } from '../engine/world/index.ts';
import type { PortalKeep } from './portal-keep.ts';
import { type FoundWay, type Way, WAYS } from './ways.ts';

export const PORTAL_MAKING = { opensIn: 0.8, closesIn: 0.4, blinksTo: 0.25, blinksIn: 0.16, reach: 9.5, closesWithin: 7.8, leftBehind: 45, waysApart: 40, lastApart: 12, waitsFor: 3, saysFor: 6, greetsFor: 14 } as const;

export type PortalHelp = 'none' | 'given' | 'choose' | 'no-room' | 'soon' | 'not-yet';

export interface Asked {
  readonly toggles: boolean;
  readonly turns: number;
  readonly picks: Way | undefined;
}

export interface MakerNow extends Maker {
  readonly mayAct: boolean;
  readonly isPassing: boolean;
}

export interface MakingWorld {
  readonly footingAt: (place: Vec3) => Footing;
  readonly others: () => readonly Portal[];
  readonly isClear: (from: Vec3, to: Vec3) => boolean;
  readonly ready: () => ReadonlyMap<FoundWay, Portal>;
  readonly keep: PortalKeep;
}

export interface PortalMaking {
  readonly isOwned: () => boolean;
  readonly give: () => void;
  readonly placeBefore: (maker: Maker) => Portal | undefined;
  readonly canLead: (near: Portal) => boolean;
  readonly open: (near: Portal | undefined) => void;
  readonly step: (maker: MakerNow, asked: Asked, seconds: number) => void;
  readonly pair: () => PortalPair | null;
  readonly offered: () => readonly Way[];
  readonly chosen: () => Way | undefined;
  readonly isChoosing: () => boolean;
  readonly help: () => PortalHelp;
}

interface Opened {
  readonly near: Portal;
  readonly before: Portal | undefined;
  readonly way: Way;
  readonly far: Portal;
}

export function createPortalMaking({ footingAt, others, isClear, ready, keep }: MakingWorld): PortalMaking {
  const saved = keep.read();
  let isOwned = saved !== undefined;
  let entrance = saved?.entrance;
  let favourite = saved?.way;
  let opened: Opened | undefined;
  let next: Opened | 'nothing' | undefined;
  let openness = 0;
  let isClosing = false;
  let waited = 0;
  let isChoosing = false;
  let help: PortalHelp = 'none';
  let saysFor = 0;

  const say = (words: PortalHelp, seconds: number = PORTAL_MAKING.saysFor): void => {
    [help, saysFor] = [words, seconds];
  };
  const farOf = (way: Way, near: Portal, before: Portal | undefined): Portal | undefined => {
    const far = way === 'last' ? before : ready().get(way);
    const apart = way === 'last' ? PORTAL_MAKING.lastApart : PORTAL_MAKING.waysApart;
    return far && distanceBetween(far.origin, near.origin) > apart ? far : undefined;
  };
  const waysFrom = (near: Portal, before: Portal | undefined): readonly Way[] => WAYS.filter((way) => farOf(way, near, before));
  const lead = (near: Portal, before: Portal | undefined, way: Way): Opened | undefined => {
    const far = farOf(way, near, before);
    return far && { near, before, way, far };
  };
  const remember = (): void => keep.write({ entrance, way: favourite });
  const turnTo = (way: Way): void => {
    if (!opened || opened.way === way) return;
    next = lead(opened.near, opened.before, way) ?? next;
    favourite = way;
    remember();
  };
  const open = (near: Portal | undefined): void => {
    if (!near) return say('no-room');
    const ways = waysFrom(near, entrance);
    const way = ways.find((each) => each === favourite) ?? ways.find((each) => each !== 'last') ?? ways[0];
    if (!way) return say('soon');
    const made = lead(near, entrance, way)!;
    [entrance, favourite] = [near, way];
    remember();
    if (opened) next = made;
    else [opened, openness] = [made, 0];
    if (help !== 'given') say('choose');
  };
  const metresTo = (portal: Portal, being: Vec3): number => distanceBetween(footOf(portal), being);
  const placeBefore = (maker: Maker): Portal | undefined => portalBefore(maker, footingAt(maker.feet), others(), isClear);
  const press = (maker: Maker): void => {
    if (!isOwned) return say('not-yet');
    const isBeside = opened && Math.min(metresTo(opened.near, maker.feet), metresTo(opened.far, maker.feet)) < PORTAL_MAKING.closesWithin;
    if (!isBeside) return open(placeBefore(maker));
    next = 'nothing';
    say('none');
  };
  const waitsForOthers = (company: readonly Vec3[], seconds: number): boolean => {
    if (isClosing || !opened || !isInUse(opened, company)) return false;
    waited += seconds;
    return waited < PORTAL_MAKING.waitsFor;
  };
  const breathe = (company: readonly Vec3[], seconds: number): void => {
    if (!opened) return;
    if (next === undefined) {
      openness = Math.min(1, openness + seconds / PORTAL_MAKING.opensIn);
      return;
    }
    if (waitsForOthers(company, seconds)) return;
    isClosing = true;
    const isSamePlace = next !== 'nothing' && next.near === opened.near;
    const [floor, takes] = isSamePlace ? [PORTAL_MAKING.blinksTo, PORTAL_MAKING.blinksIn] : [0, PORTAL_MAKING.closesIn];
    openness = Math.max(floor, openness - seconds / takes);
    if (openness > floor) return;
    [opened, next, isClosing, waited] = [next === 'nothing' ? undefined : next, undefined, false, 0];
  };
  return {
    isOwned: () => isOwned,
    give: () => {
      if (isOwned) return;
      isOwned = true;
      remember();
      say('given', PORTAL_MAKING.greetsFor);
    },
    placeBefore,
    canLead: (near) => waysFrom(near, entrance).length > 0,
    open,
    step: (maker, { toggles, turns, picks }, seconds) => {
      saysFor -= seconds;
      if (saysFor <= 0) help = 'none';
      if (maker.isPassing) {
        isChoosing = false;
        if (next === undefined) breathe([], seconds);
        return;
      }
      if (toggles && maker.mayAct) press(maker);
      const isLeft = opened && Math.min(metresTo(opened.near, maker.feet), metresTo(opened.far, maker.feet)) > PORTAL_MAKING.leftBehind;
      if (isLeft) next = 'nothing';
      isChoosing = maker.mayAct && opened !== undefined && next !== 'nothing' && metresTo(opened.near, maker.feet) < PORTAL_MAKING.reach && !isIn(opened.near, waistOf(maker.feet));
      if (isChoosing && opened) {
        if (picks) turnTo(picks);
        else if (turns !== 0) turnTo(turned(waysFrom(opened.near, opened.before), typeof next === 'object' ? next.way : opened.way, turns));
      }
      breathe(maker.company ?? [], seconds);
    },
    pair: () => {
      const state = { openness, isClosing };
      return opened ? { near: { ...opened.near, ...state }, far: { ...opened.far, ...state } } : null;
    },
    offered: () => (opened ? waysFrom(opened.near, opened.before) : []),
    chosen: () => (typeof next === 'object' ? next.way : opened?.way),
    isChoosing: () => isChoosing,
    help: () => help,
  };
}

const isIn = (portal: Portal, waist: Vec3): boolean => inDoorway(turnedToward(portal, waist), waist);

function waistOf(feet: Vec3): Vec3 {
  const share = 1 + PORTAL.walkerMiddle / Math.sqrt(feet[0] * feet[0] + feet[1] * feet[1] + feet[2] * feet[2]);
  return [feet[0] * share, feet[1] * share, feet[2] * share];
}

function turned(ways: readonly Way[], from: Way, by: number): Way {
  return ways[(ways.indexOf(from) + by + ways.length) % ways.length] ?? from;
}
