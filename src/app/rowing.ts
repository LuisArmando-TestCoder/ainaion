/** @central Between the controls and the oars. The left hand on the keys works the oar on the left of the picture and the right hand the one on the right, whichever way the camera looks; a side stays with its oar for as long as any oar is worked, so turning the camera in the middle of a stroke never swaps them. In the air the hand that brakes on the water lifts the boat instead. Shows the short help beside the boat, and lets the rower look around in first person. */
import { distanceBetween, dot, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { type OarCommands, type WalkerState } from '../engine/physics/index.ts';
import { POINT_OF_VIEW } from './point-of-view.ts';

export const ROWING_HELP = { shownFor: 14 } as const;

export const ROWERS_EYES = { aboveHead: 0.05, looksDown: 0.3, lowersPerSecond: 2.5, settlesIn: 0.6, farthestEase: 6 } as const;

export interface HandsCommand {
  readonly left: number;
  readonly right: number;
  readonly hard: boolean;
  readonly hold: boolean;
  readonly climbs: number;
}

export const HANDS_STILL: HandsCommand = { left: 0, right: 0, hard: false, hold: false, climbs: 0 };

const clampOne = (value: number): number => Math.max(-1, Math.min(1, value));

export function handsFrom(both: number, left: number, right: number): Pick<HandsCommand, 'left' | 'right'> {
  return { left: clampOne(both + left), right: clampOne(both + right) };
}

export interface RowingHands {
  readonly oars: (hands: HandsCommand, cameraForward: Vec3, bow: Vec3) => OarCommands;
}

export function createRowingHands(): RowingHands {
  let portIsLeft = true;
  return {
    oars: ({ left, right, hard, hold }, cameraForward, bow) => {
      if (left === 0 && right === 0) portIsLeft = dot(cameraForward, bow) >= 0;
      const command = (pull: number): OarCommands[number] => ({ pull, hard, hold });
      return portIsLeft ? [command(left), command(right)] : [command(right), command(left)];
    },
  };
}

export interface Rower {
  readonly walker: WalkerState;
  readonly head: Vec3;
  readonly isAboard: boolean;
  readonly facesAhead?: boolean;
  readonly looksLevel?: boolean;
}

export interface RowersEyes {
  readonly standing: (rower: Rower, seconds: number) => Vec3;
  readonly lowered: () => number;
  readonly facing: (rower: Rower, orbit: number, isFirstPerson: boolean) => Vec3;
}

export function createRowersEyes(): RowersEyes {
  let straightOrbit = 0;
  let wasAboard = false;
  let lowered = 0;
  let last: Vec3 | null = null;
  let easing: { readonly from: Vec3; readonly spent: number } | null = null;
  return {
    lowered: () => lowered,
    standing: ({ walker, head, isAboard, looksLevel = false }, seconds) => {
      const place = isAboard ? sub(head, scale(normalize(head), POINT_OF_VIEW.eyeHeight - ROWERS_EYES.aboveHead)) : walker.position;
      if (isAboard !== wasAboard && last !== null && distanceBetween(last, place) < ROWERS_EYES.farthestEase) easing = { from: last, spent: 0 };
      wasAboard = isAboard;
      lowered += ((isAboard && !looksLevel ? ROWERS_EYES.looksDown : 0) - lowered) * (1 - Math.exp(-ROWERS_EYES.lowersPerSecond * seconds));
      if (easing) easing = easing.spent + seconds < ROWERS_EYES.settlesIn ? { ...easing, spent: easing.spent + seconds } : null;
      const share = easing ? easing.spent / ROWERS_EYES.settlesIn : 1;
      last = easing ? mix(easing.from, place, share * share * (3 - 2 * share)) : place;
      return last;
    },
    facing: ({ walker, isAboard, facesAhead = false }, orbit, isFirstPerson) => {
      if (!isAboard || !isFirstPerson) straightOrbit = orbit;
      return isAboard ? rotateAround(scale(walker.forward, facesAhead ? 1 : -1), normalize(walker.position), orbit - straightOrbit) : walker.forward;
    },
  };
}

export type BoatHelp = 'none' | 'board' | 'row' | 'rise' | 'sail';

export interface BoatScene {
  readonly isAboard: boolean;
  readonly isInReach: boolean;
  readonly isAloft?: boolean;
  readonly mayRise?: boolean;
}

export interface BoatHint {
  readonly step: (scene: BoatScene, seconds: number) => BoatHelp;
}

function helpFor({ isAboard, isInReach, isAloft = false, mayRise = false }: BoatScene): BoatHelp {
  if (!isAboard) return isInReach ? 'board' : 'none';
  if (isAloft) return 'sail';
  return mayRise ? 'rise' : 'row';
}

export function createBoatHint(): BoatHint {
  let last: BoatHelp = 'none';
  let shownFor = 0;
  return {
    step: (scene, seconds) => {
      const help = helpFor(scene);
      shownFor = help === last ? shownFor + seconds : seconds;
      last = help;
      return help === 'board' || shownFor < ROWING_HELP.shownFor ? help : 'none';
    },
  };
}
