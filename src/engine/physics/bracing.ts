/** @central A hand put against the land so that the body does not fall. The legs say when: `legStrain` is how differently the two knees must bend to stand on the ground as it lies here. It is told from the lie of the ground and never from the stride, so a step cannot call for a hand. The walls say so too, any wall that stands within easy reach (`tight-places.ts`), but only to a body that stands or creeps: one that walks lets its hands slide along whatever stands upright beside it (`brushing.ts`) and plants them only where the ground lies back. On a slope one hand is enough; between walls each hand takes its own. A hand that already lies well against something stays there and bears. Otherwise whoever is called looks round the shoulder a few glances at a time for a place that a palm can push against, takes the one that asks least of the arm, and keeps that very point until the arm can no longer hold it; then it steps on to the next, as a foot does. Everything is judged from where the shoulder would be if the body did not lean onto the hand, so leaning never changes what the hand decides. `support` says how far the weight goes over to the hand and where it bears, for the balance of the body. `searchFor` knows only a root, a frame and a reach, so another limb can look for its hold in the same way. BRACING holds the measures of a grown person; `createBracing` takes any others, and the build of the body, so every body can brace in its own way. */
import { type Carriage, leanOnSlope, SQUARE_ON } from '../anim/gait.ts';
import { settleAt, stepSecondOrder, type SecondOrder } from '../anim/second-order.ts';
import { standingFrame } from '../anim/dodging.ts';
import { type Build, FIGURE, sideSign, SIDES, type Side } from '../body/anatomy.ts';
import { toLocal, toWorld, type Frame } from '../body/frames.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, dot, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';
import { feltRound, OPEN_ROUND, squeezeFelt, type TightPlaces } from './tight-places.ts';
import type { SurfacePoint as Felt } from './surface.ts';
import type { Feeling, TouchSource, TouchWish } from './touching.ts';
import type { Ground, WalkerState } from './walker.ts';

const DEGREE = Math.PI / 180;

type SurfacePoint = Pick<Felt, 'at' | 'normal'>;

export const BRACING = {
  strain: { calls: 55, eases: 40, full: 85, probe: 0.2, settles: { frequency: 1, damping: 1, response: 0 } },
  squeeze: { calls: 0.6, eases: 0.3 },
  plantsBetweenWalls: { startsBelow: 0.45, keepsBelow: 0.7 },
  keepsFor: 0.6,
  fastest: 3,
  steepestWay: 2,
  looks: { around: [0, 22, 42, 62, 75], up: [5, -30, -58], glances: 3 },
  arm: { nearest: 0.13, easy: 0.42, farthest: 0.54 },
  wants: { aheadPerOut: 0.6, foldedWithin: 0.2, aheadMost: 0.12, noRoomFor: { elbowsWithin: 0.14, ahead: 0.42 }, aheadPerSpeed: 0.24, up: 0.05 },
  cares: { distance: 1, folding: 0.3, stretching: 1.5, ahead: 1, up: 0.35, facing: 0.35 },
  asksAtMost: 1,
  leastFacing: 0.18,
  leastLyingBackWalking: 0.42,
  letsGo: { behind: { most: 0.32, perOut: 1.6, nearest: 0.2 }, inward: -0.06, stretched: 1.04, miss: 0.06, holdsOnFor: 0.18, restsFor: 0.8, restsWalking: 0, shuns: { within: 0.14, last: 3 } },
  shoulders: { frequency: 1.4, damping: 1, response: 0 },
  leans: { armsLength: 0.5, shoulderMoves: 1.45, aside: 0.3, ahead: 0.14, walking: 0.6, rightsItself: 5 },
  landsIn: 0.34,
  fingers: { out: 0.5, up: 1, ahead: 0.45 },
  press: 0.35,
} as const satisfies Record<string, number | object>;

export type BracingMeasures = Loosened<typeof BRACING>;

export interface Support {
  readonly bears: readonly Vec3[];
  readonly lean: Vec3;
}

export interface StandsOn {
  readonly footing: Pick<Ground, 'under'>;
  readonly isAble: boolean;
  readonly carriage?: Carriage;
}

export interface Bracing extends TouchSource {
  readonly stand: (walker: WalkerState, around: StandsOn, seconds: number) => Support | null;
}

export interface SearchFrom {
  readonly root: Vec3;
  readonly frame: Frame;
  readonly outward: number;
  readonly speed: number;
  readonly measures: BracingMeasures;
}

interface Found extends SurfacePoint {
  readonly cost: number;
}

interface Call {
  readonly isOn: boolean;
  readonly since: number;
}

interface Arm {
  readonly plant: SurfacePoint | null;
  readonly chosenFor: number;
  readonly lean: Vec3;
  readonly missedFor: number;
  readonly hasHeld: boolean;
  readonly rests: number;
  readonly glance: number;
  readonly best: Found | null;
  readonly shuns: readonly Vec3[];
}

type EachSide<Value> = Readonly<Record<Side, Value>>;

interface State {
  readonly carriage: Carriage;
  readonly strain: SecondOrder;
  readonly round: TightPlaces;
  readonly shoulders: SecondOrder;
  readonly legs: Call;
  readonly walls: EachSide<Call>;
  readonly arms: EachSide<Arm>;
}

const FREE_ARM: Arm = { plant: null, chosenFor: 0, lean: [0, 0, 0], missedFor: 0, hasHeld: false, rests: 0, glance: 0, best: null, shuns: [] };
const UNCALLED: Call = { isOn: false, since: Infinity };
const atEase = ({ limb }: Build): State => ({ carriage: SQUARE_ON, strain: settleAt([0, 0, 0]), round: OPEN_ROUND, shoulders: settleAt([limb.shoulderHalfWidth, 0, 0]), legs: UNCALLED, walls: { L: UNCALLED, R: UNCALLED }, arms: { L: FREE_ARM, R: FREE_ARM } });
const looksOf = ({ looks }: BracingMeasures): readonly Vec3[] => looks.around.flatMap((around) => looks.up.map((up): Vec3 => [Math.cos(around * DEGREE) * Math.cos(up * DEGREE), Math.sin(up * DEGREE), Math.sin(around * DEGREE) * Math.cos(up * DEGREE)]));
const farthestLook = ({ arm, leans }: BracingMeasures): number => arm.farthest + leans.aside * leans.shoulderMoves;
const clampBetween = (least: number, most: number, value: number): number => Math.max(least, Math.min(most, value));
const clamp = (value: number, most: number): number => clampBetween(-most, most, value);

export function kneesApart(rise: number, { limb: { thigh, shin } }: Build = FIGURE): number {
  return (2 * Math.acos(Math.max(0, 1 - Math.abs(rise) / (thigh + shin)))) / DEGREE;
}

interface Lie {
  readonly strain: number;
  readonly slope: number;
}

export function legStrain({ position, forward }: Pick<WalkerState, 'position' | 'forward'>, footing: Pick<Ground, 'under'>, { strain: { probe } }: BracingMeasures = BRACING, build: Build = FIGURE): Lie {
  const { right, forward: ahead } = standingFrame(position, forward);
  const heightAt = (along: Vec3, metres: number): number => footing.under(normalize(add(position, scale(along, metres)))).radius;
  const gradeAlong = (along: Vec3): number => (heightAt(along, probe) - heightAt(along, -probe)) / (2 * probe);
  const slope = gradeAlong(ahead);
  return { strain: kneesApart(Math.hypot(slope, gradeAlong(right)) * 2 * build.limb.hipHalfWidth, build), slope };
}

const seenFrom = ({ root, frame, outward }: SearchFrom, point: Vec3): Vec3 => {
  const [across, up, ahead] = toLocal(frame, sub(point, root));
  return [across * outward, up, ahead];
};

export function leanOnto(from: SearchFrom, at: Vec3): Vec3 {
  const { leans } = from.measures;
  const [out, up, ahead] = seenFrom(from, at);
  const flat = Math.hypot(out, ahead);
  const within = Math.sqrt(Math.max(0, leans.armsLength ** 2 - up ** 2));
  const metres = Math.max(0, flat - within) / leans.shoulderMoves / Math.max(1e-6, flat);
  const settled = Math.max(0, 1 - from.speed / leans.walking);
  return [clamp(out * metres, leans.aside) * from.outward, 0, clamp(ahead * metres, leans.ahead) * settled];
}

function reachLeft(from: SearchFrom, at: Vec3): number {
  const leaned = scale(toWorld(from.frame, leanOnto(from, at)), from.measures.leans.shoulderMoves);
  return distanceBetween(at, add(from.root, leaned));
}

export function costOf(from: SearchFrom, { at, normal }: SurfacePoint): number {
  const { arm, wants, cares, leastFacing, leastLyingBackWalking, leans } = from.measures;
  const [out, up, ahead] = seenFrom(from, at);
  const away = Math.hypot(out, up, ahead);
  const facing = dot(normal, normalize(sub(from.root, at)));
  const isForSliding = from.speed > leans.walking && dot(normal, from.frame.up) < leastLyingBackWalking;
  if (isForSliding || away < arm.nearest || reachLeft(from, at) > arm.farthest || facing < leastFacing || out < 0) return Infinity;
  const beside = clampBetween(0, wants.aheadMost, (out - wants.foldedWithin) * wants.aheadPerOut);
  const wanted = (out < wants.noRoomFor.elbowsWithin ? wants.noRoomFor.ahead : beside) + wants.aheadPerSpeed * from.speed;
  return cares.distance * Math.max(0, away - arm.easy) + cares.folding * Math.max(0, arm.easy - away) + cares.stretching * Math.max(0, away - arm.farthest) + cares.ahead * Math.abs(ahead - wanted) + cares.up * Math.abs(up - wants.up) + cares.facing * (1 - facing);
}

export function searchFor(from: SearchFrom, looks: readonly Vec3[], feel: Feeling['feel'], isShunned: (point: SurfacePoint) => boolean = () => false): Found | null {
  const { root, frame, outward } = from;
  return looks.reduce<Found | null>((best, [out, up, ahead]) => {
    const felt = feel(root, toWorld(frame, [out * outward, up, ahead]), farthestLook(from.measures));
    const cost = felt && !isShunned(felt) ? costOf(from, felt) : Infinity;
    return felt && cost < (best?.cost ?? Infinity) ? { at: felt.at, normal: felt.normal, cost } : best;
  }, null);
}

export function isBeyondHolding(from: SearchFrom, at: Vec3): boolean {
  const { arm, letsGo: { behind, inward, stretched } } = from.measures;
  const [out, , ahead] = seenFrom(from, at);
  const holdsBehind = Math.max(0, Math.min(behind.most, (out - behind.nearest) * behind.perOut));
  return ahead < -holdsBehind || out < inward || reachLeft(from, at) > arm.farthest * stretched;
}

function fingersOnward({ normal }: SurfacePoint, { frame, outward, measures }: SearchFrom): Vec3 {
  const { out, up, ahead } = measures.fingers;
  return normalize(tangentPart(toWorld(frame, [out * outward, up, ahead]), normal));
}

const other = (side: Side): Side => (side === 'L' ? 'R' : 'L');
const eachSide = <Value>(make: (side: Side) => Value): EachSide<Value> => ({ L: make('L'), R: make('R') });

function heard({ isOn, since }: Call, value: number, { calls, eases }: { readonly calls: number; readonly eases: number }, keepsFor: number, isAble: boolean, seconds: number): Call {
  const isNow = isAble && (isOn ? value > eases || since < keepsFor : value > calls);
  return { isOn: isNow, since: isNow === isOn ? since + seconds : 0 };
}

export function createBracing(measures: BracingMeasures = BRACING, build: Build = FIGURE): Bracing {
  const { belly, shoulderL, shoulderR } = build.rest;
  const bellyToShoulders = sub(mix(shoulderL, shoulderR, 0.5), belly);
  const looks = looksOf(measures);
  const lookingFor = (glance: number, seconds: number): number => Math.ceil((looks.length - glance) / measures.looks.glances) * seconds;
  let state = atEase(build);
  const change = (next: Partial<State>): void => {
    state = { ...state, ...next };
  };
  const changeArm = (side: Side, next: Partial<Arm>): void => change({ arms: { ...state.arms, [side]: { ...state.arms[side], ...next } } });

  const facingFrame = ({ position, forward }: WalkerState): Frame => standingFrame(position, rotateAround(forward, normalize(position), state.carriage.turned));

  const fromShoulder = (walker: WalkerState, side: Side): SearchFrom => {
    const { carriage } = state;
    const lean = leanOnSlope(clamp(state.strain.value[1], 1), carriage);
    const bent = rotateAround(rotateAround(bellyToShoulders, [1, 0, 0], lean), [0, 0, 1], -carriage.aslant);
    const shoulder = add(add(sub(belly, [0, carriage.sunk, 0]), bent), scale(state.shoulders.value, sideSign(side)));
    const frame = facingFrame(walker);
    return { root: add(walker.position, toWorld(frame, shoulder)), frame, outward: sideSign(side), speed: walker.speed, measures };
  };

  const shoulderIn = (seconds: number, walker: WalkerState, side: Side): SearchFrom => {
    const now = fromShoulder(walker, side);
    const alongTheGround = add(walker.forward, scale(now.frame.up, clamp(state.strain.value[1], measures.steepestWay)));
    return { ...now, root: add(now.root, scale(alongTheGround, walker.speed * seconds)) };
  };

  const isCalled = (side: Side): boolean => state.walls[side].isOn || (state.legs.isOn && state.arms[other(side)].plant === null);

  const listen = (walker: WalkerState, { footing, isAble: isFree }: StandsOn, seconds: number): void => {
    const isAble = isFree && Math.abs(walker.speed) < measures.fastest;
    const lie = isAble ? legStrain(walker, footing, measures, build) : { strain: 0, slope: 0 };
    const strain = stepSecondOrder(state.strain, measures.strain.settles, [lie.strain, lie.slope, 0], seconds);
    const squeeze = squeezeFelt(state.round);
    const { startsBelow, keepsBelow } = measures.plantsBetweenWalls;
    const isSlow = (side: Side): boolean => Math.abs(walker.speed) < (state.walls[side].isOn ? keepsBelow : startsBelow);
    const walls = eachSide((side) => heard(state.walls[side], squeeze[side], measures.squeeze, measures.keepsFor, isAble && isSlow(side), seconds));
    change({ strain, legs: heard(state.legs, strain.value[0], measures.strain, measures.keepsFor, isAble, seconds), walls });
    SIDES.forEach((side) => {
      if (isCalled(side)) changeArm(side, { rests: Math.max(0, state.arms[side].rests - seconds) });
      else changeArm(side, FREE_ARM);
    });
  };

  const feelsShoulders = ({ pose, walker, seconds }: Feeling): void => {
    const across = toLocal(facingFrame(walker), scale(sub(pose.shoulderR, pose.shoulderL), 0.5));
    change({ shoulders: stepSecondOrder(state.shoulders, measures.shoulders, across, seconds) });
  };

  const needsPlace = (side: Side, { walker, held, isFree, seconds }: Feeling): boolean => {
    const { plant, chosenFor, missedFor, hasHeld, lean, shuns } = state.arms[side];
    if (!plant) return true;
    const { miss, holdsOnFor, restsFor, restsWalking } = measures.letsGo;
    const isWalking = walker.speed > measures.leans.walking;
    const touch = held(`hand${side}`);
    const hasArrived = touch !== null && touch.share >= 1 && !touch.isStepping;
    const isMissing = hasArrived && touch.miss > miss;
    const judgedIn = Math.max(lookingFor(0, seconds), measures.landsIn - chosenFor);
    const isBeyond = isBeyondHolding(shoulderIn(judgedIn, walker, side), plant.at);
    const missed = isMissing || (isBeyond && hasHeld) ? missedFor + seconds : 0;
    const isLost = (isMissing && !hasHeld && !isWalking) || missed > holdsOnFor || !isFree(`hand${side}`);
    changeArm(side, isLost ? { ...FREE_ARM, lean, rests: isWalking ? restsWalking : restsFor, shuns: [plant.at, ...shuns].slice(0, measures.letsGo.shuns.last) } : { chosenFor: chosenFor + seconds, missedFor: missed, hasHeld: hasHeld || (hasArrived && !isMissing) });
    return isLost || isMissing || isBeyond;
  };

  const keepsWhereItLies = (side: Side, { walker, held }: Feeling): Found | null => {
    const touch = held(`hand${side}`);
    if (!touch || touch.purpose === 'brace' || touch.share < 1 || touch.isStepping || touch.miss > measures.letsGo.miss) return null;
    const from = shoulderIn(0, walker, side);
    const cost = costOf(from, touch);
    return cost === Infinity || isBeyondHolding(from, touch.at) ? null : { at: touch.at, normal: touch.normal, cost };
  };

  const looksRound = (side: Side, { walker, feel, isFree, seconds }: Feeling): Found | null => {
    const { glance, best, rests, shuns } = state.arms[side];
    if (rests > 0 || !isFree(`hand${side}`)) return null;
    const from = shoulderIn(measures.landsIn + lookingFor(glance, seconds), walker, side);
    const next = glance + measures.looks.glances;
    const found = searchFor(from, looks.slice(glance, next), feel, ({ at }) => shuns.some((shunned) => distanceBetween(shunned, at) < measures.letsGo.shuns.within));
    const better = found && found.cost < (best?.cost ?? Infinity) ? found : best;
    const isDone = next >= looks.length;
    changeArm(side, isDone ? { glance: 0, best: null } : { glance: next, best: better });
    return isDone && better && (state.legs.isOn || better.cost < measures.asksAtMost) && !isBeyondHolding(from, better.at) ? better : null;
  };

  const plantWhatWasFound = (found: EachSide<Found | null>): void => {
    const sides = [...SIDES].sort((a, b) => (found[a]?.cost ?? Infinity) - (found[b]?.cost ?? Infinity));
    sides.forEach((side) => {
      if (found[side] && isCalled(side)) changeArm(side, { plant: found[side], chosenFor: 0, missedFor: 0, hasHeld: false });
    });
  };

  const wishFor = (side: Side, plant: SurfacePoint, walker: WalkerState): TouchWish => {
    const { calls, full } = measures.strain;
    const asked = Math.max(smoothstep(calls, full, state.strain.value[0]), smoothstep(measures.squeeze.calls, 1, squeezeFelt(state.round)[side]));
    return { limb: `hand${side}`, at: plant.at, normal: plant.normal, fingers: fingersOnward(plant, fromShoulder(walker, side)), purpose: 'brace', press: measures.press + (1 - measures.press) * asked };
  };

  return {
    stand: (walker, around, seconds) => {
      change({ carriage: around.carriage ?? SQUARE_ON });
      listen(walker, around, seconds);
      SIDES.forEach((side) => {
        const { plant } = state.arms[side];
        const lean = plant ? leanOnto(fromShoulder(walker, side), plant.at) : scale(state.arms[side].lean, Math.exp(-measures.leans.rightsItself * seconds));
        changeArm(side, { lean });
      });
      const { L, R } = state.arms;
      const bears = [L, R].flatMap(({ plant }) => (plant ? [plant.at] : []));
      return SIDES.some(isCalled) ? { bears, lean: rotateAround(add(L.lean, R.lean), [0, 1, 0], state.carriage.turned) } : null;
    },
    wishes: (feeling) => {
      feelsShoulders(feeling);
      change({ round: feltRound(state.round, feeling) });
      const found = eachSide((side) => (isCalled(side) && needsPlace(side, feeling) ? (keepsWhereItLies(side, feeling) ?? looksRound(side, feeling)) : null));
      plantWhatWasFound(found);
      return SIDES.flatMap((side) => {
        const { plant } = state.arms[side];
        return plant ? [wishFor(side, plant, feeling.walker)] : [];
      });
    },
    carry: (passage: Passage) => {
      const beyond = <Point extends SurfacePoint>(point: Point | null): Point | null => point && { ...point, at: passage.point(point.at), normal: normalize(passage.direction(point.normal)) };
      change({ arms: eachSide((side) => ({ ...state.arms[side], plant: beyond(state.arms[side].plant), best: beyond(state.arms[side].best) })) });
    },
    keep: (): Restore => {
      const kept = state;
      return () => {
        state = kept;
      };
    },
  };
}
