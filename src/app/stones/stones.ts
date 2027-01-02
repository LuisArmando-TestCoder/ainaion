/** @central Makes the fine stone of every rock beside the world, while it opens. There are few models, each used all over the planet, so this is done once, the models nearest to the one who arrives first. Until a model is there, whoever asks about it gets its plain shape (world/rock-skin.ts). Where a browser refuses the thread, the page does the same work in slices. */
import type { Patient, Vec3 } from '../../engine/math/index.ts';
import { finestColumnsPatiently, type Rocks, type SkinAsk } from '../../engine/world/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import { nearestFirst } from './nearest-first.ts';
import stoneThread from './stone-thread.ts?thread';

export async function layStonesBeside(rocks: Rocks, seed: number, from: Vec3, inSlices: <Result>(work: Patient<Result>) => Promise<Result>, signal: AbortSignal): Promise<void> {
  const ask = createAskedThread<SkinAsk>(stoneThread, signal);
  await Promise.all(nearestFirst(rocks, from).map(async (model) => {
    const { kind, variant, widest, top } = rocks.models[model]!;
    const wanted = { model: { kind, variant, widest, top }, seed };
    rocks.takeStone(model, await ask<Float32Array>(wanted).catch(() => inSlices(finestColumnsPatiently(wanted))));
  }));
}
