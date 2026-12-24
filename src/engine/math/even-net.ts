/** @central An even net of places over a whole sphere, for planning journeys and paths across the planet. Every place has its exact opposite in the net, which is what lets two giants share one plan. */
import { hurried, mappedPatiently, type Patient } from './patience.ts';
import { add, distanceBetween, normalize, type Vec3 } from './vec3.ts';

export interface Net {
  readonly places: readonly Vec3[];
  readonly links: readonly (readonly number[])[];
  readonly opposite: readonly number[];
}

const GOLDEN = (1 + Math.sqrt(5)) / 2;
const EXACT = 1e6;

function icosahedron(): { places: Vec3[]; faces: [number, number, number][] } {
  const places = [[-1, GOLDEN, 0], [1, GOLDEN, 0], [-1, -GOLDEN, 0], [1, -GOLDEN, 0], [0, -1, GOLDEN], [0, 1, GOLDEN], [0, -1, -GOLDEN], [0, 1, -GOLDEN], [GOLDEN, 0, -1], [GOLDEN, 0, 1], [-GOLDEN, 0, -1], [-GOLDEN, 0, 1]].map((corner) => normalize(corner as unknown as Vec3));
  const edge = Math.min(...places.slice(1).map((place) => distanceBetween(places[0]!, place))) * 1.01;
  const near = (a: number, b: number): boolean => distanceBetween(places[a]!, places[b]!) < edge;
  const faces: [number, number, number][] = [];
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) if (near(a, b) && near(b, c) && near(a, c)) faces.push([a, b, c]);
  return { places, faces };
}

const keyOf = (place: Vec3): string => place.map((value) => Math.round(value * EXACT) + 0).join();

export const createNet = (splits: number): Net => hurried(createNetPatiently(splits));

export function* createNetPatiently(splits: number): Patient<Net> {
  const { places, faces: whole } = icosahedron();
  let faces = whole;
  for (let split = 0; split < splits; split++) {
    const middles = new Map<number, number>();
    const between = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      const known = middles.get(key);
      if (known !== undefined) return known;
      places.push(normalize(add(places[a]!, places[b]!)));
      middles.set(key, places.length - 1);
      return places.length - 1;
    };
    faces = faces.flatMap(([a, b, c]): [number, number, number][] => {
      const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
      return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
    });
    yield;
  }
  const links = places.map(() => new Set<number>());
  yield* mappedPatiently(faces, ([a, b, c]) => {
    links[a]!.add(b).add(c);
    links[b]!.add(a).add(c);
    links[c]!.add(a).add(b);
  });
  const at = new Map(yield* mappedPatiently(places, (place, index) => [keyOf(place), index] as const));
  const opposite = yield* mappedPatiently(places, ([x, y, z]) => {
    const index = at.get(keyOf([-x, -y, -z]));
    if (index === undefined) throw new Error('the net is not even: a place has no opposite');
    return index;
  });
  return { places, links: yield* mappedPatiently(links, (set) => [...set]), opposite };
}
