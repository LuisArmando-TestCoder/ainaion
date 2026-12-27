/** @central The half carved wall in the room with the window. The panel is a picture of depths, bent along the wall: its left half was carved long ago with arches one behind another, and its right half is his to go on with. This is the one place that says where the panel is, how a gouge cuts, what was there at the beginning and where the chisel is. */
import type { Room } from './rooms.ts';
import type { Spot } from './root-plan.ts';

export const CARVING = {
  turned: 1.24,
  size: [3.2, 1.8],
  low: 0.5,
  cells: [256, 144],
  deepest: 0.05,
  gouge: { wide: 0.032, deep: 0.72 },
  begun: { until: 0.5, ragged: 0.05, guideDeep: 0.16 },
  chisel: { long: 0.36, leansAt: { across: -1.92, up: 0.19, fromWall: 0.525 }, leans: 0.62, held: [0.75, 0.55] },
} as const;

type Pair = readonly [across: number, up: number];

export interface Chisel {
  readonly tip: Spot;
  readonly along: Spot;
}

export interface CarvingWall {
  readonly heart: Spot;
  readonly radius: number;
  readonly tall: number;
  readonly ahead: Pair;
}

export interface Carving {
  readonly wall: CarvingWall;
  readonly cells: Uint8Array<ArrayBuffer>;
  readonly revision: () => number;
  readonly cut: (from: Pair, to: Pair) => void;
  readonly restore: (kept: Uint8Array) => void;
  readonly chisel: () => Chisel;
  readonly hold: (at: Pair | undefined) => void;
}

export function carvingWallIn({ hollow: { heart, radius, tall }, away: [x, z] }: Room): CarvingWall {
  const [c, s] = [Math.cos(CARVING.turned), Math.sin(CARVING.turned)];
  return { heart, radius, tall, ahead: [x * c - z * s, x * s + z * c] };
}

export function wallAt({ heart, radius, tall, ahead: [x, z] }: CarvingWall, [across, up]: Pair): Spot {
  const reach = radius * Math.sqrt(1 - (up / tall) ** 2);
  const angle = across / radius;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [heart[0] + (x * c - z * s) * reach, heart[1] + up, heart[2] + (x * s + z * c) * reach];
}

export function aimedAt({ heart, radius, tall, ahead: [x, z] }: CarvingWall, eye: Spot, way: Spot): { readonly at: Pair; readonly metres: number } | undefined {
  const sizes = [radius, tall, radius];
  const from = eye.map((metres, axis) => (metres - heart[axis]!) / sizes[axis]!);
  const along = way.map((metres, axis) => metres / sizes[axis]!);
  const dots = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, value, axis) => sum + value * b[axis]!, 0);
  const [a, b, c] = [dots(along, along), dots(from, along), dots(from, from) - 1];
  if (c >= 0) return undefined;
  const metres = (Math.sqrt(b * b - a * c) - b) / a;
  const [px, py, pz] = eye.map((value, axis) => value + way[axis]! * metres - heart[axis]!) as [number, number, number];
  return { at: [Math.atan2(pz * x - px * z, px * x + pz * z) * radius, py], metres };
}

export const isOnPanel = ([across, up]: Pair): boolean => Math.abs(across) < CARVING.size[0] / 2 - 0.04 && up > CARVING.low + 0.04 && up < CARVING.low + CARVING.size[1] - 0.04;

function gougeInto(cells: Uint8Array, from: Pair, to: Pair, wide: number, deep: number): boolean {
  const { size, low, cells: [columns, rows] } = CARVING;
  const place = ([across, up]: Pair): Pair => [((across + size[0] / 2) / size[0]) * columns, ((up - low) / size[1]) * rows];
  const [a, b, reach] = [place(from), place(to), (wide / size[0]) * columns];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const square = Math.max(1e-6, dx * dx + dy * dy);
  let isChanged = false;
  for (let row = Math.max(0, Math.floor(Math.min(a[1], b[1]) - reach)); row <= Math.min(rows - 1, Math.max(a[1], b[1]) + reach); row++) {
    for (let column = Math.max(0, Math.floor(Math.min(a[0], b[0]) - reach)); column <= Math.min(columns - 1, Math.max(a[0], b[0]) + reach); column++) {
      const [px, py] = [column + 0.5 - a[0], row + 0.5 - a[1]];
      const share = Math.max(0, Math.min(1, (px * dx + py * dy) / square));
      const off = Math.hypot(px - dx * share, py - dy * share) / reach;
      const depth = Math.round(255 * deep * Math.max(0, 1 - off * off));
      if (depth <= cells[row * columns + column]!) continue;
      cells[row * columns + column] = depth;
      isChanged = true;
    }
  }
  return isChanged;
}

const ARCHES: readonly { readonly middle: Pair; readonly half: number; readonly tall: number; readonly wide: number; readonly deep: number }[] = [
  { middle: [-1.02, 0.12], half: 0.46, tall: 1.42, wide: 0.075, deep: 1 },
  { middle: [0.12, 0.12], half: 0.56, tall: 1.5, wide: 0.075, deep: 1 },
  { middle: [-1.12, 0.14], half: 0.24, tall: 0.94, wide: 0.045, deep: 0.66 },
  { middle: [-0.62, 0.14], half: 0.22, tall: 0.82, wide: 0.045, deep: 0.66 },
  { middle: [-0.12, 0.14], half: 0.24, tall: 0.98, wide: 0.045, deep: 0.66 },
  { middle: [0.4, 0.14], half: 0.23, tall: 0.86, wide: 0.045, deep: 0.66 },
  ...[-1.2, -0.98, -0.76, -0.54, -0.32, -0.1, 0.12].map((across, index) => ({ middle: [across, 0.16] as Pair, half: 0.1, tall: 0.4 + 0.07 * (index % 3), wide: 0.024, deep: 0.4 })),
];

export function begunCarving(): Uint8Array<ArrayBuffer> {
  const { cells: [columns, rows], size, low, begun } = CARVING;
  const cells = new Uint8Array(columns * rows);
  const until = (up: number): number => (begun.until - 0.5) * size[0] + begun.ragged * Math.sin(up * 9) + 0.04 * Math.sin(up * 31);
  for (const { middle, half, tall, wide, deep } of ARCHES) {
    const pieces = 40;
    const pointAt = (step: number): Pair => {
      const angle = (step / pieces) * Math.PI;
      return [middle[0] - half * Math.cos(angle) * (1 + 0.12 * Math.sin(angle)), low + middle[1] + tall * Math.sin(angle) ** 0.72];
    };
    for (let step = 0; step < pieces; step++) {
      const [from, to] = [pointAt(step), pointAt(step + 1)];
      const isDone = Math.max(from[0], to[0]) < until(from[1]);
      const foot = 1 + 0.5 * Math.abs(Math.cos((step / pieces) * Math.PI)) ** 3;
      if (isDone) gougeInto(cells, from, to, wide * foot, deep);
      else if (step % 3 !== 2) gougeInto(cells, from, to, 0.013, begun.guideDeep);
    }
  }
  return cells;
}

export function createCarving(wall: CarvingWall): Carving {
  const cells = begunCarving();
  const { leansAt, leans, held } = CARVING.chisel;
  const leaning: Chisel = (() => {
    const foot = wallAt(wall, [leansAt.across, 0]);
    const inward: Pair = [wall.heart[0] - foot[0], wall.heart[2] - foot[2]];
    const metres = Math.hypot(...inward);
    const [x, z] = [inward[0] / metres, inward[1] / metres];
    const size = Math.hypot(1, leans);
    return { tip: [foot[0] + x * leansAt.fromWall, wall.heart[1] + leansAt.up, foot[2] + z * leansAt.fromWall], along: [(-x * leans) / size, 1 / size, (-z * leans) / size] };
  })();
  let revision = 0;
  let chisel = leaning;
  return {
    wall,
    cells,
    revision: () => revision,
    cut: (from, to) => {
      if (gougeInto(cells, from, to, CARVING.gouge.wide, CARVING.gouge.deep)) revision += 1;
    },
    restore: (kept) => {
      if (kept.length !== cells.length) return;
      cells.forEach((depth, index) => (cells[index] = Math.max(depth, kept[index]!)));
      revision += 1;
    },
    chisel: () => chisel,
    hold: (at) => {
      if (!at) {
        chisel = leaning;
        return;
      }
      const tip = wallAt(wall, at);
      const inward = [wall.heart[0] - tip[0], wall.heart[2] - tip[2]] as const;
      const metres = Math.hypot(...inward);
      const [x, z] = [inward[0] / metres, inward[1] / metres];
      const way = [x - z * held[0], held[1], z + x * held[0]] as const;
      const size = Math.hypot(...way);
      chisel = { tip, along: [way[0] / size, way[1] / size, way[2] / size] };
    },
  };
}
