/** @central Where on a round planet each wood lives, and how thickly it is sown there. `inside` says how many metres a place lies within a wood; it is negative outside, and frontier.ts turns it into the graceful edge. A wood that `fillsGaps` grows in all the others and beyond them, on whatever ground their own plants leave free. Two slow fields share the land out, so the woods lie side by side, and whatever a recipe leaves out is simply left to its neighbours. */
import type { Vec3 } from '../../math/vec3.ts';
import { gradientNoise3 } from '../noise.ts';
import { AUTUMN_CROWN, CROWN_KINDS } from './autumn-crown.ts';
import { FLORA, FOREST_KINDS } from './biomes.ts';
import type { STORYBOOK_BIOMES } from './storybook.ts';
import { awayFrom, inDrifts, likes, type Species } from './sowing.ts';
import { BUSHES, leavesThickets } from './thicket.ts';

export const HABITATS = { metres: 210, steep: 0.8, forestFrom: -14, salts: [410, 411], shoreMetres: 4 } as const;

export type WoodName = keyof typeof STORYBOOK_BIOMES;
export type Sowing = Pick<Species, 'sizes' | 'perSquare' | 'likes'>;

export interface Country {
  readonly toForest: number;
  readonly toValley: number;
  readonly toCrown: number;
}

export interface Habitat {
  readonly inside?: (country: Country) => number;
  readonly fillsGaps?: true;
  readonly leavesTo?: string;
  readonly sown: Readonly<Record<string, Sowing>>;
}

const OFF_TRAIL = awayFrom('toTrail', 1.2, 2.4);

export const HABITAT: Readonly<Record<WoodName, Habitat>> = {
  'storybook forest': { inside: ({ toForest, toCrown }) => Math.min(toForest, -toCrown), sown: { oldTree: FOREST_KINDS.oldTree, fallenOak: FOREST_KINDS.fallenOak, conifer: FOREST_KINDS.conifer, autumn: FOREST_KINDS.autumn, ...FLORA } },
  'autumn crown': { inside: ({ toCrown }) => toCrown, sown: CROWN_KINDS },
  'golden valley': {
    inside: ({ toForest, toValley, toCrown }) => Math.min(-toForest, toValley, -toCrown),
    sown: {
      ...FLORA,
      golden: { sizes: [0.85, 1], perSquare: 0.003, likes: [OFF_TRAIL] },
      autumn: { sizes: [0.8, 1.15], perSquare: 0.24, likes: [OFF_TRAIL, leavesThickets, inDrifts(34, 0.6, 31)] },
      conifer: { sizes: [0.8, 1.2], perSquare: 0.3, likes: [OFF_TRAIL, leavesThickets] },
      stone: { sizes: [0.4, 1.1], perSquare: 0.03, likes: [OFF_TRAIL] },
      wetStone: { sizes: [0.25, 0.8], perSquare: 0.05, likes: [likes('wet', 0.95, 0.12)] },
      reed: { sizes: [0.9, 1.7], perSquare: 0, likes: [likes('wet', 0.8, 0.12)] },
      red: { sizes: [0.6, 1.2], perSquare: 0.18, likes: [OFF_TRAIL, inDrifts(16, 0.3, 32)] },
      green: { sizes: [0.6, 1.2], perSquare: 0.2, likes: [OFF_TRAIL, inDrifts(14, 0.4, 33)] },
      pink: { sizes: [0.6, 1.1], perSquare: 0.1, likes: [OFF_TRAIL, inDrifts(13, 0.25, 34)] },
      fern: { sizes: [0.6, 1.2], perSquare: 0.7, likes: [OFF_TRAIL, inDrifts(6, 0.4, 35)] },
      ivy: { sizes: [0.7, 1.1], perSquare: 2, likes: [] },
    },
  },
  'misty coast': {
    inside: ({ toForest, toValley, toCrown }) => Math.min(-toForest, -toValley, -toCrown),
    sown: {
      ...FLORA,
      conifer: { sizes: [0.8, 1.2], perSquare: 0.36, likes: [OFF_TRAIL, leavesThickets] },
      autumn: { sizes: [0.8, 1.1], perSquare: 0.16, likes: [OFF_TRAIL, leavesThickets, inDrifts(40, 0.3, 36)] },
      stone: { sizes: [0.4, 1.1], perSquare: 0.02, likes: [OFF_TRAIL] },
    },
  },
  'flower meadow': {
    sown: {
      ...FLORA,
      boulder: { sizes: [0.5, 1.3], perSquare: 0.006, likes: [OFF_TRAIL] },
      bloom: { sizes: [0.8, 1.4], perSquare: 1.6, likes: [OFF_TRAIL, inDrifts(7, 0.45, 37)] },
    },
  },
  'flowering thicket': { fillsGaps: true, leavesTo: 'autumn crown', sown: BUSHES },
};

export function countryAt(up: Vec3, radius: number, seed: number): Country {
  const metresInto = (metres: number, salt: number): number => {
    const across = radius / metres;
    return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt) * metres * HABITATS.steep;
  };
  const [forest, toValley] = HABITATS.salts.map((salt) => metresInto(HABITATS.metres, salt)) as [number, number];
  const toForest = forest - HABITATS.forestFrom;
  const { half, countryMetres, countryFrom, salt } = AUTUMN_CROWN;
  return { toForest, toValley, toCrown: Math.min(half - Math.abs(toForest), metresInto(countryMetres, salt) - countryFrom) };
}
