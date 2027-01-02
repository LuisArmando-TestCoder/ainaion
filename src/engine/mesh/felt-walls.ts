/** @central The stones of every built wall for hands and feet. Whoever draws a wall hands its faces to a thread to be laid (gpu/laid-walls.ts); `hearing` listens as they go by, so the very same wall can be felt under the name of its `work`, and nothing is sorted twice. A wall is felt cell by cell. Each cell is made to be touched by that thread too (laid-felt.ts), the nearest first and before anybody is there, and round whoever touches it the near mesh keeps the answers (collision/near-mesh.ts). Until a cell has come its plain bed is felt, so no step ever waits for a stone. All of it is asked in the wall's own frame. */
import { distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { ballOf, createNearMesh, type LayeredBody, type StandingMesh, type Tally } from '../mappings/collision/index.ts';
import { type IndexWall, LAID_CELLS, type LaidCell, type WallBeside } from './laid-cells.ts';

export const FELT_WALLS = { looksOn: 2, asksWithin: 5, overhangs: 1.5, kept: 160 } as const;

export type StoneFlesh = Pick<LayeredBody, 'outside'>;

export interface FeltWalls {
  readonly hearing: (indexWall: IndexWall) => IndexWall;
  readonly of: (work: object) => StoneFlesh | undefined;
  readonly asked: () => number;
}

interface Spot {
  readonly key: string;
  readonly middle: Vec3;
  readonly reach: number;
}

const CUBE_ROUND = Math.sqrt(3) / 2;
const same = (at: Vec3): Vec3 => at;

function spotOf({ key, kind, place }: LaidCell): Spot {
  const size = LAID_CELLS.size[kind];
  return { key, middle: scale([place[0] + 0.5, place[1] + 0.5, place[2] + 0.5], size), reach: size * CUBE_ROUND + FELT_WALLS.overhangs };
}

function createFeltWall({ cells, feel }: WallBeside, tally: Tally): StoneFlesh {
  const { looksOn, asksWithin, kept } = FELT_WALLS;
  const spots = cells.map(spotOf);
  const felt = new Map<Spot, StandingMesh>();
  let about: Vec3 | undefined;
  let isAsking = false;
  const awayFrom = (at: Vec3, { middle, reach }: Pick<Spot, 'middle' | 'reach'>): number => distanceBetween(at, middle) - reach;
  const letGo = (from: Vec3): void => {
    for (const spot of [...felt.keys()].toSorted((one, other) => awayFrom(from, other) - awayFrom(from, one)).slice(0, Math.max(0, felt.size - kept))) felt.delete(spot);
  };
  const askNext = (from: Vec3): void => {
    if (isAsking) return;
    const next = spots.reduce<Spot | undefined>((nearest, spot) => (!felt.has(spot) && awayFrom(from, spot) < (nearest ? awayFrom(from, nearest) : asksWithin) ? spot : nearest), undefined);
    if (!next) return;
    isAsking = true;
    feel(next.key).then((mesh) => {
      isAsking = false;
      const reaches = ballOf(mesh);
      felt.set(next, { felt: mesh, reaches, shrinks: 1, back: same, forth: same });
      if (mesh.triangles.length > 0) near.forget(reaches);
      letGo(about!);
      askNext(about!);
    }, () => undefined);
  };
  const near = createNearMesh((middle, within) => {
    about = middle;
    askNext(middle);
    return [...felt.values()].filter(({ felt: { triangles }, reaches }) => triangles.length > 0 && awayFrom(middle, reaches) < within);
  }, tally, looksOn);
  return near;
}

export function createFeltWalls(): FeltWalls {
  const walls = new Map<object, StoneFlesh>();
  const tally = { triangles: 0 };
  return {
    hearing: (indexWall) => async (faces, work) => {
      const beside = await indexWall(faces, work);
      walls.set(work, createFeltWall(beside, tally));
      return beside;
    },
    of: (work) => walls.get(work),
    asked: () => tally.triangles,
  };
}
