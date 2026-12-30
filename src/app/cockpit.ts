/** @central The seat in the great ship: getting in and out, the camera that flies along behind it, the light of its engines and the air streaming past. How the ship flies is physics/spaceflight.ts; this turns the pilot's hands into a helm and the flight into a picture. */
import { type CameraPose } from '../engine/camera/index.ts';
import { STEP_SECONDS } from '../engine/clock/index.ts';
import { type Puff } from '../engine/life/index.ts';
import { add, cross, distanceBetween, facingTurn, length, mix, normalize, placedBy, type Pose, poseBetween, rotateByQuaternion, scale, smoothstep, type Vec3 } from '../engine/math/index.ts';
import { beginLanding, type Craft, type FlightSpace, type Helm, heightOver, isLeaping, noseOf, shownPose, SPACEFLIGHT, standingCraft, stepCraft, topOf } from '../engine/physics/index.ts';
import { AT_REST, GREAT_FLAMES, GREAT_SHIP, type Landing, type Rush, rushBetween, rushOn } from '../engine/world/index.ts';
import { AHEAD, glanced, type GlanceHands, turnedView } from './glance.ts';
import { standingPose } from './ship-journey.ts';

export const COCKPIT = {
  boardWithin: 17,
  blendSeconds: 1.3,
  chase: { behind: 25, above: 6.4, looksAhead: 34, swings: 3.4, boostBehind: 9, leansWithBank: 0.35 },
  parked: { behind: 23, above: 8 },
  zooms: [0.6, 3],
  fieldOfView: { calm: 1.02, fast: 1.4, inside: 1.22 },
  eyesClear: 2.2,
  jet: { idle: 0.5, cruise: 3.1, boost: 8.5, wide: 0.34 },
  streaks: { count: 54, from: 45, full: 190, around: 46, long: 0.05, wide: 0.018, strength: 0.32 },
  leap: { fieldOfView: 0.3 },
  legsFold: [4, 14],
  sorrySeconds: 3,
  jumpMetres: 20,
  launch: { height: 900, climbs: 0.7 },
} as const;

export interface CockpitRecord {
  readonly craft: Craft;
  readonly parked: Craft;
  readonly isSeated: boolean;
  readonly hasFlown: boolean;
}

export interface Cockpit {
  readonly record: () => CockpitRecord | null;
  readonly resume: (record: CockpitRecord) => void;
  readonly own: (pose: Pose) => void;
  readonly isOwned: () => boolean;
  readonly isSeated: () => boolean;
  readonly mode: () => Craft['mode'] | 'afoot';
  readonly craft: () => Craft | null;
  readonly isBeside: (being: Vec3) => boolean;
  readonly enter: (from: CameraPose) => void;
  readonly leave: (from: CameraPose) => boolean;
  readonly ease: (from: CameraPose | null) => void;
  readonly isGlancing: () => boolean;
  readonly abandon: () => void;
  readonly launch: () => void;
  readonly step: (helm: Helm, wantsOut: boolean, seconds: number) => void;
  readonly flyEmpty: (flown: (craft: Craft) => Craft) => void;
  readonly look: (walking: CameraPose, zoom: number, hands: GlanceHands, seconds: number) => CameraPose;
  readonly fieldOfViewInside: () => number;
  readonly pose: (blend: number) => Pose;
  readonly power: () => number;
  readonly legs: () => number;
  readonly seatedFor: () => number;
  readonly hasFlown: () => boolean;
  readonly foundNoGround: () => boolean;
  readonly rush: (blend: number) => Rush;
  readonly puffs: (blend: number, eye: Vec3) => readonly Puff[];
}

const eased = (share: number): number => share * share * (3 - 2 * share);
const clamped = (value: number, least = 0, most = 1): number => Math.max(least, Math.min(most, value));
const between = (from: number, to: number, share: number): number => from + (to - from) * share;

const outOfAir = (ship: Craft): number => clamped((length(ship.velocity) - SPACEFLIGHT.speed.spaceBoost) / 6000);
const widened = (ship: Craft, fieldOfView: number): number => fieldOfView - 0.12 * eased(isLeaping(ship) ? 0 : ship.leap) + COCKPIT.leap.fieldOfView * eased(outOfAir(ship));

function blendedView(from: CameraPose, to: CameraPose, share: number): CameraPose {
  const s = eased(share);
  return { eye: mix(from.eye, to.eye, s), target: mix(from.target, to.target, s), up: normalize(mix(from.up, to.up, s)), fieldOfView: between(from.fieldOfView, to.fieldOfView, s) };
}

export function createCockpit(space: FlightSpace, landingUnder: (from: Vec3) => { readonly landing: Landing; readonly normal: Vec3 } | null, crossed: (craft: Craft, seconds: number) => Craft | null = () => null): Cockpit {
  let craft: Craft | null = null;
  let before: Craft | null = null;
  let parked: Craft | null = null;
  let isSeated = false;
  let seatedFor = 0;
  let hasFlown = false;
  let sorry = 0;
  let wantedOut = true;
  let swung: { nose: Vec3; top: Vec3 } | null = null;
  let leaning = 0;
  let from: CameraPose | null = null;
  let blended = 1;
  let shown: CameraPose | null = null;
  let glance = AHEAD;
  let isGlancing = false;
  let [rush, rushBefore] = [AT_REST, AT_REST];

  const chaseView = (ship: Craft, zoom: number, seconds: number): CameraPose => {
    const chase = COCKPIT.chase;
    const [nose, top, up] = [noseOf(ship), topOf(ship), normalize(ship.at)];
    const swing = 1 - Math.exp(-chase.swings * seconds);
    swung = swung ? { nose: normalize(mix(swung.nose, nose, swing)), top: normalize(mix(swung.top, top, swing)) } : { nose, top };
    const resting = ship.mode === 'standing' ? 1 : ship.mode === 'lifting' ? 1 - eased(clamped(ship.since / SPACEFLIGHT.liftSeconds)) : 0;
    leaning += (ship.bank * chase.leansWithBank - leaning) * swing;
    const far = clamped(zoom, ...COCKPIT.zooms);
    const fast = clamped(length(ship.velocity) / SPACEFLIGHT.speed.airBoost);
    const behind = between(chase.behind + chase.boostBehind * fast, COCKPIT.parked.behind, resting) * far;
    const above = between(chase.above, COCKPIT.parked.above, resting) * far;
    const side = normalize(cross(swung.nose, swung.top));
    const wished = add(ship.at, add(scale(swung.nose, -behind), scale(swung.top, above)));
    const direction = normalize(wished);
    const clear = Math.max(space.seaRadius, space.surfaceRadius(direction)) + COCKPIT.eyesClear;
    const eye = length(wished) < clear ? scale(direction, clear) : wished;
    const high = smoothstep(...SPACEFLIGHT.levelsWithin, heightOver(ship, space));
    const tilted = normalize(add(swung.top, scale(side, Math.sin(leaning))));
    return { eye, target: add(ship.at, scale(swung.nose, chase.looksAhead)), up: normalize(mix(normalize(add(tilted, scale(up, 0.4))), tilted, high)), fieldOfView: widened(ship, between(COCKPIT.fieldOfView.calm, COCKPIT.fieldOfView.fast, eased(clamped((length(ship.velocity) - 40) / 200)))) };
  };

  const poseAt = (blend: number): Pose => {
    const now = shownPose(craft!, GREAT_SHIP.size);
    return before && distanceBetween(before.at, craft!.at) < COCKPIT.jumpMetres + length(craft!.velocity) * STEP_SECONDS * 2 ? poseBetween(shownPose(before, GREAT_SHIP.size), now, blend) : now;
  };

  return {
    record: () => craft && parked && { craft, parked, isSeated, hasFlown },
    resume: (record) => {
      ({ craft, parked, isSeated, hasFlown } = record);
      [before, seatedFor, wantedOut, swung, from, blended] = [craft, 0, true, null, null, 1];
    },
    own: (pose) => {
      craft = standingCraft(pose);
      [before, parked, isSeated] = [craft, craft, false];
    },
    isOwned: () => craft !== null,
    isSeated: () => isSeated,
    mode: () => (isSeated && craft ? craft.mode : 'afoot'),
    craft: () => craft,
    isBeside: (being) => craft !== null && !isSeated && distanceBetween(being, craft.at) < COCKPIT.boardWithin,
    enter: (view) => {
      [isSeated, seatedFor, wantedOut, swung, from, blended] = [true, 0, true, null, view, 0];
    },
    leave: (view) => {
      if (!craft || craft.mode !== 'standing') return false;
      [isSeated, from, blended] = [false, view, 0];
      return true;
    },
    ease: (view) => {
      [from, blended] = [view, view ? 0 : 1];
    },
    isGlancing: () => isGlancing,
    fieldOfViewInside: () => (craft ? widened(craft, COCKPIT.fieldOfView.inside) : COCKPIT.fieldOfView.inside),
    abandon: () => {
      if (!isSeated) return;
      craft = craft?.mode === 'standing' ? craft : parked;
      [before, isSeated, blended] = [craft, false, 1];
      [rush, rushBefore] = [AT_REST, AT_REST];
    },
    launch: () => {
      if (!craft) return;
      const up = normalize(craft.at);
      const nose = normalize(add(noseOf(craft), scale(up, COCKPIT.launch.climbs)));
      const velocity = scale(nose, SPACEFLIGHT.speed.space);
      const at = scale(up, space.seaRadius + COCKPIT.launch.height);
      craft = { ...craft, mode: 'flying', at, turn: facingTurn(nose, up), velocity, pace: SPACEFLIGHT.speed.space, throttle: 1, spool: 1, floor: length(at) - SPACEFLIGHT.liftMetres, since: 0 };
      [before, isSeated, seatedFor, hasFlown, wantedOut, swung, blended] = [craft, true, 0, true, true, null, 1];
    },
    flyEmpty: (flown) => {
      if (!craft || isSeated) return;
      before = craft;
      craft = flown(craft);
      if (craft.mode === 'standing') parked = craft;
    },
    step: (helm, wantsOut, seconds) => {
      if (!craft || !isSeated) return;
      before = craft;
      rushBefore = rush;
      sorry = Math.max(0, sorry - seconds);
      seatedFor += seconds;
      const asksToLand = wantsOut && !wantedOut && craft.mode === 'flying';
      wantedOut = wantsOut;
      const spot = asksToLand ? landingUnder(add(craft.at, craft.velocity)) : null;
      if (spot) {
        const pose = standingPose(spot.landing, spot.normal, noseOf(craft));
        craft = beginLanding(craft, pose.at, spot.normal);
      } else if (asksToLand) sorry = COCKPIT.sorrySeconds;
      const wasFlying = craft.mode;
      craft = crossed(craft, seconds) ?? stepCraft(craft, isGlancing ? { ...helm, pitch: 0, yaw: 0 } : helm, space, seconds);
      hasFlown ||= craft.mode === 'flying';
      rush = craft.mode === 'flying' ? rushOn(rush, craft.velocity, craft.leap, seconds) : AT_REST;
      if (craft.mode === 'standing') parked = craft;
      if (wasFlying === 'landing' && craft.mode === 'standing') seatedFor = 0;
    },
    look: (walking, zoom, hands, seconds) => {
      const isFlying = isSeated && craft?.mode === 'flying';
      isGlancing = isFlying && isLeaping(craft!) && hands.isDragging;
      glance = glanced(glance, hands, isGlancing, isFlying, seconds);
      const seated = (ship: Craft): CameraPose => {
        return turnedView(chaseView(ship, zoom, seconds), ship.at, topOf(ship), glance);
      };
      const wished = isSeated && craft ? seated(craft) : walking;
      blended = Math.min(1, blended + seconds / COCKPIT.blendSeconds);
      shown = from && blended < 1 ? blendedView(from, wished, blended) : wished;
      return shown;
    },
    pose: poseAt,
    power: () => (craft ? 0.12 + craft.spool * 0.5 + craft.throttle * 0.5 + craft.boost * 1.2 + craft.leap * 1.6 : 0),
    legs: () => {
      if (!craft || craft.mode === 'standing') return 1;
      const above = heightOver(craft, space);
      return craft.mode === 'landing' ? 1 - smoothstep(...COCKPIT.legsFold, above - GREAT_SHIP.standsAt) : craft.mode === 'lifting' ? 1 - smoothstep(...COCKPIT.legsFold, craft.since * 5) : 0;
    },
    seatedFor: () => seatedFor,
    hasFlown: () => hasFlown,
    foundNoGround: () => sorry > 0,
    rush: (blend) => rushBetween(rushBefore, rush, blend),
    puffs: (blend, eye) => {
      if (!craft || craft.spool <= 0.02) return [];
      const pose = poseAt(blend);
      const { jet, streaks } = COCKPIT;
      const back = rotateByQuaternion(pose.turn, [0, 0, -1]);
      const long = craft.spool * (jet.idle + (jet.cruise - jet.idle) * craft.throttle + (jet.boost - jet.cruise * craft.throttle) * Math.max(craft.boost, craft.leap));
      const jets = GREAT_FLAMES.flatMap(({ at, wide }, index): readonly Puff[] => {
        const nozzle = placedBy(pose, at);
        const reach = long * (0.6 + wide * 1.1);
        return [
          { kind: 'jet', at: add(nozzle, scale(back, reach)), along: scale(back, -reach), wide: jet.wide * (0.6 + wide * 2.2), strength: craft!.spool * (0.55 + 0.6 * craft!.throttle + 0.8 * craft!.boost), heat: 1, own: (index * 0.618) % 1 },
          { kind: 'glow', at: nozzle, wide: 0.7 + wide * 2.4, strength: 0.35 * craft!.spool * (1 + craft!.boost), heat: -1, own: 0 },
        ];
      });
      const speed = length(craft.velocity);
      const rushing = clamped((speed - streaks.from) / (streaks.full - streaks.from)) * (1 - 0.6 * smoothstep(200, 600, heightOver(craft, space)));
      const far = outOfAir(craft);
      if (rushing <= 0 || !isSeated) return jets;
      const flow = normalize(craft.velocity);
      const turn = facingTurn(flow, Math.abs(flow[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      const cell = streaks.around;
      const air = Array.from({ length: streaks.count }, (_, index): Puff => {
        const chance = (salt: number): number => {
          const mixed = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
          return mixed - Math.floor(mixed);
        };
        const wrapped = (salt: number, coordinate: number): number => ((((chance(salt) * 2 * cell - coordinate) % (2 * cell)) + 2 * cell) % (2 * cell)) - cell;
        const place: Vec3 = [wrapped(1, eye[0]), wrapped(2, eye[1]), wrapped(3, eye[2])];
        const fade = clamped(2.5 - (2.5 * length(place)) / cell);
        return { kind: 'streak', at: add(eye, place), along: rotateByQuaternion(turn, [0, 0, Math.min(speed, SPACEFLIGHT.speed.spaceBoost) * streaks.long * 0.5]), wide: streaks.wide, strength: streaks.strength * rushing * (1 - far) * fade, heat: 0, own: chance(4) };
      });
      return [...jets, ...air];
    },
  };
}
