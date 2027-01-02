/** @central Carves the skull mask beside the running world, one level after another as somebody comes near one. The thread starts with the first mask that is worn. Where a browser refuses it, the page carves the plain levels itself and the finest ones are left out. */
import type { CarveMask } from '../../engine/gpu/index.ts';
import { type MaskLevel, type MaskMesh, skullMaskMesh } from '../../engine/mesh/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import maskThread from './mask-thread.ts?thread';

const CARVED_BY_THE_PAGE: readonly MaskLevel[] = ['rough', 'plain'];

export function createMaskCarver(signal: AbortSignal): CarveMask {
  const ask = createAskedThread<MaskLevel>(maskThread, signal);
  return (level) => ask<MaskMesh>(level).catch((refusal: unknown) => {
    if (CARVED_BY_THE_PAGE.includes(level)) return skullMaskMesh(level);
    throw refusal;
  });
}
