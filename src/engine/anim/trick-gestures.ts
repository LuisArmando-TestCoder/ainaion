/** @central What the limbs do to make each trick of anim/board-tricks.ts, as riders are taught it. A trick is told in five stages, and each has one or more beats: the body `winds` up against the turn and crouches, `pops` off the tail or throws arms and head into the turn, `tricks` with the knees drawn up, `catches` the board or opens to see the ground, and `lands` on soft knees. Between the beats everything runs on, the arms a little ahead of the legs. A beat is told for a rider whose chest faces the `toes` side: feet and arms as `lead` and `rear`, a foot by how far it goes toward the toes, up and toward the nose, and how far its tip `dips`; `twists` goes with the spin and `nods` forward, both wound through the joints by the rigging engine; `pitches` lifts the nose of the board, in degrees. */
import { type Track, trackThrough, valuesAt } from '../math/track.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { BoardTrickName } from './board-tricks.ts';
import type { ArmSwing } from './leaping.ts';

export const TRICK_STAGES = ['winds', 'pops', 'tricks', 'catches', 'lands'] as const;
export type TrickStage = (typeof TRICK_STAGES)[number];

type Foot = readonly [toes: number, up: number, nose: number, dips: number];
type Arm = readonly [swing: number, bend: number, aside: number];

export interface Beat {
  readonly by: number;
  readonly lead?: Foot;
  readonly rear?: Foot;
  readonly arms?: readonly [lead: Arm, rear: Arm];
  readonly sinks?: number;
  readonly leans?: number;
  readonly twists?: number;
  readonly nods?: number;
  readonly pitches?: number;
}

export interface FootGesture {
  readonly by: Vec3;
  readonly dips: number;
}

export interface Gesture {
  readonly feet: Readonly<Record<'lead' | 'rear', FootGesture>>;
  readonly arms: Readonly<Record<'lead' | 'rear', ArmSwing>>;
  readonly armsBy: number;
  readonly sinks: number;
  readonly leans: number;
  readonly twists: number;
  readonly nods: number;
  readonly pitches: number;
}

const CROUCHED: readonly [Arm, Arm] = [[-0.35, 0.4, 0.4], [-0.5, 0.35, 0.45]];
const THROWN: readonly [Arm, Arm] = [[0.85, 0.45, 0.75], [0.55, 0.45, 0.9]];
const BALANCED: readonly [Arm, Arm] = [[0.45, 0.35, 1.25], [0.1, 0.4, 1.35]];
const SOFTENED: readonly [Arm, Arm] = [[0.5, 0.5, 0.8], [0.2, 0.55, 0.9]];
const ACROSS: readonly [Arm, Arm] = [[-0.9, 0.5, 0.5], [0.9, 0.9, 0.15]];
const ROUND: readonly [Arm, Arm] = [[1.3, 0.6, 0.75], [-0.35, 0.9, 0.35]];

type Stages = Readonly<Record<TrickStage, readonly [Beat, ...Beat[]]>>;

const grabbed = (folds: Partial<Beat>, opens: Partial<Beat> = {}): Stages => ({
  winds: [{ by: 0.07, sinks: 0.12, leans: 0.18, arms: CROUCHED, nods: 0.25 }],
  pops: [{ by: 0.2, sinks: -0.05, leans: -0.08, arms: THROWN, nods: -0.15 }],
  tricks: [{ by: 0.45, ...folds }],
  catches: [{ by: 0.8, sinks: -0.04, arms: BALANCED, nods: 0.1, ...opens }],
  lands: [{ by: 0.93, sinks: 0.1, leans: 0.12, arms: SOFTENED }],
});

export const TRICK_GESTURES: Readonly<Record<BoardTrickName, Stages>> = {
  'The 900': {
    winds: [{ by: 0.06, twists: -1.5, sinks: 0.16, leans: 0.15, arms: ACROSS }],
    pops: [{ by: 0.15, twists: 1.5, sinks: -0.06, leans: -0.05, arms: ROUND }],
    tricks: [{ by: 0.32, twists: 2, sinks: 0.1, nods: 0.5 }, { by: 0.68, twists: 1.6, sinks: 0.1, nods: 0.45 }],
    catches: [{ by: 0.85, twists: 0.5, sinks: -0.05, nods: 0.15, arms: BALANCED }],
    lands: [{ by: 0.95, sinks: 0.12, leans: 0.12, arms: SOFTENED }],
  },
  'Misty Flip': {
    winds: [{ by: 0.07, twists: -1.2, nods: -0.3, sinks: 0.14, arms: [[1.9, 0.4, 0.6], [-0.3, 0.5, 0.8]] }],
    pops: [{ by: 0.18, twists: 1, nods: 1, sinks: -0.05, leans: 0.15, arms: [[0.3, 0.5, 0.1], [1.2, 0.6, 0.6]] }],
    tricks: [{ by: 0.42, twists: 1.3, nods: 1.1, sinks: 0.06 }],
    catches: [{ by: 0.8, twists: 0.3, nods: -0.2, sinks: -0.05, arms: BALANCED }],
    lands: [{ by: 0.94, sinks: 0.12, leans: 0.1, arms: SOFTENED }],
  },
  '360 Varial McTwist': {
    winds: [{ by: 0.05, twists: -1.3, sinks: 0.15, arms: ACROSS }],
    pops: [{ by: 0.13, twists: 1.5, nods: 0.5, sinks: -0.04, arms: [[0.2, 0.6, 0.1], [1.4, 0.6, 0.6]] }],
    tricks: [
      { by: 0.27, twists: 1.7, nods: 0.5, sinks: 0.08 },
      { by: 0.37, twists: 1.5, nods: 0.5, lead: [-0.08, 0.15, 0.08, 0.35], rear: [0.02, 0.15, -0.08, 0.2], arms: BALANCED },
      { by: 0.62, twists: 1.1, nods: 0.45, lead: [-0.08, 0.16, 0.08, 0.2], rear: [0.02, 0.16, -0.08, 0.1], arms: BALANCED },
    ],
    catches: [{ by: 0.78, twists: 0.4, nods: 0.15, arms: BALANCED }],
    lands: [{ by: 0.94, sinks: 0.12, leans: 0.12, arms: SOFTENED }],
  },
  'FS 540': {
    winds: [{ by: 0.07, twists: -1.4, sinks: 0.14, leans: 0.1, arms: ACROSS }],
    pops: [{ by: 0.18, twists: 1.5, sinks: -0.07, leans: -0.08, arms: ROUND }],
    tricks: [{ by: 0.42, twists: 1.9, sinks: 0.08, nods: 0.25 }],
    catches: [{ by: 0.8, twists: 0.4, sinks: -0.04, arms: BALANCED }],
    lands: [{ by: 0.94, sinks: 0.12, leans: 0.12, arms: SOFTENED }],
  },
  'Ghetto Bird': {
    winds: [{ by: 0.06, sinks: 0.16, leans: 0.2, twists: 0.4, arms: CROUCHED }],
    pops: [
      { by: 0.15, sinks: -0.07, pitches: 20, lead: [-0.01, 0.13, -0.05, 0.25], rear: [0, -0.07, 0, 0.3], arms: THROWN },
      { by: 0.24, sinks: -0.02, lead: [-0.2, 0.2, 0.16, 0.8], rear: [0.02, 0.15, -0.05, 0.35], arms: BALANCED },
    ],
    tricks: [{ by: 0.42, twists: -0.9, sinks: -0.02, lead: [-0.04, 0.27, 0.16, 0.25], rear: [0.04, 0.26, -0.16, 0.15], arms: [[0.6, 0.4, 1.4], [0.2, 0.4, 1.5]] }],
    catches: [{ by: 0.6, twists: 1.5, lead: [0, 0.03, 0, 0.1], rear: [0, 0, 0, 0], arms: ROUND }, { by: 0.76, twists: 1, sinks: -0.03, arms: BALANCED }],
    lands: [{ by: 0.93, sinks: 0.14, leans: 0.14, arms: SOFTENED }],
  },
  'Casper Flip 360 Flip': {
    winds: [{ by: 0.05, sinks: 0.16, leans: 0.2, arms: CROUCHED }],
    pops: [{ by: 0.12, sinks: -0.06, pitches: 16, lead: [-0.01, 0.1, -0.05, 0.2], rear: [0, -0.06, 0, 0.3], arms: THROWN }],
    tricks: [
      { by: 0.2, lead: [-0.25, 0.12, 0.02, 0.5], rear: [0, 0.16, -0.06, 0.2], arms: BALANCED },
      { by: 0.36, sinks: 0.02, lead: [-0.3, -0.16, -0.06, 0], rear: [0, 0.07, -0.04, 0.25], arms: BALANCED },
      { by: 0.47, twists: 0.9, lead: [-0.34, -0.1, 0, 0], rear: [0, 0.07, -0.02, 0.3], arms: ROUND },
      { by: 0.56, twists: -0.5, lead: [-0.36, 0.14, 0.1, 0.6], rear: [0.06, 0.2, -0.08, 0.5], arms: BALANCED },
      { by: 0.7, sinks: -0.02, lead: [-0.04, 0.27, 0.16, 0.25], rear: [0.04, 0.26, -0.16, 0.15], arms: [[0.6, 0.4, 1.4], [0.2, 0.4, 1.5]] },
    ],
    catches: [{ by: 0.89, lead: [0, 0, 0, 0], rear: [0, 0.03, 0, 0.1], arms: BALANCED }],
    lands: [{ by: 0.96, sinks: 0.13, leans: 0.12, arms: SOFTENED }],
  },
  'Weddle Backflip': {
    winds: [{ by: 0.07, nods: 0.7, sinks: 0.16, leans: 0.15, arms: CROUCHED }],
    pops: [{ by: 0.19, nods: -1.2, sinks: -0.1, leans: -0.2, arms: [[2.6, 0.2, 0.3], [2.6, 0.2, 0.3]] }],
    tricks: [{ by: 0.42, nods: 0.6, sinks: 0.06 }, { by: 0.64, nods: 0.2, sinks: 0.04 }],
    catches: [{ by: 0.82, nods: -0.5, sinks: -0.06, arms: BALANCED }],
    lands: [{ by: 0.94, nods: 0.25, sinks: 0.13, leans: 0.12, arms: SOFTENED }],
  },
  Indy: grabbed({ sinks: 0.08, nods: 0.3, twists: 0.4 }),
  Melon: grabbed({ sinks: 0.06, nods: 0.15, twists: -0.7 }, { twists: -0.2 }),
  Nosegrab: grabbed({ sinks: 0.05, nods: 0.45, twists: -0.3 }),
};

export const GESTURE_OVERLAP = { arms: 0.035, trunk: 0.02, rearFoot: 0.015 } as const;

const STILL_FOOT: Foot = [0, 0, 0, 0];
const flattened = ({ lead = STILL_FOOT, rear = STILL_FOOT, arms, sinks = 0, leans = 0, twists = 0, nods = 0, pitches = 0 }: Omit<Beat, 'by'>): readonly number[] => [...lead, ...rear, ...(arms ?? BALANCED).flat(), arms ? 1 : 0, sinks, leans, twists, nods, pitches];

function trackOf(stages: Stages): Track {
  const beats = TRICK_STAGES.flatMap((stage) => stages[stage]);
  return trackThrough([0, ...beats.map(({ by }) => by), 1], [flattened({}), ...beats.map(flattened), flattened({})]);
}

const TRACKS = Object.fromEntries(Object.entries(TRICK_GESTURES).map(([name, stages]) => [name, trackOf(stages)])) as Readonly<Record<BoardTrickName, Track>>;

const footIn = (numbers: readonly number[], from: number): FootGesture => ({ by: [numbers[from]!, numbers[from + 1]!, numbers[from + 2]!], dips: numbers[from + 3]! });
const armIn = (numbers: readonly number[], from: number): ArmSwing => ({ swing: numbers[from]!, bend: numbers[from + 1]!, aside: numbers[from + 2]! });

export function gestureAt(name: BoardTrickName, share: number): Gesture {
  const ahead = (by: number): readonly number[] => valuesAt(TRACKS[name], share <= 0 ? 0 : Math.min(1, share + by));
  const [now, arms, trunk, rear] = [ahead(0), ahead(GESTURE_OVERLAP.arms), ahead(GESTURE_OVERLAP.trunk), ahead(GESTURE_OVERLAP.rearFoot)];
  return {
    feet: { lead: footIn(now, 0), rear: footIn(rear, 4) },
    arms: { lead: armIn(arms, 8), rear: armIn(arms, 11) },
    armsBy: arms[14]!,
    sinks: now[15]!,
    leans: trunk[16]!,
    twists: trunk[17]!,
    nods: trunk[18]!,
    pitches: now[19]!,
  };
}
