/** @central Drawn meshes that stand still in the world, felt only round whoever touches them. The world is cut into cubes of a metre. Whoever first comes into a cube has the few hundred triangles round it picked out of each mesh by its tree of boxes, stood up in the world just as they are drawn, and kept: from then on a question costs no way back into the frame of a mesh, and looks at the handful of triangles beside the point. The cube also keeps how far the skin is from the middle of each small cell, which settles most questions without any triangle, and the side of a point is the side of that middle, changed by every skin that lies between the two. `meets` says where a straight way first goes into a skin. `layRound` lays one cube beside somebody that is not laid yet, so that the next step finds it done. */
import { add, distanceBetween, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { LayeredBody } from './body.ts';
import { TOUCHED_BODY } from './body.ts';
import { type BoxTree, gatherIn, metAlong, nearestIn, type Tally, treeOver, woundAlong } from './box-tree.ts';
import { windsRound } from './skin-body.ts';

export const NEAR_MESH = { cube: 1, margin: 0.4, cells: 10, enough: 0.02, looksOn: 6, most: 400, roundabout: 1.1 } as const;

export interface StandingMesh {
  readonly felt: BoxTree;
  readonly reaches: Pick<LayeredBody, 'middle' | 'reach'>;
  readonly shrinks: number;
  readonly back: (at: Vec3) => Vec3;
  readonly forth: (grown: Vec3) => Vec3;
}

export interface NearMesh {
  readonly outside: LayeredBody['outside'];
  readonly meets: (from: Vec3, way: Vec3, reach: number) => number | undefined;
  readonly layRound: (at: Vec3) => void;
  readonly forget: (place: Pick<LayeredBody, 'middle' | 'reach'>) => void;
}

interface Cells {
  readonly metres: Float32Array;
  readonly winds: Int8Array;
}

interface Settled {
  readonly heart: Vec3;
  readonly winds: number;
  readonly metres: number;
}

interface Cube {
  readonly middle: Vec3;
  readonly clear: number;
  readonly winds: number;
  readonly tree: BoxTree;
  readonly cells: Cells;
}

const CORNER = 3;
const ROUND = Math.sqrt(3) / 2;
const SPAN = 2 ** 17;
const LEAST = 1e-9;
const MIDDLE: Vec3 = [0, 0, 0];
const BESIDE = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).toSorted((one, other) => Math.hypot(...one) - Math.hypot(...other));

export function createNearMesh(near: (middle: Vec3, reach: number) => readonly StandingMesh[], tally: Tally = { triangles: 0 }, looksOn: number = NEAR_MESH.looksOn): NearMesh {
  const { cube: size, margin, cells: along, enough, most, roundabout } = NEAR_MESH;
  const cell = size / along;
  const cubes = new Map<number, Cube>();
  const reach = size * ROUND + margin;

  const laidCube = (middle: Vec3): Cube => {
    const places: number[] = [];
    const triangles: number[] = [];
    let [clear, winds] = [looksOn, 0];
    for (const { felt, back, forth, shrinks } of near(middle, looksOn)) {
      const home = back(middle);
      winds += Math.max(0, windsRound(felt, home, tally));
      clear = Math.min(clear, nearestIn(felt, home, clear / shrinks, tally) * shrinks);
      const found: number[] = [];
      gatherIn(felt, home, (reach / shrinks) * roundabout, found);
      const names = new Map<number, number>();
      for (const corner of found) {
        const known = names.get(corner);
        if (known !== undefined) {
          triangles.push(known);
          continue;
        }
        const name = places.length / CORNER;
        const stands = sub(forth([felt.places[corner * CORNER]!, felt.places[corner * CORNER + 1]!, felt.places[corner * CORNER + 2]!]), middle);
        places.push(...stands);
        names.set(corner, name);
        triangles.push(name);
      }
    }
    const count = triangles.length > 0 ? along ** CORNER : 0;
    return { middle, clear, winds, tree: treeOver(Float64Array.from(places), Uint32Array.from(triangles)), cells: { metres: new Float32Array(count), winds: new Int8Array(count) } };
  };

  const cubeAt = (x: number, y: number, z: number): Cube => {
    const key = ((x + SPAN / 2) * SPAN + y + SPAN / 2) * SPAN + z + SPAN / 2;
    const known = cubes.get(key);
    if (known) return known;
    if (cubes.size >= most) cubes.clear();
    const laid = laidCube([(x + 0.5) * size, (y + 0.5) * size, (z + 0.5) * size]);
    cubes.set(key, laid);
    return laid;
  };
  const cubeOf = (at: Vec3): Cube => cubeAt(Math.floor(at[0] / size), Math.floor(at[1] / size), Math.floor(at[2] / size));

  const cellAt = (own: number): number => Math.min(along - 1, Math.max(0, Math.floor((own + size / 2) / cell)));
  const heartOf = (place: number): number => (place + 0.5) * cell - size / 2;
  const settledAt = ({ winds, tree, cells }: Cube, own: Vec3): Settled => {
    const [x, y, z] = [cellAt(own[0]), cellAt(own[1]), cellAt(own[2])];
    const heart: Vec3 = [heartOf(x), heartOf(y), heartOf(z)];
    const name = (x * along + y) * along + z;
    if (cells.metres[name] === 0) {
      cells.winds[name] = winds + woundAlong(tree, { from: MIDDLE, to: heart }, tally);
      cells.metres[name] = Math.max(LEAST, nearestIn(tree, heart, margin, tally));
    }
    return { heart, winds: cells.winds[name]!, metres: cells.metres[name]! - distanceBetween(own, heart) };
  };

  const outside: NearMesh['outside'] = (at, within) => {
    const around = cubeOf(at);
    const { middle, clear, winds, tree } = around;
    const own: Vec3 = [at[0] - middle[0], at[1] - middle[1], at[2] - middle[2]];
    const left = clear - length(own);
    const side = winds > 0 ? -1 : 1;
    if (left > 0 && left >= Math.min(within, margin)) return side * left;
    if (tree.triangles.length === 0) return side * Math.max(left, margin);
    const settled = settledAt(around, own);
    if (settled.metres > 0 && settled.metres >= Math.min(within, enough)) return settled.winds > 0 ? -settled.metres : settled.metres;
    const turns = settled.metres > 0 ? 0 : woundAlong(tree, { from: settled.heart, to: own }, tally);
    return (settled.winds + turns > 0 ? -1 : 1) * (within <= TOUCHED_BODY.asksOnlySide ? within : nearestIn(tree, own, Math.min(within, margin), tally));
  };

  const meets: NearMesh['meets'] = (from, way, farthest) => {
    for (let gone = 0; gone < farthest; ) {
      const start = add(from, scale(way, gone));
      const around = cubeOf(start);
      const { middle, clear, tree } = around;
      const own = sub(start, middle);
      const open = tree.triangles.length === 0 ? Math.max(margin, clear - length(own)) : settledAt(around, own).metres;
      if (open > cell) {
        gone += open;
        continue;
      }
      const onward = Math.min(margin, farthest - gone);
      const share = metAlong(tree, { from: own, to: add(own, scale(way, onward)) }, tally);
      if (share !== undefined) return gone + share * onward;
      gone += onward;
    }
    return undefined;
  };

  const layRound = (at: Vec3): void => {
    const home = at.map((metres) => Math.floor(metres / size)) as unknown as Vec3;
    const before = cubes.size;
    for (const beside of BESIDE) {
      cubeAt(...add(home, beside));
      if (cubes.size !== before) return;
    }
  };

  const forget: NearMesh['forget'] = ({ middle, reach: wide }) => {
    for (const [key, cube] of cubes) if (distanceBetween(cube.middle, middle) < wide + looksOn) cubes.delete(key);
  };

  return { outside, meets, layRound, forget };
}
