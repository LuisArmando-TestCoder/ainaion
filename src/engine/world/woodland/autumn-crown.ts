/** @central The autumn crown: the wood that rises where the old forest meets its neighbours, after two pictures of a great oak in full autumn. It takes the place of both on a band along their border, wherever a slow noise of its own lets it, so one walks from green shade through fire into the valley. Broad oaks grow there in clusters, crimson and scarlet on one side of a layer and amber and gold on the other, with moss and ivy on their trunks, red shrubs beneath them and their fallen leaves on the ground. */
import { TREE_HABIT } from '../plant-age.ts';
import type { BiomeRules, PlacedOn } from '../placement-rules.ts';
import { FLORA, FOREST_KINDS, TREES_KEPT, VALLEY_RULES } from './biomes.ts';
import { awayFrom, inDrifts, type Species } from './sowing.ts';

export const AUTUMN_CROWN = { half: 46, countryMetres: 540, countryFrom: 4, salt: 412 } as const;

export const BROAD_OAK = { tall: 8.6, crown: 5.4, girth: 0.6 } as const;

const isDry = ({ wet }: PlacedOn): boolean => wet < 0.9;
const isGentle = ({ slope }: PlacedOn): boolean => slope < 1;

const broadOak = (drift: number): Species => ({
  room: { stem: 1.1, spread: 3.6, from: 3.6, to: BROAD_OAK.tall },
  habit: TREE_HABIT,
  ...TREES_KEPT,
  suits: [isDry, isGentle],
  sizes: [0.72, 1],
  perSquare: 0.2,
  likes: [awayFrom('toTrail', 2.2, 3.4), inDrifts(30, 0.9, drift)],
});

const { fern, shadeFern, amber, trillium } = FLORA;

export const CROWN_KINDS = {
  crimsonOak: broadOak(51),
  amberOak: broadOak(52),
  fallenOak: { ...FOREST_KINDS.fallenOak, touches: ['amber', 'fern', 'shadeFern', 'trillium', 'litter'] },
  red: { ...VALLEY_RULES.elements.red!, sizes: [0.6, 1.15], perSquare: 0.34, likes: [awayFrom('toTrail', 2, 3), inDrifts(12, 0.6, 53)] },
  amber,
  fern,
  shadeFern,
  trillium,
  litter: { room: { stem: 0.02, spread: 0.12, from: 0, to: 0.08 }, suits: [isGentle], sizes: [0.9, 1.6], perSquare: 30, likes: [] },
} as const satisfies Readonly<Record<string, Species>>;

export const CROWN_RULES: BiomeRules = { borders: [], elements: { ...CROWN_KINDS, red: VALLEY_RULES.elements.red! } };
