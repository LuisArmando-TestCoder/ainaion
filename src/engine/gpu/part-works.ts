/** @central Lays repeated parts for the graphics card: every copy of a part shares one mesh, copies that stand near one another are one work, and each work has its levels, of which only one is drawn at a time; a level that saves less than PART_WORKS.worth allows is left out. It asks nothing of the building but a mesh for a part at a level and the ball a mesh fills, so any building can lay its columns and railings with it. `inRows` puts works of one mesh side by side, so a row of bays becomes one draw call. */
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { clustered, type PartLevel, partLevels } from '../world/parts/index.ts';
import type { Copy, StandingWork } from './mountain-works-pass.ts';

export const PART_WORKS = { worth: 0.8 } as const;

const GOLDEN = 0.61803;

export interface PartMesh {
  readonly mesh: Float32Array<ArrayBuffer>;
  readonly within: number;
}

export interface PartsLaid {
  readonly meshesAt: (level: PartLevel) => readonly PartMesh[];
  readonly standing: (mesh: PartMesh['mesh'], at: Vec3, within: number) => StandingWork;
}

const middleOf = (places: readonly Vec3[]): Vec3 => scale(places.reduce((sum, place) => add(sum, place), [0, 0, 0] as Vec3), 1 / places.length);
const ownOf = ([x, y, z]: Vec3): number => Math.abs((x + 3 * y + 7 * z) * GOLDEN) % 1;

function seated(places: readonly Vec3[], { mesh, within }: PartMesh, standing: PartsLaid['standing']): StandingWork {
  const middle = middleOf(places);
  const work = standing(mesh, middle, within);
  return { ...work, reach: work.reach + Math.max(...places.map((place) => distanceBetween(place, middle))), copies: places.map((foot): Copy => ({ foot, own: ownOf(foot) })) };
}

interface LaidLevel {
  readonly from: number;
  readonly until: number;
  readonly mesh: PartMesh['mesh'];
}

const worthwhile = (levels: readonly LaidLevel[]): readonly LaidLevel[] => levels.reduce<readonly LaidLevel[]>((kept, level) => {
  const last = kept.at(-1);
  if (!last || level.mesh.length < last.mesh.length * PART_WORKS.worth) return [...kept, level];
  return [...kept.slice(0, -1), { ...last, until: level.until }];
}, []);

export function partWorks(places: readonly Vec3[], { meshesAt, standing }: PartsLaid): readonly StandingWork[] {
  const clusters = clustered(places);
  const levels = partLevels.map(({ from, until }, index) => ({ from, until, meshes: meshesAt(partLevels[index]!) }));
  return levels[0]!.meshes.flatMap((part, index) => {
    if (part.mesh.length === 0) return [];
    const laid = worthwhile(levels.filter(({ from }) => from < part.within).map(({ from, until, meshes }) => ({ from, until, mesh: meshes[index]!.mesh })));
    return clusters.flatMap((near) => {
      const seat = seated(near, part, standing);
      return laid.map(({ from, until, mesh }): StandingWork => ({ ...seat, mesh, beyond: from, within: Math.min(until, part.within) }));
    });
  });
}

export function inRows(works: readonly StandingWork[]): readonly StandingWork[] {
  const byMesh = new Map<PartMesh['mesh'], StandingWork[]>();
  for (const work of works) {
    const same = byMesh.get(work.mesh);
    if (same) same.push(work);
    else byMesh.set(work.mesh, [work]);
  }
  return [...byMesh.values()].flat();
}
