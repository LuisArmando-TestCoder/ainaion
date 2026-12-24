/** @central The seat in the great ship: getting in and out, the camera that flies along behind it or sits in its cockpit, the light of its engines and the air streaming past. How the ship flies is physics/spaceflight.ts; this turns the pilot's hands into a helm and the flight into a picture. */
import { type CameraPose } from '../engine/camera/index.ts';
import { STEP_SECONDS } from '../engine/clock/index.ts';
import { type Puff } from '../engine/life/index.ts';
import { add, cross, distanceBetween, facingTurn, length, mix, normalize, placedBy, type Pose, poseBetween, rotateByQuaternion, scale, smoothstep, type Vec3 } from '../engine/math/index.ts';
import { beginLanding, type Craft, type FlightSpace, type Helm, heightOver, HANDS_OFF, isLeaping, noseOf, shownPose, SPACEFLIGHT, standingCraft, stepCraft, topOf } from '../engine/physics/index.ts';
import { GREAT_FLAMES, GREAT_SHIP, type Landing } from '../engine/world/index.ts';
import { standingPose } from './ship-journey.ts';

export const COCKPIT = {
  boardWithin: 14.5,
  stepsOut: 13,
  looksAlong: 0.35,
  blendSeconds: 1.3,
  chase: { behind: 25, above: 6.4, looksAhead: 34, swings: 3.4, boostBehind: 9, leansWithBank: 0.35 },
  parked: { behind: 23, above: 8 },
  zooms: [0.6, 3],
  fieldOfView: { calm: 1.02, fast: 1.4, inside: 1.22 },
  eyesClear: 2.2,
  jet: { idle: 0.5, cruise: 3.1, boost: 8.5, wide: 0.34 },
  streaks: { count: 54, from: 45, full: 190, around: 46, long: 0.05, wide: 0.018, strength: 0.32 },
  leap: { fieldOfView: 0.42, streaks: 420, around: [9, 85], ahead: 420, behind: 60, metresPerSecond: 620, long: [14, 70], wide: 0.16, strength: 2.6 },
  legsFold: [4, 14],
  sorrySeconds: 3,
  jumpMetres: 20,
} as const;

export interface Cockpit {
  readonly own: (pose: Pose) => void;
  readonly isOwned: () => boolean;
  readonly isSeated: () => boolean;
  readonly mode: () => Craft['mode'] | 'afoot';
  readonly craft: () => Craft | null;
  readonly isBeside: (being: Vec3) => boolean;
  readonly enter: (from: CameraPose) => void;
  readonly leave: (from: CameraPose) => { readonly at: Vec3; readonly facing: Vec3 } | null;
  readonly abandon: () => void;
  readonly step: (helm: Helm, wantsOut: boolean, seconds: number) => void;
  readonly look: (walking: CameraPose, zoom: number, inside: boolean, seconds: number) => CameraPose;
  readonly pose: (blend: number) => Pose;
  readonly power: () => number;
  readonly legs: () => number;
  readonly seatedFor: () => number;
  readonly hasFlown: () => boolean;
  readonly foundNoGround: () => boolean;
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

function tunnel(ship: Vec3, flow: Vec3, turn: ReturnType<typeof facingTurn>, far: number, clock: number): readonly Puff[] {
  if (far <= 0) return [];
  const { streaks, around, ahead, behind, metresPerSecond, long, wide, strength } = COCKPIT.leap;
  const whole = ahead + behind;
  return Array.from({ length: streaks }, (_, index): Puff => {
    const chance = (salt: number): number => {
      const mixed = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
      return mixed - Math.floor(mixed);
    };
    const past = (chance(1) + (clock * metresPerSecond * (0.7 + 0.6 * chance(2))) / whole) % 1;
    const [angle, out] = [chance(3) * Math.PI * 2, between(around[0], around[1], chance(4) ** 0.7)];
    const place = add(scale(flow, ahead - past * whole), rotateByQuaternion(turn, [Math.cos(angle) * out, Math.sin(angle) * out, 0]));
    const shows = clamped(past * 4) * clamped((1 - past) * 6);
    return { kind: 'streak', at: add(ship, place), along: rotateByQuaternion(turn, [0, 0, between(long[0], long[1], far)]), wide: wide * (0.5 + chance(5)), strength: strength * far * shows * (0.35 + chance(6)), heat: chance(7) < 0.75 ? -1 : 0, own: chance(8) };
  });
}

export function createCockpit(space: FlightSpace, landingUnder: (from: Vec3) => { readonly landing: Landing; readonly normal: Vec3 } | null): Cockpit {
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

  const insideView = (ship: Craft): CameraPose => {
    const pose = shownPose(ship, GREAT_SHIP.size);
    const eye = placedBy(pose, GREAT_SHIP.cockpit);
    return { eye, target: add(eye, scale(noseOf(ship), 40)), up: rotateByQuaternion(pose.turn, [0, 1, 0]), fieldOfView: widened(ship, COCKPIT.fieldOfView.inside) };
  };

  const poseAt = (blend: number): Pose => {
    const now = shownPose(craft!, GREAT_SHIP.size);
    return before && distanceBetween(before.at, craft!.at) < COCKPIT.jumpMetres + length(craft!.velocity) * STEP_SECONDS * 2 ? poseBetween(shownPose(before, GREAT_SHIP.size), now, blend) : now;
  };

  return {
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
      if (!craft || craft.mode !== 'standing') return null;
      [isSeated, from, blended] = [false, view, 0];
      const side = normalize(cross(topOf(craft), noseOf(craft)));
      return { at: normalize(add(craft.at, scale(side, COCKPIT.stepsOut))), facing: normalize(add(scale(side, -1), scale(noseOf(craft), COCKPIT.looksAlong))) };
    },
    abandon: () => {
      if (!isSeated) return;
      craft = craft?.mode === 'standing' ? craft : parked;
      [before, isSeated, blended] = [craft, false, 1];
    },
    step: (helm, wantsOut, seconds) => {
      if (!craft) return;
      before = craft;
      sorry = Math.max(0, sorry - seconds);
      if (!isSeated) {
        craft = stepCraft(craft, HANDS_OFF, space, seconds);
        return;
      }
      seatedFor += seconds;
      const asksToLand = wantsOut && !wantedOut && craft.mode === 'flying';
      wantedOut = wantsOut;
      const spot = asksToLand ? landingUnder(add(craft.at, craft.velocity)) : null;
      if (spot) {
        const pose = standingPose(spot.landing, spot.normal, noseOf(craft));
        craft = beginLanding(craft, pose.at, spot.normal);
      } else if (asksToLand) sorry = COCKPIT.sorrySeconds;
      const wasFlying = craft.mode;
      craft = stepCraft(craft, helm, space, seconds);
      hasFlown ||= craft.mode === 'flying';
      if (craft.mode === 'standing') parked = craft;
      if (wasFlying === 'landing' && craft.mode === 'standing') seatedFor = 0;
    },
    look: (walking, zoom, inside, seconds) => {
      const wished = isSeated && craft ? (inside ? insideView(craft) : chaseView(craft, zoom, seconds)) : walking;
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
      const rush = clamped((speed - streaks.from) / (streaks.full - streaks.from)) * (1 - 0.6 * smoothstep(200, 600, heightOver(craft, space)));
      const far = outOfAir(craft);
      if (rush <= 0 && far <= 0) return jets;
      const flow = normalize(craft.velocity);
      const turn = facingTurn(flow, Math.abs(flow[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      const cell = streaks.around;
      const air = Array.from({ length: rush > 0 ? streaks.count : 0 }, (_, index): Puff => {
        const chance = (salt: number): number => {
          const mixed = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
          return mixed - Math.floor(mixed);
        };
        const wrapped = (salt: number, coordinate: number): number => ((((chance(salt) * 2 * cell - coordinate) % (2 * cell)) + 2 * cell) % (2 * cell)) - cell;
        const place: Vec3 = [wrapped(1, eye[0]), wrapped(2, eye[1]), wrapped(3, eye[2])];
        const fade = clamped(2.5 - (2.5 * length(place)) / cell);
        return { kind: 'streak', at: add(eye, place), along: rotateByQuaternion(turn, [0, 0, Math.min(speed, SPACEFLIGHT.speed.spaceBoost) * streaks.long * 0.5]), wide: streaks.wide, strength: streaks.strength * rush * (1 - far) * fade, heat: 0, own: chance(4) };
      });
      return [...jets, ...air, ...tunnel(pose.at, flow, turn, far, seatedFor + blend * STEP_SECONDS)];
    },
  };
}
