/** @central How the tree of a sanctuary comes back. Its age counts only watched seconds, and its growth is a pure function of that age, so however the watching is broken up the tree passes through the same shapes and ends as the one form its seed holds. Growth goes in stages, each easing in and then resting: a sprout, a sapling, a young tree, limbs, a crown, and the mature tree. A part of the tree appears when growth reaches the moment it is born. */
import { smoothstep } from '../math/smoothstep.ts';

export const TREE_GROWTH = {
  stages: 6,
  stageSeconds: 14,
  restShare: 0.28,
  sproutSeconds: 1.6,
  sprout: 0.05,
  matureAge: 85.6,
  shootFadesFrom: 0.42,
  shootFadesBy: 0.6,
  treeFrom: 0.3,
  treeStartsAt: 0.16,
  partGrowsOver: 0.16,
  shootGrowsOver: 0.05,
  crownShadesFrom: 0.62,
  trunkBlocksFrom: 0.55,
} as const;

const clamped = (value: number): number => Math.min(1, Math.max(0, value));
const eased = (share: number): number => share * share * share * (share * (6 * share - 15) + 10);

export function growthAt(age: number): number {
  if (age < TREE_GROWTH.sproutSeconds) return TREE_GROWTH.sprout * eased(clamped(age / TREE_GROWTH.sproutSeconds));
  const staged = Math.min(TREE_GROWTH.stages, (age - TREE_GROWTH.sproutSeconds) / TREE_GROWTH.stageSeconds);
  const stage = Math.min(TREE_GROWTH.stages - 1, Math.floor(staged));
  const within = eased(clamped((staged - stage) / (1 - TREE_GROWTH.restShare)));
  return TREE_GROWTH.sprout + (1 - TREE_GROWTH.sprout) * ((stage + within) / TREE_GROWTH.stages);
}

export function crownShadeAt(growth: number): number {
  return clamped((growth - TREE_GROWTH.crownShadesFrom) / (1 - TREE_GROWTH.crownShadesFrom));
}

export function treeSizeAt(growth: number): number {
  return TREE_GROWTH.treeStartsAt + (1 - TREE_GROWTH.treeStartsAt) * smoothstep(TREE_GROWTH.treeFrom, 1, growth);
}

export const trunkSizeAt = (growth: number): number => (growth < TREE_GROWTH.trunkBlocksFrom ? 0 : treeSizeAt(growth));
