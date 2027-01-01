/** @central Makes a plainer loft that looks the same from far away. It drops every ring that lies close to the straight line between the rings it keeps, and as many sides as roundness can spare, so no surface moves further than the given distance. A ring with a relief has its sides halved for as long as what is left out lies that close to what is kept. */
import type { Vec3 } from '../math/vec3.ts';
import type { Loft, Ring } from '../world/loft.ts';

const SQUARE_SIDES = 8;
const LEAST_SIDES = 4;

const traits = ({ at, wide, tall, square = 0, flute = 0, relief = [] }: Ring, size: number, sides: number): readonly number[] => [...at, ...wide, ...tall, square * size, flute * size, ...Array.from({ length: sides }, (_, side) => ((relief[side] ?? 1) * lengthOf(wide)) / Math.sqrt(sides))];
const lengthOf = (v: readonly number[]): number => Math.hypot(...v);

function awayFromLine(point: readonly number[], from: readonly number[], to: readonly number[]): number {
  const line = to.map((value, index) => value - from[index]!);
  const offset = point.map((value, index) => value - from[index]!);
  const whole = lengthOf(line) ** 2;
  const share = whole < 1e-12 ? 0 : Math.max(0, Math.min(1, line.reduce((sum, value, index) => sum + value * offset[index]!, 0) / whole));
  return lengthOf(offset.map((value, index) => value - line[index]! * share));
}

function keptRings(places: readonly (readonly number[])[], first: number, last: number, allowed: number): readonly number[] {
  const between = Array.from({ length: Math.max(0, last - first - 1) }, (_, index) => first + 1 + index);
  const aways = between.map((index) => awayFromLine(places[index]!, places[first]!, places[last]!));
  const furthest = Math.max(0, ...aways);
  if (furthest <= allowed) return [];
  const split = between[aways.indexOf(furthest)]!;
  return [...keptRings(places, first, split, allowed), split, ...keptRings(places, split, last, allowed)];
}

const widest = (rings: readonly Ring[]): number => Math.max(...rings.flatMap(({ wide, tall }) => [wide, tall].map((v: Vec3) => lengthOf(v))));

function fewestSides({ rings, sides }: Loft, allowed: number): number {
  const isRound = rings.every(({ square, flute, twist }) => !square && !flute && twist === undefined);
  const isEvenSquare = sides % SQUARE_SIDES === 0 && rings.every(({ flute, twist }) => !flute && twist === undefined);
  if (!isRound) return isEvenSquare ? SQUARE_SIDES : sides;
  const radius = widest(rings);
  const needed = Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - allowed / Math.max(radius, allowed))));
  return Math.min(sides, Math.max(LEAST_SIDES, needed));
}

const movesByHalving = ({ wide, relief }: Ring, sides: number): number => {
  const radius = lengthOf(wide);
  const reachAt = (side: number): number => relief![side % sides]!;
  return relief ? Math.max(...Array.from({ length: sides / 2 }, (_, half) => radius * Math.abs(reachAt(half * 2 + 1) - ((reachAt(half * 2) + reachAt(half * 2 + 2)) / 2) * Math.cos((2 * Math.PI) / sides)))) : 0;
};

function plainerRelief(loft: Loft, allowed: number): Loft {
  const { rings, sides } = loft;
  if (sides % 2 || sides / 2 < LEAST_SIDES || rings.some((ring) => movesByHalving(ring, sides) > allowed)) return loft;
  return plainerRelief({ sides: sides / 2, rings: rings.map((ring) => (ring.relief ? { ...ring, relief: ring.relief.filter((_, side) => side % 2 === 0) } : ring)) }, allowed);
}

const hasRelief = ({ rings }: Loft): boolean => rings.some(({ relief }) => relief);

export function coarseLoft(loft: Loft, allowed: number): Loft {
  const { rings, sides } = hasRelief(loft) ? plainerRelief(loft, allowed) : loft;
  const places = rings.map((ring) => traits(ring, widest(rings), hasRelief(loft) ? sides : 0));
  const last = rings.length - 1;
  const kept = [0, ...keptRings(places, 0, last, allowed), last];
  return { rings: kept.map((index) => rings[index]!), sides: hasRelief(loft) ? sides : fewestSides(loft, allowed) };
}
