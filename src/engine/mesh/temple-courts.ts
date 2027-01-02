/** @central The temple around its great hall as triangles, in the manner of a Japanese shrine and on many levels: the long stone stairway under its torii, wooden platforms on posts with red rails, covered walks, two towers, the pagoda, the dance stage, viewing stages, small shrines and stone guardians. Points are given along the ground and bent with the planet by `bent`. `courtMasses` is what is seen from far off, `courtTrim` what only close eyes can tell: caps, brackets, lanterns, ropes, benches. All sizes come from world/temple.ts, which is also what stops and carries a walker. */
import { add, scale, sub, type Vec3 } from '../math/vec3.ts';
import { bent, danceColumns, flightsOf, isOpenEdge, isRimOpen, type Level, levelsOf, seatsOf, smallShrinesOf, type SmallShrine, summitLevels, TEMPLE, type Temple, toriiOnStair, type Tread, walkColumns } from '../world/temple.ts';
import { deepestUnderSummit, MOUNT, mountHeight } from '../world/mount.ts';
import { blended, ellipsoid, limb, type SoftSolid, softSolid } from './blended-solid.ts';
import { bracketRow, gabledRoof, roofOver, templeRoof, turned } from './temple-roofs.ts';
import { hangingLamp } from './temple-shell.ts';
import { strawRope, toriiGate, toriiRope } from './torii-gate.ts';
import { block, finished, movedTo, type Paint, paintedAs, type Place, quad, slab, smoothTurned, stick, WORK_PAINT, type Works } from './work-shapes.ts';

export type TempleStairs = Pick<Temple, 'treads' | 'landings'>;
const { court, walk, tower, pagoda, dance, shelters, guardians, giant, shrines, rail, rim, stair, laid, bench } = TEMPLE;
const P = WORK_PAINT;
export const onGround: Place = (x, height, z) => bent([x, height, z]);
const UNDER = { paint: P.darkWood, matter: 'wood' } as const;

const shaded = (paint: Paint, index: number): Paint => paint.map((value) => value * (0.9 + 0.17 * Math.abs(Math.sin(index * 12.9898)))) as unknown as Paint;

function sideWall(works: Works, sign: number, from: Tread, to: Tread, last: number): void {
  const { half, wall, wallTall, sinks } = stair;
  const [a, b] = [sign * half, sign * (half + wall)];
  const corner = (x: number, z: number, height: number): Vec3 => onGround(x, height, z);
  const [x0, x1, low, high] = [from.from, last, from.top, to.top];
  quad(works, [corner(x0, a, low + wallTall), corner(x1, a, high + wallTall), corner(x1, b, high + wallTall), corner(x0, b, low + wallTall)], P.granite, 'stone', [0, 1, 0]);
  quad(works, [corner(x0, a, low - 0.4), corner(x1, a, high - 0.4), corner(x1, a, high + wallTall), corner(x0, a, low + wallTall)], P.courtWall, 'ashlar', [0, 0, -sign]);
  quad(works, [corner(x0, b, low - sinks), corner(x1, b, high - sinks), corner(x1, b, high + wallTall), corner(x0, b, low + wallTall)], P.courtWall, 'ashlar', [0, 0, sign]);
}

const SLABS = { cuts: 1.15, strays: 0.55 } as const;

function slabsOf(step: number): readonly (readonly [from: number, to: number])[] {
  const [left, right] = [-1, 1].map((sign) => sign * SLABS.cuts + SLABS.strays * Math.sin(step * 78.233 + sign)) as [number, number];
  return [[-stair.half, left], [left, right], [right, stair.half]];
}

function stairway(works: Works, { treads, landings }: TempleStairs): void {
  const { half, wall, wallTall, sinks } = stair;
  const landingAt = ({ from, to }: Tread): Level | undefined => landings.find(({ x }) => Math.abs(x[0] - to) < 0.01 && from - to > 3);
  treads.forEach(({ from, to, top }, index) => {
    const before = treads[index - 1]?.top ?? top - sinks;
    slabsOf(index).forEach(([a, b], nth) => {
      const paint = shaded(P.tread, 3 * index + nth);
      quad(works, [onGround(from, top, a), onGround(from, top, b), onGround(to - 0.03, top, b), onGround(to - 0.03, top, a)], paint, 'stone', [0, 1, 0]);
      quad(works, [onGround(from, before - 0.02, a), onGround(from, before - 0.02, b), onGround(from, top, b), onGround(from, top, a)], P.riser, 'stone', [1, 0, 0]);
    });
  });
  for (let index = 0; index < treads.length;) {
    const first = treads[index]!;
    const landing = landingAt(first);
    if (landing) {
      for (const sign of [1, -1]) {
        if (Math.sign(landing.z[0]) !== sign) sideWall(works, sign, first, first, first.to);
        else block(works, onGround, { at: [(first.from + first.to) / 2, first.top - sinks, sign * (half + wall / 2)], half: [(first.from - first.to) / 2, wall / 2 + 0.01], tall: sinks }, P.courtWall, 'ashlar');
      }
      index += 1;
      continue;
    }
    let end = index;
    while (end + 1 < treads.length && end + 1 < index + 6 && !landingAt(treads[end + 1]!)) end += 1;
    const next = treads[end + 1] ?? treads[end]!;
    for (const sign of [1, -1]) sideWall(works, sign, first, next, treads[end]!.to);
    index = end + 1;
  }
  const foot = treads[0]!;
  for (const sign of [1, -1]) block(works, onGround, { at: [foot.from + 0.1, foot.top - sinks, sign * (half + wall / 2)], half: [0.3, 0.32], tall: sinks + wallTall + 0.35 }, P.granite, 'stone');
}

type Run = readonly [from: Vec3, to: Vec3];

function railRuns(level: Level): readonly Run[] {
  const inset = rail.half;
  const [x0, x1, z0, z1] = [level.x[0] + inset, level.x[1] - inset, level.z[0] + inset, level.z[1] - inset];
  const corners: readonly Vec3[] = [[x0, level.top, z0], [x1, level.top, z0], [x1, level.top, z1], [x0, level.top, z1]];
  return corners.flatMap((from, index) => {
    const to = corners[(index + 1) % 4]!;
    const steps = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.1);
    const point = (step: number): Vec3 => add(from, scale(sub(to, from), step / steps));
    const runs: Run[] = [];
    let start = -1;
    for (let step = 0; step <= steps + 1; step++) {
      const at = point(Math.min(step, steps));
      const isClosed = step <= steps && !isOpenEdge(level, at[0], at[2]);
      if (isClosed && start < 0) start = step;
      if (!isClosed && start >= 0) {
        if (step - start > 3) runs.push([point(start), point(step - 1)]);
        start = -1;
      }
    }
    return runs;
  });
}

const postsAlong = ([from, to]: Run): readonly Vec3[] => {
  const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / rail.post));
  return Array.from({ length: count + 1 }, (_, index) => add(from, scale(sub(to, from), index / count)));
};

function plainBar(works: Works, from: Vec3, to: Vec3, half: number): void {
  const flat = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1;
  const [ax, az] = [((to[2] - from[2]) / flat) * half, (-(to[0] - from[0]) / flat) * half];
  const corner = ([x, h, z]: Vec3, side: number, up: number): Vec3 => onGround(x + ax * side, h + up * half, z + az * side);
  for (const [side, up, nextSide, nextUp] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]] as const) quad(works, [corner(from, side, up), corner(to, side, up), corner(to, nextSide, nextUp), corner(from, nextSide, nextUp)], P.vermilion, 'lacquer', [ax * (side + nextSide), up + nextUp, az * (side + nextSide)]);
}

function railAlong(works: Works, run: Run): void {
  const posts = postsAlong(run);
  posts.forEach((at, index) => {
    smoothTurned(works, movedTo(onGround, ...at), [0, 0], [[0, 0.095], [rail.tall + 0.02, 0.095]], 8, P.vermilion, 'lacquer');
    const next = posts[index + 1];
    if (next) for (const [height, half] of [[rail.tall - 0.05, 0.06], [rail.tall * 0.55, 0.04], [0.15, 0.05]] as const) plainBar(works, add(at, [0, height, 0]), add(next, [0, height, 0]), half);
  });
}

const cap = (works: Works, place: Place, size = 1): void => smoothTurned(works, place, [0, 0], ([[0, 0.11], [0.07, 0.11], [0.1, 0.075], [0.18, 0.115], [0.25, 0.08], [0.35, 0]] as const).map(([height, radius]) => [height * size, radius * size] as const), 8, P.ink, 'bronze');

const PLATFORM = { thick: 0.3, bayMetres: 3, postInset: 0.35, sunk: 0.6, innerEvery: 3.4, braceUnder: 1.1, bracedFrom: 3 } as const;

export interface Post {
  readonly head: Vec3;
  readonly foot: Vec3;
}

export interface Underframe {
  readonly rim: readonly (readonly [Post, Post])[];
  readonly inner: readonly Post[];
}

const isSolid = (level: Level): boolean => level === summitLevels.court || level === summitLevels.terrace;

function postAt(x: number, z: number, top: number): Post {
  const head = top - PLATFORM.thick;
  return { head: onGround(x, head, z), foot: onGround(x, Math.min(head, -deepestUnderSummit(Math.hypot(x, z))) - PLATFORM.sunk, z) };
}

const edgesOf = ({ x, z }: Level) => [[x[0], z[0], x[1], z[0], 0, -1], [x[1], z[0], x[1], z[1], 1, 0], [x[1], z[1], x[0], z[1], 0, 1], [x[0], z[1], x[0], z[0], -1, 0]] as const;
const baysAlong = (metres: number): number => Math.max(1, Math.round(metres / PLATFORM.bayMetres));

export function underframeOf(level: Level): Underframe {
  if (isSolid(level)) return { rim: [], inner: [] };
  const { x, z, top } = level;
  const rimPosts = edgesOf(level).flatMap(([fromX, fromZ, toX, toZ, outX, outZ]) => {
    const parts = baysAlong(Math.hypot(toX - fromX, toZ - fromZ));
    const post = (index: number): Post => postAt(fromX + ((toX - fromX) * index) / parts - outX * PLATFORM.postInset, fromZ + ((toZ - fromZ) * index) / parts - outZ * PLATFORM.postInset, top);
    return Array.from({ length: parts }, (_, index) => [post(index), post(index + 1)] as const);
  });
  const inner: Post[] = [];
  for (let a = x[0] + 3; a < x[1] - 1.5; a += PLATFORM.innerEvery) for (let b = z[0] + 3; b < z[1] - 1.5; b += PLATFORM.innerEvery) inner.push(postAt(a, b, top));
  return { rim: rimPosts, inner };
}

function standOnPosts(works: Works, level: Level): void {
  const { rim: around, inner } = underframeOf(level);
  const farthest = Math.hypot(Math.max(...level.x.map(Math.abs)), Math.max(...level.z.map(Math.abs)));
  const isBraced = level.top + MOUNT.low + MOUNT.tall - mountHeight(farthest) > PLATFORM.bracedFrom;
  const braced: Vec3 = [0, -PLATFORM.braceUnder, 0];
  for (const [{ head, foot }, next] of around) {
    stick(works, head, foot, 0.15, P.vermilion, 'lacquer', 7);
    if (isBraced) stick(works, add(head, braced), add(next.head, braced), 0.08, P.vermilion, 'lacquer', 4);
  }
  for (const { head, foot } of inner) stick(works, head, foot, 0.14, P.darkWood, 'wood', 6);
}

function platform(works: Works, level: Level): void {
  const { x, z, top } = level;
  const isMassive = isSolid(level);
  slab(works, onGround, x, z, [isMassive ? -1.2 : top - PLATFORM.thick, top], P.deck, 'meadow', UNDER, 4, 'front');
  for (const [fromX, fromZ, toX, toZ, outX, outZ] of edgesOf(level)) {
    const metres = Math.hypot(toX - fromX, toZ - fromZ);
    const parts = baysAlong(metres);
    const at = (index: number, out: number, height: number): Vec3 => onGround(fromX + ((toX - fromX) * index) / parts + outX * out, height, fromZ + ((toZ - fromZ) * index) / parts + outZ * out);
    for (let index = 0; index < parts; index++) {
      const band = (high: number, low: number, out: number, paint: Paint): void => {
        quad(works, [at(index, out, low), at(index + 1, out, low), at(index + 1, out, high), at(index, out, high)], paint, 'lacquer', [outX, 0, outZ]);
        quad(works, [at(index, out, high), at(index + 1, out, high), at(index + 1, 0, high), at(index, 0, high)], paint, 'lacquer', [0, 1, 0]);
      };
      band(top - 0.02, top - 0.34, 0.07, P.vermilion);
      if (!isMassive) continue;
      block(works, onGround, { at: [fromX + ((toX - fromX) * (index + 0.5)) / parts + outX * 0.04, laid - 0.6, fromZ + ((toZ - fromZ) * (index + 0.5)) / parts + outZ * 0.04], half: [0.13, 0.13], tall: top + 0.4 - laid }, P.vermilion, 'lacquer');
    }
  }
  standOnPosts(works, level);
  for (const run of railRuns(level)) railAlong(works, run);
}

function flights(works: Works): void {
  for (const [order, { axis, edge, sign, count, deep, middle, half, low, high }] of flightsOf.entries()) {
    const place: Place = (out, height, across) => (axis === 'x' ? onGround(edge + sign * out, height, middle + across) : onGround(middle + across, height, edge + sign * out));
    for (let index = 0; index < count; index++) {
      const top = low + ((high - low) * (count - index)) / (count + 1);
      slab(works, place, [index * deep, (index + 1) * deep + 0.04], [-half, half], [top - 0.09, top], shaded(P.deck, index + order), 'planks', { paint: P.deck, matter: 'wood' });
      const back = (height: number, across: number): Vec3 => place((index + 1) * deep - 0.04, height, across);
      quad(works, [back(low - 0.5, -half), back(low - 0.5, half), back(top - 0.08, half), back(top - 0.08, -half)], P.darkWood, 'wood', sub(place(1, 0, 0), place(0, 0, 0)));
    }
    for (const side of [1, -1]) {
      const z = side * (half + 0.12);
      const [a, b] = [0, count * deep + 0.1];
      const corner = (out: number, height: number, across: number): Vec3 => place(out, height, z + across * 0.12);
      quad(works, [corner(a, high + 0.2, -1), corner(b, low + 0.24, -1), corner(b, low + 0.24, 1), corner(a, high + 0.2, 1)], P.vermilion, 'lacquer', [0, 1, 0]);
      for (const across of [1, -1]) quad(works, [corner(a, low - 0.4, across), corner(b, low - 0.4, across), corner(b, low + 0.24, across), corner(a, high + 0.2, across)], P.vermilion, 'lacquer', sub(place(0, 0, across), place(0, 0, 0)));
      quad(works, [corner(b, low - 0.4, -1), corner(b, low - 0.4, 1), corner(b, low + 0.24, 1), corner(b, low + 0.24, -1)], P.vermilion, 'lacquer', sub(place(1, 0, 0), place(0, 0, 0)));
    }
  }
}

function grounds(works: Works, stairs: TempleStairs): void {
  slab(works, onGround, [court.to, rim.at - 0.4], [-stair.half - 1.5, stair.half + 1.5], [-0.3, laid], P.deck, 'meadow', UNDER);
  slab(works, onGround, [court.to, 38], [-13, 13], [-0.3, laid - 0.01], P.deck, 'meadow', UNDER);
  for (const level of levelsOf(stairs)) platform(works, level);
  flights(works);
  const round = (reach: number, height: number, paint: Paint, matter: 'gravel' | 'stone', from = 0): void => {
    const [sides, rings] = [56, from > 0 ? 1 : 3];
    for (let ring = 0; ring < rings; ring++) {
      for (let side = 0; side < sides; side++) {
        const point = (out: number, turn: number): Vec3 => onGround(Math.cos((turn / sides) * 2 * Math.PI) * out, court.top + height, Math.sin((turn / sides) * 2 * Math.PI) * out);
        const [near, far] = [from + ((reach - from) * ring) / rings, from + ((reach - from) * (ring + 1)) / rings];
        quad(works, [point(near, side), point(far, side), point(far, side + 1), point(near, side + 1)], paint, matter, [0, 1, 0]);
      }
    }
  };
  round(TEMPLE.gravel, 0.02, P.gravel, 'gravel');
  round(TEMPLE.gravel + 0.4, 0.06, P.granite, 'stone', TEMPLE.gravel);
  const parts = 150;
  for (let part = 0; part < parts; part++) {
    const [from, middle, to] = [part, part + 0.5, part + 1].map((index): Vec3 => {
      const turn = (index / parts) * 2 * Math.PI;
      return [Math.cos(turn) * rim.at, 0, Math.sin(turn) * rim.at];
    }) as [Vec3, Vec3, Vec3];
    if (isRimOpen(middle[0], middle[2]) || isRimOpen(from[0], from[2])) continue;
    const local = movedTo(onGround, middle[0], 0, middle[2], ((part + 0.5) / parts) * 2 * Math.PI);
    block(works, local, { at: [0, -1.4, 0], half: [rim.half, (Math.PI * rim.at) / parts + 0.02], tall: 1.62 }, P.granite, 'stone');
    smoothTurned(works, movedTo(onGround, from[0], 0.2, from[2]), [0, 0], [[0, 0.09], [0.78, 0.09]], 8, P.vermilion, 'lacquer');
    for (const [height, half] of [[0.9, 0.055], [0.58, 0.04]] as const) plainBar(works, add(from, [0, height, 0]), add(to, [0, height, 0]), half);
  }
}

const redPost = (works: Works, place: Place, at: readonly [number, number], low: number, high: number, reach: number, sides = 12): void =>
  smoothTurned(works, place, at, [[low, reach * 1.7], [low + 0.12, reach * 1.7], [low + 0.18, reach], [high, reach * 0.93]], sides, [P.granite, P.granite, P.vermilion], 'lacquer');

function walks(works: Works): void {
  const middle = (walk.inner + walk.outer) / 2;
  const half = (walk.outer - walk.inner) / 2;
  const long = (walk.to - walk.from) / 2;
  for (const sign of [1, -1]) {
    slab(works, onGround, [walk.from - 0.8, walk.to + 0.8], [sign * middle - half - 0.8, sign * middle + half + 0.8], [court.top - 0.1, court.top + walk.floor], P.deck, 'meadow', { paint: P.vermilion, matter: 'lacquer' });
    const place = movedTo(onGround, (walk.from + walk.to) / 2, court.top, sign * middle);
    gabledRoof(works, place, { half: [long + 0.6, half + 1.5], low: walk.tall + 0.1, tall: 2.3, over: 0.9, steps: 14 });
    for (const across of [half, -half]) {
      block(works, place, { at: [0, walk.tall - 0.1, across], half: [long + 0.7, 0.12], tall: 0.32 }, P.vermilion, 'lacquer');
      block(works, place, { at: [0, walk.tall - 0.75, across], half: [long + 0.2, 0.07], tall: 0.2 }, P.vermilion, 'lacquer');
    }
    const bays = Math.round((2 * long) / walk.pitch);
    for (let bay = 0; bay <= bays; bay++) block(works, place, { at: [-long + bay * walk.pitch, walk.tall - 0.1, 0], half: [0.1, half], tall: 0.28 }, P.vermilion, 'lacquer');
  }
  for (const [x, z] of walkColumns) redPost(works, onGround, [x, z], court.top, court.top + walk.tall, walk.reach, 10);
}

const FOUR = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

function whiteRoom(works: Works, place: Place, half: number, low: number, tall: number, posts: number, opens: number): void {
  block(works, place, { at: [0, low, 0], half: [half, half], tall }, P.white, 'plaster');
  for (let side = 0; side < 4; side++) {
    const face = movedTo(place, 0, 0, 0, (side / 2) * Math.PI);
    for (let post = 0; post < posts; post++) {
      const along = ((post / (posts - 1)) * 2 - 1) * half;
      if (post < posts - 1) block(works, face, { at: [half + 0.02, low, along], half: [0.09, 0.1], tall }, P.vermilion, 'lacquer');
    }
    for (const height of [0, tall * 0.3, tall - 0.3]) block(works, face, { at: [half + 0.03, low + height, 0], half: [0.06, half + 0.06], tall: 0.17 }, P.vermilion, 'lacquer');
    if (opens > 0) block(works, face, { at: [half + 0.02, low + 0.1, 0], half: [0.045, opens], tall: tall - 0.45 }, P.darkWood, 'wood');
  }
}

function towers(works: Works): void {
  for (const [x, z] of tower.at) {
    const place = movedTo(onGround, x, 0, z);
    const { half, tall, upper } = tower;
    block(works, place, { at: [0, -0.6, 0], half: [half, half], tall: 1.7, leans: 0.14 }, P.granite, 'ashlar');
    whiteRoom(works, place, half - 0.35, 1.1, tall - 1.1, 4, 0.75);
    roofOver(works, place, { outer: [half + 1.5, half + 1.5], inner: [half - 0.5, half - 0.5], low: tall - 0.3, tall: 0.95, turnsUp: 0.32, steps: 8 });
    const floor = tall + 0.72;
    slab(works, place, [-half + 0.1, half - 0.1], [-half + 0.1, half - 0.1], [tall, floor], P.deck, 'planks', { paint: P.vermilion, matter: 'lacquer' }, 20);
    for (const [f, s] of FOUR) smoothTurned(works, place, [f * (half - 0.7), s * (half - 0.7)], [[floor, 0.2], [floor + upper, 0.18]], 10, P.vermilion, 'lacquer');
    templeRoof(works, place, { outer: [half + 1.5, half + 1.5], gable: [half - 0.6, half - 0.5], low: floor + upper, hip: 1.05, tall: 1.9, turnsUp: 0.42, ridge: 'side', steps: 10 });
    if (z > 0) smoothTurned(works, place, [0, 0], [[floor + 0.65, 0.95], [floor + 0.75, 0.98], [floor + 1.5, 0.8], [floor + 2.25, 0.62], [floor + 2.5, 0.3], [floor + 2.56, 0]], 18, P.bronze, 'bronze');
    else {
      const lying: Place = (a, h, b) => place(h, floor + 1.45 + a, b);
      smoothTurned(works, lying, [0, 0], [[-0.9, 0], [-0.89, 0.86], [-0.5, 1.05], [0, 1.12], [0.5, 1.05], [0.89, 0.86], [0.9, 0]], 20, [[0.75, 0.6, 0.4], P.lacquer, P.lacquer, P.lacquer, P.lacquer, [0.75, 0.6, 0.4]], 'lacquer');
    }
  }
}

function pagodaTower(works: Works): void {
  const base = summitLevels.pagoda.top;
  const place = movedTo(onGround, pagoda.at[0], 0, pagoda.at[1]);
  for (let step = 0; step < 4; step++) block(works, place, { at: [0, base - 0.1, 0], half: [pagoda.base - step * 0.32, pagoda.base - step * 0.32], tall: 0.1 + Math.min(0.6, (step + 1) * 0.17) }, shaded(P.granite, step), 'ashlar');
  for (let tier = 0; tier < pagoda.tiers; tier++) {
    const low = base + 0.6 + tier * pagoda.tier;
    const reach = pagoda.half - tier * pagoda.shrinks;
    whiteRoom(works, place, reach, low, pagoda.tier - 0.62, 4, reach * 0.3);
    const isLast = tier === pagoda.tiers - 1;
    const inner = isLast ? 0.12 : reach - pagoda.shrinks - 0.05;
    roofOver(works, place, { outer: [reach + pagoda.eaves, reach + pagoda.eaves], inner: [inner, inner], low: low + pagoda.tier - 0.85, tall: isLast ? 2.2 : 0.95, turnsUp: 0.38, steps: 8 });
    if (tier === 0) continue;
    for (const [f, s] of FOUR) for (const [toF, toS] of [[-f, s], [f, -s]] as const) stick(works, place(f * (reach + 0.42), low + 0.62, s * (reach + 0.42)), place(toF * (reach + 0.42), low + 0.62, toS * (reach + 0.42)), 0.05, P.vermilion, 'lacquer', 4);
    slab(works, place, [-reach - 0.5, reach + 0.5], [-reach - 0.5, reach + 0.5], [low - 0.02, low + 0.12], P.vermilion, 'lacquer', undefined, 20);
  }
  const top = base + 0.6 + pagoda.tiers * pagoda.tier + 1.2;
  smoothTurned(works, place, [0, 0], [[top, 0.4], [top + 0.3, 0.42], [top + 0.32, 0.3], [top + 0.6, 0.12], [top + 0.62, 0.07], [top + 5.2, 0.05], [top + 5.4, 0.13], [top + 5.6, 0]], 10, P.bronze, 'bronze');
  for (let ring = 0; ring < 9; ring++) smoothTurned(works, place, [0, 0], [[top + 1 + ring * 0.38, 0.42 - ring * 0.02], [top + 1.06 + ring * 0.38, 0.45 - ring * 0.02], [top + 1.12 + ring * 0.38, 0.42 - ring * 0.02], [top + 1.06 + ring * 0.38, 0.05]], 12, P.gold, 'gold');
}

function stages(works: Works): void {
  const low = summitLevels.dance.top;
  const place = movedTo(onGround, dance.at[0], low, dance.at[1]);
  for (let step = 0; step < 4; step++) slab(works, place, [-dance.half - 1.1 + step * 0.3, dance.half + 1.1 - step * 0.3], [-dance.half - 1.1 + step * 0.3, dance.half + 1.1 - step * 0.3], [-0.05, Math.min(dance.floor, (step + 1) * 0.175)], P.deck, step === 3 ? 'meadow' : 'planks', { paint: step === 3 ? P.vermilion : P.darkWood, matter: 'lacquer' }, 20);
  const high = dance.floor + dance.tall;
  for (const [x, z] of danceColumns) smoothTurned(works, onGround, [x, z], [[low + dance.floor, dance.column], [low + high, dance.column * 0.92]], 12, P.vermilion, 'lacquer');
  const edge = dance.half - 0.4;
  for (const sign of [1, -1]) {
    for (const [height, wide] of [[high - 0.35, 0.14], [high - 0.95, 0.09]] as const) {
      block(works, place, { at: [sign * edge, height, 0], half: [wide, edge + 0.3], tall: 0.28 }, P.vermilion, 'lacquer');
      block(works, place, { at: [0, height, sign * edge], half: [edge + 0.3, wide], tall: 0.28 }, P.vermilion, 'lacquer');
    }
  }
  templeRoof(works, place, { outer: [dance.half + 2, dance.half + 2], gable: [dance.half - 0.5, dance.half - 0.5], low: high, hip: 1.15, tall: 2.3, turnsUp: 0.5, ridge: 'front', steps: 14 });
  for (const [x, z] of shelters.at) {
    const floor = (x > 0 ? summitLevels.frontStages : summitLevels.backStages)[0]!.top;
    const local = movedTo(onGround, x, floor, z);
    for (const [f, s] of FOUR) redPost(works, local, [f * shelters.half, s * shelters.half], 0, shelters.tall, shelters.column, 10);
    for (const sign of [1, -1]) {
      block(works, local, { at: [sign * shelters.half, shelters.tall - 0.3, 0], half: [0.1, shelters.half + 0.35], tall: 0.28 }, P.vermilion, 'lacquer');
      block(works, local, { at: [0, shelters.tall - 0.3, sign * shelters.half], half: [shelters.half + 0.35, 0.1], tall: 0.28 }, P.vermilion, 'lacquer');
    }
    gabledRoof(works, local, { half: [shelters.half + 0.35, shelters.half + 1.5], low: shelters.tall - 0.05, tall: 2.1, over: 0.8, steps: 8 });
  }
}

const shrinePlace = ({ at: [x, z], low, faces }: SmallShrine): Place => movedTo(onGround, x, low, z, Math.atan2(faces[1], faces[0]));

function smallShrine(works: Works, shrine: SmallShrine): void {
  const place = shrinePlace(shrine);
  const { half, deep, base, tall, gate, gateScale } = shrines;
  block(works, place, { at: [0.1, -1, 0], half: [deep + 0.5, half + 0.45], tall: 1 + base }, P.granite, 'ashlar');
  block(works, place, { at: [deep + 0.75, -1, 0], half: [0.15, 0.8], tall: 1 + base * 0.5 }, P.granite, 'stone');
  slab(works, place, [-deep, deep + 0.35], [-half + 0.1, half - 0.1], [base, base + 0.35], P.deck, 'planks', { paint: P.vermilion, matter: 'lacquer' }, 20);
  block(works, place, { at: [-0.3, base + 0.35, 0], half: [deep - 0.35, half - 0.32], tall: tall - 0.55 }, P.white, 'plaster');
  for (const side of [1, -1]) {
    for (const front of [deep - 0.65, 0.35 - deep]) smoothTurned(works, place, [front, side * (half - 0.3)], [[base + 0.3, 0.1], [base + tall, 0.1]], 8, P.vermilion, 'lacquer');
    smoothTurned(works, place, [deep + 0.2, side * (half - 0.25)], [[base + 0.3, 0.085], [base + tall - 0.55, 0.08]], 8, P.vermilion, 'lacquer');
    block(works, place, { at: [deep - 0.62, base + 0.5, side * 0.34], half: [0.04, 0.32], tall: tall - 1.1 }, P.lacquer, 'lacquer');
    block(works, place, { at: [(2 * deep - 0.45) / 2, base + tall - 0.62, side * (half - 0.25)], half: [0.45, 0.05], tall: 0.16 }, P.vermilion, 'lacquer');
  }
  for (const [front, height] of [[deep - 0.62, tall - 0.35], [deep + 0.2, tall - 0.62]] as const) block(works, place, { at: [front, base + height, 0], half: [0.06, half - 0.1], tall: 0.2 }, P.vermilion, 'lacquer');
  gabledRoof(works, turned(movedTo(place, -0.3, 0, 0)), { half: [half - 0.1, deep + 0.35], low: base + tall - 0.1, tall: 1.35, over: 0.55, frontLonger: 0.95, steps: 8 });
  toriiGate(works, movedTo(place, gate, 0, 0), gateScale);
}

const heightOnStair = (treads: readonly Tread[], metres: number): number => treads.find(({ from, to }) => metres <= from && metres > to)?.top ?? laid;
const gatePlace = ({ treads }: TempleStairs, metres: number): Place => movedTo(onGround, metres, heightOnStair(treads, metres), 0);

export function guardian(): SoftSolid {
  const skin = (x: number, y: number, z: number): number => {
    const side = Math.abs(z);
    let body = ellipsoid(x + 0.16, y - 0.34, z, [0.36, 0.34, 0.27]);
    body = blended(body, limb(x, y, z, [-0.1, 0.4, 0], [0.16, 0.78, 0], 0.23), 0.16);
    body = blended(body, limb(x, y, side, [0.2, 0.62, 0.14], [0.27, 0.06, 0.15], 0.085), 0.08);
    body = blended(body, limb(x, y, side, [0.27, 0.05, 0.15], [0.37, 0.05, 0.15], 0.075), 0.05);
    body = blended(body, limb(x, y, side, [-0.14, 0.26, 0.24], [0.1, 0.07, 0.27], 0.11), 0.08);
    const tail = blended(limb(x, y, z, [-0.44, 0.3, 0], [-0.54, 0.72, 0], 0.09), ellipsoid(x + 0.55, y - 0.84, z, [0.13, 0.19, 0.11]), 0.08);
    const curls = Math.sin(Math.atan2(y - 1.02, x - 0.1) * 11) * Math.sin(z * 24) * 0.022;
    const mane = ellipsoid(x - 0.1, y - 0.98, z, [0.29, 0.34, 0.31]) + curls;
    let head = blended(ellipsoid(x - 0.27, y - 1.06, z, [0.22, 0.2, 0.2]), ellipsoid(x - 0.46, y - 1, z, [0.13, 0.1, 0.14]), 0.07);
    head = blended(head, ellipsoid(x - 0.44, y - 0.88, z, [0.12, 0.045, 0.12]), 0.02);
    head = blended(head, ellipsoid(x - 0.57, y - 1.05, z, [0.045, 0.04, 0.06]), 0.03);
    head = blended(head, ellipsoid(x - 0.41, y - 1.17, side - 0.1, [0.08, 0.045, 0.07]), 0.03);
    head = blended(head, ellipsoid(x - 0.16, y - 1.28, side - 0.17, [0.08, 0.11, 0.05]), 0.04);
    return blended(blended(blended(body, tail, 0.06), mane, 0.07), head, 0.04);
  };
  return softSolid(skin, [-0.8, -0.06, -0.5], [0.75, 1.5, 0.5], 0.048);
}

function stoneGuardians(works: Works): void {
  const { corners } = guardian();
  for (const [x, z] of guardians.at) {
    const turn = z > 0 ? -0.32 : 0.32;
    const place = movedTo(onGround, x, laid + 1.02, z, turn);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (const [at, normal] of corners) works.data.push(...place(at[0], at[1], at[2]), normal[0] * cos - normal[2] * sin, normal[1], normal[0] * sin + normal[2] * cos, ...P.granite, paintedAs('stone', [0, 1, 0]));
  }
}

function plinths(works: Works): void {
  for (const [x, z] of guardians.at) {
    const place = movedTo(onGround, x, laid, z, z > 0 ? -0.32 : 0.32);
    for (const [low, half, tall] of [[-0.3, 0.85, 0.5], [0.2, 0.68, 0.6], [0.8, 0.8, 0.22]] as const) block(works, place, { at: [0, low, 0], half: [half, half * 0.8], tall }, P.granite, 'stone');
  }
}

function giantBase(works: Works): void {
  const { at: [x, z], turn, base: { half: [long, wide], tall } } = giant;
  const place = movedTo(onGround, x, laid, z, turn);
  for (const [low, less, high] of [[-0.4, 0, 0.75], [0.35, 0.45, tall - 0.6], [tall - 0.25, 0.12, 0.25]] as const) block(works, place, { at: [0, low, 0], half: [long - less, wide - less], tall: high }, P.granite, 'ashlar');
}

function benchesOutside(works: Works, stairs: TempleStairs): void {
  for (const { at: [x, z], low, isAlong } of seatsOf(stairs)) {
    const place = movedTo(onGround, x, low, z, isAlong ? 0 : Math.PI / 2);
    block(works, place, { at: [0, bench.tall - 0.08, 0], half: [bench.half, bench.deep], tall: 0.08 }, P.timber, 'wood');
    for (const sign of [1, -1]) block(works, place, { at: [sign * (bench.half - 0.3), 0, 0], half: [0.06, bench.deep - 0.05], tall: bench.tall - 0.08 }, P.vermilion, 'lacquer');
    block(works, place, { at: [0, bench.tall - 0.24, 0], half: [bench.half - 0.3, 0.04], tall: 0.12 }, P.vermilion, 'lacquer');
  }
}

const underRoofs: readonly { readonly place: Place; readonly at: Vec3; readonly cord: number }[] = [
  ...[1, -1].flatMap((sign) => Array.from({ length: Math.round((walk.to - walk.from) / walk.pitch) }, (_, bay) => ({ place: onGround, at: [walk.from + (bay + 0.5) * walk.pitch, court.top + walk.tall - 0.35, (sign * (walk.inner + walk.outer)) / 2] as const, cord: 0.5 }))),
  ...FOUR.map(([f, s]) => ({ place: movedTo(onGround, dance.at[0], summitLevels.dance.top + dance.floor, dance.at[1]), at: [f * (dance.half + 0.6), dance.tall - 0.4, s * (dance.half + 0.6)] as const, cord: 0.4 })),
  ...shelters.at.map(([x, z]) => ({ place: onGround, at: [x, (x > 0 ? summitLevels.frontStages : summitLevels.backStages)[0]!.top + shelters.tall - 0.35, z] as const, cord: 0.6 })),
];
export const lampFlames: readonly Vec3[] = underRoofs.map(({ place, at: [x, height, z] }) => place(x, height - 0.21, z));

const built = new WeakMap<TempleStairs['treads'], Float32Array<ArrayBuffer>>();

export function courtMasses(stairs: TempleStairs): Float32Array<ArrayBuffer> {
  const known = built.get(stairs.treads);
  if (known) return known;
  const works: Works = { data: [] };
  stairway(works, stairs);
  grounds(works, stairs);
  walks(works);
  towers(works);
  pagodaTower(works);
  stages(works);
  plinths(works);
  giantBase(works);
  for (const shrine of smallShrinesOf(stairs)) smallShrine(works, shrine);
  for (const { at, scale: size } of toriiOnStair) toriiGate(works, gatePlace(stairs, at), size);
  const masses = finished(works);
  built.set(stairs.treads, masses);
  return masses;
}

export function courtTrim(stairs: TempleStairs): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  benchesOutside(works, stairs);
  for (const { place, at, cord } of underRoofs) hangingLamp(works, place, at, cord);
  stoneGuardians(works);
  for (const level of levelsOf(stairs)) for (const run of railRuns(level)) for (const [x, height, z] of postsAlong(run)) cap(works, movedTo(onGround, x, height + rail.tall, z));
  for (const { at, scale: size } of toriiOnStair) if (size === TEMPLE.torii.greatScale) toriiRope(works, gatePlace(stairs, at), size);
  for (const shrine of smallShrinesOf(stairs)) {
    const place = shrinePlace(shrine);
    toriiRope(works, movedTo(place, shrines.gate, 0, 0), shrines.gateScale);
    strawRope(works, movedTo(place, shrines.deep + 0.28, 0, 0), shrines.half - 0.35, shrines.base + shrines.tall - 0.7, 0.12, 0.07);
    for (const side of [1, -1]) hangingLamp(works, place, [shrines.deep + 0.45, shrines.base + shrines.tall - 0.85, side * (shrines.half + 0.05)], 0.2);
  }
  for (const [x, z] of tower.at) {
    const place = movedTo(onGround, x, 0, z);
    for (let side = 0; side < 4; side++) {
      const face = movedTo(place, 0, 0, 0, (side / 2) * Math.PI);
      const out = (from: number): Place => (a, height, b) => face(from + a, height, b);
      bracketRow(works, out(tower.half - 0.35), tower.half - 0.4, tower.tall - 0.85);
      bracketRow(works, out(tower.half - 0.8), tower.half - 0.6, tower.tall + 0.72 + tower.upper - 0.45);
      for (const height of [0.3, 0.8]) stick(works, face(tower.half - 0.4, tower.tall + 0.72 + height, -tower.half + 0.4), face(tower.half - 0.4, tower.tall + 0.72 + height, tower.half - 0.4), 0.05, P.vermilion, 'lacquer', 5);
    }
  }
  const stage = movedTo(onGround, dance.at[0], summitLevels.dance.top, dance.at[1]);
  for (let side = 0; side < 4; side++) {
    const face = movedTo(stage, 0, 0, 0, (side / 2) * Math.PI);
    bracketRow(works, (a, height, b) => face(dance.half - 0.35 + a, height, b), dance.half - 0.2, dance.floor + dance.tall - 0.4);
  }
  return finished(works);
}
