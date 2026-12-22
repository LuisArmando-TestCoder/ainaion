/** @central The coat skirt's coarse cloth grid: a few columns around the hips and rows down to the hem, closed all the way round like the buttoned coat. The simulation moves these nodes, and the coat's vertices follow the nodes nearest to them by height and by angle around the pelvis. */
import { FIGURE_REST } from './figure-rig.ts';
import type { Vec3 } from '../math/vec3.ts';

export const SKIRT = {
  columns: 16,
  rows: 6,
  top: 0.96,
  hem: 0.3,
  acrossAtTop: 0.2,
  acrossAtHem: 0.3,
  deepAtTop: 0.18,
  deepAtHem: 0.27,
} as const;

export const SKIRT_NODES = SKIRT.columns * SKIRT.rows;
export const SKIRT_NODE_FLOATS = 4;

export const skirtNode = (column: number, row: number): number => row * SKIRT.columns + column;
export const downOfRow = (row: number): number => row / (SKIRT.rows - 1);
export const angleOfColumn = (column: number): number => ((column + 0.5) / SKIRT.columns) * 2 * Math.PI;

export function skirtAnchor(column: number, row: number): Vec3 {
  const down = downOfRow(row);
  const angle = angleOfColumn(column);
  const across = SKIRT.acrossAtTop + (SKIRT.acrossAtHem - SKIRT.acrossAtTop) * down;
  const deep = SKIRT.deepAtTop + (SKIRT.deepAtHem - SKIRT.deepAtTop) * down;
  const height = SKIRT.top + (SKIRT.hem - SKIRT.top) * down;
  return [Math.sin(angle) * across, height - FIGURE_REST.pelvis[1], Math.cos(angle) * deep];
}
