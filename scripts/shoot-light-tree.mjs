/** @central Pictures of the tree of light on its small stage, preview/light-tree.ts. `node scripts/shoot-light-tree.mjs <folder> <views> [width] [height]`, where a view is a name of VIEWS below. Places are metres from the foot of the tree, heights metres over the ground there. */
import { shootStage } from './stage-pictures.mjs';

const VIEWS = {
  seen: { eye: [6, 2.4, 13], target: [0, 3.4, 0] },
  root: { eye: [9.5, 1.7, 5], target: [4.5, 0.4, 0.5] },
  foot: { eye: [-9, 2.2, 9], target: [0, 5, 0] },
  bark: { eye: [3.6, 2.2, 3.8], target: [0.6, 2.7, 0] },
  up: { eye: [5, 1.8, 7], target: [0, 20, 0] },
  limbs: { eye: [13, 17, 9], target: [0, 21, 0] },
  whole: { eye: [16, 6, 58], target: [0, 21, 0] },
};

await shootStage({ page: 'light-tree', name: 'lightTree' }, VIEWS);
