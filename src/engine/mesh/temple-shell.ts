/** @central The outside of the temple as triangles: plinth and steps, limewashed walls, the frames and glass of its windows, two roofs with upturned corners, the porch and the open doors. The holes of doors and windows are cut out of the walls while they are painted, by the same numbers the light goes through, so the walls here are plain. */
import { add, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type Pane, SHRINE, SHRINE_WINDOWS } from '../world/shrine.ts';
import { block, finished, type Paint, type Place, quad, smoothTurned, stick, WORK_PAINT, type WorkMatter, type Works } from './work-shapes.ts';

const { hall, well, floor, plinth, step, eaves, upperEaves, roofMeets, upperRoof, door, porch } = SHRINE;
export type OnWall = (out: number, along: number, height: number) => Vec3;

export interface WallFace {
  readonly at: OnWall;
  readonly inner: number;
  readonly thick: number;
  readonly half: number;
  readonly panes: readonly Pane[];
  readonly isLow: boolean;
}

export function wallsOf(place: Place): readonly WallFace[] {
  const facing = (axis: 'front' | 'side', sign: number): OnWall => (out, along, height) => (axis === 'front' ? place(sign * out, height, along) : place(along, height, sign * out));
  const { front, back, aside, well: high } = SHRINE_WINDOWS;
  const low = { thick: hall.wall, isLow: true };
  const top = { thick: well.wall, isLow: false, panes: high };
  return [
    { at: facing('front', 1), inner: hall.front, half: hall.side, panes: front, ...low },
    { at: facing('front', -1), inner: hall.front, half: hall.side, panes: back, ...low },
    ...[1, -1].map((sign) => ({ at: facing('side', sign), inner: hall.side, half: hall.front, panes: aside, ...low })),
    ...[1, -1].map((sign) => ({ at: facing('front', sign), inner: well.front, half: well.side, ...top })),
    ...[1, -1].map((sign) => ({ at: facing('side', sign), inner: well.side, half: well.front, ...top })),
  ];
}

export function outlineOf({ shape, along, low, half, tall }: Pane, grow: number): readonly (readonly [along: number, height: number])[] {
  if (shape === 'door') return [[along - half - grow, low - 0.01], [along - half - grow, low + tall + grow], [along + half + grow, low + tall + grow], [along + half + grow, low - 0.01]];
  if (shape === 'rose') return Array.from({ length: 49 }, (_, index) => [along + Math.cos((index / 48) * 2 * Math.PI) * (half + grow), low + tall / 2 + Math.sin((index / 48) * 2 * Math.PI) * (half + grow)] as const);
  const springs = low + tall - Math.sqrt(3) * half;
  const reach = 2 * half + grow;
  const top = Math.acos(half / reach);
  const arc = Array.from({ length: 9 }, (_, index) => (index / 8) * top);
  const right = arc.map((angle) => [along - half + Math.cos(angle) * reach, springs + Math.sin(angle) * reach] as const);
  const left = [...arc].reverse().map((angle) => [along + half - Math.cos(angle) * reach, springs + Math.sin(angle) * reach] as const);
  const [bottomRight, bottomLeft] = [[along + half + grow, low - grow], [along - half - grow, low - grow]] as const;
  return [bottomLeft, bottomRight, ...right, ...left.slice(1), bottomLeft];
}

export function frame(works: Works, { at }: Pick<WallFace, 'at'>, pane: Pane, out: number, wide: number, deep: number, paint: Paint, matter: WorkMatter): void {
  const [near, far] = [outlineOf(pane, 0), outlineOf(pane, wide)];
  const facing = sub(at(out + deep, 0, 0), at(out, 0, 0));
  for (let index = 0; index + 1 < near.length; index++) {
    const [a, b, c, d] = [near[index]!, near[index + 1]!, far[index + 1]!, far[index]!];
    const point = ([along, height]: readonly [number, number], lift: number): Vec3 => at(out + lift, along, height);
    quad(works, [point(a, deep), point(b, deep), point(c, deep), point(d, deep)], paint, matter, facing);
    quad(works, [point(d, 0), point(c, 0), point(c, deep), point(d, deep)], paint, matter, sub(point(d, 0), point(a, 0)));
    quad(works, [point(a, 0), point(b, 0), point(b, deep), point(a, deep)], paint, matter, sub(point(a, 0), point(d, 0)));
  }
}

function reveal(works: Works, { at, inner, thick }: WallFace, pane: Pane): void {
  const outline = outlineOf(pane, 0);
  const middle = pane.low + pane.tall / 2;
  for (let index = 0; index + 1 < outline.length; index++) {
    const [[a, h], [b, k]] = [outline[index]!, outline[index + 1]!];
    quad(works, [at(inner, a, h), at(inner, b, k), at(inner + thick, b, k), at(inner + thick, a, h)], WORK_PAINT.plaster, 'plaster', sub(at(inner, pane.along, middle), at(inner, (a + b) / 2, (h + k) / 2)));
  }
}

interface Roof {
  readonly outer: readonly [number, number];
  readonly inner: readonly [number, number];
  readonly low: number;
  readonly tall: number;
  readonly turnsUp: number;
}

function roof(works: Works, place: Place, { outer, inner, low, tall, turnsUp }: Roof): void {
  const [steps, rows] = [16, 7];
  const cover = (side: number, share: number, row: number, lift = 0): Vec3 => {
    const climbed = row / rows;
    const half = outer.map((from, axis) => from + (inner[axis]! - from) * climbed);
    const across = share * 2 - 1;
    const height = low + lift + tall * climbed ** 1.5 + turnsUp * Math.abs(across) ** 5 * (1 - climbed) ** 2;
    const sign = side < 2 ? 1 : -1;
    return side % 2 === 0 ? place(sign * half[0]!, height, across * half[1]!) : place(across * half[0]!, height, sign * half[1]!);
  };
  const inside = place(0, low, 0);
  for (let side = 0; side < 4; side++) {
    for (let at = 0; at < steps; at++) {
      const [from, to] = [at / steps, (at + 1) / steps];
      for (let row = 0; row < rows; row++) {
        quad(works, [cover(side, from, row), cover(side, to, row), cover(side, to, row + 1), cover(side, from, row + 1)], WORK_PAINT.roofTile, 'tile', [0, 1, 0]);
      }
      const [a, b] = [cover(side, from, 0), cover(side, to, 0)];
      const outward = sub(scale(add(a, b), 0.5), inside);
      quad(works, [a, b, cover(side, to, 0, -0.16), cover(side, from, 0, -0.16)], WORK_PAINT.green, 'painted', outward);
      quad(works, [cover(side, from, 0, -0.16), cover(side, to, 0, -0.16), cover(side, to, 2, -0.2 - tall * (2 / rows) ** 1.5), cover(side, from, 2, -0.2 - tall * (2 / rows) ** 1.5)], WORK_PAINT.maroon, 'wood', [0, -1, 0]);
    }
    for (let row = 0; row < rows; row++) stick(works, cover(side, 1, row, 0.05), cover(side, 1, row + 1, 0.05), 0.1, WORK_PAINT.gold, 'gold', 6);
    for (let row = 0; row < rows; row++) stick(works, cover(side, 0, row, 0.05), cover(side, 0, row + 1, 0.05), 0.1, WORK_PAINT.gold, 'gold', 6);
  }
}

function bracketRow(works: Works, wall: WallFace, height: number, out: number): void {
  const count = Math.round((wall.half * 2) / 1.05);
  for (let index = 0; index <= count; index++) {
    const along = -wall.half + (index / count) * wall.half * 2;
    const arm = (from: number, low: number, half: number, deep: number, paint: Paint): void => block(works, (a, h, b) => wall.at(from + a, along + b, h), { at: [0, low, 0], half: [deep, half], tall: 0.13 }, paint, 'painted');
    arm(out + 0.12, height, 0.13, 0.14, WORK_PAINT.green);
    arm(out + 0.22, height + 0.14, 0.26, 0.24, WORK_PAINT.blue);
    arm(out + 0.34, height + 0.28, 0.36, 0.36, WORK_PAINT.green);
  }
}

function doorLeaf(works: Works, place: Place, sign: number): void {
  const turn = 1.3;
  const swung: Place = (along, height, thick) => place(hall.front - 0.08 - along * Math.cos(turn), height, sign * (door.side + 0.02 + along * Math.sin(turn) + thick));
  block(works, swung, { at: [door.side / 2, 0.04, 0], half: [door.side / 2, 0.045], tall: door.tall - 0.1 }, WORK_PAINT.lacquer, 'lacquer');
  for (let row = 0; row < 6; row++) {
    for (let stud = 0; stud < 4; stud++) {
      const [along, height] = [0.2 + stud * 0.3, 0.5 + row * 0.5];
      for (const face of [-1, 1]) smoothTurned(works, (a, h, b) => swung(along + a, height + b, face * (0.045 + h)), [0, 0], [[0, 0.055], [0.018, 0.049], [0.034, 0.033], [0.043, 0]], 12, WORK_PAINT.gold, 'gold');
    }
  }
}

export function templeShell(place: Place): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  const walls = wallsOf(place);
  block(works, place, { at: [0, -floor - 0.3, 0], half: [plinth.front, plinth.side], tall: floor + 0.29 }, WORK_PAINT.tread, 'stone');
  for (let index = 0; index < step.count; index++) {
    const high = ((step.count - index) / (step.count + 1)) * floor;
    block(works, place, { at: [plinth.front + (index + 0.5) * step.deep, -floor - 0.3, 0], half: [step.deep / 2 + 0.02, step.side], tall: high + 0.3 }, WORK_PAINT.tread, 'stone');
  }
  walls.forEach((wall) => {
    const { at, inner, thick, half, panes, isLow } = wall;
    const out = inner + thick;
    const wide = half + thick;
    const outward = sub(at(1, 0, 0), at(0, 0, 0));
    const [low, high] = isLow ? [0, hall.tall] : [roofMeets - 0.5, well.tall];
    quad(works, [at(out, -wide, low), at(out, wide, low), at(out, wide, high), at(out, -wide, high)], WORK_PAINT.plaster, 'plaster', outward);
    const band = (from: number, to: number, height: number, tall: number, deep: number, paint: Paint, matter: WorkMatter): void => block(works, (a, h, b) => at(out + a, b, h), { at: [0, height, (from + to) / 2], half: [deep, (to - from) / 2], tall }, paint, matter);
    if (isLow) {
      const hasDoor = panes.some(({ shape }) => shape === 'door');
      for (const [from, to] of hasDoor ? [[-wide, -door.side - 0.2], [door.side + 0.2, wide]] as const : [[-wide, wide]] as const) band(from, to, 0, 0.75, 0.07, WORK_PAINT.tread, 'stone');
    }
    band(-wide, wide, high - 0.36, 0.36, 0.05, WORK_PAINT.maroon, 'wood');
    bracketRow(works, { ...wall, half: wide }, high - 0.42, out);
    for (const pane of panes) {
      frame(works, wall, pane, out, pane.shape === 'door' ? 0.24 : 0.13, 0.09, pane.shape === 'door' ? WORK_PAINT.maroon : WORK_PAINT.marble, pane.shape === 'door' ? 'lacquer' : 'stone');
      reveal(works, wall, pane);
      if (pane.shape === 'door') continue;
      const glass = inner + thick / 2;
      const [a, b, c, d] = [pane.along - pane.half, pane.along + pane.half, pane.low, pane.low + pane.tall];
      quad(works, [at(glass, a, c), at(glass, b, c), at(glass, b, d), at(glass, a, d)], WORK_PAINT.black, 'glass', outward);
    }
  });
  const [front, side] = [hall.front + hall.wall, hall.side + hall.wall];
  const [upFront, upSide] = [well.front + well.wall, well.side + well.wall];
  roof(works, place, { outer: [front + eaves, side + eaves], inner: [upFront - 0.05, upSide - 0.05], low: hall.tall + 0.02, tall: roofMeets - hall.tall, turnsUp: 0.85 });
  roof(works, place, { outer: [upFront + upperEaves, upSide + upperEaves], inner: [0.12, 1.15], low: well.tall + 0.02, tall: upperRoof, turnsUp: 0.75 });
  const top = well.tall + upperRoof;
  stick(works, place(0, top + 0.04, -1.3), place(0, top + 0.04, 1.3), 0.17, WORK_PAINT.gold, 'gold', 8);
  smoothTurned(works, place, [0, 0], [[top, 0.3], [top + 0.25, 0.34], [top + 0.42, 0.14], [top + 0.62, 0.24], [top + 0.85, 0.09], [top + 1.4, 0]], 14, WORK_PAINT.gold, 'gold');
  for (const at of porch.sides) {
    smoothTurned(works, place, [porch.front, at], [[-0.02, 0.27], [0.12, 0.27], [0.16, porch.reach], [hall.tall - 0.35, porch.reach * 0.92]], 14, [WORK_PAINT.marble, WORK_PAINT.marble, WORK_PAINT.lacquer], 'lacquer');
  }
  block(works, place, { at: [porch.front, hall.tall - 0.55, 0], half: [0.12, side], tall: 0.36 }, WORK_PAINT.blue, 'painted');
  block(works, place, { at: [front + 0.14, door.tall + 0.36, 0], half: [0.06, 1.05], tall: 0.75 }, WORK_PAINT.blue, 'painted');
  for (const sign of [1, -1]) doorLeaf(works, place, sign);
  return finished(works);
}
