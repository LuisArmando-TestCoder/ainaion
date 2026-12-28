/** @central The bench in the room with the window: one worn block of the room's own clay, joined to the skin of the roots, so it is drawn, lit and stood upon like the rest of the stone. */
import type { Bench } from '../../world/roots/rooms.ts';
import type { RootSolid } from './root-mesh.ts';

export const ROOM_BENCH = { round: 0.09, sunk: 0.5, cuts: 5 } as const;

function blockOf({ at, faces, half, deep, tall }: Bench): RootSolid {
  const { round, sunk, cuts } = ROOM_BENCH;
  const size = [half, (tall + sunk) / 2, deep] as const;
  const middle = (tall - sunk) / 2;
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  const known = new Map<string, number>();
  const cornerAt = (cube: readonly [number, number, number]): number => {
    const key = cube.join();
    const made = known.get(key);
    if (made !== undefined) return made;
    const local = cube.map((share, axis) => Math.sign(share) * (Math.abs(share) === 1 ? size[axis]! : Math.min(1, Math.abs(share) * 1.4) * (size[axis]! - round)));
    const core = local.map((metres, axis) => Math.max(round - size[axis]!, Math.min(size[axis]! - round, metres)));
    const off = local.map((metres, axis) => metres - core[axis]!);
    const metres = Math.hypot(...off);
    const [nx, ny, nz] = off.map((part) => part / metres) as [number, number, number];
    const [x, y, z] = core.map((part, axis) => part + [nx, ny, nz][axis]! * round) as [number, number, number];
    const placed = (aside: number, ahead: number): readonly [number, number] => [aside * faces[1] + ahead * faces[0], -aside * faces[0] + ahead * faces[1]];
    const [[wx, wz], [mx, mz]] = [placed(x, z), placed(nx, nz)];
    corners.push(at[0] + wx, at[1] + middle + y, at[2] + wz);
    normals.push(mx, ny, mz);
    known.set(key, known.size);
    return known.size - 1;
  };
  const shareOf = (step: number): number => (step * 2) / cuts - 1;
  for (const axis of [0, 1, 2]) for (const side of [-1, 1]) for (let i = 0; i < cuts; i++) for (let k = 0; k < cuts; k++) {
    const on = (a: number, b: number): number => {
      const cube: [number, number, number] = [0, 0, 0];
      cube[axis] = side;
      cube[(axis + 1) % 3] = shareOf(a);
      cube[(axis + 2) % 3] = shareOf(b);
      return cornerAt(cube);
    };
    const [a, b, c, d] = [on(i, k), on(i + 1, k), on(i + 1, k + 1), on(i, k + 1)];
    triangles.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  }
  return { corners: Float32Array.from(corners), normals: Float32Array.from(normals), triangles: Uint32Array.from(triangles) };
}

const together = (one: Float32Array, other: Float32Array): Float32Array => {
  const both = new Float32Array(one.length + other.length);
  both.set(one);
  both.set(other, one.length);
  return both;
};

export const withBenches = (solid: RootSolid, benches: readonly Bench[]): RootSolid => withStones(solid, benches.map(blockOf));

export function withStones(solid: RootSolid, stones: readonly RootSolid[]): RootSolid {
  return stones.reduce((whole, block) => {
    const first = whole.corners.length / 3;
    const triangles = new Uint32Array(whole.triangles.length + block.triangles.length);
    triangles.set(whole.triangles);
    triangles.set(block.triangles.map((corner) => corner + first), whole.triangles.length);
    return { corners: together(whole.corners, block.corners), normals: together(whole.normals, block.normals), triangles, ...(whole.parts && { parts: [...whole.parts, { first, rank: 0 }] }) };
  }, solid);
}
