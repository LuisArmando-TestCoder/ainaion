/** @central The frontier of a forest: how it ends beside any other biome. No line is drawn. Over a wide band the trees thin out, stand younger and smaller, reach out in fingers and send a few outposts ahead, while the neighbour's own plants fill in and flowers crowd the light between them. Both biomes are sown together under one set of rules, so nothing collides across the border either. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import { type BiomeRules, type Candidate, type Placed, sowBiome } from '../placement-rules.ts';
import { diceOf } from '../sanctuary-plan.ts';

export const FRONTIER = { wide: 46, fingers: 26, fingerMetres: 38, outposts: 0.055, outpostsReach: 34, youngest: 0.42, thickens: 1.6, bloomsAt: 0.24, bloomsOver: 0.3 } as const;

export interface AtFrontier {
  readonly forest: number;
  readonly neighbour: number;
  readonly size: number;
  readonly blooms: number;
}

export function frontierAt(inside: number, x: number, z: number, seed: number, y = FRONTIER.fingerMetres / 2): AtFrontier {
  const reached = inside + FRONTIER.fingers * gradientNoise3(x / FRONTIER.fingerMetres, y / FRONTIER.fingerMetres, z / FRONTIER.fingerMetres, seed) * (1 - smoothstep(FRONTIER.wide, 2 * FRONTIER.wide, Math.abs(inside)));
  const depth = smoothstep(-FRONTIER.wide / 2, FRONTIER.wide / 2, reached);
  const outposts = FRONTIER.outposts * smoothstep(-FRONTIER.wide / 2 - FRONTIER.outpostsReach, -FRONTIER.wide / 2, reached);
  return {
    forest: Math.max(depth ** FRONTIER.thickens, outposts),
    neighbour: 1 - depth,
    size: FRONTIER.youngest + (1 - FRONTIER.youngest) * smoothstep(0, 0.85, depth),
    blooms: Math.exp(-(((depth - FRONTIER.bloomsAt) / FRONTIER.bloomsOver) ** 2)),
  };
}

export function oneBiome(forest: BiomeRules, neighbour: BiomeRules): BiomeRules {
  const torn = Object.keys(forest.elements).filter((kind) => neighbour.elements[kind] !== undefined && neighbour.elements[kind] !== forest.elements[kind]);
  if (torn.length > 0) throw new Error(`Two biomes disagree about ${torn.join(', ')}: share one rule or give one of them another name`);
  return { borders: [], elements: { ...forest.elements, ...neighbour.elements } };
}

export interface Bordering {
  readonly forest: BiomeRules;
  readonly neighbour: BiomeRules;
  readonly insideAt: (x: number, z: number) => number;
  readonly seed: number;
}

export function sowFrontier({ forest, neighbour, insideAt, seed }: Bordering, candidatesOf: (kind: string) => Iterable<Candidate>): readonly Placed[] {
  const dice = diceOf(seed, 17);
  return sowBiome(oneBiome(forest, neighbour), (kind) => [...candidatesOf(kind)].flatMap((candidate): readonly Candidate[] => {
    const [x, , z] = candidate.spot;
    const at = frontierAt(insideAt(x, z), x, z, seed);
    const isOfForest = forest.elements[kind] !== undefined;
    const isShared = isOfForest && neighbour.elements[kind] !== undefined;
    const keeps = isShared || dice() < (isOfForest ? at.forest : at.neighbour);
    return keeps ? [{ ...candidate, size: (candidate.size ?? 1) * (isOfForest && !isShared ? at.size : 1) }] : [];
  }));
}
