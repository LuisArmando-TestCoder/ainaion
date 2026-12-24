/** @central One oar and the hand on it. The hand has a strength, not a speed: against still water the stroke is slow and heavy, and it quickens as the boat begins to run. A stroke goes catch, drive, release, recover, and then waits a moment at the catch for the other oar when both pull the same way, so two held oars fall into time. Sweep is the blade's angle ahead of straight out, height is the middle of the blade over the water, and the force is what the water gives back to the blade, positive toward the bow. */
import { OAR } from '../world/rowboat.ts';

export const STROKE = {
  catchSweep: 0.68,
  finishSweep: -0.38,
  restSweep: 0.06,
  holdSweep: 0.02,
  driveHeight: -0.06,
  recoverHeight: 0.15,
  restHeight: 0.09,
  dipsPerSecond: 1.7,
  feathersIn: 0.18,
  wetFrom: 0.07,
  wetOver: 0.12,
  waterGrip: 58,
  strength: 96,
  hardStrength: 190,
  pushingShare: 0.72,
  holdStrength: 210,
  quickestDrive: 2.6,
  quickestHardDrive: 3.4,
  recoverRate: 2.3,
  hardRecoverRate: 3,
  quickening: 22,
  easesIn: 9,
  waitsForMate: 0.75,
} as const;

export type OarStage = 'rest' | 'recover' | 'drive' | 'hold';

export interface OarCommand {
  readonly pull: number;
  readonly hard: boolean;
  readonly hold: boolean;
}

export interface OarState {
  readonly stage: OarStage;
  readonly sweep: number;
  readonly rate: number;
  readonly height: number;
  readonly feather: number;
}

export interface OarStep {
  readonly oar: OarState;
  readonly force: number;
}

export const OAR_AT_REST: OarState = { stage: 'rest', sweep: STROKE.restSweep, rate: 0, height: STROKE.restHeight, feather: 1 };
export const LEFT_ALONE: OarCommand = { pull: 0, hard: false, hold: false };

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const toward = (current: number, target: number, most: number): number => current + clamp(target - current, -most, most);

export function wetShare({ height }: Pick<OarState, 'height'>): number {
  return clamp((STROKE.wetFrom - height) / STROKE.wetOver, 0, 1);
}

const startOf = (way: number): number => (way > 0 ? STROKE.catchSweep : STROKE.finishSweep);
const endOf = (way: number): number => startOf(-way);
const recoverRateOf = ({ hard }: OarCommand): number => (hard ? STROKE.hardRecoverRate : STROKE.recoverRate);

function secondsToCatch(oar: OarState, command: OarCommand): number {
  const way = Math.sign(command.pull);
  const whole = (STROKE.catchSweep - STROKE.finishSweep) / recoverRateOf(command);
  if (oar.stage === 'drive') return Math.abs(oar.sweep - endOf(way)) / Math.max(0.4, Math.abs(oar.rate)) + whole;
  return Math.abs(oar.sweep - startOf(way)) / recoverRateOf(command);
}

const AT_CATCH = 0.03;
const isAtCatch = (oar: OarState, way: number): boolean => oar.stage === 'recover' && Math.abs(oar.sweep - startOf(way)) < AT_CATCH;

export interface Mate {
  readonly oar: OarState;
  readonly command: OarCommand;
}

function waitsFor(mate: Mate, way: number): boolean {
  if (Math.sign(mate.command.pull) !== way || mate.command.hold || isAtCatch(mate.oar, way)) return false;
  return secondsToCatch(mate.oar, mate.command) < STROKE.waitsForMate;
}

function stageOf(oar: OarState, command: OarCommand, mate: Mate): OarStage {
  if (command.hold) return 'hold';
  const way = Math.sign(command.pull);
  if (way === 0) return 'rest';
  if (oar.stage === 'drive') return (oar.sweep - endOf(way)) * way > 0 ? 'drive' : 'recover';
  return isAtCatch(oar, way) && !waitsFor(mate, way) ? 'drive' : 'recover';
}

function eased(oar: OarState, sweep: number, quickest: number, seconds: number): number {
  const wanted = clamp((sweep - oar.sweep) * STROKE.easesIn, -quickest, quickest);
  return toward(oar.rate, wanted, STROKE.quickening * seconds);
}

function drivenRate(command: OarCommand, waterPast: number): number {
  const way = Math.sign(command.pull);
  const strength = (command.hard ? STROKE.hardStrength : STROKE.strength) * Math.abs(command.pull) * (way > 0 ? 1 : STROKE.pushingShare);
  const slip = Math.sqrt(strength / STROKE.waterGrip);
  const quickest = command.hard ? STROKE.quickestHardDrive : STROKE.quickestDrive;
  return -way * clamp((slip + waterPast * way) / OAR.bladeCentre, 0.12, quickest);
}

export function stepOar(before: OarState, command: OarCommand, mate: Mate, waterPast: number, seconds: number): OarStep {
  const stage = stageOf(before, command, mate);
  const inWater = stage === 'drive' || stage === 'hold';
  const height = toward(before.height, inWater ? STROKE.driveHeight : stage === 'recover' ? STROKE.recoverHeight : STROKE.restHeight, STROKE.dipsPerSecond * seconds);
  const isClear = height > STROKE.wetFrom;
  const feather = toward(before.feather, inWater || !isClear || (stage === 'recover' && Math.abs(before.sweep - startOf(Math.sign(command.pull))) < 0.3) ? 0 : 1, seconds / STROKE.feathersIn);
  const goal = stage === 'recover' ? startOf(Math.sign(command.pull)) : stage === 'hold' ? STROKE.holdSweep : STROKE.restSweep;
  const rate = stage === 'drive' ? toward(before.rate, drivenRate(command, waterPast), STROKE.quickening * seconds) : isClear || stage === 'hold' ? eased(before, goal, recoverRateOf(command), seconds) : toward(before.rate, 0, STROKE.quickening * seconds);
  const oar: OarState = { stage, sweep: before.sweep + rate * seconds, rate, height, feather };
  const past = waterPast + rate * OAR.bladeCentre;
  const most = stage === 'hold' ? STROKE.holdStrength : Infinity;
  const force = clamp(-STROKE.waterGrip * past * Math.abs(past), -most, most) * wetShare(oar) * (1 - 0.9 * feather);
  return { oar, force };
}
