/** @central The little giant's body over its feet. The ground under the four feet sets how high and how tilted the trunk rides, it leans and bends into a turn, sinks as far as the leg that stretches most needs, and each leg folds to its foot. How it moves comes from the anatomy GIANT_BIRD: the neck carries the head to whatever it attends to, and where the neck ends the chest and the hips help and `roundTurn` asks the feet to step round; the trunk has weight and lags, leans against a neck held out to one side, and `catches` names the foot that has to step when the weight leaves the feet. Feathers and ribbons are the great giants' own, only quicker. Whatever moves less than a pixel from `metresAway` is left out. */
import type { Restore } from '../../math/restore.ts';
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { carriedElsewhere, carriedTurns, type Carriage as Trunk, catchingFoot, caughtAt, GIANT_BIRD, halvingsFor, nearestTurn, restingCarriage, restingChain, shiftOf, shoved, type Sprung, sprungTo, type Standing, steppedCarriage, steppedChain, stillMoves, tipsOf, type TurnChain, type Weight, weightCentre, wholeTurn } from '../../mappings/rigging/index.ts';
import { blendedTurn, joined, NO_TURN, turnAbout, turnToBasis } from '../../math/quaternion.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { keepPlaced, type PlacedGiant } from '../giant/body.ts';
import { carriedGiant } from '../giant/bones.ts';
import { createLeg, foldLeg, type Leg } from '../giant/leg.ts';
import { createLooseParts } from '../giant/loose.ts';
import { GIANT, LEG_NAMES, type LegName } from '../giant/plan.ts';
import { type GiantAsset, giantBone } from '../giant/rig.ts';
import type { Carriage } from '../monster.ts';
import type { Surface } from '../surface.ts';
import { type Catch, type Course, footTurn, isStanding, type LittleFeet, placeUnder, runningShare } from './gait.ts';
import { LITTLE_GIANT } from './plan.ts';

export interface Attention {
  readonly to: Vec3 | null;
  readonly sings: number;
}

export interface Surroundings {
  readonly wind: Vec3;
  readonly metresAway: number;
}

export interface LittleBody {
  readonly keep: () => Restore;
  readonly placed: () => PlacedGiant;
  readonly beak: () => Vec3;
  readonly roundTurn: () => number;
  readonly catches: () => Catch | null;
  readonly settle: (course: Course, feet: LittleFeet) => void;
  readonly step: (course: Course, feet: LittleFeet, attention: Attention, surroundings: Surroundings, seconds: number) => void;
  readonly carry: (passage: Carriage) => void;
}

interface Ride {
  readonly pitch: number;
  readonly roll: number;
  readonly sunk: number;
  readonly trunk: Trunk;
  readonly aside: TurnChain;
  readonly up: TurnChain;
  readonly tilt: Sprung<number>;
  readonly leansIn: Sprung<number>;
  readonly bendsIn: Sprung<number>;
  readonly asked: number;
  readonly isTurning: boolean;
}

interface Slope {
  readonly ground: number;
  readonly pitch: number;
  readonly roll: number;
}

interface Look {
  readonly aside: number;
  readonly up: number;
  readonly tilt: number;
}

const AHEAD: Vec3 = [1, 0, 0];
const UP: Vec3 = [0, 1, 0];
const ACROSS: Vec3 = [0, 0, 1];
const BENDS = { hind: [-1, 1.25], fore: [0.55, -1.2] } as const;
const H = LITTLE_GIANT.height;
const FLAT: Pick<Course, 'at' | 'ahead' | 'right'> = { at: [0, 0, 0], ahead: AHEAD, right: ACROSS };
const TAU = 2 * Math.PI;
const NOWHERE: Vec3 = [0, 0, 0];
const STILL: Sprung<number> = { value: 0, speed: 0 };
const { looks: LOOKS, tilts, banks, stepsRound, weighs, carriage, catching, trips, moves } = GIANT_BIRD;
const [CHEST, HIPS] = [LOOKS.aside.length - 2, LOOKS.aside.length - 1];

const twisted = (yaw: number, pitch: number, roll: number): Quaternion => joined(turnAbout(UP, -yaw), joined(turnAbout(ACROSS, pitch), turnAbout(AHEAD, roll)));
const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const nearing = (value: number, goal: number, perSecond: number, seconds: number): number => goal + (value - goal) * Math.exp(-perSecond * seconds);
const averageOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

export function createLittleBody(asset: GiantAsset, surface: Surface, start: Course, feetAtStart: LittleFeet): LittleBody {
  const { bones, offsets } = asset;
  const bone = (name: string): number => giantBone(asset, name);
  const at = (name: string): Vec3 => bones[bone(name)]!.at;
  const [hips, loin, back, chest] = ['hips', 'loin', 'back', 'chest'].map(bone) as [number, number, number, number];
  const neck = ['neck low', 'neck middle', 'neck high', 'head', 'beak'].map(bone);
  const head = neck[3]!;
  const loose = createLooseParts(asset, { height: H, quickness: LITTLE_GIANT.quickness });
  const legs = LEG_NAMES.map((name) => {
    const shape: Leg = createLeg({
      upper: scale(sub(at(`${name} middle`), at(`${name} upper`)), H),
      middle: scale(sub(at(`${name} lower`), at(`${name} middle`)), H),
      lower: scale(sub(at(`${name} foot`), at(`${name} lower`)), H),
      bend: name.startsWith('hind') ? BENDS.hind : BENDS.fore,
    });
    return { name, shape, bones: ['upper', 'middle', 'lower', 'foot', 'toe'].map((part) => bone(`${name} ${part}`)) as [number, number, number, number, number], ankle: scale(sub(at(`${name} foot`), at(`${name} toe`)), H), sole: at(`${name} toe`)[1] * H };
  });
  const wheelbase = distanceBetween(placeUnder('fore left', FLAT), placeUnder('hind left', FLAT));
  const track = distanceBetween(placeUnder('hind left', FLAT), placeUnder('hind right', FLAT));
  const weights = bones.flatMap(({ name, limb }, index) => {
    const share = weighs[name.split(' ').at(-1) as keyof typeof weighs];
    return share !== undefined && (limb === 'body' || limb === 'leg') ? [{ index, share }] : [];
  });
  const restingAt = (ground: number): Ride => ({ pitch: 0, roll: 0, sunk: 0, trunk: restingCarriage(ground), aside: restingChain(LOOKS.aside), up: restingChain(LOOKS.up), tilt: STILL, leansIn: STILL, bendsIn: STILL, asked: 0, isTurning: false });
  let ride = restingAt(length(start.at));
  let balanced: Vec3 = NOWHERE;
  let stoodAt = start.at;
  let caught: Catch | null = null;
  let placed: PlacedGiant = { turns: [], places: [] };
  let elapsed = 0;

  const slopeUnder = (course: Course): Slope => {
    const height = Object.fromEntries(LEG_NAMES.map((leg) => [leg, surface.under(normalize(placeUnder(leg, course))).radius])) as Record<LegName, number>;
    const mean = (...names: readonly LegName[]): number => averageOf(names.map((leg) => height[leg]));
    return {
      ground: mean(...LEG_NAMES),
      pitch: Math.atan((mean('fore left', 'fore right') - mean('hind left', 'hind right')) / wheelbase) * LITTLE_GIANT.slopeFollow,
      roll: Math.atan((mean('hind left', 'fore left') - mean('hind right', 'fore right')) / track) * LITTLE_GIANT.slopeFollow * 0.4,
    };
  };
  const placeChild = (body: PlacedGiant, child: number, turn: Quaternion): void => {
    const parent = bones[child]!.parent;
    body.places[child] = add(body.places[parent]!, scale(rotateByQuaternion(body.turns[parent]!, offsets[child]!), H));
    body.turns[child] = turn;
  };
  const ankleOf = (leg: (typeof legs)[number], feet: LittleFeet, base: Quaternion, up: Vec3): { readonly toe: Vec3; readonly ankle: Vec3; readonly turn: Quaternion } => {
    const foot = feet.foot(leg.name);
    const turn = footTurn(base, foot);
    const toe = add(foot.at, scale(up, leg.sole));
    return { toe, ankle: add(toe, rotateByQuaternion(turn, leg.ankle)), turn };
  };

  const lay = (course: Course, feet: LittleFeet, sunk: number, metresAway = 0): { readonly body: PlacedGiant; readonly strain: number } => {
    const { up, ahead, right, speed } = course;
    const { bob, breath, crouch, crouchRunning } = LITTLE_GIANT;
    const running = runningShare(speed);
    const beat = Math.cos(TAU * 2 * (feet.phase() - 0.1));
    const moving = clamped(speed, 0, 1);
    const frame = turnToBasis(ahead, up, right);
    const { pitch: tipsAhead, roll: tipsAside } = tipsOf(ride.trunk, carriage);
    const [swayed, , aside] = shiftOf(ride.trunk, carriage);
    const turnsAside = carriedTurns(ride.aside);
    const turnsUp = carriedTurns(ride.up);
    const base = joined(frame, twisted(0, ride.pitch + tipsAhead, ride.roll + tipsAside + ride.leansIn.value));
    const bend = ride.bendsIn.value;
    const rocks = Math.sin(TAU * 2 * (feet.phase() + 0.05)) * 0.035 * running;
    const hipTurn = joined(base, twisted(turnsAside[HIPS]! - bend / 2, rocks + turnsUp[HIPS]!, 0));
    const chestAhead = joined(base, twisted(bend / 2, rocks, 0));
    const chestTurn = joined(chestAhead, twisted(turnsAside[CHEST]!, turnsUp[CHEST]!, 0));
    const rise = (bob * beat * moving - crouch - (crouchRunning - crouch) * running + breath.rises * Math.sin((TAU * elapsed) / breath.seconds) * (1 - moving)) * H - sunk;
    const body: PlacedGiant = { turns: new Array<Quaternion>(bones.length), places: new Array<Vec3>(bones.length) };
    const standsAt = add(course.at, add(scale(ahead, swayed), scale(right, aside)));
    body.places[hips] = add(scale(up, ride.trunk.upward.value + rise), add(sub(standsAt, scale(up, dot(standsAt, up))), scale(rotateByQuaternion(base, at('hips')), H)));
    body.turns[hips] = hipTurn;
    placeChild(body, loin, blendedTurn([hipTurn, chestTurn], [0.67, 0.33]));
    placeChild(body, back, blendedTurn([hipTurn, chestTurn], [0.33, 0.67]));
    placeChild(body, chest, chestTurn);
    neck.forEach((each, index) => {
      const share = Math.min(1, (index + 1) / 4);
      const joint = Math.max(0, CHEST - 1 - index);
      placeChild(body, each, joined(blendedTurn([chestAhead, frame], [1 - share, share]), twisted(turnsAside[joint]!, turnsUp[joint]!, ride.tilt.value * share)));
    });
    let strain = 0;
    for (const leg of legs) {
      const [upper, middle, lower, foot, toe] = leg.bones;
      placeChild(body, upper, NO_TURN);
      const goal = ankleOf(leg, feet, base, up);
      const hip = body.places[upper]!;
      const away = sub(goal.ankle, hip);
      const longest = leg.shape.reach * LITTLE_GIANT.fullStretch;
      const height = -dot(away, up);
      const flat = Math.max(0, dot(away, away) - height * height);
      strain = Math.max(strain, height - Math.sqrt(Math.max(0, longest * longest - flat)));
      const short = Math.min(1, longest / Math.max(length(away), 1e-6));
      const ankle = add(hip, scale(away, short));
      const folded = foldLeg(leg.shape, body.turns[leg.name.startsWith('hind') ? hips : chest]!, hip, ankle, halvingsFor(leg.shape.reach * 2, metresAway));
      body.turns[upper] = folded.turns[0];
      placeChild(body, middle, folded.turns[1]);
      placeChild(body, lower, folded.turns[2]);
      body.places[foot] = ankle;
      body.places[toe] = add(goal.toe, sub(ankle, goal.ankle));
      body.turns[foot] = body.turns[toe] = goal.turn;
    }
    return { body, strain };
  };

  const lookFor = ({ up, ahead, right }: Course, { to, sings }: Attention): Look => {
    const { looks, sings: song } = LITTLE_GIANT;
    const lifted = sings * (song.up + song.sways * Math.sin((TAU * elapsed) / song.seconds));
    if (!to) return { aside: 0, up: lifted, tilt: 0 };
    const away = sub(to, placed.places[head]!);
    const flat = Math.hypot(dot(away, ahead), dot(away, right));
    const isCurious = sings === 0 && flat < 6 && elapsed % looks.tiltEvery < looks.tiltFor;
    return {
      aside: nearestTurn(Math.atan2(dot(away, right), dot(away, ahead)), wholeTurn(ride.aside)),
      up: clamped(Math.atan2(dot(away, up), flat), -looks.down, looks.up) * (1 - sings) + lifted,
      tilt: isCurious ? looks.tilts * (Math.floor(elapsed / looks.tiltEvery) % 2 === 0 ? 1 : -1) : 0,
    };
  };

  const offFeet = (course: Course, feet: LittleFeet): { readonly centre: Vec3; readonly leans: Vec3; readonly standing: readonly Standing[] } => {
    const local = (place: Vec3): Vec3 => {
      const away = sub(place, course.at);
      return [dot(away, course.ahead), dot(away, course.up), dot(away, course.right)];
    };
    const centre = weightCentre(weights.map(({ index, share }): Weight => [local(placed.places[index]!), share]));
    const standing = LEG_NAMES.map((leg): Standing => ({ at: local(feet.foot(leg).at), isDown: feet.foot(leg).swing === 1 }));
    const down = standing.filter(({ isDown }) => isDown);
    return { centre, standing, leans: down.length === 0 ? balanced : sub(centre, weightCentre(down.map(({ at: under }): Weight => [under, 1]))) };
  };
  const catchesNow = (course: Course, feet: LittleFeet, speed: Vec3): Catch | null => {
    if (!isStanding(course)) return null;
    const { centre, standing } = offFeet(course, feet);
    const step = catchingFoot(standing, caughtAt(centre, add(speed, ride.trunk.across.speed), GIANT.gravity), catching);
    return step && { leg: LEG_NAMES[step.foot]!, by: add(scale(course.ahead, step.by[0]), scale(course.right, step.by[2])) };
  };

  const settle = (course: Course, feet: LittleFeet): void => {
    const { ground, pitch, roll } = slopeUnder(course);
    ride = { ...restingAt(ground), pitch, roll };
    const { strain } = lay(course, feet, 0);
    ride = { ...ride, sunk: Math.max(0, strain) };
    placed = lay(course, feet, ride.sunk).body;
    balanced = offFeet(course, feet).leans;
    [stoodAt, caught] = [course.at, null];
    loose.settle(placed);
  };
  settle(start, feetAtStart);
  const keptNow = (): Restore => {
    const kept = { ride, elapsed, balanced, stoodAt, caught };
    const placedKept = keepPlaced(placed);
    const restoreLoose = loose.keep();
    return () => {
      ({ ride, elapsed, balanced, stoodAt, caught } = kept);
      placed = placedKept();
      restoreLoose();
    };
  };
  let lastKept = { of: placed, restore: keptNow() };
  return {
    placed: () => placed,
    beak: () => placed.places[neck[4]!]!,
    roundTurn: () => (ride.isTurning ? ride.asked : 0),
    catches: () => caught,
    settle,
    step: (course, feet, attention, { wind, metresAway }, seconds) => {
      elapsed += seconds;
      const { settlesPerSecond, sinksPerSecond } = LITTLE_GIANT;
      const slope = slopeUnder(course);
      const look = lookFor(course, attention);
      const moved = scale(sub(course.at, stoodAt), 1 / seconds);
      const speed: Vec3 = [dot(moved, course.ahead), 0, dot(moved, course.right)];
      const felt = stillMoves(moves.trunk, metresAway);
      const isHeld = felt > 0 && isStanding(course);
      const leans = isHeld ? scale(sub(offFeet(course, feet).leans, balanced), felt) : null;
      const trunk = feet.stumbled() ? shoved(ride.trunk, [trips.pitches * course.speed, -trips.drops, 0]) : ride.trunk;
      const asked = Math.abs(look.aside);
      ride = {
        trunk: steppedCarriage(trunk, { speed, ground: slope.ground, leans }, carriage, seconds),
        pitch: nearing(ride.pitch, slope.pitch, settlesPerSecond, seconds),
        roll: nearing(ride.roll, slope.roll, settlesPerSecond, seconds),
        sunk: ride.sunk,
        aside: steppedChain(ride.aside, LOOKS.aside, look.aside, seconds),
        up: steppedChain(ride.up, LOOKS.up, look.up, seconds),
        tilt: sprungTo(ride.tilt, look.tilt, tilts, seconds),
        leansIn: sprungTo(ride.leansIn, clamped(course.turning * course.speed * LITTLE_GIANT.leansInto, -banks.leans, banks.leans), banks, seconds),
        bendsIn: sprungTo(ride.bendsIn, clamped(course.turning * LITTLE_GIANT.bendsInto, -banks.bends, banks.bends), banks, seconds),
        asked: look.aside,
        isTurning: course.speed < stepsRound.below && asked > (ride.isTurning ? stepsRound.until : stepsRound.from),
      };
      stoodAt = course.at;
      const { strain } = lay(course, feet, 0, metresAway);
      ride = { ...ride, sunk: nearing(ride.sunk, Math.max(0, strain), sinksPerSecond, seconds) };
      placed = lay(course, feet, ride.sunk, metresAway).body;
      caught = isHeld ? catchesNow(course, feet, speed) : null;
      loose.step(placed, wind, seconds, metresAway);
    },
    keep: () => {
      if (lastKept.of !== placed) lastKept = { of: placed, restore: keptNow() };
      return lastKept.restore;
    },
    carry: (passage) => {
      const before = length(placed.places[hips]!);
      placed = carriedGiant(placed, passage);
      ride = { ...ride, trunk: carriedElsewhere(ride.trunk, length(placed.places[hips]!) - before) };
      [stoodAt, caught] = [passage.point(stoodAt), null];
      loose.carry();
    },
  };
}
