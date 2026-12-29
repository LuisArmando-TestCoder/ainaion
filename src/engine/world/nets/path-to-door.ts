/** @central A path from a net of ways to a door. It comes out of the door along a straight stretch, as steep as the door wants it, and from there tries a curve to every spot of every way, leaving along the way itself, wider and wider. The shortest one is taken that is nowhere too steep, keeps out of the walls and of all that is to stay clear, and passes other ways with room for a head. So a door may be moved, or a way, and the path finds its way again; where no path can be had it says so instead of drawing a bad one. */
import { type Ground, isKeptClear, type Surroundings } from './surroundings.ts';
import { along, apart, mixed, rounded, type Spot, type Thread, type ThreadPoint, topOf, type Walked, walkedOn } from './thread.ts';

export interface Door {
  readonly name: string;
  readonly sill: Spot;
  readonly toward: readonly [x: number, z: number];
  readonly straight: number;
  readonly rises: number;
}

export interface PathRecipe {
  readonly girth: { readonly atWay: number; readonly atDoor: number };
  readonly lawn: number;
  readonly steepest: number;
  readonly within: number;
  readonly swings: readonly number[];
  readonly step: number;
  readonly keeps: { readonly intoWall: number; readonly overFloor: number };
  readonly passes: { readonly aside: number; readonly head: number; readonly after: number };
}

interface Joint {
  readonly at: Spot;
  readonly heading: Spot;
  readonly top: number;
}

const flat = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[2] - b[2]);

function headingOf(from: Spot, to: Spot): Spot {
  const metres = flat(from, to) || 1;
  return [(to[0] - from[0]) / metres, 0, (to[2] - from[2]) / metres];
}

const jointsOn = (ways: readonly Thread[]): readonly Joint[] => ways.flatMap(({ points, lawn }) => points.slice(1, -1).flatMap((point, index): Joint[] => {
  const heading = headingOf(points[index]!.at, points[index + 2]!.at);
  const top = topOf(point, lawn);
  return [{ at: point.at, top, heading }, { at: point.at, top, heading: [-heading[0], 0, -heading[2]] }];
}));

function curved(from: Spot, leaving: Spot, to: Spot, arriving: Spot, swing: number, step: number): readonly Spot[] {
  const reach = flat(from, to) * swing;
  const [one, other] = [along(from, leaving, reach), along(to, arriving, -reach)];
  const pieces = Math.max(4, Math.ceil(flat(from, to) / step));
  return Array.from({ length: pieces + 1 }, (_, piece): Spot => {
    const t = piece / pieces;
    const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    return [a * from[0] + b * one[0] + c * other[0] + d * to[0], from[1], a * from[2] + b * one[2] + c * other[2] + d * to[2]];
  });
}

const metresAlong = (course: readonly Spot[]): readonly number[] => course.reduce<number[]>((metres, at, index) => [...metres, index === 0 ? 0 : metres.at(-1)! + flat(at, course[index - 1]!)], []);

function isPassable({ keeps, passes }: PathRecipe, { intoWall, floorUnder }: Ground, walked: readonly Walked[]) {
  return ([x, y, z]: Spot, metres: number): boolean => intoWall(x, y, z) < keeps.intoWall && y > floorUnder(x, z) + keeps.overFloor
    && (metres < passes.after || walked.every(({ at, top }) => Math.abs(top - y) > passes.head || Math.hypot(at[0] - x, at[2] - z) > passes.aside));
}

export function pathToDoor(recipe: PathRecipe, { name, sill, toward: [east, north], straight, rises }: Door, ways: readonly Thread[], surroundings: Surroundings): Thread {
  const { girth, lawn, steepest, within, swings, step } = recipe;
  const walked = walkedOn(ways);
  const isOpen = isPassable(recipe, surroundings.ground, walked);
  const porch: Spot = [sill[0] + east * straight, sill[1] + straight * rises, sill[2] + north * straight];
  const lane = [0.5, 1].map((share) => mixed(porch, sill, share));
  const arriving: Spot = [-east, 0, -north];
  const courseFrom = ({ at, heading, top }: Joint, swing: number): { readonly tops: readonly Spot[]; readonly long: number } | undefined => {
    const course = curved(at, heading, porch, arriving, swing, step);
    const metres = metresAlong(course);
    const long = metres.at(-1)!;
    if (Math.abs(top - porch[1]) > long * steepest) return undefined;
    const tops = course.map(([x, , z], index): Spot => [x, top + ((porch[1] - top) * metres[index]!) / long, z]);
    return tops.every((spot, index) => isOpen(spot, metres[index]!) && (long - metres[index]! < step || !isKeptClear(surroundings, spot))) ? { tops: [...tops, ...lane], long } : undefined;
  };
  const tried = jointsOn(ways).filter(({ at, top }) => apart([at[0], top, at[2]], porch) < within).flatMap((joint) => swings.flatMap((swing) => courseFrom(joint, swing) ?? []));
  if (tried.length === 0) throw new Error(`no path leads to ${name}: every way is too far, too steep or in something's way`);
  const { tops } = tried.reduce((best, each) => (each.long < best.long ? each : best));
  const points = tops.map(([x, y, z], index): ThreadPoint => {
    const own = girth.atWay + (girth.atDoor - girth.atWay) * (index / (tops.length - 1));
    return { at: [x, y - own * lawn, z], girth: own };
  });
  return { lawn, points: rounded(points, 1) };
}
