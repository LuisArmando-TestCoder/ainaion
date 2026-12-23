/** @central The shapes a flock flies in: those of birds and those of fighter jets. Each shape gives every place its metres aside, above and onward, for any number of ships; jet shapes repeat their element of three or four behind the first. The flock holds one shape for a while and then takes up another, and each ship moves along to a new place in it, so the lead is shared. In the whirling shapes, helix, braid and wheel, the ships circle one another (RINGS). Jet shapes keep the real arrangement, with the kilometres of the tactical ones drawn in so they read as one flock. A new shape is one line in SHAPES. */
import { add, type Vec3 } from '../math/vec3.ts';
import type { Ring } from './swirl.ts';
import type { Rng } from '../rng/rng.ts';

export const FORMATION = {
  heldSeconds: [16, 32],
  aside: 34,
  behind: 32,
  inTrail: 48,
  stagger: 5,
  scatter: 37,
  bowDepth: 6,
  whirls: 0.45,
  helixStep: 26,
  helixTurn: 2.1,
  helixRadius: 21,
  braidStep: 48,
  braidRadius: 17,
  wheelRadius: 23,
  wheelStep: 40,
} as const;

type Shape = (place: number, middle: number) => Vec3;

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const wing = (place: number): number => (place % 2 === 0 ? 1 : -1) * Math.ceil(place / 2);
const onAxis = (step: number, metres: number): Vec3 => [0, 0, -step * metres];
const layer = (place: number): number => ((place % 3) - 1) * FORMATION.stagger;
const at = (aside: number, behind: number, above = 0): Vec3 => [aside * FORMATION.aside, above, -behind * FORMATION.behind];

function inElements(element: readonly Vec3[], behind: number): Shape {
  return (place) => add(element[place % element.length]!, at(0, behind * Math.floor(place / element.length)));
}

export const SHAPES = {
  vee: (place) => at(wing(place), Math.abs(wing(place)), layer(place)),
  bow: (place, middle) => [(place - middle) * FORMATION.aside, 0, -((place - middle) ** 2) * FORMATION.bowDepth],
  cluster: (place) => {
    const [out, bearing] = [FORMATION.scatter * Math.sqrt(place), place * GOLDEN_TURN];
    return [Math.cos(bearing) * out, layer(place) * 2, Math.sin(bearing) * out];
  },
  fingerFour: inElements([at(0, 0), at(1, 1), at(-1, 1), at(-2, 2)], 3.2),
  echelonLeft: (place, middle) => at(place - middle, place, (place - middle) * 2),
  echelonRight: (place, middle) => at(middle - place, place, (place - middle) * 2),
  vic: inElements([at(0, 0), at(1, 1), at(-1, 1)], 2.6),
  diamond: inElements([at(0, 0), at(1, 1), at(-1, 1), at(0, 2, -4)], 3.4),
  trail: (place) => [layer(place), layer(place), -place * FORMATION.inTrail],
  wall: (place) => at(wing(place), 0),
  box: inElements([at(0.9, 0), at(-0.9, 0), at(0.9, 1.7), at(-0.9, 1.7)], 3.4),
  fluidFour: inElements([at(1, 0), at(-1, 0), at(2.1, 0.9), at(-2.1, 0.9)], 2.4),
  helix: (place) => onAxis(place, FORMATION.helixStep),
  braid: (place) => onAxis(Math.floor(place / 2), FORMATION.braidStep),
  wheel: (place) => onAxis(Math.floor(place / 4), FORMATION.wheelStep),
} as const satisfies Readonly<Record<string, Shape>>;

export type ShapeName = keyof typeof SHAPES;
export const SHAPE_NAMES = Object.keys(SHAPES) as readonly ShapeName[];

const NO_RING: Ring = { radius: 0, bearing: 0 };

type RingOf = (place: number) => Ring;

export const RINGS: Partial<Readonly<Record<ShapeName, RingOf>>> = {
  helix: (place) => ({ radius: FORMATION.helixRadius, bearing: place * FORMATION.helixTurn }),
  braid: (place) => ({ radius: FORMATION.braidRadius, bearing: Math.PI * (place % 2) + Math.floor(place / 2) * 0.8 }),
  wheel: (place) => ({ radius: FORMATION.wheelRadius, bearing: (Math.PI / 2) * (place % 4) + Math.floor(place / 4) * 0.8 }),
};

export interface Formation {
  readonly shape: ShapeName;
  readonly shift: number;
  readonly until: number;
}

export function placesOf(shape: ShapeName, count: number): readonly Vec3[] {
  const places = Array.from({ length: count }, (_, place) => SHAPES[shape](place, (count - 1) / 2));
  const middle = (axis: 0 | 2): number => places.reduce((sum, place) => sum + place[axis], 0) / count;
  return places.map(([aside, above, onward]) => [aside - middle(0), above, onward - middle(2)]);
}

export function nextFormation(now: number, chance: Rng, before?: Formation): Formation {
  const isWhirl = before !== undefined && before.shape in RINGS;
  const kind = SHAPE_NAMES.filter((shape) => shape in RINGS !== isWhirl);
  const others = isWhirl || chance() < FORMATION.whirls ? kind : SHAPE_NAMES.filter((shape) => shape !== before?.shape);
  const [least, most] = FORMATION.heldSeconds;
  return { shape: others[Math.floor(chance() * others.length)]!, shift: (before?.shift ?? 0) + 1, until: now + least + (most - least) * chance() };
}

export function shipPlaces(count: number, { shape, shift }: Formation): readonly Vec3[] {
  const places = placesOf(shape, count);
  return places.map((_, ship) => places[(ship + shift) % count]!);
}

export function shipRings(count: number, { shape, shift }: Formation): readonly Ring[] {
  const ring = RINGS[shape] ?? ((): Ring => NO_RING);
  return Array.from({ length: count }, (_, ship) => ring((ship + shift) % count));
}
