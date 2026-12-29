/** @central The plan of a sanctuary: a round ruin around one tree. The heart is an open court in one of four families built from one kit of parts: the cloister (an arcade and rooms), the vatadage (rings of columns, the tallest innermost, on two platforms), the henge (standing stones under lintels) and the theatre (tiers of seats around a colonnade). Around the heart run rings of tall halls, a maze that sanctuary-maze.ts lays out, under pointed vaults. One field of noise, soundness, says how whole the building is at a place: where it is low walls have crumbled, where it is high the vault still stands, and in between the hall is open to the sun. Every part is a function of angle, radius and height, so the walls the being bumps into, the walls the camera sees and the walls that are drawn are the same walls. */
import { type Dice, diceOf } from './dice.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { mazeOf, type Hall } from './sanctuary-maze.ts';
import { angleApart, FULL_TURN } from './turns.ts';

export { type Dice, diceOf };

export const SANCTUARY = {
  floor: 0.5,
  platform: 0.3,
  platformRadius: 13.4,
  stairs: 4,
  stairWide: 0.5,
  stairTall: 0.34,
  heartRadius: 19,
  terrace: 1.8,
  wallHeight: 14.2,
  rampartHeight: 10.9,
  ringThick: 1.1,
  course: 0.42,
  sliceMetres: 0.8,
  gateHalfWidth: 2.1,
  gateSpring: 4.6,
  pathHalfWidth: 1.25,
  plazaRadius: 4.4,
  trunkRadius: 1.05,
  gateKeepsWall: 0.9,
  seatTall: 0.42,
  seatWide: 1.15,
  hoopHeight: 17.6,
  hoopRadius: 9,
  lowerHoopRadius: 14.6,
  sunk: 22.5,
} as const;

export const HALLS = {
  widthMetres: 6.7,
  doorHalfWidth: 1.7,
  doorSpring: 4.2,
  wallThick: 0.8,
  vaultSpring: 8.4,
  vaultThick: 0.4,
  vaultCellMetres: 0.9,
  vaultParts: 10,
  vaultStandsFrom: 0.02,
  vaultNeedsWallsFrom: -0.06,
  vaultMoods: 0.24,
  ribEveryMetres: 4.6,
  ribStandsFrom: -0.17,
  windowEveryMetres: 5.4,
  window: { halfWidth: 0.8, sill: 4.4, spring: 6.6 },
  walkHalfWidth: 1.15,
} as const;

export const SOUNDNESS = {
  metres: 15,
  detailMetres: 4.5,
  detail: 0.22,
  crumbledBelow: -0.5,
  wholeFrom: -0.08,
  leastLeft: 0.12,
  jitter: 0.07,
  archesStandFrom: -0.3,
} as const;

export const FAMILIES = ['cloister', 'vatadage', 'henge', 'theatre'] as const;
export type Family = (typeof FAMILIES)[number];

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
  readonly floorRadius: number;
  readonly gates: readonly number[];
  readonly halls: readonly Hall[];
  readonly walls: readonly WallRing[];
  readonly columns: readonly Column[];
  readonly lintels: readonly Lintel[];
  readonly spokes: readonly Spoke[];
  readonly ribs: readonly Rib[];
  readonly seats: { readonly from: number; readonly tiers: number } | null;
  readonly isRaised: boolean;
  readonly walks: readonly (readonly [from: number, to: number])[];
}

const everyTurn = (count: number, first = 0): readonly number[] => Array.from({ length: count }, (_, index) => first + (index / count) * FULL_TURN);

function gateOpenings(gates: readonly number[], halfWidth: number, spring: number): readonly Opening[] {
  return gates.map((at) => ({ at, halfWidth, sill: 0, spring }));
}

function between(gates: readonly number[], each: number, clear: number): readonly number[] {
  const span = FULL_TURN / gates.length;
  return gates.flatMap((gate) => Array.from({ length: each }, (_, index) => gate + clear + ((index + 0.5) / each) * (span - 2 * clear)));
}

function heartWall(gates: readonly number[], windows: number): WallRing {
  const clear = (SANCTUARY.gateHalfWidth + 1.3) / SANCTUARY.heartRadius;
  return {
    radius: SANCTUARY.heartRadius,
    thick: SANCTUARY.ringThick,
    height: SANCTUARY.wallHeight,
    salt: 1,
    openings: [...gateOpenings(gates, SANCTUARY.gateHalfWidth, SANCTUARY.gateSpring), ...between(gates, windows, clear).map((at) => ({ at, halfWidth: 0.95, sill: 1.6, spring: 4.4 }))],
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

type Drawn = Omit<SanctuaryPlan, 'family' | 'seed' | 'gates' | 'floorRadius' | 'halls'>;

const DRAW: Readonly<Record<Family, (gates: readonly number[], dice: Dice) => Drawn>> = {
  cloister: (gates, dice) => {
    const arches = between(gates, 4, (SANCTUARY.pathHalfWidth + 0.85) / 12.2);
    const arcade: WallRing = { radius: 12.2, thick: 0.7, height: 5.6, salt: 2, openings: [...gateOpenings(gates, SANCTUARY.pathHalfWidth + 0.2, 2.5), ...arches.map((at) => ({ at, halfWidth: 1.12, sill: 0, spring: 2.3 }))] };
    return { ...BARE, walls: [heartWall(gates, 3), arcade], spokes: spokesBetween(gates, 2, 12.8, 18.4, 6.4), ribs: ribsOver(gates, 3, dice) };
  },
  vatadage: (gates, dice) => {
    const rings = [
      { radius: 16, girth: 0.26, height: 3, each: 6, shape: 'round', lintel: 0, standing: 0.72 },
      { radius: 12, girth: 0.32, height: 4, each: 5, shape: 'round', lintel: 0.5, standing: 0.8 },
      { radius: 8.6, girth: 0.36, height: 5, each: 4, shape: 'round', lintel: 0.6, standing: 0.86 },
    ] as const satisfies readonly Standing[];
    return { ...BARE, walls: [heartWall(gates, 3)], ...joined(rings.map((ring) => colonnade(gates, ring, dice))), ribs: ribsOver(gates, 2, dice), isRaised: true, walks: [[10, 11], [13.4, 14.9]] };
  },
  henge: (gates, dice) => {
    const rings = [
      { radius: 13.4, girth: 0.62, height: 4.2, each: 5, shape: 'slab', lintel: 0.8, standing: 0.8 },
      { radius: 8.6, girth: 0.36, height: 2, each: 4, shape: 'slab', lintel: 0, standing: 0.7 },
    ] as const satisfies readonly Standing[];
    return { ...BARE, walls: [heartWall(gates, 2)], ...joined(rings.map((ring) => colonnade(gates, ring, dice))), walks: [[10.2, 11.6], [15.2, 16.6]] };
  },
  theatre: (gates, dice) => {
    const stage = colonnade(gates, { radius: 11.2, girth: 0.36, height: 4.6, each: 5, shape: 'round', lintel: 0.62, standing: 0.78 }, dice);
    return { ...BARE, walls: [heartWall(gates, 3)], ...stage, ribs: ribsOver(gates, 2, dice), seats: { from: 13.6, tiers: 4 }, walks: [[8.4, 9.8], [12.2, 13.6]] };
  },
};

export function sanctuaryPlan(family: Family, seed: number, floorRadius: number): SanctuaryPlan {
  const dice = diceOf(seed, 1);
  const gates = everyTurn(3 + Math.floor(dice() * 3), NORTH);
  const heart = DRAW[family](gates, dice);
  const { halls, doors, crossings } = mazeOf(gates, SANCTUARY.heartRadius, floorRadius - SANCTUARY.terrace, HALLS, diceOf(seed, 2));
  const rings = halls.map((hall, index): WallRing => {
    const isRampart = index === halls.length - 1;
    const openings = [...(isRampart ? gateOpenings(gates, SANCTUARY.gateHalfWidth, SANCTUARY.gateSpring) : gateOpenings(doors[index]!, HALLS.doorHalfWidth, HALLS.doorSpring))];
    return { radius: hall.outer, thick: SANCTUARY.ringThick, height: isRampart ? SANCTUARY.rampartHeight : SANCTUARY.wallHeight, salt: 3 + index, openings: [...openings, ...clerestory(hall.outer, openings)] };
  });
  const crossWalls = crossings.map(({ hall, angle, hasDoor }): Spoke => {
    const { inner, outer, middle } = halls[hall]!;
    const inside = SANCTUARY.ringThick / 2 - 0.05;
    return { angle, from: inner + inside, to: outer - inside, thick: HALLS.wallThick, height: SANCTUARY.wallHeight, doorAt: middle, doorHalfWidth: hasDoor ? HALLS.doorHalfWidth : 0, doorSpring: HALLS.doorSpring };
  });
  return { family, seed, floorRadius, gates, halls, ...heart, walls: [...heart.walls, ...rings], spokes: [...heart.spokes, ...crossWalls] };
}

function clerestory(radius: number, doors: readonly Opening[]): readonly Opening[] {
  const count = Math.round((FULL_TURN * radius) / HALLS.windowEveryMetres);
  const clear = HALLS.window.halfWidth + 1;
  return everyTurn(count, NORTH + Math.PI / count).filter((at) => doors.every((door) => Math.abs(angleApart(at, door.at)) * radius > door.halfWidth + clear)).map((at) => ({ at, ...HALLS.window }));
}

export const rampartOf = (plan: SanctuaryPlan): WallRing => plan.walls[plan.walls.length - 1]!;

export function soundnessAt(plan: SanctuaryPlan, radius: number, angle: number): number {
  const [x, z] = [radius * Math.cos(angle), radius * Math.sin(angle)];
  const { metres, detailMetres, detail } = SOUNDNESS;
  return gradientNoise3(x / metres, 0.5, z / metres, plan.seed) + detail * gradientNoise3(x / detailMetres, 3.5, z / detailMetres, plan.seed);
}

export function pointedOver(halfWidth: number, metresAside: number): number {
  const aside = Math.abs(metresAside);
  return aside >= halfWidth ? 0 : Math.sqrt((2 * halfWidth) ** 2 - (halfWidth + aside) ** 2);
}

export function archPoint(halfWidth: number, share: number): { readonly aside: number; readonly height: number } {
  const turn = Math.min(share, 1 - share) * 2 * (Math.PI / 3);
  const aside = halfWidth * (2 * Math.cos(turn) - 1);
  return { aside: share < 0.5 ? aside : -aside, height: 2 * halfWidth * Math.sin(turn) };
}

export function archOver(opening: Pick<Opening, 'halfWidth' | 'spring'>, metresAside: number): number {
  return opening.spring + pointedOver(opening.halfWidth, metresAside);
}

export function crownOf(opening: Opening): number {
  return archOver(opening, 0);
}

function openingAt(wall: WallRing, angle: number): { readonly opening: Opening; readonly aside: number } | null {
  for (const opening of wall.openings) {
    const aside = angleApart(angle, opening.at) * wall.radius;
    if (Math.abs(aside) < opening.halfWidth) return { opening, aside };
  }
  return null;
}

const unitAt = (seed: number, salt: number, index: number): number => (hash3(index, salt, 7, seed) >>> 8) / 0x1000000;

function leftStanding(height: number, soundness: number): number {
  return height * (SOUNDNESS.leastLeft + (1 - SOUNDNESS.leastLeft) * smoothstep(SOUNDNESS.crumbledBelow, SOUNDNESS.wholeFrom, soundness));
}

const inCourses = (height: number): number => Math.round(height / SANCTUARY.course) * SANCTUARY.course;

export const slicesOf = (radius: number): number => Math.round((FULL_TURN * radius) / SANCTUARY.sliceMetres);
const turnOf = (angle: number): number => (((angle / FULL_TURN) % 1) + 1) % 1;

export function wallTop(plan: SanctuaryPlan, wall: WallRing, angle: number): number {
  const slices = slicesOf(wall.radius);
  const slice = Math.min(slices - 1, Math.floor(turnOf(angle) * slices));
  const loosened = SOUNDNESS.jitter * (unitAt(plan.seed, wall.salt + 40, slice) - 1);
  const worn = leftStanding(wall.height, soundnessAt(plan, wall.radius, ((slice + 0.5) / slices) * FULL_TURN) + loosened);
  const kept = wall.openings
    .filter((opening) => opening.sill === 0 && Math.abs(angleApart(angle, opening.at)) * wall.radius < opening.halfWidth + SANCTUARY.gateKeepsWall)
    .filter((opening) => soundnessAt(plan, wall.radius, opening.at) > SOUNDNESS.archesStandFrom)
    .map((opening) => crownOf(opening) + SANCTUARY.course * 1.5);
  return inCourses(Math.max(worn, ...kept));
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
  if (radius <= plan.floorRadius) return SANCTUARY.floor + (plan.isRaised && radius < SANCTUARY.platformRadius ? SANCTUARY.platform : 0);
  const stair = Math.floor((radius - plan.floorRadius) / SANCTUARY.stairWide) + 1;
  return stair > SANCTUARY.stairs ? -Infinity : SANCTUARY.floor - stair * SANCTUARY.stairTall;
}

export function metresFromPath(plan: SanctuaryPlan, radius: number, angle: number): number {
  return Math.min(...plan.gates.map((gate) => (Math.abs(angleApart(angle, gate)) < Math.PI / 2 ? Math.abs(Math.sin(angleApart(angle, gate)) * radius) : radius)));
}

export function seatHeight(plan: SanctuaryPlan, radius: number, angle: number): number {
  if (!plan.seats || radius < plan.seats.from || radius > SANCTUARY.heartRadius || metresFromPath(plan, radius, angle) < SANCTUARY.pathHalfWidth) return 0;
  return SANCTUARY.seatTall * Math.min(plan.seats.tiers, Math.floor((radius - plan.seats.from) / SANCTUARY.seatWide) + 1);
}

export const levelAt = (plan: SanctuaryPlan, radius: number, angle: number): number => floorAt(plan, radius) + seatHeight(plan, radius, angle);

function columnHolds(column: Column, radius: number, angle: number): boolean {
  const aside = angleApart(angle, column.angle) * column.radius;
  const out = radius - column.radius;
  return column.shape === 'round' ? aside * aside + out * out < column.girth ** 2 : Math.abs(aside) < column.girth && Math.abs(out) < column.girth * 0.62;
}

const SPOKE_BLOCK = 0.6;

export function spokeTop(plan: SanctuaryPlan, spoke: Spoke, radius: number): number {
  const block = spoke.from + (Math.floor((radius - spoke.from) / SPOKE_BLOCK) + 0.5) * SPOKE_BLOCK;
  const worn = leftStanding(spoke.height, soundnessAt(plan, block, spoke.angle));
  const hall = hallAt(plan, block);
  return inCourses(hall ? Math.min(worn, vaultHeight(hall, block) + 0.3) : worn);
}

export function spokeSpans(plan: SanctuaryPlan, spoke: Spoke, radius: number): readonly Span[] {
  const top = spokeTop(plan, spoke, radius);
  const aside = Math.abs(radius - spoke.doorAt);
  const bottom = aside >= spoke.doorHalfWidth ? 0 : archOver({ halfWidth: spoke.doorHalfWidth, spring: spoke.doorSpring }, aside);
  return top > bottom + 0.01 ? [[bottom, top]] : [];
}

const holdsSpoke = (spoke: Spoke, radius: number, angle: number): boolean => radius >= spoke.from && radius <= spoke.to && Math.abs(angleApart(angle, spoke.angle)) * radius <= spoke.thick / 2;

export const hallAt = (plan: SanctuaryPlan, radius: number): Hall | undefined => plan.halls.find((hall) => radius >= hall.inner && radius <= hall.outer);
export const hallHalfWidth = (hall: Hall): number => (hall.outer - hall.inner - SANCTUARY.ringThick) / 2;
export const vaultHeight = (hall: Hall, radius: number): number => HALLS.vaultSpring + pointedOver(hallHalfWidth(hall) + 0.02, Math.min(hallHalfWidth(hall), Math.abs(radius - hall.middle)));
export const vaultCells = (hall: Hall): number => Math.round((FULL_TURN * hall.middle) / HALLS.vaultCellMetres);

export interface HallRib {
  readonly angle: number;
  readonly side: number;
  readonly soundness: number;
  readonly hasPier: boolean;
}

export function hallRibs(plan: SanctuaryPlan, hall: Hall): readonly HallRib[] {
  const count = Math.round((FULL_TURN * hall.middle) / HALLS.ribEveryMetres);
  const half = hallHalfWidth(hall);
  const doors = plan.walls.filter(({ radius }) => Math.abs(radius - hall.middle) < half + SANCTUARY.ringThick).flatMap(({ openings }) => openings.filter(({ sill }) => sill === 0));
  return Array.from({ length: count }, (_, rib) => ((rib + 0.5) / count) * FULL_TURN).flatMap((angle) => {
    const hasPier = !doors.some((door) => Math.abs(angleApart(angle, door.at)) * hall.middle < door.halfWidth + 0.5);
    return [-1, 1].map((side) => ({ angle, side, soundness: soundnessAt(plan, hall.middle + side * half * 0.6, angle), hasPier })).filter(({ soundness }) => soundness >= HALLS.ribStandsFrom);
  });
}

export function pierStandsNear(plan: SanctuaryPlan, radius: number, angle: number, metres: number): boolean {
  const hall = hallAt(plan, radius);
  if (!hall) return false;
  const side = Math.sign(radius - hall.middle);
  return hallRibs(plan, hall).some((rib) => rib.hasPier && rib.side === side && Math.abs(angleApart(angle, rib.angle)) * radius < metres);
}

function moodOf(plan: SanctuaryPlan, hall: Hall, angle: number): number {
  const sector = Math.floor(turnOf(angle - NORTH + Math.PI / hall.sectors) * hall.sectors);
  return HALLS.vaultMoods * (unitAt(plan.seed, 90 + plan.halls.indexOf(hall), sector) - 0.5) * 2;
}

export function vaultStands(plan: SanctuaryPlan, hall: Hall, along: number, across: number): boolean {
  const angle = ((along + 0.5) / vaultCells(hall)) * FULL_TURN;
  const half = hallHalfWidth(hall);
  const soundness = soundnessAt(plan, hall.middle - half + ((across + 0.5) / HALLS.vaultParts) * 2 * half, angle);
  return soundness > HALLS.vaultNeedsWallsFrom && soundness + moodOf(plan, hall, angle) > HALLS.vaultStandsFrom;
}

export function vaultSpan(plan: SanctuaryPlan, radius: number, angle: number): Span | null {
  const hall = hallAt(plan, radius);
  if (!hall) return null;
  const half = hallHalfWidth(hall);
  const across = Math.floor(((radius - hall.middle + half) / (2 * half)) * HALLS.vaultParts);
  if (across < 0 || across >= HALLS.vaultParts || !vaultStands(plan, hall, Math.floor(turnOf(angle) * vaultCells(hall)), across)) return null;
  const bottom = vaultHeight(hall, radius);
  return [bottom, bottom + HALLS.vaultThick];
}

function standingSpans(plan: SanctuaryPlan, radius: number, angle: number): readonly Span[] {
  const spans: Span[] = [];
  for (const wall of plan.walls) if (Math.abs(radius - wall.radius) < wall.thick / 2) spans.push(...wallSpans(plan, wall, angle));
  for (const spoke of plan.spokes) if (holdsSpoke(spoke, radius, angle)) spans.push(...spokeSpans(plan, spoke, radius));
  if (radius > SANCTUARY.heartRadius) return spans;
  for (const column of plan.columns) if (Math.abs(radius - column.radius) < column.girth && columnHolds(column, radius, angle)) spans.push([0, column.height]);
  for (const lintel of plan.lintels) {
    const along = angleApart(angle, lintel.from + lintel.sweep / 2);
    if (Math.abs(radius - lintel.radius) < lintel.thick / 2 && Math.abs(along) < lintel.sweep / 2) spans.push([lintel.bottom, lintel.top]);
  }
  return spans;
}

export function stoneSpans(plan: SanctuaryPlan, radius: number, angle: number): readonly Span[] {
  const vault = vaultSpan(plan, radius, angle);
  return vault ? [...standingSpans(plan, radius, angle), vault] : standingSpans(plan, radius, angle);
}

export function topOfStone(plan: SanctuaryPlan, radius: number, angle: number): number {
  const level = levelAt(plan, radius, angle);
  if (radius > plan.floorRadius) return level;
  const rooted = standingSpans(plan, radius, angle).filter(([bottom]) => bottom <= 0).map(([, top]) => top);
  return rooted.length === 0 ? level : Math.max(level, floorAt(plan, radius) + Math.max(...rooted));
}

export function stoneFills(plan: SanctuaryPlan, radius: number, angle: number, height: number): boolean {
  if (height < levelAt(plan, radius, angle)) return true;
  if (radius > plan.floorRadius) return false;
  const above = height - floorAt(plan, radius);
  return stoneSpans(plan, radius, angle).some(([bottom, top]) => above >= bottom && above < top);
}

export function isOpenFloor(plan: SanctuaryPlan, radius: number, angle: number, margin: number): boolean {
  const reach = [-margin, 0, margin];
  return radius < rampartOf(plan).radius && reach.every((out) => reach.every((aside) => standingSpans(plan, radius + out, angle + aside / Math.max(radius, margin)).every(([bottom]) => bottom > 0)));
}

function growsInHall(plan: SanctuaryPlan, hall: Hall, radius: number, angle: number, margin: number): boolean {
  if (Math.abs(radius - hall.middle) < HALLS.walkHalfWidth + margin || vaultSpan(plan, radius, angle)) return false;
  const isByDoor = plan.walls.some((wall) => (wall.radius === hall.inner || wall.radius === hall.outer) && wall.openings.some((door) => door.sill === 0 && Math.abs(angleApart(angle, door.at)) * radius < door.halfWidth + margin));
  return !isByDoor && isOpenFloor(plan, radius, angle, margin);
}

export function growsAt(plan: SanctuaryPlan, radius: number, angle: number, margin: number): boolean {
  if (radius > SANCTUARY.heartRadius) {
    const hall = hallAt(plan, radius);
    return hall !== undefined && growsInHall(plan, hall, radius, angle, margin);
  }
  if (radius < SANCTUARY.plazaRadius || radius > SANCTUARY.heartRadius - 0.9 || seatHeight(plan, radius, angle) > 0) return false;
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
  return { radius: SANCTUARY.hoopRadius + (SANCTUARY.heartRadius - SANCTUARY.hoopRadius) * Math.cos(turn), height: foot + (SANCTUARY.hoopHeight - foot) * Math.sin(turn) };
}

export function ribShareAt(radius: number): number {
  const { hoopRadius, heartRadius } = SANCTUARY;
  return Math.acos((radius - hoopRadius) / (heartRadius - hoopRadius)) / NORTH;
}
