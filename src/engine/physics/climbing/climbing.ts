/** @central The being that climbs, on a great living being, on a wall or under a roof: when climbing wakes, taking hold, climbing, resting, being shaken and letting go. From afar only one distance is measured; the bones and the hide of a great being are looked at once it is near, and only then. The body hangs on one spot of the hide, kept in the hide's own turn, so whatever that skin does the body does too, and the walker gets it back with the speed of the skin it left. Every beast comes in as a `Climbable`, and so does all standing stone; none is named here. Only a jump that meets a surface takes hold of it, and no key does; an edge that a jump can pull up onto is left to the walker. Whoever climbs from a wall onto a roof goes on the same way with the same key, though the view still looks at the wall. */
import type { Reached } from '../../anim/reaching.ts';
import { type Side, SIDES } from '../../body/anatomy.ts';
import { type Quaternion, rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { blendedTurn, joined, turnToBasis, undone } from '../../math/quaternion.ts';
import type { Restore } from '../../math/restore.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { createRng } from '../../rng/rng.ts';
import type { Climbable } from './climbable.ts';
import { type ClimbingBody, climbingPose, hipsOver } from './climbing-posture.ts';
import { gripAfter, gripAfterJolt, gripRested, isTiring, loadOnHands } from './grip.ts';
import type { Bones, Contact, Hide, Touched } from './hold.ts';
import { type Bearings, HOLDERS, type HeldSpot, type Holder, type Holds, holdsAt, spotOf, stepHolds } from './limbs.ts';
import { CLIMBING } from './plan.ts';
import { STONE_HOLDS } from './stone.ts';
import { isPushingOff } from '../leaping.ts';
import { gravityOf, type Ground, type WalkerState } from '../walker.ts';

export interface ClimbAsk {
  readonly ahead: number;
  readonly aside: number;
  readonly view: Vec3;
  readonly isFast: boolean;
  readonly leaps: boolean;
}

export interface JumpAsk {
  readonly jumps: boolean;
  readonly isOnFoot: boolean;
}

export const NO_CLIMB_ASK: Omit<ClimbAsk, 'view'> = { ahead: 0, aside: 0, isFast: false, leaps: false };

export interface ClimbReading {
  readonly on: string;
  readonly grip: number;
  readonly isShaking: boolean;
  readonly isTiring: boolean;
  readonly isStone: boolean;
  readonly carriedBy: Vec3;
}

export interface Climbed extends Reached {
  readonly walker: WalkerState;
  readonly hasJustTaken: boolean;
  readonly hasLeft: boolean;
  readonly effort: number;
}

export interface Climbing {
  readonly meet: (beings: readonly Climbable[]) => void;
  readonly isClimbing: () => boolean;
  readonly now: () => ClimbReading | null;
  readonly grip: () => number;
  readonly inReach: () => 'beast' | 'stone' | null;
  readonly attend: (walker: WalkerState, ask: JumpAsk, seconds: number, step: number) => void;
  readonly catches: (walker: WalkerState, isEdgeInReach: () => boolean) => boolean;
  readonly mount: (name: string, walker: WalkerState, seconds: number) => Vec3 | null;
  readonly climb: (walker: WalkerState, ask: ClimbAsk, land: Ground, seconds: number, step: number) => Climbed;
  readonly letGo: () => boolean;
  readonly abandon: () => void;
  readonly keep: () => Restore;
}

interface Near {
  readonly being: Climbable;
  readonly hide: Hide;
  readonly bones: Bones;
  readonly hand: Touched | null;
  readonly foot: Touched | null;
  readonly touches: number;
  readonly seconds: number;
}

interface Climb {
  readonly being: Climbable;
  readonly hide: Hide;
  readonly root: Contact;
  readonly holds: Holds;
  readonly heading: Vec3;
  readonly normal: Vec3;
  readonly slip: Vec3;
  readonly turn: Quaternion;
  readonly upright: number;
  readonly frees: Readonly<Record<Side, number>>;
  readonly stillFor: number;
  readonly settled: number;
  readonly clear: number;
  readonly onward: Vec3 | null;
  readonly speed: number;
  readonly lastAt: Vec3 | null;
  readonly velocity: Vec3 | null;
  readonly quickening: Vec3;
  readonly throwsAt: number;
  readonly calmAt: number;
  readonly hasPressed: boolean;
  readonly reading: ClimbReading;
}

const { reach: REACH, speed: SPEED, turns: TURNS, upright: UPRIGHT, body: BODY, grip: GRIP, leaves: LEAVES, hanging: HANGING, shakesOut: SHAKES_OUT, ground: GROUND, clears: CLEARS } = CLIMBING;
const STILL: Vec3 = [0, 0, 0];
const TEMPER_SEED = 11;
const toward = (value: number, goal: number, most: number): number => value + Math.max(-most, Math.min(most, goal - value));
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const nearing = (perSecond: number, seconds: number): number => 1 - Math.exp(-perSecond * seconds);
const shouldersOf = ({ position }: WalkerState): Vec3 => add(position, scale(normalize(position), REACH.shoulders));
const sweepOf = (walker: WalkerState, step: number): number => (walker.grounded ? 0 : length(velocityOf(walker)) * step);
const velocityOf = ({ position, forward, speed, fallSpeed }: WalkerState): Vec3 => sub(scale(forward, speed), scale(normalize(position), fallSpeed));

function turnedToward(from: Vec3, goal: Vec3, normal: Vec3, most: number): Vec3 {
  const apart = Math.atan2(dot(normal, cross(from, goal)), dot(from, goal));
  return normalize(tangentPart(rotateAround(from, normal, toward(0, apart, most)), normal));
}

const levelled = (direction: Vec3, normal: Vec3, otherwise: Vec3): Vec3 => {
  const flat = tangentPart(direction, normal);
  return length(flat) > 1e-3 ? normalize(flat) : normalize(tangentPart(otherwise, normal));
};

function frameTurn(normal: Vec3, up: Vec3, heading: Vec3, upright: number): Quaternion {
  const y = normalize(mix(heading, up, upright));
  const z = levelled(mix(scale(normal, -1), heading, upright), y, scale(normal, -1));
  return turnToBasis(cross(y, z), y, z);
}

function facingOf(turn: Quaternion, up: Vec3): Vec3 {
  const [along, facing] = [rotateByQuaternion(turn, [0, 1, 0]), rotateByQuaternion(turn, [0, 0, 1])];
  return levelled(sub(facing, scale(along, dot(facing, up))), up, along);
}

function roomFor(hide: Hide, hips: Vec3, along: Vec3, normal: Vec3): number {
  const isFree = (out: number): boolean => !CLEARS.heights.some((height) => hide.isInside(add(hips, add(scale(along, height), scale(normal, out)))));
  for (let pushes = 0; pushes < CLEARS.most; pushes++) if (isFree(pushes * CLEARS.by)) return pushes * CLEARS.by;
  return CLEARS.most * CLEARS.by;
}

export function createClimbing(stone: Climbable | null = null): Climbing {
  let known: readonly Climbable[] = [];
  let sinceFelt = 0;
  let near: Near | null = null;
  let climb: Climb | null = null;
  let grip = 1;
  let sinceLeft: number = REACH.catchesAfter;
  let tempers = 0;
  let isLettingGo = false;
  let isJumping = false;

  const calmFor = ({ nature }: Climbable): number => {
    if (!nature.temper) return Infinity;
    const [least, most] = nature.calm;
    tempers += 1;
    return mixed(least, most, createRng(TEMPER_SEED + tempers)());
  };

  const nearestTo = (at: Vec3, seconds: number): Climbable | null => {
    let [best, gap]: [Climbable | null, number] = [null, CLIMBING.wakesWithin];
    for (const being of known) {
      if (!being.isAwake()) continue;
      const away = distanceBetween(being.middle(seconds), at) - being.metres * being.nature.reach;
      if (away < gap) [best, gap] = [being, away];
    }
    return best;
  };

  const begin = (being: Climbable, hide: Hide, bones: Bones, root: Touched, walker: WalkerState, seconds: number): void => {
    const up = normalize(root.at);
    const heading = levelled(Math.abs(dot(root.normal, up)) > UPRIGHT.full ? walker.forward : up, root.normal, walker.forward);
    const upright = 0;
    const turn = frameTurn(root.normal, up, heading, upright);
    const inSkin = undone(root.turn);
    isLettingGo = false;
    climb = {
      being, hide, root: root.contact, upright, frees: { L: 0, R: 0 }, stillFor: 0, settled: 0, clear: 0, onward: null, speed: 0, lastAt: null, velocity: null, quickening: STILL, slip: STILL, hasPressed: true,
      holds: holdsAt(hide, bones, { root, ahead: heading, aside: cross(root.normal, heading), velocity: STILL, upright }),
      heading: rotateByQuaternion(inSkin, heading),
      normal: rotateByQuaternion(inSkin, root.normal),
      turn: joined(inSkin, turn),
      throwsAt: seconds + calmFor(being), calmAt: -Infinity,
      reading: { on: being.name, grip, isShaking: false, isTiring: true, isStone: being === stone, carriedBy: STILL },
    };
  };

  const left = (walker: WalkerState, at: Vec3, velocity: Vec3): WalkerState => {
    const up = normalize(at);
    const along = tangentPart(velocity, up);
    const speed = length(along);
    return { ...walker, position: at, forward: speed > 0.3 ? scale(along, 1 / speed) : walker.forward, speed, fallSpeed: -dot(velocity, up), grounded: false, jumpHeld: true };
  };

  return {
    meet: (all) => {
      known = all;
    },
    isClimbing: () => climb !== null,
    now: () => climb && climb.reading,
    grip: () => grip,
    inReach: () => (climb === null && near?.hand && sinceLeft >= REACH.catchesAfter ? (near.being === stone ? 'stone' : 'beast') : null),
    attend: (walker, { jumps, isOnFoot }, seconds, step) => {
      sinceLeft += step;
      isJumping = walker.grounded ? isPushingOff(walker.leap) || (jumps && walker.blocked) : jumps || (isOnFoot && isJumping);
      grip = gripRested(grip, step);
      const beast = nearestTo(walker.position, seconds);
      const hidden = beast?.hide.grow();
      const being = hidden ? beast : stone;
      sinceFelt += 1;
      if (being === stone && near?.being === stone && walker.grounded && sinceFelt < STONE_HOLDS.feelsEvery) return;
      sinceFelt = 0;
      const hide = hidden ?? stone?.hide.grow();
      if (!being || !hide) {
        near = null;
        return;
      }
      const bones = being.bones(seconds);
      const sweep = sweepOf(walker, step);
      const hand = hide.nearest(shouldersOf(walker), REACH.arms + sweep, bones, walker.forward);
      near = { being, hide, bones, hand, touches: (walker.blocked ? REACH.arms : REACH.touches) + sweep, foot: walker.grounded || being.nature.isGround ? null : hide.nearest(walker.position, REACH.lands + sweep, bones, walker.forward), seconds };
    },
    catches: (walker, isEdgeInReach) => {
      if (climb || !near || sinceLeft < REACH.catchesAfter || (walker.grounded && !walker.blocked)) return false;
      const { being, hide, bones, hand, foot, touches } = near;
      const lands = foot && dot(foot.normal, normalize(foot.at)) > REACH.landsOn && walker.fallSpeed > 0 ? foot : null;
      const isMet = isJumping && hand !== null && distanceBetween(hand.at, shouldersOf(walker)) < touches && !(being.nature.isGround && isEdgeInReach());
      const held = lands ?? (isMet ? hand : null);
      if (!held) return false;
      isJumping = false;
      grip = gripAfterJolt(grip, walker.fallSpeed);
      begin(being, hide, bones, held, walker, near.seconds);
      return true;
    },
    mount: (name, walker, seconds) => {
      const being = known.find((each) => each.name === name);
      if (!being?.isAwake()) return null;
      const perch = being.perch(seconds);
      if (!perch) return null;
      grip = 1;
      begin(being, perch.hide, perch.bones, perch.root, walker, seconds);
      return perch.root.at;
    },
    climb: (walker, ask, land, seconds, step) => {
      const before = climb!;
      const { being, hide } = before;
      const bones = being.bones(seconds);
      const here = before.root.nowOn(bones);
      const up = normalize(here.at);
      const gravity = gravityOf(land, here.at);
      const outOf = (local: Vec3): Vec3 => rotateByQuaternion(here.turn, local);

      const carriedBy = before.lastAt ? sub(here.at, before.lastAt) : STILL;
      const felt = before.lastAt ? scale(carriedBy, 1 / step) : null;
      const velocity = felt && mix(before.velocity ?? felt, felt, nearing(GRIP.feels, step));
      const quickening = velocity && before.velocity ? scale(sub(velocity, before.velocity), 1 / step) : STILL;

      const isThrown = seconds >= before.throwsAt;
      const { temper } = being.nature;
      if (isThrown && temper) being.stir(temper, seconds);
      const calmAt = isThrown && temper ? seconds + temper.lasts : before.calmAt;
      const isShaking = seconds < calmAt;

      const held = HOLDERS.map((holder) => spotOf(before.holds[holder], bones, 0).normal);
      const normal = normalize(mix(outOf(before.normal), normalize(held.reduce(add, scale(here.normal, 2))), nearing(TURNS.normal, step)));
      const level = dot(normal, up);
      const hangs = Math.max(0, -level);
      const isHanging = level < HANGING.from;
      const steep = Math.sqrt(Math.max(0, 1 - level * level));
      const wants = Math.min(isShaking ? UPRIGHT.shaken : 1, smoothstep(UPRIGHT.from, UPRIGHT.full, level));
      const upright = toward(before.upright, wants, TURNS.upright * step);

      const seen = levelled(add(scale(up, CLIMBING.uphill * steep), ask.view), normal, outOf(before.heading));
      const carried = before.onward && levelled(outOf(before.onward), normal, seen);
      const isOwnWay = isHanging && carried !== null && dot(carried, seen) < HANGING.aligned;
      const ahead = isOwnWay ? carried : seen;
      const wish = add(scale(ahead, ask.ahead), scale(cross(ahead, normal), ask.aside));
      const isMoving = length(wish) > 1e-3;
      const way = isMoving ? normalize(wish) : STILL;
      const pace = Math.min(1, length(wish)) * (isShaking ? SPEED.shaken : grip < GRIP.tires ? SPEED.spent : 1) * mixed(ask.isFast ? SPEED.wallFast : SPEED.wall, ask.isFast ? SPEED.backFast : SPEED.back, upright) * mixed(1, SPEED.roof, hangs);
      const facesIt = Math.max(SPEED.turning, dot(way, levelled(outOf(before.heading), normal, up)));
      const speed = toward(before.speed, isMoving ? pace * mixed(1, facesIt, upright) : 0, SPEED.quickens * step);
      const floor = land.under(up).radius;
      const isLow = length(here.at) < floor + CLIMBING.stepsOffBelow && level < UPRIGHT.from;
      const movesDown = dot(way, up) < 0;
      const stepsOff = isLow && isMoving && movesDown;
      const moved = scale(way, isLow && movesDown ? 0 : speed * step);
      const next = isMoving ? hide.beside(here, moved, REACH.wider, bones) : null;
      const jump = next ? sub(sub(next.at, here.at), moved) : STILL;
      const root = next && length(jump) < hide.farthestJump ? next : here;
      const isBlocked = isMoving && root === here;
      const isStill = !isMoving || isBlocked;
      const stillFor = isStill ? before.stillFor + step : 0;
      const settled = toward(before.settled, isStill && !isShaking ? 1 : 0, BODY.settles * step);

      const goal = steep > CLIMBING.steepFrom ? up : isMoving && !isBlocked ? way : outOf(before.heading);
      const heading = turnedToward(levelled(outOf(before.heading), normal, up), levelled(goal, normal, outOf(before.heading)), normal, TURNS.heading * step);
      const slip = scale(root === here ? outOf(before.slip) : sub(outOf(before.slip), jump), 1 - nearing(TURNS.slip, step));
      const turn = blendedTurn([joined(here.turn, before.turn), frameTurn(normal, up, heading, upright)], [1 - nearing(TURNS.frame, step), nearing(TURNS.frame, step)]);
      const aside = cross(normal, heading);
      const bearings: Bearings = { root, ahead: heading, aside, velocity: isBlocked ? STILL : scale(way, speed), upright };
      const holds = stepHolds(before.holds, hide, bones, bearings, step);
      const spots = Object.fromEntries(HOLDERS.map((holder) => [holder, spotOf(holds[holder], bones, holder.startsWith('foot') ? CLIMBING.feet.lift : 0, normal)])) as Record<Holder, HeldSpot>;

      const load = loadOnHands({ up, normal, gravity, quickening, footing: being.nature.footing });
      const shakesOut = stillFor > SHAKES_OUT.after && grip < SHAKES_OUT.below && !isTiring(load) && !isShaking && upright < UPRIGHT.freesHands;
      grip = gripAfter(grip, load, { isMoving: !isStill, isFast: ask.isFast, isShaking, shakesOut }, step);
      const tired: Side = Math.floor(stillFor / SHAKES_OUT.every) % 2 === 0 ? 'R' : 'L';
      const frees = Object.fromEntries(SIDES.map((side) => [side, toward(before.frees[side], upright > UPRIGHT.freesHands || (shakesOut && side === tired) ? 1 : 0, UPRIGHT.freesPerSecond * step)])) as Record<Side, number>;
      const loose = { turn, at: add(root.at, slip) };
      const hips = hipsOver({ frame: loose, up, normal, ahead: heading, aside, upright, settled, spots });
      const clear = before.clear + (roomFor(hide, hips, rotateByQuaternion(turn, [0, 1, 0]), normal) - before.clear) * nearing(CLEARS.perSecond, step);
      const frame = { turn, at: add(loose.at, scale(normal, clear)) };
      const body: ClimbingBody = { frame, up, normal, ahead: heading, aside, upright, frees, hangs, settled, shaken: shakesOut ? stillFor : 0, speed: isBlocked ? 0 : speed, spots };
      const reached = climbingPose(body);
      const position = sub(hipsOver(body), scale(up, BODY.hips));
      const climber: WalkerState = {
        ...walker, position, forward: facingOf(turn, up), speed: body.speed, fallSpeed: 0, grounded: true, blocked: false, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, air: 0, airJumps: 0, jumpHeld: true, landing: null, pitch: 0,
      };
      const inSkin = undone(root.turn);
      const reading: ClimbReading = { on: being.name, grip, isShaking, isTiring: isTiring(load), isStone: being.nature.isGround, carriedBy };
      climb = {
        being, hide, root: root.contact, holds, upright, frees, stillFor, settled, clear, onward: isMoving ? rotateByQuaternion(inSkin, ahead) : null, speed, velocity, quickening, throwsAt: isThrown ? calmAt + calmFor(being) : before.throwsAt, calmAt, reading,
        lastAt: root.at, heading: rotateByQuaternion(inSkin, heading), normal: rotateByQuaternion(inSkin, normal), slip: rotateByQuaternion(inSkin, slip), turn: joined(inSkin, turn), hasPressed: ask.leaps,
      };

      const hasJustTaken = before.lastAt === null;
      const stands = being.nature.isGround && level > GROUND.stands && upright > GROUND.upright;
      const slips = grip <= 0 || isLettingGo;
      const leaps = ask.leaps && !before.hasPressed;
      const feet = stands ? scale(normalize(position), Math.max(length(position), land.under(normalize(position)).radius, length(root.at))) : position;
      if (!slips && !leaps && !stepsOff && !stands) return { ...reached, walker: climber, hasJustTaken, hasLeft: false, effort: Math.min(1, load * (isMoving ? 0.6 : 0.35) + (isShaking ? 0.3 : 0)) };
      const pushed = leaps ? add(add(scale(normal, LEAVES.leaps.out * (1 - upright)), scale(up, LEAVES.leaps.up)), scale(way, LEAVES.leaps.ahead)) : scale(normal, stepsOff || stands ? 0 : LEAVES.slips);
      const leaves = add(velocity ?? STILL, add(scale(way, body.speed * upright), pushed));
      climb = null;
      near = null;
      sinceLeft = 0;
      return { ...reached, walker: left(climber, feet, leaves), hasJustTaken, hasLeft: true, effort: 0.5 };
    },
    letGo: () => {
      isLettingGo = climb !== null;
      return isLettingGo;
    },
    abandon: () => {
      [climb, near, sinceLeft, isJumping] = [null, null, 0, false];
    },
    keep: () => {
      const kept = { near, climb, grip, sinceLeft, tempers, isLettingGo, isJumping };
      return () => ({ near, climb, grip, sinceLeft, tempers, isLettingGo, isJumping } = kept);
    },
  };
}
