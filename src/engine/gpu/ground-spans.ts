/** @central How high and how low the ground of each tile really lies, and how far it strays from its shape when it is drawn coarsely. The heights are reckoned on the graphics card, so they are read back once when a tile is new; until they arrive a tile counts as reaching from the sea to the highest peak. Tight spans keep the tiles beside and behind the eye out of the picture, however high the mountains of the planet are. A planet that is baked whole has the lowest spot of each piece read back once (`readLowest`), which tells where no sea can lie. */
import { groundStrays } from '../mesh/ground-strays.ts';
import { keyOf, type Tile } from '../world/ground-tiles.ts';

export interface GroundSpan {
  readonly low: number;
  readonly high: number;
}

export interface MeasuredGround extends GroundSpan {
  readonly strays: readonly number[];
}

export interface GroundSpans {
  readonly read: (fresh: readonly number[], shown: ReadonlyMap<number, Tile>) => void;
  readonly of: (key: string) => MeasuredGround | undefined;
}

const WORD_BYTES = 4;

export function spanOf(heights: Float32Array): GroundSpan {
  return heights.reduce<GroundSpan>(({ low, high }, height) => ({ low: Math.min(low, height), high: Math.max(high, height) }), { low: Infinity, high: -Infinity });
}

const measured = (heights: Float32Array): MeasuredGround => ({ ...spanOf(heights), strays: groundStrays(heights) });

export function lowestOfEach(heights: Float32Array, each: number): Float32Array {
  return Float32Array.from({ length: heights.length / each }, (_, index) => heights.subarray(index * each, (index + 1) * each).reduce((low, height) => Math.min(low, height), Infinity));
}

export function readLowest(device: GPUDevice, heights: GPUBuffer, each: number): (index: number) => number | undefined {
  let lows: Float32Array | undefined;
  const reader = device.createBuffer({ label: 'lowest ground', size: heights.size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const encoder = device.createCommandEncoder({ label: 'lowest ground' });
  encoder.copyBufferToBuffer(heights, 0, reader, 0, heights.size);
  device.queue.submit([encoder.finish()]);
  void reader.mapAsync(GPUMapMode.READ).then(() => {
    lows = lowestOfEach(new Float32Array(reader.getMappedRange()), each);
    reader.destroy();
  });
  return (index) => lows?.[index];
}

export function createGroundSpans(device: GPUDevice, heights: GPUBuffer, { from, each }: { readonly from: number; readonly each: number }): GroundSpans {
  const known = new Map<string, MeasuredGround>();
  const bytesEach = each * WORD_BYTES;
  const forgetHidden = (shown: ReadonlyMap<number, Tile>): void => {
    const kept = new Set([...shown.values()].map(keyOf));
    [...known.keys()].filter((key) => !kept.has(key)).forEach((key) => known.delete(key));
  };
  return {
    of: (key) => known.get(key),
    read: (fresh, shown) => {
      forgetHidden(shown);
      const keys = fresh.map((slot) => keyOf(shown.get(slot)!));
      const reader = device.createBuffer({ label: 'ground spans', size: fresh.length * bytesEach, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const encoder = device.createCommandEncoder({ label: 'ground spans' });
      fresh.forEach((slot, index) => encoder.copyBufferToBuffer(heights, from * WORD_BYTES + slot * bytesEach, reader, index * bytesEach, bytesEach));
      device.queue.submit([encoder.finish()]);
      void reader.mapAsync(GPUMapMode.READ).then(() => {
        const found = new Float32Array(reader.getMappedRange());
        keys.forEach((key, index) => known.set(key, measured(found.subarray(index * each, (index + 1) * each))));
        reader.destroy();
      });
    },
  };
}
