/** @central Lays the closest shapes of trees beside the running world, in the order they are asked for. The thread starts with the first question, so a world without trees near by never pays for it. Where a browser refuses the thread, every question is turned down and trees keep their near shape. */
import type { LayCloser, TreeMesh, TreeModel } from '../../engine/gpu/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import closeTreeThread from './close-tree-thread.ts?thread';

export function createCloseTrees(signal: AbortSignal): LayCloser {
  const ask = createAskedThread<TreeModel>(closeTreeThread, signal);
  return (model) => ask<TreeMesh>(model);
}
