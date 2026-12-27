/** @central Keeps the grass of the root land growing round the eyes. One buffer has a bed for each tile that can be near at once; the nearest unsown tile takes the bed left longest unseen. All that is close is sown at once, the rest a tile a frame. */
import type { RootTile } from '../mesh/roots/root-load.ts';
import { type Lawn, ROOT_TUFT_FLOATS, ROOT_TUFTS, sowTile } from '../mesh/roots/root-tufts.ts';

export const ROOT_MEADOW = { beds: 150, atOnce: 34 } as const;

interface Bed {
  readonly tile: RootTile | undefined;
  readonly tufts: number;
  readonly seenAt: number;
}

export interface RootMeadow {
  readonly buffer: GPUBuffer;
  readonly tend: (near: readonly { readonly tile: RootTile; readonly metres: number }[]) => void;
  readonly bedOf: (tile: RootTile) => { readonly first: number; readonly tufts: number } | undefined;
}

export function createRootMeadow(device: GPUDevice, lawn: Lawn): RootMeadow {
  const bytes = ROOT_TUFTS.most * ROOT_TUFT_FLOATS * 4;
  const buffer = device.createBuffer({ label: 'root grass', size: ROOT_MEADOW.beds * bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const beds: Bed[] = Array.from({ length: ROOT_MEADOW.beds }, () => ({ tile: undefined, tufts: 0, seenAt: -1 }));
  const places = new Map<RootTile, number>();
  let turn = 0;
  const sow = (tile: RootTile): void => {
    const bed = beds.reduce((oldest, { seenAt }, index) => (seenAt < beds[oldest]!.seenAt ? index : oldest), 0);
    const { tile: before, seenAt } = beds[bed]!;
    if (seenAt === turn) return;
    if (before) places.delete(before);
    const sown = sowTile(lawn, tile);
    if (sown.length > 0) device.queue.writeBuffer(buffer, bed * bytes, sown);
    beds[bed] = { tile, tufts: sown.length / ROOT_TUFT_FLOATS, seenAt: turn };
    places.set(tile, bed);
  };
  return {
    buffer,
    tend: (near) => {
      turn++;
      for (const { tile } of near) {
        const bed = places.get(tile);
        if (bed !== undefined) beds[bed] = { ...beds[bed]!, seenAt: turn };
      }
      const bare = near.filter(({ tile }) => !places.has(tile)).sort((one, other) => one.metres - other.metres);
      bare.filter(({ metres }, index) => index === 0 || metres < ROOT_MEADOW.atOnce).forEach(({ tile }) => sow(tile));
    },
    bedOf: (tile) => {
      const bed = places.get(tile);
      return bed === undefined ? undefined : { first: bed * ROOT_TUFTS.most, tufts: beds[bed]!.tufts };
    },
  };
}
