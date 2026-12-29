/** @central The stone of the roots as a field of plots, each asked for once and kept until the whole skin is laid over it. `grow` waits for the plots under a region, or for all of them, and `cubesIn` hands out whatever has been grown so far, in the very order in which one thread alone would have found it. */
import type { Box } from '../../world/density/density.ts';
import type { RootShape } from '../../world/roots/root-shape.ts';
import { answerTo, type Asked, type Early, type Growing } from './root-asking.ts';
import { type CubesIn, FAR_LATTICE, isInCore, NEAR_LATTICE, nearBoxes, ROOT_MESH } from './root-mesh.ts';
import { isUnderRegion, plotsOf, type StonePlot } from './root-plots.ts';
import type { StoneCube } from './stone-lattice.ts';

interface GrowingPlot extends StonePlot {
  asked?: Asked<'cubes'>;
  cubes?: readonly StoneCube[];
}

interface Bed {
  readonly box: Box;
  readonly voxel: number;
  readonly plots: readonly GrowingPlot[];
}

export interface RootField {
  readonly sow: (region?: Box) => void;
  readonly grow: (region?: Box) => Growing<void>;
  readonly cubesIn: CubesIn;
  readonly clear: () => void;
}

const inOneThreadsOrder = ({ from: one }: StoneCube, { from: other }: StoneCube): number => one[2] - other[2] || one[1] - other[1] || one[0] - other[0];
const isHiddenUnderNear = ({ box, voxel }: StonePlot): boolean => voxel === ROOT_MESH.farVoxel && isInCore(box);

export function createRootField({ bounds }: RootShape, early: Early): RootField {
  const beds: readonly Bed[] = [...nearBoxes().map((box) => ({ box, ...NEAR_LATTICE })), { box: bounds, ...FAR_LATTICE }].map(({ box, voxel, anchor }) => ({ box, voxel, plots: plotsOf(box, { voxel, anchor }) }));
  const plots = beds.flatMap((bed) => bed.plots);
  const plotsUnder = (region: Box | undefined): readonly GrowingPlot[] => (region ? plots.filter((plot) => isUnderRegion(plot.box, region) && !isHiddenUnderNear(plot)) : plots);
  const sown = (plot: GrowingPlot): Asked<'cubes'> => (plot.asked ??= early<'cubes'>({ does: 'cubes', box: plot.box, voxel: plot.voxel }));
  return {
    sow: (region) => plotsUnder(region).forEach(sown),
    *grow(region) {
      for (const plot of plotsUnder(region)) plot.cubes ??= yield* answerTo(sown(plot));
    },
    *cubesIn(box, voxel) {
      const bed = beds.find((one) => one.voxel === voxel && one.box.min.every((metres, axis) => metres === box.min[axis]));
      if (!bed) throw new Error('This stone was never sown');
      let row: number | undefined;
      for (const cube of bed.plots.flatMap(({ cubes = [] }) => cubes).sort(inOneThreadsOrder)) {
        if (row !== cube.from[1]) yield undefined;
        row = cube.from[1];
        yield cube;
      }
    },
    clear: () => {
      for (const plot of plots) delete plot.cubes;
    },
  };
}
