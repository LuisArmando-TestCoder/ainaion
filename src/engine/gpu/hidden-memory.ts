/** @central Remembers what stood wholly behind something in the last pictures. The card counts the pixels of each thing while it draws it, and the counts come back a few frames later without anyone waiting for them. The answer is always a little old, so it may only decide how finely a thing is drawn and never whether it is drawn: `isHidden` says no for whatever was not counted just before. */
export const HIDDEN_MEMORY = { trusts: 8 } as const;

const COUNT_BYTES = 8;

export interface HiddenMemory {
  readonly querySet: GPUQuerySet;
  readonly begin: () => void;
  readonly isHidden: (which: number) => boolean;
  readonly gather: (encoder: GPUCommandEncoder, counted: readonly number[]) => void;
  readonly forget: () => void;
}

export function createHiddenMemory(device: GPUDevice, things: number): HiddenMemory {
  const label = 'hidden memory';
  const bytes = Math.max(1, things) * COUNT_BYTES;
  const querySet = device.createQuerySet({ label, type: 'occlusion', count: Math.max(1, things) });
  const gathered = device.createBuffer({ label, size: bytes, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  const reader = device.createBuffer({ label: `${label} reader`, size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  let asked: { readonly counted: readonly number[]; readonly at: number } | undefined;
  let isReading = false;
  let isForgotten = false;
  let picture = 0;
  const hiddenAt = new Map<number, number>();
  const countedAt = new Map<number, number>();

  const read = async ({ counted, at }: NonNullable<typeof asked>): Promise<void> => {
    await reader.mapAsync(GPUMapMode.READ);
    const pixels = new BigUint64Array(reader.getMappedRange());
    counted.forEach((which) => (pixels[which] === 0n ? hiddenAt.set(which, at) : hiddenAt.delete(which)));
    reader.unmap();
    asked = undefined;
    isReading = false;
  };

  return {
    querySet,
    begin: () => {
      picture += 1;
      if (!asked || isReading) return;
      isReading = true;
      read(asked).catch((reason: unknown) => {
        if (!isForgotten) throw reason;
      });
    },
    isHidden: (which) => picture - (hiddenAt.get(which) ?? -Infinity) <= HIDDEN_MEMORY.trusts && picture - (countedAt.get(which) ?? -Infinity) <= 1,
    gather: (encoder, counted) => {
      counted.forEach((which) => countedAt.set(which, picture));
      if (asked || counted.length === 0) return;
      encoder.resolveQuerySet(querySet, 0, Math.max(1, things), gathered, 0);
      encoder.copyBufferToBuffer(gathered, 0, reader, 0, bytes);
      asked = { counted, at: picture };
    },
    forget: () => {
      isForgotten = true;
      querySet.destroy();
      gathered.destroy();
      reader.destroy();
    },
  };
}
