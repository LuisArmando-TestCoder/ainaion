/** @central How the bark of one kind of tree differs from another's. All of them are the same layers of materials/bark.ts, and a habit only says how closely the plates stand round the limb (`around`), how soon they end along it (`along`) and how deep the furrows are (`deep`): an oak is ridged, a pine has scales, a cypress long strings, a young jungle trunk is almost smooth and a cherry wears rings. So a new kind of tree costs three numbers and no shader of its own. `barkHabit` is the number a shader knows a habit by. */
import { f } from '../../../math/wgsl-values.ts';

interface BarkHabit {
  readonly around: number;
  readonly along: number;
  readonly deep: number;
}

export const BARK_HABITS = {
  ridged: { around: 1, along: 1, deep: 1 },
  scaly: { around: 1.1, along: 2.2, deep: 0.85 },
  stringy: { around: 1.7, along: 0.45, deep: 0.9 },
  smooth: { around: 0.6, along: 0.8, deep: 0.6 },
  ringed: { around: 0.28, along: 5.5, deep: 0.5 },
} as const satisfies Readonly<Record<string, BarkHabit>>;

export type BarkHabitName = keyof typeof BARK_HABITS;
export const BARK_HABIT_NAMES = Object.keys(BARK_HABITS) as readonly BarkHabitName[];

export const barkHabit = (name: BarkHabitName): string => `${BARK_HABIT_NAMES.indexOf(name)}u`;

export const BARK_HABITS_WGSL = `
const BARK_HABITS = array<vec3f, ${BARK_HABIT_NAMES.length}>(${Object.values(BARK_HABITS).map(({ around, along, deep }) => `vec3f(${f(around)}, ${f(along)}, ${f(deep)})`).join(', ')});
`;
