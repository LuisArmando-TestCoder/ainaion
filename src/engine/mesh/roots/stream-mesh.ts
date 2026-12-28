/** @central The water of the rift's stream as one level strip, a little wider than the stream so that the ground cuts its edge. Every corner knows how far along and across it lies, how deep the bed is under it and how fast the water runs there. */
import { floorUnder } from '../../world/roots/root-plan.ts';
import { RIFT_WATER, streamHalf, streamMiddle, streamSpeed, underStream } from '../../world/roots/rift-water.ts';

export const STREAM_MESH = { step: 2, across: 10, over: 3, ends: 14, floats: 6 } as const;

export interface StreamMesh {
  readonly corners: Float32Array<ArrayBuffer>;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

export function streamMesh(): StreamMesh {
  const { step, across, over, ends, floats } = STREAM_MESH;
  const { level, runs: [from, to] } = RIFT_WATER;
  const rows = Math.ceil((to + ends - from + ends) / step) + 1;
  const wide = across + 1;
  const corners = new Float32Array(rows * wide * floats);
  for (let row = 0; row < rows; row++) {
    const z = from - ends + row * step;
    for (let column = 0; column < wide; column++) {
      const aside = ((2 * column) / across - 1) * (streamHalf(z) + over);
      const x = streamMiddle(z) + aside;
      corners.set([x, z, aside, z, level - underStream(floorUnder(x, z), x, z), streamSpeed(z)], (row * wide + column) * floats);
    }
  }
  const triangles = new Uint32Array((rows - 1) * across * 6);
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < across; column++) {
      const at = row * wide + column;
      triangles.set([at, at + 1, at + wide, at + wide, at + 1, at + wide + 1], (row * across + column) * 6);
    }
  }
  return { corners, triangles };
}
