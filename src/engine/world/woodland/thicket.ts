/** @central The towering thickets: nine kinds of bush that grow into one another, after a garden wall in Costa Rica. One slow noise says where a thicket stands. Its heart belongs to the tall ones, a weeping bottlebrush, a feathery threadleaf and golden cane palms; crotons and jade stand between their feet; golden dewdrop and bougainvillea arch over them; and clipped gold and striped straps close the rim, so a thicket rises from its edge like a wave. A room here is only the heart of a bush, about a third as wide as its leaves, and so neighbours lace through each other while no stem stands in another. A thicket fills in what the other woods leave free and never takes the place of a tree; the crowds of small trees thin out of their own accord where one rises (`leavesThickets`). */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import type { BiomeRules, PlacedOn } from '../placement-rules.ts';
import { awayFrom, type Liking, type Site, type Species } from './sowing.ts';

export const THICKETS = { metres: 27, seed: 44, edge: 0.05, heart: 0.17, soft: 0.04, thins: 0.9 } as const;

const { metres, edge, heart, soft } = THICKETS;

export const risesAt = ({ x, y = metres / 2, z }: Pick<Site, 'x' | 'y' | 'z'>): number => gradientNoise3(x / metres, y / metres, z / metres, THICKETS.seed);

const inHeart: Liking = (site) => smoothstep(heart - soft, heart + soft, risesAt(site));
const inside: Liking = (site) => smoothstep(edge, edge + 2 * soft, risesAt(site));
const atRim: Liking = (site) => {
  const rises = risesAt(site);
  return smoothstep(edge - soft, edge, rises) * (1 - smoothstep(heart - soft, heart + soft, rises));
};

export const leavesThickets: Liking = (site) => 1 - THICKETS.thins * smoothstep(edge, heart, risesAt(site));

const isDry = ({ wet }: PlacedOn): boolean => wet < 0.8;
const isGentle = ({ slope }: PlacedOn): boolean => slope < 1;
const suits = [isDry, isGentle] as const;
const TALL_OFF_TRAIL = awayFrom('toTrail', 2.6, 3.6);
const LOW_OFF_TRAIL = awayFrom('toTrail', 1.5, 2.2);

const heartOf = (stem: number, spread: number, to: number) => ({ stem, spread, from: 0, to });

export const BUSHES = {
  bottlebrush: { room: heartOf(0.3, 0.8, 6), suits, sizes: [1.05, 1.7], perSquare: 0.14, likes: [TALL_OFF_TRAIL, inHeart] },
  threadleaf: { room: heartOf(0.25, 0.65, 5.6), suits, sizes: [1, 1.6], perSquare: 0.16, likes: [TALL_OFF_TRAIL, inHeart] },
  goldenCane: { room: heartOf(0.35, 0.6, 4.4), suits, sizes: [0.9, 1.5], perSquare: 0.05, likes: [TALL_OFF_TRAIL, inside] },
  dewdrop: { room: heartOf(0.22, 0.55, 3.4), suits, sizes: [1, 1.5], perSquare: 0.17, likes: [TALL_OFF_TRAIL, inside] },
  bougainvillea: { room: heartOf(0.2, 0.5, 3), suits, sizes: [0.95, 1.5], perSquare: 0.17, likes: [TALL_OFF_TRAIL, inside] },
  croton: { room: heartOf(0.14, 0.3, 2.5), suits, sizes: [1, 1.7], perSquare: 0.35, likes: [LOW_OFF_TRAIL, inside] },
  jade: { room: heartOf(0.18, 0.35, 1.6), suits, sizes: [0.75, 1.3], perSquare: 0.35, likes: [LOW_OFF_TRAIL, inside] },
  goldleaf: { room: heartOf(0.14, 0.38, 1.1), suits, sizes: [0.7, 1.3], perSquare: 1.3, likes: [LOW_OFF_TRAIL, atRim] },
  strap: { room: heartOf(0.08, 0.2, 0.6), suits, sizes: [0.7, 1.2], perSquare: 1.6, likes: [LOW_OFF_TRAIL, atRim] },
} as const satisfies Readonly<Record<string, Species>>;

export type BushName = keyof typeof BUSHES;

export const THICKET_RULES: BiomeRules = { borders: [], elements: BUSHES };
