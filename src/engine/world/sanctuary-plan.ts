/** @central The plan of a sanctuary: a circular ruin around one tree, drawn as a dial of concentric rings cut by radial spokes. Four families of round building are generated from one kit of parts: the cloister (a wall with an arcade inside it), the vatadage (rings of columns, the tallest innermost, on two platforms), the henge (standing stones under lintels) and the theatre (tiers of seats around a colonnade). Every part is a function of angle, radius and height, so the walls the being bumps into, the walls the camera sees and the walls that are drawn are the same walls. A path runs from every gate to the tree through all rings. */
import { hash3 } from './noise.ts';

export const SANCTUARY = {
  floor: 0.5,
  platform: 0.3,
  platformRadius: 13.4,
  floorRadius: 20.8,
  stairs: 4,
  stairWide: 0.5,
  stairTall: 0.34,
  rampartRadius: 19,
  course: 0.42,
  slices: 150,
  gateHalfWidth: 1.7,
  gateSpring: 2.6,
  pathHalfWidth: 1.25,
  plazaRadius: 4.4,
  trunkRadius: 1.05,
  gateKeepsWall: 0.9,
  seatTall: 0.42,
  seatWide: 1.15,
  hoopHeight: 12.6,
  hoopRadius: 9,
  lowerHoopRadius: 14.6,
  sunk: 16.5,
} as const;

export const FAMILIES = ['cloister', 'vatadage', 'henge', 'theatre'] as const;
export type Family = (typeof FAMILIES)[number];

export const FULL_TURN = Math.PI * 2;
const NORTH = Math.PI / 2;

export interface Opening {
  readonly at: number;
  readonly halfWidth: number;
  readonly sill: number;
  readonly spring: number;
}

export interface WallRing {
  readonly radius: number;
  readonly thick: number;
  readonly height: number;
  readonly broken: number;
  readonly openings: readonly Opening[];
  readonly salt: number;
}

export interface Column {
  readonly angle: number;
  readonly radius: number;
  readonly girth: number;
  readonly height: number;
  readonly shape: 'round' | 'slab';
  readonly isWhole: boolean;
}

export interface Lintel {
  readonly from: number;
  readonly sweep: number;
  readonly radius: number;
  readonly thick: number;
  readonly bottom: number;
  readonly top: number;
}

export interface Spoke {
  readonly angle: number;
  readonly from: number;
  readonly to: number;
  readonly thick: number;
  readonly height: number;
  readonly doorAt: number;
  readonly doorHalfWidth: number;
  readonly doorSpring: number;
}

export interface Rib {
  readonly angle: number;
  readonly reach: number;
}

export interface SanctuaryPlan {
  readonly family: Family;
  readonly seed: number;
  readonly gates: readonly number[];
  readonly walls: readonly WallRing[];
  readonly columns: readonly Column[];
  readonly lintels: readonly Lintel[];
  readonly spokes: readonly Spoke[];
  readonly ribs: readonly Rib[];
  readonly seats: { readonly from: number; readonly tiers: number } | null;
  readonly isRaised: boolean;
  readonly walks: readonly (readonly [from: number, to: number])[];
}

export type Dice = () => number;

export function diceOf(seed: number, salt: number): Dice {
  let rolled = 0;
  return () => (hash3(rolled++, salt, 0, seed) >>> 8) / 0x1000000;
}

export function angleApart(a: number, b: number): number {
  const apart = (((a - b) % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return apart > Math.PI ? apart - FULL_TURN : apart;
}

const everyTurn = (count: number, first = 0): readonly number[] => Array.from({ length: count }, (_, index) => first + (index / count) * FULL_TURN);

function gateOpenings(gates: readonly number[], halfWidth: number, spring: number): readonly Opening[] {
  return gates.map((at) => ({ at, halfWidth, sill: 0, spring }));
}

function between(gates: readonly number[], each: number, clear: number): readonly number[] {
  const span = FULL_TURN / gates.length;
  return gates.flatMap((gate) => Array.from({ length: each }, (_, index) => gate + clear + ((index + 0.5) / each) * (span - 2 * clear)));
}

function rampart(gates: readonly number[], height: number, broken: number, windows: number): WallRing {
  const clear = (SANCTUARY.gateHalfWidth + 1.3) / SANCTUARY.rampartRadius;
  return {
    radius: SANCTUARY.rampartRadius,
    thick: 1.1,
    height,
    broken,
    salt: 1,
    openings: [...gateOpenings(gates, SANCTUARY.gateHalfWidth, SANCTUARY.gateSpring), ...between(gates, windows, clear).map((at) => ({ at, halfWidth: 0.95, sill: 1.3, spring: 2.9 }))],
  };
}

interface Standing {
  readonly radius: number;
  readonly girth: number;
  readonly height: number;
  readonly each: number;
  readonly shape: Column['shape'];
  readonly lintel: number;
  readonly standing: number;
}

function colonnade(gates: readonly number[], ring: Standing, dice: Dice): { readonly columns: readonly Column[]; readonly lintels: readonly Lintel[] } {
  const clear = (SANCTUARY.pathHalfWidth + ring.girth + 0.25) / ring.radius;
  const span = FULL_TURN / gates.length;
  const angles = gates.flatMap((gate) => Array.from({ length: ring.each }, (_, index) => gate + clear + (index / (ring.each - 1)) * (span - 2 * clear)));
  const columns = angles.map((angle): Column => {
    const isWhole = dice() < ring.standing;
    return { angle, radius: ring.radius, girth: ring.girth, height: isWhole ? ring.height : ring.height * (0.18 + 0.5 * dice()), shape: ring.shape, isWhole };
  });
  if (ring.lintel === 0) return { columns, lintels: [] };
  const lintels = columns.flatMap((column, index): readonly Lintel[] => {
    const next = columns[(index + 1) % columns.length]!;
    if (!column.isWhole || !next.isWhole) return [];
    const overhang = (ring.girth * 0.8) / ring.radius;
    const sweep = angleApart(next.angle, column.angle) + 2 * overhang;
    return [{ from: column.angle - overhang, sweep, radius: ring.radius, thick: ring.girth * 1.7, bottom: ring.height, top: ring.height + ring.lintel }];
  });
  return { columns, lintels };
}

function spokesBetween(gates: readonly number[], each: number, from: number, to: number, height: number): readonly Spoke[] {
  return between(gates, each, 0.2).map((angle) => ({ angle, from, to, thick: 0.55, height, doorAt: (from + to) / 2, doorHalfWidth: 0.95, doorSpring: 1.9 }));
}

function ribsOver(gates: readonly number[], each: number, dice: Dice): readonly Rib[] {
  return between(gates, each, 0.12).map((angle) => ({ angle, reach: dice() < 0.72 ? 1 : 0.3 + 0.4 * dice() }));
}

const joined = (parts: readonly { readonly columns: readonly Column[]; readonly lintels: readonly Lintel[] }[]): { readonly columns: readonly Column[]; readonly lintels: readonly Lintel[] } => ({ columns: parts.flatMap((part) => part.columns), lintels: parts.flatMap((part) => part.lintels) });

const BARE = { walls: [], columns: [], lintels: [], spokes: [], ribs: [], seats: null, isRaised: false, walks: [[9.6, 10.9], [14.7, 16.1]] } as const;

type Drawn = Omit<SanctuaryPlan, 'family' | 'seed' | 'gates'>;

const DRAW: Readonly<Record<Family, (gates: readonly number[], dice: Dice) => Drawn>> = {
  cloister: (gates, dice) => {
    const arches = between(gates, 4, (SANCTUARY.pathHalfWidth + 0.85) / 12.2);
    const arcade: WallRing = { radius: 12.2, thick: 0.7, height: 4.9, broken: 0.35, salt: 2, openings: [...gateOpenings(gates, SANCTUARY.pathHalfWidth + 0.2, 2.5), ...arches.map((at) => ({ at, halfWidth: 1.12, sill: 0, spring: 2.3 }))] };
    return { ...BARE, walls: [rampart(gates, 7.1, 0.34, 3), arcade], spokes: spokesBetween(gates, 2, 12.8, 18.4, 4), ribs: ribsOver(gates, 3, dice) };
  },
  vatadage: (gates, dice) => {
    const rings = [
      { radius: 16, girth: 0.26, height: 3, each: 6, shape: 'round', lintel: 0, standing: 0.72 },
      { radius: 12, girth: 0.32, height: 4, each: 5, shape: 'round', lintel: 0.5, standing: 0.8 },
      { radius: 8.6, girth: 0.36, height: 5, each: 4, shape: 'round', lintel: 0.6, standing: 0.86 },
    ] as const satisfies readonly Standing[];
    return { ...BARE, walls: [rampart(gates, 5.4, 0.42, 3)], ...joined(rings.map((ring) => colonnade(gates, ring, dice))), ribs: ribsOver(gates, 2, dice), isRaised: true, walks: [[10, 11], [13.4, 14.9]] };
  },
  henge: (gates, dice) => {
    const rings = [
      { radius: 13.4, girth: 0.62, height: 4.2, each: 5, shape: 'slab', lintel: 0.8, standing: 0.8 },
      { radius: 8.6, girth: 0.36, height: 2, each: 4, shape: 'slab', lintel: 0, standing: 0.7 },
    ] as const satisfies readonly Standing[];
    return { ...BARE, walls: [rampart(gates, 5.8, 0.55, 2)], ...joined(rings.map((ring) => colonnade(gates, ring, dice))), walks: [[10.2, 11.6], [15.2, 16.6]] };
  },
  theatre: (gates, dice) => {
    const stage = colonnade(gates, { radius: 11.2, girth: 0.36, height: 4.6, each: 5, shape: 'round', lintel: 0.62, standing: 0.78 }, dice);
    return { ...BARE, walls: [rampart(gates, 7.4, 0.4, 3)], ...stage, ribs: ribsOver(gates, 2, dice), seats: { from: 13.6, tiers: 4 }, walks: [[8.4, 9.8], [12.2, 13.6]] };
  },
};

export function sanctuaryPlan(family: Family, seed: number): SanctuaryPlan {
  const dice = diceOf(seed, 1);
  const gates = everyTurn(3 + Math.floor(dice() * 3), NORTH);
  return { family, seed, gates, ...DRAW[family](gates, dice) };
}

export function archOver(opening: Opening, metresAside: number): number {
  const inside = opening.halfWidth ** 2 - metresAside ** 2;
  return inside <= 0 ? opening.spring : opening.spring + Math.sqrt(inside);
}

export function crownOf(opening: Opening): number {
  return opening.spring + opening.halfWidth;
}

function openingAt(wall: WallRing, angle: number): { readonly opening: Opening; readonly aside: number } | null {
  for (const opening of wall.openings) {
    const aside = angleApart(angle, opening.at) * wall.radius;
    if (Math.abs(aside) < opening.halfWidth) return { opening, aside };
  }
  return null;
}

const unitAt = (seed: number, salt: number, index: number): number => (hash3(index, salt, 7, seed) >>> 8) / 0x1000000;

function weathered(seed: number, salt: number, slice: number): number {
  const across = SANCTUARY.slices / 10;
  const position = slice / across;
  const cell = Math.floor(position);
  const t = position - cell;
  const eased = t * t * (3 - 2 * t);
  const broad = unitAt(seed, salt, cell % 10) * (1 - eased) + unitAt(seed, salt, (cell + 1) % 10) * eased;
  return 0.75 * broad + 0.25 * unitAt(seed, salt + 40, slice);
}

export function wallTop(plan: SanctuaryPlan, wall: WallRing, angle: number): number {
  const turn = (((angle / FULL_TURN) % 1) + 1) % 1;
  const slice = Math.min(SANCTUARY.slices - 1, Math.floor(turn * SANCTUARY.slices));
  const worn = wall.height * (1 - wall.broken * weathered(plan.seed, wall.salt, slice) ** 1.4);
  const kept = wall.openings.filter((opening) => opening.sill === 0 && Math.abs(angleApart(angle, opening.at)) * wall.radius < opening.halfWidth + SANCTUARY.gateKeepsWall).map((opening) => crownOf(opening) + SANCTUARY.course * 1.5);
  return Math.round(Math.max(worn, ...kept) / SANCTUARY.course) * SANCTUARY.course;
}

export type Span = readonly [bottom: number, top: number];

export function wallSpans(plan: SanctuaryPlan, wall: WallRing, angle: number): readonly Span[] {
  const top = wallTop(plan, wall, angle);
  const open = openingAt(wall, angle);
  if (!open) return [[0, top]];
  const crown = archOver(open.opening, open.aside);
  const spans: readonly Span[] = [[0, Math.min(open.opening.sill, top)], [crown, top]];
  return spans.filter(([bottom, above]) => above > bottom + 0.01);
}

export function floorAt(plan: SanctuaryPlan, radius: number): number {
  if (radius <= SANCTUARY.floorRadius) return SANCTUARY.floor + (plan.isRaised && radius < SANCTUARY.platformRadius ? SANCTUARY.platform : 0);
  const stair = Math.floor((radius - SANCTUARY.floorRadius) / SANCTUARY.stairWide) + 1;
  return stair > SANCTUARY.stairs ? -Infinity : SANCTUARY.floor - stair * SANCTUARY.stairTall;
}

export function metresFromPath(plan: SanctuaryPlan, radius: number, angle: number): number {
  return Math.min(...plan.gates.map((gate) => (Math.abs(angleApart(angle, gate)) < Math.PI / 2 ? Math.abs(Math.sin(angleApart(angle, gate)) * radius) : radius)));
}

export function seatHeight(plan: SanctuaryPlan, radius: number, angle: number): number {
  if (!plan.seats || radius < plan.seats.from || radius > SANCTUARY.rampartRadius || metresFromPath(plan, radius, angle) < SANCTUARY.pathHalfWidth) return 0;
  return SANCTUARY.seatTall * Math.min(plan.seats.tiers, Math.floor((radius - plan.seats.from) / SANCTUARY.seatWide) + 1);
}

export const levelAt = (plan: SanctuaryPlan, radius: number, angle: number): number => floorAt(plan, radius) + seatHeight(plan, radius, angle);

function columnHolds(column: Column, radius: number, angle: number): boolean {
  const aside = angleApart(angle, column.angle) * column.radius;
  const out = radius - column.radius;
  return column.shape === 'round' ? aside * aside + out * out < column.girth ** 2 : Math.abs(aside) < column.girth && Math.abs(out) < column.girth * 0.62;
}

function spokeSpans(spoke: Spoke, radius: number, angle: number): readonly Span[] {
  if (radius < spoke.from || radius > spoke.to) return [];
  const apart = angleApart(angle, spoke.angle);
  if (Math.abs(apart) * radius > spoke.thick / 2) return [];
  const aside = Math.abs(radius - spoke.doorAt);
  if (aside >= spoke.doorHalfWidth) return [[0, spoke.height]];
  return [[spoke.doorSpring + Math.sqrt(spoke.doorHalfWidth ** 2 - aside ** 2), spoke.height]];
}

export function stoneSpans(plan: SanctuaryPlan, radius: number, angle: number): readonly Span[] {
  const spans: Span[] = [];
  for (const wall of plan.walls) if (Math.abs(radius - wall.radius) < wall.thick / 2) spans.push(...wallSpans(plan, wall, angle));
  for (const column of plan.columns) if (Math.abs(radius - column.radius) < column.girth && columnHolds(column, radius, angle)) spans.push([0, column.height]);
  for (const lintel of plan.lintels) {
    const along = angleApart(angle, lintel.from + lintel.sweep / 2);
    if (Math.abs(radius - lintel.radius) < lintel.thick / 2 && Math.abs(along) < lintel.sweep / 2) spans.push([lintel.bottom, lintel.top]);
  }
  for (const spoke of plan.spokes) spans.push(...spokeSpans(spoke, radius, angle));
  return spans;
}

export function topOfStone(plan: SanctuaryPlan, radius: number, angle: number): number {
  const level = levelAt(plan, radius, angle);
  if (radius > SANCTUARY.floorRadius) return level;
  const rooted = stoneSpans(plan, radius, angle).filter(([bottom]) => bottom <= 0).map(([, top]) => top);
  return rooted.length === 0 ? level : Math.max(level, floorAt(plan, radius) + Math.max(...rooted));
}

export function stoneFills(plan: SanctuaryPlan, radius: number, angle: number, height: number): boolean {
  if (height < levelAt(plan, radius, angle)) return true;
  if (radius > SANCTUARY.floorRadius) return false;
  const above = height - floorAt(plan, radius);
  return stoneSpans(plan, radius, angle).some(([bottom, top]) => above >= bottom && above < top);
}

export function isOpenFloor(plan: SanctuaryPlan, radius: number, angle: number, margin: number): boolean {
  const reach = [-margin, 0, margin];
  return radius < SANCTUARY.rampartRadius && reach.every((out) => reach.every((aside) => stoneSpans(plan, radius + out, angle + aside / Math.max(radius, margin)).every(([bottom]) => bottom > 0)));
}

export function growsAt(plan: SanctuaryPlan, radius: number, angle: number, margin: number): boolean {
  if (radius < SANCTUARY.plazaRadius || radius > SANCTUARY.rampartRadius - 0.9 || seatHeight(plan, radius, angle) > 0) return false;
  if (metresFromPath(plan, radius, angle) < SANCTUARY.pathHalfWidth + margin) return false;
  if (plan.walks.some(([from, to]) => radius > from - margin && radius < to + margin)) return false;
  return isOpenFloor(plan, radius, angle, margin);
}

export interface Along {
  readonly radius: number;
  readonly height: number;
}

export function ribAt(plan: SanctuaryPlan, share: number): Along {
  const wall = plan.walls[0]!;
  const turn = share * NORTH;
  const foot = SANCTUARY.floor + wall.height * 0.62;
  return { radius: SANCTUARY.hoopRadius + (SANCTUARY.rampartRadius - SANCTUARY.hoopRadius) * Math.cos(turn), height: foot + (SANCTUARY.hoopHeight - foot) * Math.sin(turn) };
}

export function ribShareAt(radius: number): number {
  const { hoopRadius, rampartRadius } = SANCTUARY;
  return Math.acos((radius - hoopRadius) / (rampartRadius - hoopRadius)) / NORTH;
}
