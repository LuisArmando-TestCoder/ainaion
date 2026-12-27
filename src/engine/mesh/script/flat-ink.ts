/** @central Lays signs on something flat: two triangles to a sign, a hair in front of it. The corners are those of writing-mesh.ts, so one pipeline draws both. */
import { SIGNS } from '../../world/script/lettering.ts';
import type { WallSign } from '../../world/cave/cave-writing.ts';
import { WRITING_VERTEX_FLOATS, type WritingMesh } from '../cave/writing-mesh.ts';
import { signFrame, signPlace } from './sign-atlas.ts';

const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const;

function flatSign({ sign, at, across, up, size, phase }: WallSign): readonly number[] {
  const { wide, top, bottom } = signFrame(sign);
  const place = signPlace(sign);
  return CORNERS.flatMap(([right, high]) => {
    const [x, y] = [(right - 0.5) * wide * size, (bottom + (top - bottom) * high) * size];
    return [...[0, 1, 2].map((axis) => at[axis]! + across[axis]! * x + up[axis]! * y), place.left + (place.right - place.left) * right, place.bottom + (place.top - place.bottom) * high, phase];
  });
}

export function layFlat(signs: readonly WallSign[]): WritingMesh {
  const messages = [...new Set(signs.map(({ message }) => message))];
  const texts = messages.map((message) => signs.filter((sign) => sign.message === message));
  const runs = texts.map((own, index) => {
    const centre = [0, 1, 2].map((axis) => own.reduce((sum, { at }) => sum + at[axis]!, 0) / own.length) as unknown as WallSign['at'];
    const radius = Math.max(...own.map(({ sign, at, size }) => Math.hypot(...at.map((value, axis) => value - centre[axis]!)) + (SIGNS[sign]!.width + 1) * size));
    return { centre, radius, first: texts.slice(0, index).flat().length * CORNERS.length, count: own.length * CORNERS.length };
  });
  return { vertices: Float32Array.from(texts.flat().flatMap(flatSign)), runs };
}

export function joinedWriting(meshes: readonly WritingMesh[]): WritingMesh {
  const starts = meshes.map((_, which) => meshes.slice(0, which).reduce((sum, { vertices }) => sum + vertices.length / WRITING_VERTEX_FLOATS, 0));
  const vertices = new Float32Array(meshes.reduce((sum, { vertices: own }) => sum + own.length, 0));
  meshes.forEach(({ vertices: own }, which) => vertices.set(own, starts[which]! * WRITING_VERTEX_FLOATS));
  return { vertices, runs: meshes.flatMap(({ runs }, which) => runs.map((run) => ({ ...run, first: run.first + starts[which]! }))) };
}
