/** @central Keeps the points of the rivers and of the paths of a planet on the graphics card, where every shader that asks for the nearest of them reads them. A planet without them still fills both places, with nothing, because all planets share one layout. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { LINE_ROWS } from '../world/rivers/line-index.ts';

const NOTHING = new Float32Array(4);

function rowsEntry(device: GPUDevice, name: keyof typeof LINE_ROWS, rows = NOTHING): GPUBindGroupEntry {
  const held = rows.length > 0 ? rows : NOTHING;
  const buffer = device.createBuffer({ label: `rows of ${name}`, size: held.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, held);
  return { binding: LINE_ROWS[name], resource: { buffer } };
}

export const riverRows = (device: GPUDevice, { recipe: { rivers }, seed }: PlanetPlan): GPUBindGroupEntry => rowsEntry(device, 'River', rivers?.rowsOf(seed));
export const trailRows = (device: GPUDevice, { recipe: { trails }, seed }: PlanetPlan): GPUBindGroupEntry => rowsEntry(device, 'Trail', trails?.rowsOf(seed));

export const riverRowsIfAny = (device: GPUDevice, plan: PlanetPlan): readonly GPUBindGroupEntry[] => (plan.recipe.rivers ? [riverRows(device, plan)] : []);
