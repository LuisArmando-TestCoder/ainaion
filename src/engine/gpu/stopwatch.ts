/** @central Times each part of a frame on the graphics card itself. While someone is watching, every pass of the frame writes the time it began and ended; the sums come back a few frames later. A card works on several passes at once, and one that waits for another is on the clock too, so each pass counts only for the time it kept the card busy after all passes before it had ended: the parts add up to the frame. A view within the picture, as in the water or through a portal, counts as one part of its own (`within`), whatever is drawn in it. It costs nothing while nobody watches, and does nothing where the browser gives no graphics timer. */

import type { PartName } from './view.ts';

export const STOPWATCH = { passes: 192, readers: 3, settles: 0.12 } as const;

export type PartCosts = Readonly<Record<string, number>>;

export interface Stopwatch<Name extends string = PartName> {
  readonly wind: (isWatched: boolean) => void;
  readonly part: (name: Name) => void;
  readonly within: (whole: Name, draw: () => void) => void;
  readonly time: (encoder: GPUCommandEncoder) => GPUCommandEncoder;
  readonly gather: (encoder: GPUCommandEncoder) => void;
  readonly read: () => void;
  readonly costs: () => PartCosts;
}

const TICKS_PER_MILLISECOND = 1e6;
const TICK_BYTES = 8;

export function costsOf(names: readonly string[], ticks: BigUint64Array): PartCosts {
  const costs: Record<string, number> = {};
  let reached = 0n;
  names.forEach((name, index) => {
    const [began, ended] = [ticks[index * 2]!, ticks[index * 2 + 1]!];
    const from = began > reached ? began : reached;
    costs[name] = (costs[name] ?? 0) + (ended > from ? Number(ended - from) / TICKS_PER_MILLISECOND : 0);
    reached = ended > reached ? ended : reached;
  });
  return costs;
}

export function settledCosts(shown: PartCosts, latest: PartCosts, share: number): PartCosts {
  return Object.fromEntries(Object.entries(latest).map(([name, spent]) => [name, name in shown ? shown[name]! + (spent - shown[name]!) * share : spent]));
}

const UNTIMED: Stopwatch<string> = { wind: () => {}, part: () => {}, within: (_, draw) => draw(), time: (encoder) => encoder, gather: () => {}, read: () => {}, costs: () => ({}) };

export function createStopwatch<Name extends string = PartName>(device: GPUDevice): Stopwatch<Name> {
  if (!device.features.has('timestamp-query')) return UNTIMED;
  const bytes = STOPWATCH.passes * 2 * TICK_BYTES;
  const querySet = device.createQuerySet({ label: 'stopwatch', type: 'timestamp', count: STOPWATCH.passes * 2 });
  const gathered = device.createBuffer({ label: 'stopwatch', size: bytes, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  const idle = Array.from({ length: STOPWATCH.readers }, () => device.createBuffer({ label: 'stopwatch reader', size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }));
  let reader: GPUBuffer | undefined;
  let names: string[] = [];
  let current: Name | '' = '';
  let whole: Name | undefined;
  let shown: PartCosts = {};

  const stamped = (): { timestampWrites?: GPURenderPassTimestampWrites & GPUComputePassTimestampWrites } => {
    if (!reader || names.length >= STOPWATCH.passes) return {};
    names.push(whole ?? current);
    return { timestampWrites: { querySet, beginningOfPassWriteIndex: names.length * 2 - 2, endOfPassWriteIndex: names.length * 2 - 1 } };
  };

  return {
    wind: (isWatched) => {
      names = [];
      if (reader) return;
      reader = isWatched ? idle.pop() : undefined;
    },
    part: (name) => {
      current = name;
    },
    within: (name, draw) => {
      const [before, outer] = [current, whole];
      whole = outer ?? name;
      draw();
      [current, whole] = [before, outer];
    },
    time: (encoder) => {
      if (!reader) return encoder;
      const [drawing, computing] = [encoder.beginRenderPass.bind(encoder), encoder.beginComputePass.bind(encoder)];
      encoder.beginRenderPass = (descriptor) => drawing({ ...descriptor, ...stamped() });
      encoder.beginComputePass = (descriptor) => computing({ ...descriptor, ...stamped() });
      return encoder;
    },
    gather: (encoder) => {
      if (!reader || names.length === 0) return;
      encoder.resolveQuerySet(querySet, 0, names.length * 2, gathered, 0);
      encoder.copyBufferToBuffer(gathered, 0, reader, 0, names.length * 2 * TICK_BYTES);
    },
    read: () => {
      if (!reader || names.length === 0) return;
      const [reading, timed] = [reader, names];
      reader = undefined;
      void reading.mapAsync(GPUMapMode.READ, 0, timed.length * 2 * TICK_BYTES).then(() => {
        shown = settledCosts(shown, costsOf(timed, new BigUint64Array(reading.getMappedRange(0, timed.length * 2 * TICK_BYTES))), STOPWATCH.settles);
        reading.unmap();
        idle.push(reading);
      });
    },
    costs: () => shown,
  };
}
