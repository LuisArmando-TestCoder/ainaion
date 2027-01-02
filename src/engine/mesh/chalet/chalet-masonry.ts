/** @central The walls of broken stone in a chalet: a bed of mortar, sunk by the depth of the joints, and the stones of the paint standing out of it (mappings/geometry/fitted.ts). All the blocks of one piece are one wall. A face is counted from the middle of the house and not from its own, so stones run on from block to block; what stands against another block is left out, and the bed goes on under a stone that goes on, strip by strip, but draws back from a free corner, where it would show as a fin. Stones that lie in the ground all over are left out too. */
import { type Field, fittedFaces, uncovered } from '../../mappings/geometry/index.ts';
import { STONEWORK } from '../../mappings/textures/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { type Axis, type Block, CHALET_FINISHES } from '../../world/chalet/index.ts';
import { type Corner, isMasonry, type Laying, type Pair, posed } from './chalet-laying.ts';

interface Side {
  readonly axis: Axis;
  readonly along: Axis;
  readonly up: Axis;
  readonly side: -1 | 1;
}

type Holds = (spot: Vec3) => boolean;

const TOUCHES = 1e-4;
const SIDES: readonly Side[] = ([-1, 1] as const).flatMap((side) => [{ axis: 0, along: 2, up: 1, side }, { axis: 1, along: 2, up: 0, side }, { axis: 2, along: 0, up: 1, side }] as const);

const spotOn = ({ axis, along, up }: Side, out: number, ahead: number, over: number): Vec3 => {
  const spot: [number, number, number] = [0, 0, 0];
  [spot[axis], spot[along], spot[up]] = [out, ahead, over];
  return spot;
};

const reachOf = ({ at, half }: Block, way: Axis): Pair => [at[way] - half[way], at[way] + half[way]];
const fieldOf = (block: Block, { along, up }: Side): Field => ({ along: reachOf(block, along), up: reachOf(block, up) });
const isWithin = (block: Block): Holds => (spot) => ([0, 1, 2] as const).every((way) => Math.abs(spot[way] - block.at[way]) < block.half[way]);
const middleOf = ([low, high]: Pair): number => (low + high) / 2;

function bedOf({ along, up }: Field, sunk: number, goesOn: (ahead: number, over: number) => boolean): Field {
  const drawnBack = ([low, high]: Pair, isOn: (end: number) => boolean): Pair => [isOn(low - TOUCHES) ? low : low + sunk, isOn(high + TOUCHES) ? high : high - sunk];
  return { along: drawnBack(along, (end) => goesOn(end, middleOf(up))), up: drawnBack(up, (end) => goesOn(middleOf(along), end)) };
}

function stripsOf({ along, up: [low, high] }: Field, beside: readonly Field[]): readonly Field[] {
  const cuts = [...new Set(beside.flatMap(({ up }) => up))].filter((cut) => cut > low + TOUCHES && cut < high - TOUCHES).toSorted((one, other) => one - other);
  return [low, ...cuts].map((from, nth) => ({ along, up: [from, cuts[nth] ?? high] }));
}

export function stoneFaces(block: Block, { house, among, emit }: Laying): void {
  const { half, finish, at, turn = 0, leans = 0 } = block;
  if (turn !== 0 || leans !== 0) throw new Error('a wall of fitted stone stands straight in its house');
  const { deep, laid: { wide, long } } = CHALET_FINISHES[finish];
  const { joint, arris } = STONEWORK;
  const wall = among.filter((other): other is Block => other.shape === 'block' && isMasonry(other.finish));
  const isStone: Holds = (spot) => wall.some((other) => isWithin(other)(spot));
  const isBuried: Holds = ([x, y, z]) => y < house.groundAt(x, z);
  const lay = posed({ at: [0, 0, 0] }, emit);
  for (const side of SIDES) {
    const plane = at[side.axis] + side.side * half[side.axis];
    const normal = spotOn(side, side.side, 0, 0);
    const spotAt = (ahead: number, over: number, sunk: number): Vec3 => spotOn(side, plane - side.side * sunk, ahead, over);
    const cornerAt = (ahead: number, over: number, sunk: number): Corner => ({ at: spotAt(ahead, over, sunk), normal, on: [ahead, over] });
    const covers = wall.filter((other) => Math.abs(plane + side.side * TOUCHES - other.at[side.axis]) < other.half[side.axis]).map((other) => fieldOf(other, side));
    const sunk = side.axis === 1 ? 0 : deep;
    uncovered(fieldOf(block, side), covers).forEach((field) => {
      stripsOf(field, wall.map((other) => fieldOf(other, side))).forEach((strip) => {
        const { along: [left, right], up: [low, high] } = bedOf(strip, sunk, (ahead, over) => isStone(spotAt(ahead, over, TOUCHES)));
        lay([cornerAt(left, low, sunk), cornerAt(right, low, sunk), cornerAt(right, high, sunk), cornerAt(left, high, sunk)]);
      });
      if (sunk === 0) return;
      fittedFaces({ ...field, size: [long, wide], joint: 2 * joint.half, dice: 0 }, { deep, arris: arris[0] + arris[1] * deep }, (relieved) => {
        const corners = relieved.map((each) => cornerAt(...each));
        if (!corners.every((corner) => isBuried(corner.at))) lay(corners);
      });
    });
  }
}
