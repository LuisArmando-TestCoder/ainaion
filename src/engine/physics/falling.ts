/** @central The being in free fall. It begins when a drop is long and still has far to go, and ends just before the ground, where the walker takes the body back with the speed and the lean it has. Asked nothing, the being falls as a body falls: it turns its belly to the wind and is held up by the air on its arms and legs. Asked to steer, it leans, and the lean carries it. Once it has fallen for a while with time to spare, the moves of AIR_MOVES open. FREE_FALLING holds every number of this. */
import { anglesOf, centred, type FallShapeName, movedAngles, type PartAngles, settledShape, shapedBody, type ShapeSprings, shownAngles, stepShape } from '../anim/falling-shapes.ts';
import { LANDINGS } from '../anim/landings.ts';
import { type BodyPose, SIDES, type Side } from '../body/anatomy.ts';
import { ARM_TURNS, armTurns, type ArmTurns, placedArm, withinRange } from '../body/arm-joints.ts';
import { palmDrawn } from '../body/skinning.ts';
import { blendedHands, EASY_HANDS, type HandsPose, OPEN_HANDS } from '../body/hands.ts';
import { frameOf } from '../body/frames.ts';
import { massCentre } from '../body/mass-centre.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { joined, NO_TURN, turnToBasis, undone } from '../math/quaternion.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { AIR } from '../world/air.ts';
import type { Passage } from '../world/portal.ts';
import { AIR_MOVES, type AirMoveName, alongMove, type Flow, flownClean, AIR_FLOW, moveFor, NO_FLOW, roundsFor, waited } from './air-moves.ts';
import type { AirLoad } from './body-drag.ts';
import { isInside } from './entering.ts';
import { type FallingBody, heaviness, stepFreeFall, turnedApart, turnedPose, twistFrom, yieldingLimbs } from './free-fall.ts';
import { gravityOf, type Ground, swimming, type WalkerState } from './walker.ts';

const DEGREE = Math.PI / 180;

export const FREE_FALLING = {
  begins: { fallSpeed: 8, landsIn: 1.7, atOnce: { fallSpeed: 1.2, landsIn: 6 } },
  handsBack: 0.35,
  steepestHill: 2,
  arms: { eases: 18, fastest: 9 },
  stands: 0.97,
  uprights: { from: 1.9, to: 1.1 },
  opens: { after: 3, landsIn: 4 },
  startsMoveWith: 3.2,
  givesUpAt: 1.7,
  pitch: { flat: 90 * DEGREE, dives: 116 * DEGREE, arrow: 177 * DEGREE, brakes: 58 * DEGREE, upright: 0 },
  bank: 34 * DEGREE,
  turnsPerSecond: 1.1,
  gripsFully: 900,
  leansPerSecond: 2.4,
  offCourse: 0.75,
  quickensBy: 0.7,
  arrives: 0.12,
  dive: { landsIn: 0.95, pitch: 150 * DEGREE, tips: 1.9, grips: 0.85, opensUntil: 1.3, closesFrom: 1.1, enters: 0.02 },
  steersBy: { arms: 0.0016, legs: 0.0009, most: 0.34 },
} as const;

export interface FallAsk {
  readonly bank: number;
  readonly pitch: number;
  readonly arrow: boolean;
  readonly performs: boolean;
  readonly twists: boolean;
  readonly stands?: boolean;
}

export const NO_FALL_ASK: FallAsk = { bank: 0, pitch: 0, arrow: false, performs: false, twists: false };

export interface Performing {
  readonly name: AirMoveName;
  readonly rounds: number;
  readonly turned: number;
  readonly pace: number;
}

export interface FallReading {
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly turn: Quaternion;
  readonly press: number;
  readonly density: number;
  readonly above: number;
  readonly landsIn: number;
  readonly seconds: number;
  readonly pitch: number;
  readonly isOpen: boolean;
  readonly performing: Performing | null;
  readonly flow: Flow;
}

export interface Fell {
  readonly pose: BodyPose;
  readonly hands: HandsPose;
  readonly walker: WalkerState;
  readonly hasArrived: boolean;
  readonly effort: number;
}

export interface Falling {
  readonly isFalling: () => boolean;
  readonly now: () => FallReading | null;
  readonly flow: () => Flow;
  readonly leavesGround: (walker: WalkerState, body: BodyPose, land: Ground) => boolean;
  readonly dive: (walker: WalkerState, land: Ground) => boolean;
  readonly footing: () => Vec3;
  readonly fall: (walker: WalkerState, ask: FallAsk, wind: Vec3, land: Ground, seconds: number) => Fell;
  readonly carry: (passage: Passage) => void;
  readonly abandon: () => void;
  readonly keep: () => Restore;
}

interface FallState {
  readonly body: FallingBody;
  readonly heading: Vec3;
  readonly pitch: number;
  readonly bank: number;
  readonly springs: ShapeSprings;
  readonly shape: BodyPose;
  readonly loads: readonly AirLoad[];
  readonly press: number;
  readonly density: number;
  readonly twist: Vec3;
  readonly quickening: number;
  readonly seconds: number;
  readonly landsIn: number;
  readonly above: number;
  readonly performing: Performing | null;
  readonly isHeld: boolean;
  readonly arms: Arms;
  readonly isDiving: boolean;
}

const isPast = ({ fallSpeed, leap }: WalkerState, least: { readonly fallSpeed: number; readonly landsIn: number }): boolean => fallSpeed >= least.fallSpeed && leap.landsIn >= least.landsIn;
export const isLongDrop = (walker: WalkerState): boolean => isPast(walker, FREE_FALLING.begins) || isPast(walker, FREE_FALLING.begins.atOnce);

const toward = (value: number, goal: number, most: number): number => value + Math.max(-most, Math.min(most, goal - value));

type Arms = Readonly<Record<Side, ArmTurns>>;

const eachSide = <T>(value: (side: Side) => T): Readonly<Record<Side, T>> => Object.fromEntries(SIDES.map((side) => [side, value(side)])) as Readonly<Record<Side, T>>;
const armsOf = (pose: BodyPose): Arms => eachSide((side) => withinRange(armTurns(pose, side, palmDrawn(pose, side))));

function armsFollowing(arms: Arms, goal: Arms, seconds: number): Arms {
  const { eases, fastest } = FREE_FALLING.arms;
  const share = 1 - Math.exp(-eases * seconds);
  return eachSide((side) => Object.fromEntries(ARM_TURNS.map((turn) => {
    const [from, to] = [arms[side][turn], goal[side][turn]];
    return [turn, toward(from, from + (to - from) * share, fastest * seconds)];
  })) as unknown as ArmTurns);
}

function withArms(pose: BodyPose, arms: Arms): { readonly pose: BodyPose; readonly palms: Readonly<Record<Side, Vec3>> } {
  const placed = eachSide((side) => placedArm(frameOf(pose, 'chest'), pose[`shoulder${side}`], side, arms[side]));
  const joints = SIDES.flatMap((side) => [[`elbow${side}`, placed[side].elbow], [`wrist${side}`, placed[side].wrist], [`hand${side}`, placed[side].hand]]);
  return { pose: { ...pose, ...Object.fromEntries(joints) } as BodyPose, palms: eachSide((side) => placed[side].palm) };
}

const palmsHeld = (hands: HandsPose, palms: Readonly<Record<Side, Vec3>>, turn: Quaternion): HandsPose => eachSide((side) => ({ ...hands[side], held: 1, palm: rotateByQuaternion(turn, palms[side]) }));
const clamped = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

export function leaning(up: Vec3, heading: Vec3, pitch: number, bank: number): Quaternion {
  const along = add(scale(up, Math.cos(pitch)), scale(heading, Math.sin(pitch)));
  const facing = sub(scale(heading, Math.cos(pitch)), scale(up, Math.sin(pitch)));
  const [y, z] = [rotateAround(along, heading, bank), rotateAround(facing, heading, bank)];
  return turnToBasis(cross(y, z), y, z);
}

export function timeToGround(above: number, fallSpeed: number, quickening: number): number {
  if (above <= 0) return 0;
  if (Math.abs(quickening) < 1e-3) return fallSpeed > 1e-3 ? above / fallSpeed : Infinity;
  const inside = fallSpeed ** 2 + 2 * quickening * above;
  if (inside < 0) return Infinity;
  const root = Math.sqrt(inside);
  return fallSpeed + root > 1e-6 ? (2 * above) / (fallSpeed + root) : Infinity;
}

const pitchOf = (turn: Quaternion, up: Vec3): number => Math.acos(clamped(dot(rotateByQuaternion(turn, [0, 1, 0]), up), 1));

const floorUnder = (land: Ground, at: Vec3): number => Math.max(land.under(normalize(at)).radius, land.sea ?? -Infinity);

function stoppedByCliff(before: FallingBody, after: FallingBody, land: Ground): FallingBody {
  const up = normalize(before.at);
  const feet = length(before.at) - FREE_FALLING.stands;
  if (!isInside((at) => floorUnder(land, at), after.at, feet)) return after;
  return { ...after, at: scale(up, length(after.at)), velocity: scale(up, dot(after.velocity, up)) };
}

function pitchAsked({ pitch, arrow }: FallAsk): number {
  const { flat, dives, brakes, arrow: headFirst } = FREE_FALLING.pitch;
  if (arrow) return headFirst;
  return pitch >= 0 ? flat + (dives - flat) * pitch : flat + (brakes - flat) * -pitch;
}

const ON_THE_FEET = { pitch: FREE_FALLING.pitch.upright, shape: 'ready' } as const;
const OVER_THE_HANDS = { pitch: LANDINGS.diveRoll.arrivesPitched, shape: 'layout' } as const;
const arrivalFor = ({ pitch, stands }: FallAsk): { readonly pitch: number; readonly shape: FallShapeName } => (pitch > 0 && !stands ? OVER_THE_HANDS : ON_THE_FEET);

const isLeftAlone = ({ bank, pitch, arrow, performs, stands }: FallAsk): boolean => bank === 0 && pitch === 0 && !arrow && !performs && !stands;
const OVER_THE_EDGE: FallAsk = { ...NO_FALL_ASK, pitch: 1 };

function diversShape({ seconds, landsIn }: Pick<FallState, 'seconds' | 'landsIn'>): FallShapeName {
  const { opensUntil, closesFrom } = FREE_FALLING.dive;
  return seconds < opensUntil && landsIn > closesFrom ? 'swan' : 'layout';
}

function shapeFor({ performing, pitch, flow }: { readonly performing: Performing | null; readonly pitch: number; readonly flow: Flow }, uprights: number, ask: FallAsk): FallShapeName {
  if (uprights > 0.3) return arrivalFor(ask).shape;
  if (performing) {
    const { rounds, turned, name } = performing;
    const isArriving = turned > rounds - 0.2;
    return isArriving ? (flow.chain >= AIR_FLOW.starAt ? 'star' : 'spread') : AIR_MOVES[name].shape;
  }
  if (ask.arrow) return 'arrow';
  if (pitch > (FREE_FALLING.pitch.flat + FREE_FALLING.pitch.dives) / 2) return 'track';
  if (pitch < (FREE_FALLING.pitch.flat + FREE_FALLING.pitch.brakes) / 2) return 'flare';
  return 'spread';
}

function steeringLimbs(twist: Vec3, turn: Quaternion): Partial<PartAngles> {
  const { arms, legs, most } = FREE_FALLING.steersBy;
  const [over, along, about] = rotateByQuaternion(undone(turn), twist);
  const arm = clamped(along * arms, most);
  const leg = clamped(along * legs, most);
  const nods = clamped(over * arms, most);
  const crosses = clamped(about * arms, most);
  return {
    trunk: [-nods * 0.6, 0, 0],
    upperArmL: [crosses, arm + nods, 0], forearmL: [crosses, arm * 1.4 + nods, 0],
    upperArmR: [-crosses, nods - arm, 0], forearmR: [-crosses, nods - arm * 1.4, 0],
    thighL: [0, leg - nods * 0.5, 0], shinL: [0, leg - nods, 0],
    thighR: [0, -leg - nods * 0.5, 0], shinR: [0, -leg - nods, 0],
  };
}

export function createFalling(): Falling {
  let state: FallState | null = null;
  let flow: Flow = NO_FLOW;

  const standingUnder = (at: Vec3): Vec3 => sub(at, scale(normalize(at), FREE_FALLING.stands));

  const performed = (before: FallState, ask: FallAsk, mayBegin: boolean): Performing | null => {
    const { performing, isHeld, landsIn } = before;
    if (performing) {
      if (landsIn < FREE_FALLING.givesUpAt || ask.stands) return null;
      const holdsOn = ask.performs && isHeld && performing.turned > performing.rounds - 0.45 && performing.rounds < AIR_MOVES[performing.name].most && landsIn > FREE_FALLING.startsMoveWith;
      return holdsOn ? { ...performing, rounds: performing.rounds + 1 } : performing;
    }
    if (!mayBegin || !ask.performs || isHeld || ask.stands) return null;
    const name = moveFor({ ahead: ask.pitch, aside: ask.bank, twists: ask.twists }, flow.clean);
    return { name, rounds: roundsFor(name, flow), turned: 0, pace: 0 };
  };

  const hurried = (move: Performing, body: FallingBody, shape: BodyPose, press: number, isOnCourse: boolean, seconds: number): Performing => {
    const road = turnedApart(alongMove(move.name, move.turned), alongMove(move.name, move.turned + 0.002));
    const perRound = length(road) / 0.002;
    const heavy = heaviness(turnedPose(shape, body.turn), rotateByQuaternion(body.turn, normalize(road)));
    const quickens = (FREE_FALLING.quickensBy * twistFrom(press)) / heavy / perRound;
    const left = Math.max(0, move.rounds - move.turned);
    const most = Math.min(AIR_MOVES[move.name].fastest / perRound, Math.sqrt(2 * quickens * left) + FREE_FALLING.arrives);
    const pace = isOnCourse ? Math.min(most, move.pace + quickens * seconds) : Math.max(0, move.pace - quickens * seconds);
    return { ...move, pace, turned: Math.min(move.rounds, move.turned + pace * seconds) };
  };

  return {
    isFalling: () => state !== null,
    flow: () => flow,
    now: () => state && {
      velocity: state.body.velocity, spin: state.body.spin, turn: state.body.turn, press: state.press, above: state.above, landsIn: state.landsIn, seconds: state.seconds,
      pitch: pitchOf(state.body.turn, normalize(state.body.at)),
      density: state.density, isOpen: state.seconds > FREE_FALLING.opens.after && state.landsIn > FREE_FALLING.opens.landsIn,
      performing: state.performing, flow,
    },
    leavesGround: (walker, body, land) => {
      if (state || walker.grounded || walker.ledge !== null || walker.hold !== null || walker.feat !== 'none' || swimming(walker)) return false;
      if (!isLongDrop(walker) || land.isOpenAir?.(walker.position) === false) return false;
      const at = massCentre(body);
      const up = normalize(at);
      const { right, up: along, forward } = frameOf(body, 'pelvis');
      const springs = settledShape(anglesOf('ready'));
      const shape = shapedBody(shownAngles(springs));
      state = {
        body: { at, velocity: sub(scale(walker.forward, walker.speed), scale(up, walker.fallSpeed)), turn: turnToBasis(right, along, forward), spin: [0, 0, 0] },
        heading: walker.forward, pitch: FREE_FALLING.pitch.upright, bank: 0, springs, shape, loads: [], press: 0, density: land.airAt?.(at) ?? AIR.atTheSea, twist: [0, 0, 0],
        quickening: gravityOf(land, at), seconds: 0, landsIn: walker.leap.landsIn, above: Infinity, performing: null, isHeld: true, arms: armsOf(shape), isDiving: false,
      };
      return true;
    },
    dive: (walker, land) => {
      if (state || land.isOpenAir?.(walker.position) === false) return false;
      const up = normalize(walker.position);
      const at = add(walker.position, scale(up, FREE_FALLING.stands));
      const above = length(walker.position) - floorUnder(land, walker.position);
      const quickening = gravityOf(land, at);
      const landsIn = timeToGround(above, walker.fallSpeed, quickening);
      if (landsIn < FREE_FALLING.dive.landsIn) return false;
      const springs = settledShape(anglesOf('ready'));
      const shape = shapedBody(shownAngles(springs));
      const { forward: heading } = walker;
      state = {
        body: { at, velocity: sub(scale(heading, walker.speed), scale(up, walker.fallSpeed)), turn: leaning(up, heading, FREE_FALLING.pitch.upright, 0), spin: scale(cross(up, heading), FREE_FALLING.dive.tips) },
        heading, pitch: FREE_FALLING.pitch.upright, bank: 0, springs, shape, loads: [], press: 0, density: land.airAt?.(at) ?? AIR.atTheSea, twist: [0, 0, 0],
        quickening, seconds: 0, landsIn, above: Infinity, performing: null, isHeld: true, arms: armsOf(shape), isDiving: true,
      };
      return true;
    },
    footing: () => standingUnder(state!.body.at),
    fall: (walker, asked, wind, land, seconds) => {
      const before = state!;
      const isDiving = before.isDiving && isLeftAlone(asked);
      const ask = isDiving ? OVER_THE_EDGE : asked;
      const { body } = before;
      const up = normalize(body.at);
      const { uprights, opens, startsMoveWith } = FREE_FALLING;
      const entersWater = isDiving && land.sea !== undefined && floorUnder(land, body.at) === land.sea;
      const rights = ask.stands ? 1 : entersWater ? 0 : 1 - smoothstep(uprights.to, uprights.from, before.landsIn);
      const grip = Math.min(1, before.press / FREE_FALLING.gripsFully);
      const isOpen = before.seconds > opens.after && before.landsIn > startsMoveWith;
      const begun = performed(before, ask, isOpen);
      const steers = rights > 0.3 ? 0 : ask.bank;
      const heading = normalize(tangentPart(rotateAround(before.heading, up, -steers * grip * FREE_FALLING.turnsPerSecond * seconds), up));
      const wantedPitch = begun ? AIR_MOVES[begun.name].pitch : isDiving ? FREE_FALLING.dive.pitch : pitchAsked(ask);
      const leans = FREE_FALLING.leansPerSecond * Math.max(isDiving ? FREE_FALLING.dive.grips : 0.12, grip) * seconds;
      const pitch = toward(before.pitch, wantedPitch * (1 - rights) + arrivalFor(ask).pitch * rights, leans);
      const bank = toward(before.bank, begun ? 0 : steers * FREE_FALLING.bank, leans);
      const base = leaning(up, heading, pitch, bank);
      const road = (move: Performing | null): Quaternion => joined(base, move ? alongMove(move.name, move.turned) : NO_TURN);
      const isOnCourse = length(turnedApart(body.turn, road(begun))) < FREE_FALLING.offCourse;
      const performing = begun && hurried(begun, body, before.shape, before.press, isOnCourse, seconds);
      const goal = road(performing);
      const spin = performing && begun ? scale(turnedApart(road(begun), goal), 1 / seconds) : ([0, 0, 0] as const);
      const shown = isDiving ? diversShape(before) : shapeFor({ performing, pitch, flow }, rights, ask);
      const springs = stepShape(before.springs, movedAngles(anglesOf(shown), steeringLimbs(before.twist, body.turn)), seconds);
      const angles = shownAngles(springs);
      const still = turnedPose(before.shape, body.turn);
      const blown = shapedBody(angles, yieldingLimbs(still, before.loads, body.turn, before.press, before.seconds));
      const arms = armsFollowing(before.arms, armsOf(blown), seconds);
      const held = withArms(blown, arms);
      const shape = centred(held.pose);
      const density = land.airAt?.(body.at) ?? AIR.atTheSea;
      const pull = gravityOf(land, body.at);
      const fallen = stepFreeFall(body, shape, before.shape, { turn: goal, spin }, { density, wind, pull: scale(up, -pull) }, seconds);
      const flown = stoppedByCliff(body, fallen.body, land);
      const { at, velocity } = flown;
      const nextUp = normalize(at);
      const above = length(at) - FREE_FALLING.stands - floorUnder(land, at);
      const ahead = length(at) - FREE_FALLING.stands - floorUnder(land, add(at, scale(velocity, Math.min(before.landsIn, FREE_FALLING.startsMoveWith))));
      const fallSpeed = -dot(velocity, nextUp);
      const quickening = (fallSpeed + dot(body.velocity, up)) / seconds;
      const across = tangentPart(velocity, nextUp);
      const landsIn = timeToGround(ahead > 0 ? Math.min(above, Math.max(ahead, above - 60)) : above, fallSpeed, Math.max(0, quickening));
      const closing = Math.max(fallSpeed, Math.min((before.above - above) / seconds, fallSpeed + length(across) * FREE_FALLING.steepestHill));
      const isDone = performing !== null && performing.turned >= performing.rounds;
      flow = waited(flow, seconds);
      if (performing) flow = { ...flow, since: Math.min(flow.since, AIR_FLOW.joinsWithin / 2) };
      if (isDone) flow = flownClean(flow, performing.name);
      const hasArrived = timeToGround(above, closing, Math.max(0, quickening)) < (entersWater ? FREE_FALLING.dive.enters : FREE_FALLING.handsBack) || above <= 0 || land.isOpenAir?.(at) === false;
      const settled: WalkerState = {
        ...walker, position: standingUnder(at), forward: normalize(tangentPart(heading, nextUp)), speed: Math.max(0, dot(across, heading)), fallSpeed,
        pitch: pitchOf(flown.turn, nextUp), blocked: false, grounded: false, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, air: 1, airJumps: 0, jumpHeld: true,
        leap: { ...walker.leap, landsIn },
      };
      const pose = turnedPose(shape, flown.turn);
      const placed = Object.fromEntries(Object.entries(pose).map(([joint, place]) => [joint, add(place, at)])) as unknown as BodyPose;
      const opened = smoothstep(4, 30, length(velocity)) * (performing && shown === 'tuck' ? 0.2 : 1);
      state = hasArrived ? null : {
        body: flown, heading: settled.forward, pitch, bank, springs, shape, loads: fallen.loads, press: fallen.press, density, twist: fallen.twist, quickening, seconds: before.seconds + seconds, landsIn, above,
        performing: isDone ? null : performing, isHeld: ask.performs, arms, isDiving,
      };
      return { pose: placed, hands: palmsHeld(blendedHands(EASY_HANDS, OPEN_HANDS, opened), held.palms, flown.turn), walker: settled, hasArrived, effort: performing ? 0.55 : 0.18 };
    },
    carry: (passage) => {
      if (!state) return;
      const { body, heading, loads, twist } = state;
      const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => normalize(passage.direction(rotateByQuaternion(body.turn, axis)))) as [Vec3, Vec3, Vec3];
      state = {
        ...state, heading: normalize(passage.direction(heading)), twist: passage.direction(twist),
        loads: loads.map(({ at, force }) => ({ at: passage.direction(at), force: passage.direction(force) })),
        body: { at: passage.point(body.at), velocity: passage.direction(body.velocity), spin: passage.direction(body.spin), turn: turnToBasis(x, y, z) },
      };
    },
    abandon: () => {
      state = null;
    },
    keep: () => {
      const kept = { state, flow };
      return () => ({ state, flow } = kept);
    },
  };
}

