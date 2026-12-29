/** @central The roots one sees as roots, grown over the stone as tapering tubes. Crawlers start on steep walls, follow the stone downward and branch; where the wall falls back they let go and hang. Spans reach from one wall of a crack to the other and sag. Frames of twisted roots stand along the galleries like the timber of a mine. Rootlets hang from every roof. Both ends of a span lie deep in stone, and stone that the skin leaves out holds nothing. They start only from the heart of the land, so what happens at its rim does not stir them, and no tile holds more than may be drawn. They are only drawn, never walked on, so they keep to steep stone, to roofs, and to heights nobody stands at. */
import { standsInHotel } from '../../world/hotel/hotel-hollow.ts';
import type { Patient } from '../../math/patience.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { ROOT_STONE, type RootShape } from '../../world/roots/root-shape.ts';
import { roomHolding } from '../../world/roots/rooms.ts';
import type { RootSolid } from './root-mesh.ts';

export const ROOT_STRANDS = {
  seed: 733,
  tile: 24,
  most: 18000,
  crawl: { count: 1500, girth: [0.18, 1.5], steps: [18, 58], step: 1.25, swells: 5, falls: 0.42, wanders: 0.55, steepest: 0.45, branches: 0.13, forks: 2, lets: 1.1, hangs: 5 },
  span: { count: 1550, girth: [0.08, 0.95], metres: [5, 60], sags: 0.13, sways: 0.075, pieces: 11, flares: 1.45, over: 3.2 },
  frame: { looksAtEach: 23, every: 6.5, girth: [0.13, 0.22], strands: 3, pieces: 16, most: 6.2, twist: 0.2, from: -0.62 },
  rootlet: { count: 9000, girth: [0.018, 0.055], metres: [0.5, 3.4], pieces: 4, over: 2.3 },
  drawn: { cell: 2, within: 1.9 },
  buried: { over: 1.25, step: 0.3, most: 4 },
  clear: { rooms: 1.5, rift: 13 },
} as const;

export interface StrandTile {
  readonly centre: Vec3;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
}

export interface Strands {
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint32Array<ArrayBuffer>;
  readonly tiles: readonly StrandTile[];
}

export interface Strand {
  readonly points: readonly Vec3[];
  readonly girths: readonly number[];
  readonly sides: number;
}

const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;
const FLOATS = 5;
const BARE = [255, 255, 0, 0] as const;

function nearAnyOf(places: readonly Vec3[]): (place: Vec3) => boolean {
  const { cell, within } = ROOT_STRANDS.drawn;
  const cells = new Map<string, Vec3[]>();
  for (const place of places) {
    const key = place.map((metres) => Math.floor(metres / cell)).join();
    const kept = cells.get(key);
    if (kept) kept.push(place);
    else cells.set(key, [place]);
  }
  return (place) => {
    const [i, j, k] = place.map((metres) => Math.floor(metres / cell)) as [number, number, number];
    for (const x of [i, i - 1, i + 1]) for (const y of [j, j - 1, j + 1]) for (const z of [k, k - 1, k + 1]) {
      if (cells.get(`${x},${y},${z}`)?.some((drawn) => distanceBetween(drawn, place) < within)) return true;
    }
    return false;
  };
}

export function* strandsOver({ stone, plan }: RootShape, { corners, normals, triangles }: RootSolid): Patient<readonly Strand[]> {
  const dice = diceOf(ROOT_STRANDS.seed, 5);
  const strands: Strand[] = [];
  const at = ([x, y, z]: Vec3): number => stone(x, y, z);
  const outward = (p: Vec3): Vec3 => {
    const e = 0.35;
    const here = at(p);
    const slope: Vec3 = [here - stone(p[0] + e, p[1], p[2]), here - stone(p[0], p[1] + e, p[2]), here - stone(p[0], p[1], p[2] + e)];
    return length(slope) < 1e-6 ? [0, 1, 0] : normalize(slope);
  };
  const isClear = (p: Vec3): boolean => !standsInHotel(p) && Math.hypot(p[0], p[1], p[2] - 2) > ROOT_STRANDS.clear.rift && Math.hypot(p[0] - plan.pass[0], p[2] - plan.pass[2]) > ROOT_STRANDS.clear.rift && !roomHolding(plan.rooms, p, ROOT_STRANDS.clear.rooms);
  const isNear = (p: Vec3): boolean => p.every((metres, axis) => metres > ROOT_STONE.core.min[axis]! && metres < ROOT_STONE.core.max[axis]!);
  const placeOf = (corner: number): Vec3 => [corners[corner]!, corners[corner + 1]!, corners[corner + 2]!];
  const heart = [...new Set(triangles)].map((corner) => corner * 3).filter((corner) => isNear(placeOf(corner)) && !standsInHotel(placeOf(corner))).sort((one, other) => one - other);
  const isByDrawnStone = nearAnyOf(heart.map(placeOf));
  const buriedFrom = (from: Vec3, way: Vec3, girth: number): Vec3 | undefined => {
    const { over, step, most } = ROOT_STRANDS.buried;
    if (!isByDrawnStone(from)) return undefined;
    for (let metres = step; metres < most; metres += step) {
      const place = add(from, scale(way, metres));
      if (at(place) > girth * over) return place;
    }
    return undefined;
  };
  const seedWhere = (fits: (normal: Vec3, place: Vec3) => boolean): { place: Vec3; normal: Vec3 } | undefined => {
    for (let tries = 0; tries < 60; tries++) {
      const corner = heart[Math.floor(dice() * heart.length)]!;
      const place = placeOf(corner);
      const normal: Vec3 = [normals[corner]!, normals[corner + 1]!, normals[corner + 2]!];
      if (fits(normal, place) && isClear(place)) return { place, normal };
    }
    return undefined;
  };
  const airAlong = (from: Vec3, way: Vec3, most: number): number => {
    let metres = 0.8;
    while (metres < most) {
      const free = -at(add(from, scale(way, metres)));
      if (free < 0.05) return metres;
      metres += Math.max(0.35, free * 0.7);
    }
    return Infinity;
  };

  const crawl = (from: Vec3, toward: Vec3, girth: number, steps: number, forks: number): void => {
    const { step, falls, wanders, steepest, branches, lets, hangs, swells } = ROOT_STRANDS.crawl;
    const points: Vec3[] = [];
    let [p, way]: [Vec3, Vec3] = [from, toward];
    let loose = 0;
    for (let index = 0; index < steps && loose <= hangs; index++) {
      const normal = outward(p);
      const off = -at(p);
      if (loose > 0 || off > lets) {
        loose++;
        way = normalize(add(scale(way, 0.55), [0.25 * (dice() - 0.5), -0.6, 0.25 * (dice() - 0.5)]));
        if (loose > 1 && off < 0) break;
      } else {
        if (normal[1] > steepest) break;
        p = sub(p, scale(normal, (off + girth * 0.25) * 0.9));
        if (!isByDrawnStone(p)) break;
        const wander: Vec3 = [dice() - 0.5, (dice() - 0.5) * 0.7, dice() - 0.5];
        const pulled = add(add(way, [0, -falls, 0]), scale(wander, wanders * 2));
        way = normalize(sub(pulled, scale(normal, dot(pulled, normal))));
        if (forks > 0 && index > 3 && dice() < branches) crawl(p, normalize(add(way, scale(cross(normal, way), dice() < 0.5 ? 0.9 : -0.9))), girth * 0.62, Math.floor(steps * 0.55), forks - 1);
      }
      if (!isClear(p)) break;
      points.push(p);
      p = add(p, scale(way, step));
    }
    if (points.length < 4) return;
    strands.push({ points, girths: points.map((_, index) => girth * (0.2 + 0.8 * Math.min(1, index / swells)) * (1 - 0.94 * (index / (points.length - 1)) ** 1.4)), sides: girth > 0.2 ? 6 : 4 });
  };
  const { crawl: crawls, span, frame, rootlet } = ROOT_STRANDS;
  for (let index = 0; index < crawls.count; index++) {
    const seed = seedWhere((normal, place) => Math.abs(normal[1]) < 0.4 && place[1] < 160);
    if (seed) crawl(seed.place, normalize([dice() - 0.5, -0.8, dice() - 0.5]), between(crawls.girth, dice() ** 2.4), Math.floor(between(crawls.steps, dice())), crawls.forks);
    if (index % 40 === 0) yield;
  }
  for (let index = 0; index < span.count; index++) {
    const seed = seedWhere((normal, place) => Math.abs(normal[1]) < 0.35 && place[1] < 120);
    if (!seed) continue;
    const way = normalize(add(seed.normal, [0.5 * (dice() - 0.5), 0.7 * (dice() - 0.5), 0.5 * (dice() - 0.5)]));
    const metres = airAlong(seed.place, way, span.metres[1]);
    if (metres < span.metres[0] || metres === Infinity) continue;
    const middle = add(seed.place, scale(way, metres / 2));
    const sag = metres * span.sags * (0.4 + dice());
    if (airAlong(middle, [0, -1, 0], span.over + sag) < span.over + sag) continue;
    const girth = between(span.girth, dice() ** 2);
    const [start, end] = [buriedFrom(seed.place, scale(way, -1), girth * span.flares), buriedFrom(add(seed.place, scale(way, metres)), way, girth * span.flares)];
    if (!start || !end) continue;
    const aside = normalize(cross(way, [0.1, 1, 0.2]));
    const [sway, turns] = [metres * span.sways * (dice() - 0.5) * 2, 1 + dice() * 1.6];
    const points = Array.from({ length: span.pieces + 1 }, (_, piece): Vec3 => {
      const share = piece / span.pieces;
      return add(share === 0 ? start : share === 1 ? end : add(seed.place, scale(way, metres * share)), add(scale(aside, sway * Math.sin(share * Math.PI * turns) * 4 * share * (1 - share)), [0, -sag * 4 * share * (1 - share), 0]));
    });
    strands.push({ points, girths: points.map((_, piece) => girth * (0.55 + (span.flares - 0.55) * Math.abs(2 * piece / span.pieces - 1) ** 2)), sides: 5 });
    if (index % 40 === 0) yield;
  }
  const seen = new Set<string>();
  for (let index = 0; index < heart.length; index += frame.looksAtEach) {
    const corner = heart[index]!;
    const roof = placeOf(corner);
    if (index % (frame.looksAtEach * 512) === 0) yield;
    if (normals[corner + 1]! > -0.8) continue;
    const { every, girth, strands: plies, pieces, most, twist, from } = frame;
    for (const axis of [0, 2] as const) {
      const row = Math.round(roof[axis] / every);
      const middle: Vec3 = axis === 0 ? [row * every, roof[1] - 2.2, roof[2]] : [roof[0], roof[1] - 2.2, row * every];
      const name = [axis, row, ...middle.map((metres) => Math.round(metres / 5))].join();
      if (seen.has(name) || at(middle) > -1.2 || !isClear(middle)) continue;
      const along: Vec3 = axis === 0 ? [1, 0, 0] : [0, 0, 1];
      const aside: Vec3 = axis === 0 ? [0, 0, 1] : [1, 0, 0];
      const reaches = Array.from({ length: pieces + 1 }, (_, piece) => {
        const turn = from + (Math.PI - 2 * from) * (piece / pieces);
        const way = add(scale(aside, Math.cos(turn)), [0, Math.sin(turn), 0]);
        return { way, metres: airAlong(middle, way, most) };
      });
      if (reaches.some(({ way, metres }) => metres > most || !isByDrawnStone(add(middle, scale(way, metres)))) || airAlong(middle, along, 5) < 5 || airAlong(middle, scale(along, -1), 5) < 5) continue;
      for (const row of [-1, 0, 1]) for (const height of [-1, 0, 1]) for (const shift of [-1, 0, 1]) seen.add([axis, Math.round(roof[axis] / every), ...middle.map((metres, which) => Math.round(metres / 5) + (which === axis ? 0 : which === 1 ? height : row + shift))].join());
      for (let ply = 0; ply < plies; ply++) {
        const own = between(girth, dice());
        const phase = (ply / plies) * 2 * Math.PI;
        const points = reaches.map(({ way, metres }, piece) => add(add(middle, scale(way, metres - own * 0.7 + twist * 0.5 * Math.sin(piece * 0.8 + phase))), scale(along, twist * Math.cos(piece * 0.8 + phase))));
        strands.push({ points, girths: points.map((_, piece) => own * (0.8 + 0.5 * Math.abs(2 * piece / pieces - 1))), sides: 5 });
      }
    }
  }
  for (let index = 0; index < rootlet.count; index++) {
    const seed = seedWhere((normal, place) => normal[1] < -0.55 && place[1] < 120);
    if (!seed) continue;
    const free = airAlong(seed.place, [0, -1, 0], 12);
    const long = Math.min(between(rootlet.metres, dice() ** 2), free - rootlet.over);
    if (long < 0.4) continue;
    const drift: Vec3 = [(dice() - 0.5) * 0.35, 0, (dice() - 0.5) * 0.35];
    const girth = between(rootlet.girth, dice() ** 2);
    const points = Array.from({ length: rootlet.pieces + 1 }, (_, piece): Vec3 => {
      const share = piece / rootlet.pieces;
      return add(seed.place, add([0, 0.2 - long * share, 0], scale(drift, long * share * share + 0.12 * Math.sin(piece * 2.1 + index))));
    });
    strands.push({ points, girths: points.map((_, piece) => girth * (1 - 0.8 * (piece / rootlet.pieces))), sides: 3 });
    if (index % 200 === 0) yield;
  }
  return strands;
}

export function* growStrandsPatiently(shape: RootShape, solid: RootSolid): Patient<Strands> {
  return yield* tubed(yield* strandsOver(shape, solid), ([x, y, z]) => Math.max(0, Math.min(1, -shape.stone(x, y, z) / 3)));
}

const drawnPoints = ({ points, sides }: Strand): number => (points.length - 1) * sides * 6;

function uncrowded(strands: readonly Strand[]): readonly (readonly Strand[])[] {
  const { tile, most } = ROOT_STRANDS;
  const groups = new Map<string, { readonly held: Strand[]; drawn: number }>();
  for (const strand of strands) {
    const key = strand.points[Math.floor(strand.points.length / 2)]!.map((place) => Math.floor(place / tile)).join();
    const group = groups.get(key) ?? { held: [], drawn: 0 };
    groups.set(key, group);
    if (group.drawn + drawnPoints(strand) > most) continue;
    group.held.push(strand);
    group.drawn += drawnPoints(strand);
  }
  return [...groups.values()].map(({ held }) => held);
}

function* tubed(grown: readonly Strand[], openAt: (p: Vec3) => number): Patient<Strands> {
  const groups = uncrowded(grown);
  const strands = groups.flat();
  const corners = strands.reduce((sum, { points, sides }) => sum + points.length * sides, 0);
  const vertices = new ArrayBuffer(corners * FLOATS * 4);
  const [metres, signed, shares] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices)];
  const triangles = new Uint32Array(strands.reduce((sum, strand) => sum + drawnPoints(strand), 0));
  const tiles: StrandTile[] = [];
  let [vertex, index] = [0, 0];
  for (const group of groups) {
    const first = index;
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const { points, girths, sides } of group) {
      let right: Vec3 = [1, 0, 0];
      points.forEach((point, piece) => {
        const way = normalize(sub(points[Math.min(points.length - 1, piece + 1)]!, points[Math.max(0, piece - 1)]!));
        const flat = sub(right, scale(way, dot(right, way)));
        right = normalize(length(flat) > 0.05 ? flat : cross(way, [0, 0, 1]));
        const over = cross(way, right);
        const open = 0.35 + 0.65 * openAt(point);
        point.forEach((place, axis) => {
          low[axis] = Math.min(low[axis]!, place);
          high[axis] = Math.max(high[axis]!, place);
        });
        for (let side = 0; side < sides; side++, vertex++) {
          const turn = (side / sides) * 2 * Math.PI;
          const out = add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn)));
          metres.set(add(point, scale(out, girths[piece]!)), vertex * FLOATS);
          signed.set([...out, open * 2 - 1].map((share) => Math.round(share * 127)), vertex * FLOATS * 4 + 12);
          shares.set(BARE, vertex * FLOATS * 4 + 16);
          if (piece === 0) continue;
          const [here, next] = [vertex, vertex - side + ((side + 1) % sides)];
          triangles.set([here - sides, next - sides, here, here, next - sides, next], index);
          index += 6;
        }
      });
    }
    const centre: Vec3 = [(low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2, (low[2]! + high[2]!) / 2];
    tiles.push({ centre, radius: Math.hypot(high[0]! - centre[0], high[1]! - centre[1], high[2]! - centre[2]) + 0.6, first, count: index - first });
    yield;
  }
  return { vertices, triangles, tiles };
}
