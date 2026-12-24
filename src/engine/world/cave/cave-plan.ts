/** @central The plan of the caves, drawn before any rock is carved: a grid of places, some of them great chambers, joined by winding tunnels that grow into a maze. One way leads from the mouth through every chamber in order down to the white rooms; the rest are side ways, and some of those end in a nook to rest in. Plan metres run x across, y up and z into the hill, and the mouth is the origin. */
import { diceOf } from '../sanctuary-plan.ts';
import { CHAMBERS } from './cave-look.ts';
import { GALLERY_HALL } from './gallery-plan.ts';

type Dice = () => number;

export const CAVE = {
  seed: 1,
  columns: 5,
  rows: 15,
  pitch: 29,
  firstRow: 24,
  jitter: 4.5,
  fallsPerRow: 3.2,
  heightJitter: 0.5,
  levelAround: 2.4,
  bend: 4,
  loops: 0.12,
  nooksPerClimate: 2,
  nookRadius: 5.2,
  nookHeight: 4,
  mouthWidth: 2.3,
  mouthHeight: 3.7,
  hall: 26,
  pieces: 9,
} as const;

export type Spot = readonly [x: number, y: number, z: number];

export interface CavePlace {
  readonly at: Spot;
  readonly chamber?: number;
  readonly nook?: number;
  readonly radius: number;
  readonly depth: number;
  readonly onWay: boolean;
}

export interface CaveTunnel {
  readonly from: number;
  readonly to: number;
  readonly points: readonly Spot[];
  readonly width: number;
  readonly height: number;
  readonly onWay: boolean;
}

export interface CavePlan {
  readonly places: readonly CavePlace[];
  readonly tunnels: readonly CaveTunnel[];
  readonly way: readonly number[];
  readonly entry: number;
  readonly exit: number;
  readonly throat: CaveTunnel;
  readonly hall: CaveTunnel;
  readonly gallery: Spot;
}

type Link = readonly [number, number];

interface Nook {
  readonly door: number;
  readonly climate: number;
}

const COUNT = CAVE.columns * CAVE.rows;
const columnOf = (cell: number): number => cell % CAVE.columns;
const rowOf = (cell: number): number => Math.floor(cell / CAVE.columns);
const linkKey = (a: number, b: number): number => Math.min(a, b) * COUNT + Math.max(a, b);

function besides(cell: number): number[] {
  const [column, row] = [columnOf(cell), rowOf(cell)];
  const near: number[] = [];
  if (column > 0) near.push(cell - 1);
  if (column < CAVE.columns - 1) near.push(cell + 1);
  if (row > 0) near.push(cell - CAVE.columns);
  if (row < CAVE.rows - 1) near.push(cell + CAVE.columns);
  return near;
}

export const chamberRow = (index: number): number => 1 + Math.floor((index * (CAVE.rows - 2)) / (CHAMBERS.length - 1));

function chamberCells(dice: Dice): number[] {
  const cells: number[] = [];
  let column = Math.floor(CAVE.columns / 2);
  for (const index of CHAMBERS.keys()) {
    const far = Array.from({ length: CAVE.columns }, (_, at) => at).filter((at) => (index === 0 ? at !== column : Math.abs(at - column) >= 2));
    column = index === CHAMBERS.length - 1 ? far.reduce((best, at) => (Math.abs(at - 2) < Math.abs(best - 2) ? at : best)) : far[Math.floor(dice() * far.length)]!;
    cells.push(chamberRow(index) * CAVE.columns + column);
  }
  return cells;
}

function wandering(from: number, to: number, shut: ReadonlySet<number>, dice: Dice): number[] | undefined {
  const [top, bottom] = [Math.min(rowOf(from), rowOf(to)), Math.max(rowOf(from), rowOf(to))];
  const cost = new Map<number, number>([[from, 0]]);
  const before = new Map<number, number>();
  const open = new Set([from]);
  while (open.size > 0) {
    const here = [...open].reduce((best, cell) => (cost.get(cell)! < cost.get(best)! ? cell : best));
    open.delete(here);
    if (here === to) {
      const way = [to];
      while (way[0] !== from) way.unshift(before.get(way[0]!)!);
      return way;
    }
    for (const next of besides(here)) {
      if (rowOf(next) < top || rowOf(next) > bottom || (shut.has(next) && next !== to)) continue;
      const reached = cost.get(here)! + 0.3 + dice();
      if (reached >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, reached);
      before.set(next, here);
      open.add(next);
    }
  }
  return undefined;
}

function wayThrough(stops: readonly number[], dice: Dice): number[] {
  for (;;) {
    const shut = new Set(stops);
    const way = [stops[0]!];
    for (const stop of stops.slice(1)) {
      const leg = wandering(way.at(-1)!, stop, shut, dice);
      if (!leg) break;
      for (const cell of leg) shut.add(cell);
      way.push(...leg.slice(1));
    }
    if (way.at(-1) === stops.at(-1)) return way;
  }
}

function nooksBeside(way: readonly number[], depthOf: (cell: number) => number, dice: Dice): Map<number, Nook> {
  const onWay = new Set(way);
  const nooks = new Map<number, Nook>();
  const climates = CHAMBERS.length / 2;
  for (let climate = 0; climate < climates; climate++) {
    const doors = way.filter((cell) => Math.min(climates - 1, Math.floor((depthOf(cell) + 0.5) / 2)) === climate);
    const turns = doors.map((cell) => ({ cell, order: dice() })).sort((a, b) => a.order - b.order);
    let made = 0;
    for (const { cell } of turns) {
      const beside = besides(cell).filter((next) => !onWay.has(next) && !nooks.has(next));
      if (made >= CAVE.nooksPerClimate || beside.length === 0) continue;
      nooks.set(beside[Math.floor(dice() * beside.length)]!, { door: cell, climate });
      made++;
    }
  }
  return nooks;
}

function mazeAround(way: readonly number[], nooks: ReadonlyMap<number, Nook>, dice: Dice): Link[] {
  const links: Link[] = way.slice(1).map((cell, index) => [way[index]!, cell]);
  const reached = new Set(way);
  const edge: { link: Link; order: number }[] = [];
  const reach = (cell: number): void => {
    for (const next of besides(cell)) if (!reached.has(next) && !nooks.has(next)) edge.push({ link: [cell, next], order: dice() });
  };
  way.forEach(reach);
  while (edge.length > 0) {
    const at = edge.reduce((best, { order }, index) => (order < edge[best]!.order ? index : best), 0);
    const [{ link }] = edge.splice(at, 1) as [{ link: Link; order: number }];
    if (reached.has(link[1])) continue;
    reached.add(link[1]);
    links.push(link);
    reach(link[1]);
  }
  const taken = new Set(links.map(([a, b]) => linkKey(a, b)));
  const onWay = new Set(way);
  for (const cell of reached) {
    for (const next of besides(cell)) {
      if (next < cell || !reached.has(next) || taken.has(linkKey(cell, next)) || (onWay.has(cell) && onWay.has(next))) continue;
      if (dice() < CAVE.loops) links.push([cell, next]);
    }
  }
  for (const [nook, { door }] of nooks) links.push([door, nook]);
  return links;
}

function levelled(share: number, metres: number, flatFrom: number, flatTo: number): number {
  const slope = Math.max(1e-3, metres - flatFrom - flatTo);
  return Math.max(0, Math.min(1, (share * metres - flatFrom) / slope));
}

function windingBetween(from: CavePlace, to: CavePlace, dice: Dice): Spot[] {
  const [dx, dz] = [to.at[0] - from.at[0], to.at[2] - from.at[2]];
  const flat = Math.hypot(dx, dz);
  const [sway, swirl] = [(dice() * 2 - 1) * CAVE.bend, (dice() * 2 - 1) * CAVE.bend * 0.5];
  return Array.from({ length: CAVE.pieces + 1 }, (_, index): Spot => {
    const share = index / CAVE.pieces;
    const aside = sway * Math.sin(Math.PI * share) + swirl * Math.sin(2 * Math.PI * share);
    const fall = levelled(share, flat, from.radius + 1, to.radius + 1);
    return [from.at[0] + dx * share - (dz / flat) * aside, from.at[1] + (to.at[1] - from.at[1]) * fall, from.at[2] + dz * share + (dx / flat) * aside];
  });
}

export function planCave(seed: number = CAVE.seed): CavePlan {
  const dice = diceOf(seed, 1);
  const chambers = chamberCells(dice);
  const entryCell = Math.floor(CAVE.columns / 2);
  const way = wayThrough([entryCell, ...chambers], dice);
  const depthAt = (row: number): number => {
    const after = CHAMBERS.findIndex((_, index) => chamberRow(index) >= row);
    if (after <= 0) return after;
    const [from, to] = [chamberRow(after - 1), chamberRow(after)];
    return after - 1 + (row - from) / Math.max(1, to - from);
  };
  const depthOf = (cell: number): number => Math.max(0, Math.min(CHAMBERS.length - 1, depthAt(rowOf(cell))));
  const nooks = nooksBeside(way, depthOf, dice);
  const onWay = new Set(way);
  const places = Array.from({ length: COUNT }, (_, cell): CavePlace => {
    const chamber = chambers.indexOf(cell);
    const isChamber = chamber >= 0;
    const loose = cell === entryCell ? 0 : CAVE.jitter * (isChamber ? 0.4 : 1);
    const at: Spot = [
      (columnOf(cell) - (CAVE.columns - 1) / 2) * CAVE.pitch + (dice() * 2 - 1) * loose,
      -(rowOf(cell) + 0.6) * CAVE.fallsPerRow + (dice() * 2 - 1) * CAVE.heightJitter,
      CAVE.firstRow + rowOf(cell) * CAVE.pitch + (dice() * 2 - 1) * loose,
    ];
    const depth = depthOf(cell);
    if (isChamber) return { at, chamber, radius: CHAMBERS[chamber]!.radius, depth: chamber, onWay: true };
    const nook = nooks.get(cell);
    return nook ? { at, nook: nook.climate, radius: CAVE.nookRadius, depth, onWay: false } : { at, radius: CAVE.levelAround, depth, onWay: onWay.has(cell) };
  });
  const isWayLink = new Set(way.slice(1).map((cell, index) => linkKey(way[index]!, cell)));
  const tunnels = mazeAround(way, nooks, dice).map(([from, to]): CaveTunnel => {
    const isWay = isWayLink.has(linkKey(from, to));
    return { from, to, points: windingBetween(places[from]!, places[to]!, dice), width: (isWay ? 2.5 : 1.9) + dice() * 0.8, height: (isWay ? 4.2 : 3.2) + dice() * 2.4, onWay: isWay };
  });
  const [entry, exit] = [places[entryCell]!, places[way.at(-1)!]!];
  const gallery: Spot = [exit.at[0], exit.at[1], exit.at[2] + exit.radius + CAVE.hall];
  const throat: CaveTunnel = { from: -1, to: entryCell, points: [[0, 0, -8], [0, 0, 5], [0, -0.3, 9], [0, entry.at[1], entry.at[2] - 3], entry.at], width: CAVE.mouthWidth, height: CAVE.mouthHeight, onWay: true };
  const hall: CaveTunnel = { from: way.at(-1)!, to: -1, points: [exit.at, [gallery[0], gallery[1], gallery[2] + 2]], width: GALLERY_HALL.width, height: GALLERY_HALL.height, onWay: true };
  return { places, tunnels, way, entry: entryCell, exit: way.at(-1)!, throat, hall, gallery };
}

export function wayPoints({ places, tunnels, way, entry, throat, hall }: CavePlan): readonly Spot[] {
  const legs = way.slice(1).map((cell, index) => {
    const from = way[index]!;
    const tunnel = tunnels.find((one) => (one.from === from && one.to === cell) || (one.from === cell && one.to === from))!;
    return tunnel.from === from ? tunnel.points : [...tunnel.points].reverse();
  });
  const inside = throat.points.filter(([, , z]) => z >= 0);
  return [...inside, places[entry]!.at, ...legs.flatMap((points) => points.slice(1)), ...hall.points.slice(1)];
}
