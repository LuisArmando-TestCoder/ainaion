/** @central The small temple on the mountain in the far caves, a little sister of the pavilions on the summit of the great temple: three steps, twelve columns, two roofs whose corners turn up, and a lamp over a low altar. FAR_TEMPLE holds every size in metres from its floor, and says where it stands, which way it looks and where its lamp hangs. */
import { FAR_CAVE } from './far-cave.ts';

const { mountain: { at, terrace }, low } = FAR_CAVE;
const FLOOR = low + terrace.level + 0.62;

export const FAR_TEMPLE = {
  at,
  floor: FLOOR,
  looks: [Math.SQRT1_2, Math.SQRT1_2],
  steps: [{ half: 4.2, top: 0 }, { half: 4.75, top: -0.24 }, { half: 5.3, top: -0.48 }],
  sunk: 3,
  columns: { row: 3.25, inner: 1.2, girth: 0.21, tall: 3.2, sides: 8, block: { half: 0.32, tall: 0.2 } },
  beam: { half: 3.55, wide: 0.34, tall: 0.36 },
  ceiling: 0.12,
  roofs: [
    { from: 3.42, tall: 1.75, eaves: 5.3, top: 2.1, turnsUp: 0.62 },
    { from: 5.95, tall: 1.95, eaves: 3.35, top: 0.22, turnsUp: 0.5 },
  ],
  drum: { half: 1.75, from: 4.9, to: 6.1 },
  finial: [[0.22, 7.8], [0.4, 8], [0.16, 8.15], [0.3, 8.3], [0.12, 8.45], [0.2, 8.58], [0.07, 8.72], [0.03, 9.7]],
  altar: { half: 0.7, tall: 0.75, plate: { half: 0.85, tall: 0.12 } },
  lamp: [at[0], FLOOR + 2.1, at[1]],
} as const;
