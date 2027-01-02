/** @central A tree of boxes over the triangles of a mesh, so that a question about the mesh looks at the few triangles round a place and never at the rest. The triangles lie in the order of the tree, a handful to a leaf, and the boxes lie in flat lists, so a tree can be handed from one thread to another. `sortedTree` finds the order; `treeOver` only lays the boxes over triangles that are near each other already. `nearestIn` is the distance to the skin and `nearestTriangle` says where in the list that place is, `woundAlong` counts how often a straight way goes into the skin less how often out of it, `metAlong` is the share of the way at the first triangle that is gone into, and `gatherIn` names the triangles round a place. Whoever asks hands over a `Tally`, and it counts every triangle that was looked at. */
import type { Vec3 } from '../../math/vec3.ts';
import { metresToTriangle } from './triangles.ts';

export const BOX_TREE = { leaf: 2 } as const;

export interface BoxTree {
  readonly places: Float32Array | Float64Array;
  readonly triangles: Uint32Array;
  readonly boxes: Float32Array;
}

export interface Tally {
  triangles: number;
}

const BOX = 6;
const CORNER = 3;
const SLACK = 1e-9;
const countOf = ({ triangles }: BoxTree): number => Math.ceil(triangles.length / (CORNER * BOX_TREE.leaf));
const rightOf = (node: number, first: number, half: number): number => node + 2 * (half - first);

export function treeOver(places: BoxTree['places'], triangles: Uint32Array): BoxTree {
  const tree: BoxTree = { places, triangles, boxes: new Float32Array(Math.max(1, 2 * Math.ceil(triangles.length / (CORNER * BOX_TREE.leaf)) - 1) * BOX) };
  const { boxes } = tree;
  const lay = (node: number, first: number, end: number): void => {
    const box = node * BOX;
    if (end - first <= 1) {
      for (let axis = 0; axis < CORNER; axis++) {
        let [low, high] = [Infinity, -Infinity];
        for (let at = first * CORNER * BOX_TREE.leaf; at < Math.min(triangles.length, end * CORNER * BOX_TREE.leaf); at++) {
          const metres = places[triangles[at]! * CORNER + axis]!;
          low = Math.min(low, metres);
          high = Math.max(high, metres);
        }
        const rounded = Math.max(Math.abs(low), Math.abs(high)) * 2 ** -23;
        boxes[box + axis] = low - rounded;
        boxes[box + CORNER + axis] = high + rounded;
      }
      return;
    }
    const half = (first + end) >> 1;
    const [one, other] = [node + 1, rightOf(node, first, half)];
    lay(one, first, half);
    lay(other, half, end);
    for (let axis = 0; axis < CORNER; axis++) {
      boxes[box + axis] = Math.min(boxes[one * BOX + axis]!, boxes[other * BOX + axis]!);
      boxes[box + CORNER + axis] = Math.max(boxes[one * BOX + CORNER + axis]!, boxes[other * BOX + CORNER + axis]!);
    }
  };
  lay(0, 0, countOf(tree));
  return tree;
}

export function sortedTree(places: BoxTree['places'], triangles: Uint32Array): BoxTree {
  const count = triangles.length / CORNER;
  const middles = new Float32Array(count * CORNER);
  for (let triangle = 0; triangle < count; triangle++) for (let axis = 0; axis < CORNER; axis++) {
    for (let corner = 0; corner < CORNER; corner++) middles[triangle * CORNER + axis]! += places[triangles[triangle * CORNER + corner]! * CORNER + axis]! / CORNER;
  }
  const order = Uint32Array.from({ length: count }, (_, triangle) => triangle);
  const sort = (first: number, end: number): void => {
    if (end - first <= 1) return;
    const [from, to] = [first * BOX_TREE.leaf, Math.min(count, end * BOX_TREE.leaf)];
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let at = from; at < to; at++) for (let axis = 0; axis < CORNER; axis++) {
      low[axis] = Math.min(low[axis]!, middles[order[at]! * CORNER + axis]!);
      high[axis] = Math.max(high[axis]!, middles[order[at]! * CORNER + axis]!);
    }
    const wide = low.map((least, axis) => high[axis]! - least);
    const axis = wide.indexOf(Math.max(...wide));
    order.subarray(from, to).sort((one, other) => middles[one * CORNER + axis]! - middles[other * CORNER + axis]!);
    const half = (first + end) >> 1;
    sort(first, half);
    sort(half, end);
  };
  sort(0, Math.ceil(count / BOX_TREE.leaf));
  const sorted = new Uint32Array(triangles.length);
  order.forEach((triangle, at) => sorted.set(triangles.subarray(triangle * CORNER, (triangle + 1) * CORNER), at * CORNER));
  return treeOver(places, sorted);
}

const beyond = (low: number, high: number, at: number): number => (at < low ? low - at : at > high ? at - high : 0);

function squareToBox(boxes: Float32Array, node: number, x: number, y: number, z: number): number {
  const box = node * BOX;
  const aside = beyond(boxes[box]!, boxes[box + 3]!, x);
  const over = beyond(boxes[box + 1]!, boxes[box + 4]!, y);
  const ahead = beyond(boxes[box + 2]!, boxes[box + 5]!, z);
  return aside * aside + over * over + ahead * ahead;
}

export interface NearestTriangle {
  readonly metres: number;
  readonly triangle: number;
}

export function nearestTriangle(tree: BoxTree, [x, y, z]: Vec3, within: number, tally: Tally): NearestTriangle {
  const { places, triangles, boxes } = tree;
  let least = within;
  let nearest = -1;
  const look = (node: number, first: number, end: number): void => {
    if (end - first <= 1) {
      const until = Math.min(triangles.length, end * CORNER * BOX_TREE.leaf);
      for (let at = first * CORNER * BOX_TREE.leaf; at < until; at += CORNER) {
        tally.triangles++;
        const metres = metresToTriangle(places, x, y, z, triangles[at]! * CORNER, triangles[at + 1]! * CORNER, triangles[at + 2]! * CORNER);
        if (metres >= least) continue;
        least = metres;
        nearest = at;
      }
      return;
    }
    const half = (first + end) >> 1;
    const other = rightOf(node, first, half);
    const toOne = squareToBox(boxes, node + 1, x, y, z);
    const toOther = squareToBox(boxes, other, x, y, z);
    if (toOne <= toOther) {
      if (toOne < least * least) look(node + 1, first, half);
      if (toOther < least * least) look(other, half, end);
    } else {
      if (toOther < least * least) look(other, half, end);
      if (toOne < least * least) look(node + 1, first, half);
    }
  };
  if (triangles.length > 0 && squareToBox(boxes, 0, x, y, z) < least * least) look(0, 0, countOf(tree));
  return { metres: least, triangle: nearest };
}

export const nearestIn = (tree: BoxTree, at: Vec3, within: number, tally: Tally): number => nearestTriangle(tree, at, within, tally).metres;

export function gatherIn(tree: BoxTree, [x, y, z]: Vec3, reach: number, found: number[]): void {
  const { triangles, boxes } = tree;
  const look = (node: number, first: number, end: number): void => {
    if (squareToBox(boxes, node, x, y, z) > reach * reach) return;
    if (end - first <= 1) {
      for (let at = first * CORNER * BOX_TREE.leaf; at < Math.min(triangles.length, end * CORNER * BOX_TREE.leaf); at++) found.push(triangles[at]!);
      return;
    }
    const half = (first + end) >> 1;
    look(node + 1, first, half);
    look(rightOf(node, first, half), half, end);
  };
  if (triangles.length > 0) look(0, 0, countOf(tree));
}

export interface StraightWay {
  readonly from: Vec3;
  readonly to: Vec3;
}

function crossingsOf(tree: BoxTree, { from, to }: StraightWay, tally: Tally, meet: (share: number, winds: number) => number | undefined): void {
  const { places, triangles, boxes } = tree;
  const [fromX, fromY, fromZ] = from;
  const ways = [to[0] - fromX, to[1] - fromY, to[2] - fromZ] as const;
  const [wayX, wayY, wayZ] = ways;
  const [alongX, alongY, alongZ] = [Math.abs(wayX), Math.abs(wayY), Math.abs(wayZ)];
  const ahead = alongX >= alongY && alongX >= alongZ ? 0 : alongY >= alongZ ? 1 : 2;
  const length = ways[ahead]!;
  if (triangles.length === 0 || length === 0) return;
  const [aside, over] = [(ahead + 1) % CORNER, (ahead + 2) % CORNER];
  const [fromAside, fromOver, fromAhead] = [from[aside]!, from[over]!, from[ahead]!];
  const [leansAside, leansOver] = [ways[aside]! / length, ways[over]! / length];
  let middleX = fromX + wayX / 2;
  let middleY = fromY + wayY / 2;
  let middleZ = fromZ + wayZ / 2;
  let halfX = alongX / 2;
  let halfY = alongY / 2;
  let halfZ = alongZ / 2;
  const meetsBox = (node: number): boolean => {
    const box = node * BOX;
    const wideX = (boxes[box + 3]! - boxes[box]!) / 2;
    const awayX = middleX - boxes[box]! - wideX;
    if (Math.abs(awayX) > wideX + halfX) return false;
    const wideY = (boxes[box + 4]! - boxes[box + 1]!) / 2;
    const awayY = middleY - boxes[box + 1]! - wideY;
    if (Math.abs(awayY) > wideY + halfY) return false;
    const wideZ = (boxes[box + 5]! - boxes[box + 2]!) / 2;
    const awayZ = middleZ - boxes[box + 2]! - wideZ;
    if (Math.abs(awayZ) > wideZ + halfZ) return false;
    return Math.abs(awayY * wayZ - awayZ * wayY) <= wideY * alongZ + wideZ * alongY + SLACK
      && Math.abs(awayZ * wayX - awayX * wayZ) <= wideZ * alongX + wideX * alongZ + SLACK
      && Math.abs(awayX * wayY - awayY * wayX) <= wideX * alongY + wideY * alongX + SLACK;
  };
  const cross = (at: number): void => {
    tally.triangles++;
    const one = triangles[at]! * CORNER;
    const other = triangles[at + 1]! * CORNER;
    const third = triangles[at + 2]! * CORNER;
    const z0 = places[one + ahead]! - fromAhead;
    const z1 = places[other + ahead]! - fromAhead;
    const z2 = places[third + ahead]! - fromAhead;
    const x0 = places[one + aside]! - fromAside - z0 * leansAside;
    const y0 = places[one + over]! - fromOver - z0 * leansOver;
    const x1 = places[other + aside]! - fromAside - z1 * leansAside;
    const y1 = places[other + over]! - fromOver - z1 * leansOver;
    const x2 = places[third + aside]! - fromAside - z2 * leansAside;
    const y2 = places[third + over]! - fromOver - z2 * leansOver;
    const facesThird = x0 * y1 - x1 * y0;
    const facesOne = x1 * y2 - x2 * y1;
    if (facesThird > 0 !== facesOne > 0) return;
    const facesOther = x2 * y0 - x0 * y2;
    if (facesOther > 0 !== facesOne > 0) return;
    const faces = facesOne + facesOther + facesThird;
    if (faces === 0) return;
    const share = (facesOne * z0 + facesOther * z1 + facesThird * z2) / (faces * length);
    if (share < 0 || share >= 1) return;
    const until = meet(share, faces > 0 === length > 0 ? -1 : 1);
    if (until === undefined) return;
    middleX = fromX + (wayX * until) / 2;
    middleY = fromY + (wayY * until) / 2;
    middleZ = fromZ + (wayZ * until) / 2;
    halfX = (alongX * until) / 2;
    halfY = (alongY * until) / 2;
    halfZ = (alongZ * until) / 2;
  };
  const look = (node: number, first: number, end: number): void => {
    if (!meetsBox(node)) return;
    if (end - first <= 1) {
      for (let at = first * CORNER * BOX_TREE.leaf; at < Math.min(triangles.length, end * CORNER * BOX_TREE.leaf); at += CORNER) cross(at);
      return;
    }
    const half = (first + end) >> 1;
    const other = rightOf(node, first, half);
    const nearer = (boxes[(node + 1) * BOX + ahead]! + boxes[(node + 1) * BOX + CORNER + ahead]! - boxes[other * BOX + ahead]! - boxes[other * BOX + CORNER + ahead]!) * length;
    if (nearer > 0) look(other, half, end);
    look(node + 1, first, half);
    if (nearer <= 0) look(other, half, end);
  };
  look(0, 0, countOf(tree));
}

export function woundAlong(tree: BoxTree, way: StraightWay, tally: Tally): number {
  let winds = 0;
  crossingsOf(tree, way, tally, (_, turn) => {
    winds += turn;
    return undefined;
  });
  return winds;
}

export function metAlong(tree: BoxTree, way: StraightWay, tally: Tally): number | undefined {
  let first: number | undefined;
  crossingsOf(tree, way, tally, (share, turn) => {
    if (turn <= 0 || share >= (first ?? 1)) return undefined;
    first = share;
    return share;
  });
  return first;
}
