/** @central The woods a planet can switch on. Each biome here is only its rules: what grows in it, how much room each thing takes and what ground it asks for. A planet's recipe takes `STORYBOOK_BIOMES`, or any of them, as its `biomes`; frontier.ts then joins them to whatever they border. */
import type { BiomeRules } from '../placement-rules.ts';
import { leavesThickets, THICKET_RULES } from './thicket.ts';
import { TREE_HABIT } from '../plant-age.ts';
import { FALLEN_OAK } from './fallen-oak.ts';
import { awayFrom, inDrifts, likes, near, rulesOf, type Species } from './sowing.ts';

export const PINE_REACH = 2.35;
export const PINE_ROOM = 1.95;

const low = (stem: number, spread: number, to: number) => ({ stem, spread, from: 0, to });
const OPEN = [awayFrom('toTrail', 0.75, 1.15)] as const;

export const OFF_THE_TRAIL = 0.5;

export const FLORA = {
  amber: { room: { stem: 0.25, spread: 0.75, from: 0.3, to: 1.4 }, suits: [], sizes: [1.6, 2.9], perSquare: 0.6, likes: [awayFrom('toTrail', 3, 4.6), awayFrom('toTrunk', 0.8, 1.6), inDrifts(9, 0.6, 20)] },
  bush: { room: { stem: 0.15, spread: 0.6, from: 0.1, to: 0.9 }, suits: [], sizes: [0.9, 1.9], perSquare: 1.6, likes: [awayFrom('toTrail', 1.9, 3.2), inDrifts(5, 0.8, 21)] },
  fern: { room: low(0.05, 0.42, 0.6), suits: [], sizes: [0.6, 1.15], perSquare: 2.4, likes: [...OPEN, awayFrom('toTrail', 1, 1.9), likes('light', 0.55, 0.5), inDrifts(4.5, 0.75, 22)] },
  shadeFern: { room: low(0.05, 0.42, 0.6), suits: [], sizes: [0.6, 1.2], perSquare: 2.4, likes: [...OPEN, awayFrom('toTrail', 1, 1.9), likes('light', 0.1, 0.35)] },
  lupin: { room: low(0.04, 0.11, 0.4), suits: [], sizes: [0.7, 1.25], perSquare: 6, likes: [...OPEN, near('toTrail', 3.4, 5.5, OFF_THE_TRAIL), inDrifts(2.6, 0.32, 23)] },
  rosy: { room: low(0.04, 0.11, 0.4), suits: [], sizes: [0.6, 1.1], perSquare: 5, likes: [...OPEN, near('toTrail', 3.4, 6, OFF_THE_TRAIL), inDrifts(2.4, 0.22, 24)] },
  redbell: { room: low(0.05, 0.16, 0.5), suits: [], sizes: [0.45, 0.75], perSquare: 8, likes: [...OPEN, near('toTrail', 2.4, 4, OFF_THE_TRAIL), inDrifts(3, 0.42, 25)] },
  trillium: { room: low(0.05, 0.2, 0.5), suits: [], sizes: [0.36, 0.55], perSquare: 7, likes: [...OPEN, near('toTrail', 2.2, 3.4, OFF_THE_TRAIL), inDrifts(2.2, 0.42, 26)] },
  susan: { room: low(0.05, 0.2, 0.6), suits: [], sizes: [0.45, 0.65], perSquare: 6, likes: [...OPEN, near('toTrail', 2.2, 3.2, OFF_THE_TRAIL), inDrifts(2, 0.3, 27)] },
  broadleaf: { room: low(0.05, 0.26, 0.4), suits: [], sizes: [0.4, 0.75], perSquare: 6, likes: [...OPEN, near('toTrail', 4, 7, OFF_THE_TRAIL)] },
} as const satisfies Record<string, Species>;

export const UNDERGROWTH = {
  ...FLORA,
  grass: { room: low(0.03, 0.09, 0.5), suits: [], sizes: [0.35, 0.85], perSquare: 16, likes: [awayFrom('toTrail', 0.6, 1.3), likes('light', 0.8, 0.5), inDrifts(3, 0.5, 28)] },
  cover: { room: low(0.02, 0.09, 0.12), suits: [], sizes: [0.24, 0.5], perSquare: 34, likes: [awayFrom('toTrail', 0.35, 1.1)] },
} as const satisfies Record<string, Species>;

export const OLD_TREE = { tall: 17, crown: 5, trunkUntil: 0.42 } as const;

export const TREES_KEPT = { tallest: 9 } as const;

export const FOREST_KINDS = {
  oldTree: { room: { stem: 1, spread: 2.5, from: 7, to: OLD_TREE.tall }, habit: TREE_HABIT, ...TREES_KEPT, suits: [({ slope }) => slope < 0.9, ({ wet }) => wet < 0.9], sizes: [0.8, 1.1], perSquare: 0.26, likes: [awayFrom('toTrail', 2.2, 3)] },
  conifer: { room: { stem: 0.4, spread: PINE_ROOM, from: 1, to: 14 }, habit: TREE_HABIT, ...TREES_KEPT, suits: [({ slope }) => slope < 1.1, ({ wet }) => wet < 0.9], sizes: [0.3, 0.55], perSquare: 0.12, likes: [leavesThickets, awayFrom('toTrail', 1.8, 2.8)] },
  autumn: { room: { stem: 0.4, spread: 2.5, from: 2.4, to: 9.5 }, habit: TREE_HABIT, ...TREES_KEPT, suits: [({ slope }) => slope < 1.1, ({ wet }) => wet < 0.9], sizes: [0.4, 0.75], perSquare: 0.08, likes: [leavesThickets, awayFrom('toTrail', 2, 3), inDrifts(26, 0.5, 38)] },
  fallenOak: { room: { stem: FALLEN_OAK.stem, spread: FALLEN_OAK.stem, from: 0, to: 1.2 }, suits: [({ slope }) => slope < 0.7, ({ wet }) => wet < 0.9], touches: Object.keys(UNDERGROWTH), sizes: [0.7, 1.1], perSquare: FALLEN_OAK.perSquare, likes: [awayFrom('toTrail', 2.2, 3.4)] },
  ...UNDERGROWTH,
} as const satisfies Record<string, Species>;

const isDry = ({ wet }: { readonly wet: number }): boolean => wet < 0.97;

export const VALLEY_RULES: BiomeRules = {
  borders: [],
  elements: {
    golden: { room: { stem: 2.2, spread: 9, from: 4, to: 17 }, habit: TREE_HABIT, suits: [isDry] },
    stone: { room: { stem: 1, spread: 1, from: 0, to: 0.8 }, suits: [({ slope }) => slope > 0.3] },
    autumn: { room: { stem: 0.4, spread: 2.5, from: 2.4, to: 9.5 }, habit: TREE_HABIT, suits: [isDry, ({ slope }) => slope < 1.1], keepsFrom: { golden: 1 } },
    conifer: { room: { stem: 0.4, spread: PINE_ROOM, from: 1, to: 14 }, habit: TREE_HABIT, suits: [isDry, ({ slope }) => slope < 1.4], keepsFrom: { golden: 1 } },
    red: { room: { stem: 0.9, spread: 1.1, from: 0, to: 1.6 }, suits: [isDry] },
    green: { room: { stem: 0.9, spread: 1.1, from: 0, to: 1.5 }, suits: [isDry] },
    pink: { room: { stem: 0.6, spread: 0.8, from: 0, to: 1.1 }, suits: [isDry] },
    wetStone: { room: { stem: 0.75, spread: 0.75, from: 0, to: 0.6 }, suits: [({ slope }) => slope < 1.4] },
    fern: { room: { stem: 0.2, spread: 0.55, from: 0, to: 0.6 }, suits: [({ slope }) => slope < 1.2], touches: ['wetStone', 'stone'] },
    ivy: { room: { stem: 0.1, spread: 0.6, from: 0, to: 0.8 }, suits: [], touches: ['stone'], needs: { kind: 'stone', within: 1.5 } },
  },
};

export const COAST_RULES: BiomeRules = {
  borders: [],
  elements: {
    stack: { room: { stem: 9, spread: 9, from: 0, to: 22 }, suits: [({ wet }) => wet >= 1] },
    stone: { room: { stem: 1.2, spread: 1.2, from: 0, to: 0.9 }, suits: [({ slope }) => slope < 1.2] },
    autumn: { room: { stem: 0.4, spread: 2.5, from: 2.4, to: 9.5 }, habit: TREE_HABIT, suits: [({ wet }) => wet < 0.5, ({ slope }) => slope < 1.2] },
    conifer: { room: { stem: 0.4, spread: PINE_ROOM, from: 1, to: 15 }, habit: TREE_HABIT, suits: [({ wet }) => wet < 0.5, ({ slope }) => slope < 1.8] },
  },
};

export const MEADOW_RULES: BiomeRules = {
  borders: [],
  elements: {
    boulder: { room: { stem: 0.9, spread: 0.9, from: 0, to: 0.7 }, suits: [({ slope }) => slope < 1] },
    bloom: { room: { stem: 0.16, spread: 0.3, from: 0.2, to: 0.7 }, suits: [({ slope }) => slope < 1] },
  },
};

const withFlora = ({ borders, elements }: BiomeRules): BiomeRules => ({ borders, elements: { ...FLORA, ...elements } });

export const STORYBOOK_BIOMES = {
  'storybook forest': rulesOf(FOREST_KINDS),
  'golden valley': withFlora(VALLEY_RULES),
  'misty coast': withFlora(COAST_RULES),
  'flower meadow': withFlora(MEADOW_RULES),
  'flowering thicket': THICKET_RULES,
} as const satisfies Readonly<Record<string, BiomeRules>>;
