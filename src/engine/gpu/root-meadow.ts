/** @central Keeps the lawns of the root land ready to be sown round a being. One buffer has a bed of sods for each tile that can be near at once; the nearest unlaid tile takes the bed left longest unseen. What is close is laid first, a few tiles a frame, and the rest one at a time. Which tiles can matter at all is asked again only after some metres of way. `tend` says whether there is any lawn near at all, so where none is, nothing is sown. It is a `SodField`, so the meadow's own grass finds its ground in it, and the flowers find their plots. A meadow that takes the place of another counts its revisions on from there, so nobody takes the new ground for the old. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { RootTile } from '../mesh/roots/root-load.ts';
import { type Lawn, lawnSods } from '../mesh/roots/root-lawn.ts';
import { keptForFew } from '../math/last-few.ts';
import { laySods, type SodPlot, type SodRun, SODS } from '../mesh/strewn/sods.ts';
import { ROOT_FLOWERS } from '../world/root-flowers.ts';
import type { SodField } from './sower.ts';

export const ROOT_MEADOW = { beds: 150, atOnce: 34, mostAtOnce: 4, room: 1.15, looksAgain: 6 } as const;

interface Bed {
  readonly tile: RootTile | undefined;
  readonly runs: readonly SodRun[];
  readonly plots: readonly SodPlot[];
  readonly seenAt: number;
}

export interface RootMeadow {
  readonly buffer: GPUBuffer;
  readonly field: () => Pick<SodField, 'revision' | 'runs'>;
  readonly plots: () => readonly SodPlot[];
  readonly tend: (being: Vec3, within: number) => boolean;
}

const EMPTY: Bed = { tile: undefined, runs: [], plots: [], seenAt: -1 };

export function createRootMeadow(device: GPUDevice, lawn: Lawn, tiles: readonly RootTile[], follows?: Pick<RootMeadow, 'field'>): RootMeadow {
  const lawns = tiles.filter((tile) => tile.lawn > 0);
  const widest = lawns.reduce((most, tile) => Math.max(most, tile.lawn), 0);
  const sodsEach = Math.ceil((widest / SODS.metres ** 2) * ROOT_MEADOW.room) + SODS.run;
  const buffer = device.createBuffer({ label: 'root lawns', size: ROOT_MEADOW.beds * sodsEach * SODS.bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const beds: Bed[] = Array.from({ length: ROOT_MEADOW.beds }, () => EMPTY);
  const places = new Map<RootTile, number>();
  let [turn, revision] = [0, follows ? follows.field().revision + 1 : 0];
  const lay = (tile: RootTile): void => {
    const bed = beds.reduce((oldest, { seenAt }, index) => (seenAt < beds[oldest]!.seenAt ? index : oldest), 0);
    const { tile: before, seenAt } = beds[bed]!;
    if (seenAt === turn) return;
    if (before) places.delete(before);
    const { rows, runs, plots } = laySods(lawnSods(lawn, tile), ROOT_FLOWERS.share);
    const inBed = <Run extends SodRun>(run: Run): Run => ({ ...run, first: run.first + bed * sodsEach });
    const fits = ({ first, count }: SodRun): boolean => first + count <= sodsEach;
    device.queue.writeBuffer(buffer, bed * sodsEach * SODS.bytes, rows, 0, Math.min(rows.byteLength, sodsEach * SODS.bytes));
    beds[bed] = { tile, runs: runs.filter(fits).map(inBed), plots: plots.filter(fits).map(inBed), seenAt: turn };
    places.set(tile, bed);
    revision++;
  };
  const lawnsAround = keptForFew(
    (before: { readonly being: Vec3; readonly within: number }, now) => before.within === now.within && distanceBetween(before.being, now.being) <= ROOT_MEADOW.looksAgain,
    ({ being, within }) => lawns.filter((tile) => distanceBetween(tile.centre, being) - tile.radius < within + ROOT_MEADOW.looksAgain),
  );
  return {
    buffer,
    field: () => ({ revision, runs: beds.map(({ runs }) => runs) }),
    plots: () => beds.flatMap(({ plots }) => plots),
    tend: (being, within) => {
      turn++;
      const near = lawnsAround({ being, within }).map((tile) => ({ tile, metres: distanceBetween(tile.centre, being) - tile.radius })).filter(({ metres }) => metres < within);
      for (const { tile } of near) {
        const bed = places.get(tile);
        if (bed !== undefined) beds[bed] = { ...beds[bed]!, seenAt: turn };
      }
      const bare = near.filter(({ tile }) => !places.has(tile)).sort((one, other) => one.metres - other.metres);
      bare.slice(0, ROOT_MEADOW.mostAtOnce).filter(({ metres }, index) => index === 0 || metres < ROOT_MEADOW.atOnce).forEach(({ tile }) => lay(tile));
      return near.length > 0;
    },
  };
}
