/** @central Every knob of the two giants. `height` is the one number that says how big they are, in metres from the soles to the highest feather; the tallest mountain stands about 35 m above the sea. Lengths marked "of height" grow with it, and the walk slows down as it grows, the way a long pendulum does. */
import { GRAVITY } from '../../gravity/pull.ts';

export const GIANT = {
  height: 80,
  gravity: GRAVITY,
  briskness: 0.06,
  stride: 0.37,
  onGround: 0.63,
  standsBelowToe: { 'hind left': 0, 'fore left': 0.0072, 'hind right': 0, 'fore right': 0.0058 },
  sinksIn: 0.16,
  phases: { 'hind left': 0, 'fore left': 0.25, 'hind right': 0.5, 'fore right': 0.75 },
  lift: 0.055,
  heelRises: 0.65,
  heelRisesFrom: 0.74,
  landsToesUp: 0.12,
  crouch: 0.038,
  fullStretch: 0.985,
  bob: 0.0055,
  sway: 0.011,
  hipRoll: 0.032,
  hipYaw: 0.04,
  chestYaw: 0.03,
  slopeFollow: 0.55,
  nod: 0.03,
  looksAheadMetres: 45,
  mostLook: 0.5,
  gazeRadians: 0.16,
  gazeSeconds: 41,
} as const;

export const GIANT_REST = { slowsSeconds: 2.2, stopsBelow: 0.02, settlesSeconds: 2.6, looksAside: 0.85, singsUp: 0.3, breathes: 0.05, breathSeconds: 9 } as const;

export const GIANT_ANSWERS = { lifts: { metres: 7, ahead: 3, seconds: 3.4, holds: 10, kicks: { metres: 0.5, every: 1.3, lasts: 2.6 } }, watches: { seconds: 1.8, most: 0.4, perRise: 0.7 } } as const;

export const LEG_NAMES = ['hind left', 'fore left', 'hind right', 'fore right'] as const;
export type LegName = (typeof LEG_NAMES)[number];

export const strideMetres = GIANT.stride * GIANT.height;
export const giantSpeed = Math.sqrt(GIANT.briskness * GIANT.gravity * 0.55 * GIANT.height);
export const strideSeconds = strideMetres / giantSpeed;
