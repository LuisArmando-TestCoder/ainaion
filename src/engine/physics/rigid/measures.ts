/** @central How finely and how firmly the rigid bodies are simulated. `parts` is into how many short steps one step is cut; `contacts` and `joints` say how stiffly each mends an error, in hertz; a contact is looked for `looksAhead` metres before the touch and may stay `sinks` deep, so that what rests keeps touching. An impact is heard from `heardFrom` metres a second and bounces from `bouncesFrom`, and an island sleeps once every point of it has been slower than `still.speed` for a while. */
import type { Loosened } from '../../math/loosened.ts';

export const RIGID = {
  parts: 4,
  contacts: { hertz: 30, damping: 10, quickest: 3 },
  joints: { hertz: 60, damping: 2 },
  looksAhead: 0.02,
  feltAgain: { steps: 4, moves: 0.05 },
  sinks: 0.005,
  bouncesFrom: 1,
  heardFrom: 0.3,
  fastest: 120,
  fastestSpin: 30,
  still: { speed: 0.1, seconds: 0.5 },
} as const;

export type RigidMeasures = Loosened<typeof RIGID>;
