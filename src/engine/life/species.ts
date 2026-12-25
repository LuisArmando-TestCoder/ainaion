import type { Vec3 } from '../math/vec3.ts';

export interface LegMount {
  readonly spineIndex: number;
  readonly ahead: number;
}

export interface Species {
  readonly name: string;
  readonly segment: number;
  readonly spineRadii: readonly number[];
  readonly spineHeights: readonly number[];
  readonly headLength: number;
  readonly headRadius: number;
  readonly legs: readonly LegMount[];
  readonly hipHalfWidth: number;
  readonly upperLeg: number;
  readonly lowerLeg: number;
  readonly legRadius: number;
  readonly footSpread: number;
  readonly stepLift: number;
  readonly stepTrigger: number;
  readonly maxLead: number;
  readonly stepSeconds: number;
  readonly quickestStepSeconds: number;
  readonly undulation: number;
  readonly undulationRate: number;
  readonly turnRate: number;
  readonly acceleration: number;
  readonly speeds: Readonly<Record<'wander' | 'investigate' | 'flee', number>>;
  readonly hearingRange: number;
  readonly curiosityDistance: number;
  readonly startleDistance: number;
  readonly wariness: number;
  readonly safeDistance: number;
  readonly wanderRadius: number;
  readonly arriveDistance: number;
  readonly watchSeconds: readonly [number, number];
  readonly restSeconds: readonly [number, number];
  readonly fleeSeconds: number;
  readonly maxSlope: number;
  readonly colors: Readonly<Record<'back' | 'band' | 'belly' | 'eye', Vec3>>;
}

export type BodyPlan = Pick<Species, 'segment' | 'spineHeights' | 'legs' | 'hipHalfWidth' | 'upperLeg' | 'lowerLeg' | 'footSpread' | 'stepLift' | 'stepTrigger' | 'maxLead' | 'stepSeconds' | 'quickestStepSeconds' | 'undulation' | 'undulationRate' | 'turnRate' | 'acceleration'>;

export const DUNE_SKINK: Species = {
  name: 'dune skink',
  segment: 0.15,
  spineRadii: [0.075, 0.09, 0.095, 0.09, 0.08, 0.065, 0.05, 0.038, 0.028, 0.02, 0.013],
  spineHeights: [0.17, 0.17, 0.165, 0.16, 0.15, 0.12, 0.09, 0.065, 0.045, 0.035, 0.025],
  headLength: 0.16,
  headRadius: 0.065,
  legs: [
    { spineIndex: 1, ahead: 0.02 },
    { spineIndex: 4, ahead: -0.02 },
  ],
  hipHalfWidth: 0.07,
  upperLeg: 0.18,
  lowerLeg: 0.18,
  legRadius: 0.026,
  footSpread: 0.18,
  stepLift: 0.06,
  stepTrigger: 0.09,
  maxLead: 0.12,
  stepSeconds: 0.24,
  quickestStepSeconds: 0.06,
  undulation: 0.35,
  undulationRate: 1.6,
  turnRate: 3.2,
  acceleration: 4,
  speeds: { wander: 0.45, investigate: 0.8, flee: 1.5 },
  hearingRange: 16,
  curiosityDistance: 4.5,
  startleDistance: 2.6,
  wariness: 5,
  safeDistance: 11,
  wanderRadius: 7,
  arriveDistance: 0.5,
  watchSeconds: [3, 6],
  restSeconds: [2, 5],
  fleeSeconds: 4,
  maxSlope: 0.9,
  colors: { back: [0.78, 0.52, 0.3], band: [0.55, 0.32, 0.18], belly: [0.93, 0.82, 0.64], eye: [0.05, 0.04, 0.03] },
};
