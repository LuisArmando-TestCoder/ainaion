/** @central The being that climbs, on a great living being, on a wall or under a roof: when climbing wakes, taking hold, climbing, resting, being shaken and letting go. From afar only one distance is measured; the bones and the hide of a great being are looked at once it is near, and only then. The body hangs on one spot of the hide, kept in the hide's own turn, so whatever that skin does the body does too, and the walker gets it back with the speed of the skin it left. Every beast comes in as a `Climbable`, and so does all standing stone; none is named here. Only a jump that meets a surface takes hold of it, and no key does; an edge that a jump can pull up onto is left to the walker. Whoever climbs from a wall onto a roof goes on the same way with the same key, though the view still looks at the wall. */
import { carriedOver, difference, type Difference } from '../../anim/carried-over.ts';
import type { Reached } from '../../anim/reaching.ts';
import { type BodyPose, bySide, type BySide, type Side } from '../../body/anatomy.ts';
import type { Capsule } from '../../math/capsule.ts';
import { type Quaternion, rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { blendedTurn, joined, turnToBasis, undone } from '../../math/quaternion.ts';
import type { Restore } from '../../math/restore.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { type Sprung, sprungToward } from '../../mappings/rigging/index.ts';
import { createRng } from '../../rng/rng.ts';
import type { Climbable } from './climbable.ts';
import { type BodyHang, hipsUnder, restingHang, stepHang } from './body-hang.ts';
import { type ClimbingBody, climbingPose, hipsOver } from './climbing-posture.ts';
import { gripAfter, gripAfterJolt, gripRested, isTiring, loadOnHands, strainOn } from './grip.ts';
import type { Bones, Contact, Hide, Touched } from './hold.ts';
import { type Flight, flightOffset, flownOn, flyingSpots, landingVelocity, leapCost, plannedLeap } from './leaping-on.ts';
import { type Bearings, HOLDERS, type HeldSpot, type Holder, type Holds, holdsAt, spotOf, stepHolds } from './limbs.ts';
import { CLIMBING, type Zone } from './plan.ts';
import { STONE_HOLDS } from './stone.ts';
import { caughtLoose, controlAt, hangsAt, stepLoose } from './looseness.ts';
import { createHungBody, everywhere, type HideBeneath, type InMotion, jointVelocities, withHandsAt } from '../hung-body.ts';
import { isPushingOff } from '../leaping.ts';
import type { Impact } from '../ragdoll.ts';
import { createRigidBodies, type Embodied } from '../rigid-bodies.ts';
import type { RigidStep } from '../rigid/index.ts';
import { floorUnder } from '../surface.ts';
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
  readonly zone: Zone;
  readonly isTensing: boolean;
  readonly isShaking: boolean;
  readonly isTiring: boolean;
  readonly isStone: boolean;
  readonly carriedBy: Vec3;
  readonly swings: number;
  readonly upright: number;
  readonly coat: number | null;
}

export interface Climbed extends Reached {
  readonly walker: WalkerState;
  readonly hasJustTaken: boolean;
  readonly hasLeft: boolean;
  readonly isLoose: boolean;
  readonly goesLimp: boolean;
  readonly impacts: readonly Impact[];
  readonly effort: number;
}

export interface Climbing extends Embodied {
  readonly meet: (beings: readonly Climbable[]) => void;
  readonly isClimbing: () => boolean;
  readonly now: () => ClimbReading | null;
  readonly limbs: () => readonly Capsule[];
  readonly grip: () => number;
  readonly inReach: () => 'beast' | 'stone' | null;
  readonly attend: (walker: WalkerState, ask: JumpAsk, seconds: number, step: number) => void;
  readonly catches: (walker: WalkerState, isEdgeInReach: () => boolean) => boolean;
  readonly grabs: (walker: WalkerState, moving: InMotion, asks: boolean, seconds: number, step: number) => boolean;
  readonly isLoose: () => boolean;
  readonly mount: (name: string, walker: WalkerState, seconds: number) => Vec3 | null;
  readonly climb: (walker: WalkerState, ask: ClimbAsk, land: Ground, seconds: number, step: number, moving: InMotion) => Climbed;
  readonly follow: (step: RigidStep) => void;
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

interface PullsIn {
  readonly gap: Difference;
  readonly hands: BySide<Vec3>;
  readonly spent: number;
  readonly within: number;
  readonly metres: number;
}

interface Climb {
  readonly being: Climbable;
  readonly hide: Hide;
  readonly root: Contact;
  readonly holds: Holds;
  readonly heading: Vec3;
  readonly normal: Vec3;
  readonly slip: Vec3;
  readonly drawnIn: Sprung<Vec3> | null;
  readonly loose: number;
  readonly pullsIn: PullsIn | null;
  readonly turn: Quaternion;
  readonly upright: number;
  readonly rests: BodyHang;
  readonly stillFor: number;
  readonly settled: number;
  readonly clear: number;
  readonly onward: Vec3 | null;
  readonly speed: number;
  readonly lastAt: Vec3 | null;
  readonly velocity: Vec3 | null;
  readonly quickening: Vec3;
  readonly zone: Zone;
  readonly throwsAt: number;
  readonly shakesAt: number;
  readonly calmAt: number;
  readonly hasPressed: boolean;
  readonly gathers: number;
  readonly aim: Vec3 | null;
  readonly flight: Flight | null;
  readonly reading: ClimbReading;
}

const { reach: REACH, speed: SPEED, turns: TURNS, upright: UPRIGHT, body: BODY, grip: GRIP, leaves: LEAVES, hanging: HANGING, shakesOut: SHAKES_OUT, ground: GROUND, clears: CLEARS, leaps: LEAPS, loose: LOOSE, grabs: GRABS } = CLIMBING;
const STILL: Vec3 = [0, 0, 0];

function pullingIn(hangs: BodyPose, wanted: BodyPose): PullsIn {
  const metres = distanceBetween(hangs.pelvis, wanted.pelvis);
  return { gap: difference(hangs, wanted), hands: bySide((side) => sub(hangs[`hand${side}`], wanted[`hand${side}`])), spent: 0, within: LOOSE.pullsIn.least + LOOSE.pullsIn.perMetre * metres, metres };
}

const AROUND = [0, Math.PI, Math.PI / 2, -Math.PI / 2] as const;
const ARRIVED: Sprung<Vec3> = { value: STILL, speed: STILL };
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
  let hung = createHungBody(createRigidBodies());
  let reachesFor = 0;
  let restsFor = 0;

  const calmFor = ({ nature }: Climbable, zone: Zone): number => {
    if (!nature.moods) return Infinity;
    const [least, most] = nature.moods[zone].calm;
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

  const begin = (being: Climbable, hide: Hide, bones: Bones, root: Touched, walker: WalkerState, seconds: number, drawnIn: Sprung<Vec3> | null, loose = caughtLoose(length(velocityOf(walker)))): void => {
    const up = normalize(root.at);
    const heading = levelled(Math.abs(dot(root.normal, up)) > UPRIGHT.full ? walker.forward : up, root.normal, walker.forward);
    const upright = 0;
    const turn = frameTurn(root.normal, up, heading, upright);
    const inSkin = undone(root.turn);
    const zone = being.zoneOf(root.contact.bone);
    isLettingGo = false;
    climb = {
      being, hide, root: root.contact, upright, rests: restingHang(up), stillFor: 0, settled: 0, clear: 0, onward: null, speed: 0, lastAt: null, velocity: null, quickening: STILL, slip: STILL, drawnIn, hasPressed: true, gathers: 0, aim: null, flight: null, loose, pullsIn: null,
      holds: holdsAt(hide, bones, { root, ahead: heading, aside: cross(root.normal, heading), velocity: STILL, upright }),
      heading: rotateByQuaternion(inSkin, heading),
      normal: rotateByQuaternion(inSkin, root.normal),
      turn: joined(inSkin, turn),
      zone, throwsAt: seconds + calmFor(being, zone), shakesAt: -Infinity, calmAt: -Infinity,
      reading: { on: being.name, grip, zone, isTensing: false, isShaking: false, isTiring: true, isStone: being === stone, carriedBy: STILL, swings: 0, upright, coat: null },
    };
  };

  const touchedRound = (at: Vec3, velocity: Vec3, step: number, seconds: number): Omit<Near, 'foot' | 'touches' | 'hand'> & { readonly hand: Touched } | null => {
    const beast = nearestTo(at, seconds);
    const [up, within] = [normalize(at), REACH.arms + length(velocity) * step];
    const ahead = levelled(velocity, up, anyPerpendicular(up));
    for (const being of [beast, stone]) {
      const hide = being?.hide.grow();
      if (!being || !hide) continue;
      const bones = being.bones(seconds);
      const felt = (being === stone ? AROUND : [0]).flatMap((angle) => hide.nearest(at, within, bones, rotateAround(ahead, up, angle)) ?? []);
      const [hand] = felt.sort((a, b) => distanceBetween(a.at, at) - distanceBetween(b.at, at));
      if (hand) return { being, hide, bones, hand, seconds };
    }
    return null;
  };

  const shownAs = (reached: Reached, before: Climb, loose: number, { land, moving, hide, isFlying, normal, step }: { readonly land: Ground; readonly moving: InMotion; readonly hide: HideBeneath | null; readonly isFlying: boolean; readonly normal: Vec3; readonly step: number }): { readonly pose: BodyPose; readonly pullsIn: PullsIn | null; readonly isOwn: boolean } => {
    const { pose: wanted } = reached;
    const hanging = { wanted, control: controlAt(loose), moving, hide };
    const wasHanging = hung.isHanging();
    if (!isFlying && hangsAt(loose, wasHanging)) {
      if (!wasHanging) hung.begin(hanging, step);
      return { pose: hung.hang(hanging, land, step), pullsIn: null, isOwn: true };
    }
    const hangs = wasHanging ? hung.hang(hanging, land, step) : null;
    hung.end();
    const began = hangs && pullingIn(hangs, wanted);
    const pullsIn = began ?? (before.pullsIn && { ...before.pullsIn, spent: before.pullsIn.spent + step });
    if (!pullsIn || pullsIn.spent >= pullsIn.within) return { pose: wanted, pullsIn: null, isOwn: false };
    const left = 1 - smoothstep(0, pullsIn.within, pullsIn.spent);
    const bowed = scale(normal, LOOSE.pullsIn.bowsOut * pullsIn.metres * Math.sin(Math.PI * left));
    const pose = everywhere(carriedOver(wanted, pullsIn.gap, left), (at) => add(at, bowed));
    return { pose: withHandsAt(pose, bySide((side) => add(wanted[`hand${side}`], scale(pullsIn.hands[side], left))), moving.shown, step), pullsIn, isOwn: true };
  };

  const left = (walker: WalkerState, at: Vec3, velocity: Vec3): WalkerState => {
    const up = normalize(at);
    const along = tangentPart(velocity, up);
    const speed = length(along);
    return { ...walker, position: at, forward: speed > 0.3 ? scale(along, 1 / speed) : walker.forward, speed, fallSpeed: -dot(velocity, up), grounded: false, jumpHeld: true };
  };

  return {
    enter: (rigid) => {
      hung.end();
      hung = createHungBody(rigid);
    },
    follow: (step) => hung.follow(step),
    isLoose: () => hung.isHanging(),
    meet: (all) => {
      known = all;
    },
    isClimbing: () => climb !== null,
    now: () => climb && climb.reading,
    limbs: () => climb?.being.limbs() ?? [],
    grip: () => grip,
    inReach: () => (climb === null && near?.hand && sinceLeft >= REACH.catchesAfter ? (near.being === stone ? 'stone' : 'beast') : null),
    attend: (walker, { jumps, isOnFoot }, seconds, step) => {
      sinceLeft += step;
      isJumping = walker.grounded ? isPushingOff(walker.leap) || (jumps && walker.blocked) : walker.hold === null && (jumps || (isOnFoot && isJumping));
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
      begin(being, hide, bones, held, walker, near.seconds, null);
      return true;
    },
    grabs: (walker, moving, asks, seconds, step) => {
      restsFor = Math.max(0, restsFor - step);
      reachesFor = Math.max(0, reachesFor - step);
      if (asks && restsFor === 0) [reachesFor, restsFor] = [GRABS.lasts, GRABS.lasts + GRABS.rests];
      if (climb || reachesFor === 0) return false;
      const { shown } = moving;
      const velocity = jointVelocities(moving, step).pelvis;
      const found = touchedRound(mix(shown.shoulderL, shown.shoulderR, 0.5), velocity, step, seconds);
      if (!found) return false;
      reachesFor = 0;
      grip = gripAfterJolt(grip, length(velocity));
      begin(found.being, found.hide, found.bones, found.hand, walker, seconds, null, 1);
      return true;
    },
    mount: (name, walker, seconds) => {
      const being = known.find((each) => each.name === name);
      if (!being?.isAwake()) return null;
      const perch = being.perch(seconds);
      if (!perch) return null;
      grip = 1;
      begin(being, perch.hide, perch.bones, perch.root, walker, seconds, ARRIVED);
      return perch.root.at;
    },
    climb: (walker, ask, land, seconds, step, moving) => {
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
      const zone = being.zoneOf(before.root.bone);
      const mood = being.nature.moods?.[zone];
      const hasThrown = isThrown && mood !== undefined;
      if (hasThrown) being.stir(mood.temper, seconds, mood.lifts ? before.root.bone : null);
      being.notices(mood?.watches ? here.at : null);
      const shakesAt = hasThrown ? seconds + mood.temper.tenses : before.shakesAt;
      const calmAt = hasThrown ? shakesAt + mood.temper.lasts : before.calmAt;
      const isTensing = seconds < shakesAt;
      const isShaking = !isTensing && seconds < calmAt;
      const nextThrow = hasThrown ? calmAt + calmFor(being, zone) : zone === before.zone ? before.throwsAt : Math.min(before.throwsAt, Math.max(calmAt, seconds) + calmFor(being, zone));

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
      const isOnBack = before.upright >= LEAPS.onBack;
      const isGathering = ask.leaps && before.loose < LOOSE.leapsBelow && !isOnBack && before.flight === null && (before.gathers > 0 || !before.hasPressed);
      const gathers = isGathering ? Math.min(1, before.gathers + step / LEAPS.gathersIn) : 0;
      const aim = isMoving ? way : before.aim && outOf(before.aim);
      const hasSprung = !ask.leaps && before.gathers > 0;
      const leap = hasSprung && aim ? plannedLeap(hide, bones, { here, way: aim, gathers: before.gathers, hangs }) : null;
      const flight = leap ? { ...leap.flight, holds: before.holds } : before.flight && flownOn(before.flight, step);
      const isFlying = flight !== null;
      const holdsStill = isGathering || isFlying;
      const swings = hung.isHanging() ? length(sub(hung.velocity().pelvis, velocity ?? STILL)) : 0;
      const shaken = stepLoose(before.loose, { gravity, quickening, braces: !isMoving, upright: before.upright, swings }, step);
      const loose = flight?.share === 1 ? Math.max(shaken, caughtLoose(length(landingVelocity(flight, here, bones)))) : shaken;
      const speed = toward(before.speed, isMoving && !holdsStill ? pace * (1 - loose) * mixed(1, facesIt, upright) : 0, SPEED.quickens * step);
      const floor = floorUnder(land, up);
      const mayStep = isMoving && !holdsStill;
      const isLow = length(here.at) < floor + CLIMBING.stepsOffBelow && level < UPRIGHT.from;
      const movesDown = dot(way, up) < 0;
      const stepsOff = isLow && mayStep && movesDown;
      const moved = scale(way, isLow && movesDown ? 0 : speed * step);
      const steppedTo = (step: Vec3): Touched | null => {
        const next = hide.beside(here, step, REACH.wider, bones);
        return next && length(sub(sub(next.at, here.at), step)) < hide.farthestJump ? next : null;
      };
      const detours = length(moved) > 0 ? TURNS.detours : [0];
      const next = mayStep ? detours.reduce<Touched | null>((found, turn) => found ?? steppedTo(rotateAround(moved, normal, turn)), null) : null;
      const jump = next ? sub(sub(next.at, here.at), moved) : STILL;
      const root = leap?.to ?? next ?? here;
      const isBlocked = mayStep && root === here;
      const isStill = !mayStep || isBlocked;
      const stillFor = isStill ? before.stillFor + step : 0;
      const settled = toward(before.settled, isStill && !isShaking ? 1 : 0, BODY.settles * step);

      const goal = steep > CLIMBING.steepFrom ? up : isMoving && !isBlocked ? way : outOf(before.heading);
      const heading = turnedToward(levelled(outOf(before.heading), normal, up), levelled(goal, normal, outOf(before.heading)), normal, TURNS.heading * step);
      const slip = scale(root === here || leap ? outOf(before.slip) : sub(outOf(before.slip), jump), 1 - nearing(TURNS.slip, step));
      const turn = blendedTurn([joined(here.turn, before.turn), frameTurn(normal, up, heading, upright)], [1 - nearing(TURNS.frame, step), nearing(TURNS.frame, step)]);
      const aside = cross(normal, heading);
      const bearings: Bearings = { root, ahead: heading, aside, velocity: isBlocked ? STILL : scale(way, speed), upright };
      const holds = leap ? holdsAt(hide, bones, bearings) : isFlying ? before.holds : stepHolds(before.holds, hide, bones, bearings, step);
      const flown = flight ? flightOffset(flight, root, normal, bones) : STILL;
      const spots = flight ? flyingSpots(flight, root, holds, add(root.at, flown), bones) : Object.fromEntries(HOLDERS.map((holder) => [holder, spotOf(holds[holder], bones, holder.startsWith('foot') ? CLIMBING.feet.lift : 0, normal)])) as Record<Holder, HeldSpot>;

      const coat = being.coatAt(root.contact.rest.at);
      const load = loadOnHands({ up, normal, gravity, quickening, footing: being.nature.footing * (1 - loose) }) * strainOn(coat);
      const shakesOut = stillFor > SHAKES_OUT.after && grip < SHAKES_OUT.below && !isTiring(load) && !isShaking && !holdsStill && !hung.isHanging() && upright < UPRIGHT.freesHands;
      if (leap) grip = Math.max(0, grip - leapCost(before.gathers));
      grip = isFlying ? grip : gripAfter(grip, load, { isMoving: !isStill, isFast: ask.isFast, isShaking, shakesOut }, step);
      const tired: Side = Math.floor(stillFor / SHAKES_OUT.every) % 2 === 0 ? 'R' : 'L';
      const rests = stepHang(before.rests, { up, normal, aside, gravity, quickening, upright, spots, lets: shakesOut ? tired : null }, step);
      const under = hipsUnder(rests, { ahead: heading, aside });
      const unsettled = { turn, at: add(add(root.at, slip), flown) };
      const hips = add(hipsOver({ frame: unsettled, up, normal, ahead: heading, aside, upright, settled, gathers, spots }), under);
      const clear = isFlying ? before.clear : before.clear + (roomFor(hide, hips, rotateByQuaternion(turn, [0, 1, 0]), normal) - before.clear) * nearing(CLEARS.perSecond, step);
      const frame = { turn, at: add(unsettled.at, scale(normal, clear)) };
      const body: ClimbingBody = { frame, up, normal, ahead: heading, aside, upright, frees: rests.frees, hangs, settled, gathers, rests, speed: isBlocked ? 0 : speed, spots, hips: add(hipsOver({ frame, up, normal, ahead: heading, aside, upright, settled, gathers, spots }), under) };
      const wanted = climbingPose(body);
      const hideBeneath = being.nature.isGround ? null : { at: root.at, normal, turn: turnToBasis(aside, heading, cross(aside, heading)) };
      const { pose, pullsIn, isOwn } = shownAs(wanted, before, loose, { land, moving, hide: hideBeneath, isFlying, normal, step });
      const reached = { pose, hands: wanted.hands };
      const hangsAt = sub(isOwn ? pose.pelvis : body.hips, scale(up, BODY.hips));
      const drawnIn = sprungToward(before.drawnIn ?? { value: sub(walker.position, hangsAt), speed: velocityOf(walker) }, STILL, BODY.drawsIn, step);
      const position = add(hangsAt, drawnIn.value);
      const climber: WalkerState = {
        ...walker, position, forward: facingOf(turn, up), speed: body.speed, fallSpeed: 0, grounded: true, blocked: false, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, air: 0, airJumps: 0, jumpHeld: true, landing: null, pitch: 0,
      };
      const inSkin = undone(root.turn);
      const reading: ClimbReading = { on: being.name, grip, zone, isTensing, isShaking, isTiring: isTiring(load), isStone: being.nature.isGround, carriedBy, swings: loose, upright, coat };
      climb = {
        being, hide, root: root.contact, holds, drawnIn, upright, loose, pullsIn, gathers, flight: flight && flight.share < 1 ? flight : null, aim: isGathering && aim ? rotateByQuaternion(inSkin, aim) : null, rests, stillFor, settled, clear, onward: isMoving ? rotateByQuaternion(inSkin, ahead) : null, speed, velocity, quickening, zone, throwsAt: nextThrow, shakesAt, calmAt, reading,
        lastAt: root.at, heading: rotateByQuaternion(inSkin, heading), normal: rotateByQuaternion(inSkin, normal), slip: rotateByQuaternion(inSkin, slip), turn: joined(inSkin, turn), hasPressed: ask.leaps,
      };

      const hasJustTaken = before.lastAt === null;
      const stands = being.nature.isGround && level > GROUND.stands && upright > GROUND.upright && Math.abs(length(root.at) - land.under(normalize(root.at)).radius) < GROUND.within;
      const slips = (grip <= 0 && !isFlying) || isLettingGo;
      const leaps = !isFlying && (isOnBack ? ask.leaps && !before.hasPressed : hasSprung);
      const feet = stands ? scale(normalize(position), Math.max(length(position), land.under(normalize(position)).radius, length(root.at))) : position;
      if (!slips && !leaps && !stepsOff && !stands) return { ...reached, walker: climber, hasJustTaken, hasLeft: false, isLoose: isOwn, goesLimp: false, impacts: hung.impacts(), effort: Math.min(1, load * (isMoving ? 0.6 : 0.35) + (isShaking ? 0.3 : 0)) };
      const strength = mixed(LEAVES.leaps.least, 1, isOnBack ? 1 : before.gathers);
      const pushed = leaps ? scale(add(add(scale(normal, LEAVES.leaps.out * (1 - upright)), scale(up, LEAVES.leaps.up)), scale(aim ?? STILL, LEAVES.leaps.ahead)), strength) : scale(normal, stepsOff || stands ? 0 : LEAVES.slips);
      const leaves = add(velocity ?? STILL, add(scale(way, body.speed * upright), pushed));
      being.notices(null);
      const goesLimp = hung.isHanging() && loose > LOOSE.goesLimpFrom;
      hung.end();
      climb = null;
      near = null;
      sinceLeft = 0;
      isJumping = leaps && aim !== null;
      return { ...reached, walker: left(climber, feet, leaves), hasJustTaken, hasLeft: true, isLoose: goesLimp, goesLimp, impacts: [], effort: 0.5 };
    },
    letGo: () => {
      isLettingGo = climb !== null;
      return isLettingGo;
    },
    abandon: () => {
      climb?.being.notices(null);
      hung.end();
      [climb, near, sinceLeft, isJumping] = [null, null, 0, false];
    },
    keep: () => {
      const kept = { near, climb, grip, sinceLeft, tempers, isLettingGo, isJumping, reachesFor, restsFor };
      const hangAgain = hung.keep();
      return () => {
        ({ near, climb, grip, sinceLeft, tempers, isLettingGo, isJumping, reachesFor, restsFor } = kept);
        hangAgain();
      };
    },
  };
}
