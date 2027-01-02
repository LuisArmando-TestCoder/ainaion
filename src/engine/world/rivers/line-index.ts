/** @central Finds the nearest stretch of many winding lines, once for the CPU and once for the graphics card. The lines are cut into short bundles, each inside a circle, and neighbouring circles share a wider one, so a place far from all of them asks only a few circles. Whoever asks on the card only how far the line is asks `metresFrom`, which carries that one number through its loops; `near` carries which piece it found and reads the numbers of the line when the search is over, and `means` walks the pieces once more. One search that answered everything made an Apple card lose the place and the slope of points wherever rock ran out into grass, and water mirrored those points as black blocks. A point carries as many numbers as its owner likes; the first two say where it lies, and the numbers between two points are blended. `takenOff` names a number that shortens the distance, so the edge of a wide river can count and not its middle. `means` are the averages of two of the numbers over every stretch nearby, the nearest counting most: unlike the nearest itself they never jump. The card reads the circles and the points as rows of four numbers from a buffer of its own (LINE_ROWS says where it is bound): written into the shaders as constants, they made some too heavy to build. */
import { keptByPlace } from '../../math/kept-by-place.ts';
import type { Flat } from '../woodland/stream.ts';

export const LINE_INDEX = { bundle: 12, family: 8, cellMetres: 32, closest: 0.5 } as const;

export const LINE_ROWS = { River: 19, Trail: 20 } as const;

export type LinePoint = readonly [x: number, z: number, a: number, b: number, c: number, d: number, e: number, g: number];

export interface NearLine {
  readonly metres: number;
  readonly at: LinePoint;
  readonly along: Flat;
  readonly means: Flat;
}

export interface LineFields {
  readonly takenOff?: 3;
  readonly means: readonly [2, 7];
}

export interface LineIndex {
  readonly near: (x: number, z: number) => NearLine | undefined;
  readonly wgsl: string;
  readonly rows: Float32Array<ArrayBuffer>;
}

interface Bundle {
  readonly first: number;
  readonly count: number;
  readonly middle: Flat;
  readonly reach: number;
}

const PACKED = 64;

function roundAll(held: readonly Bundle[], first: number): Bundle {
  const middle: Flat = [held.reduce((sum, { middle: [x] }) => sum + x, 0) / held.length, held.reduce((sum, { middle: [, z] }) => sum + z, 0) / held.length];
  return { first, count: held.length, middle, reach: Math.max(...held.map((one) => Math.hypot(one.middle[0] - middle[0], one.middle[1] - middle[1]) + one.reach)) };
}

export function lineIndexOf(name: keyof typeof LINE_ROWS, lines: readonly (readonly LinePoint[])[], within: number, widest: (point: LinePoint) => number, { takenOff: off, means }: LineFields): LineIndex {
  const points = lines.flat();
  let laid = 0;
  const bundles = lines.flatMap((line): readonly Bundle[] => {
    const start = laid;
    laid += line.length;
    return Array.from({ length: Math.ceil((line.length - 1) / LINE_INDEX.bundle) }, (_, index): Bundle => {
      const from = index * LINE_INDEX.bundle;
      const held = line.slice(from, from + LINE_INDEX.bundle + 1);
      const middle: Flat = [held.reduce((sum, [x]) => sum + x, 0) / held.length, held.reduce((sum, [, z]) => sum + z, 0) / held.length];
      return { first: start + from, count: held.length - 1, middle, reach: within + Math.max(...held.map((point) => Math.hypot(point[0] - middle[0], point[1] - middle[1]) + widest(point))) };
    });
  });
  const weightOf = (metres: number, long: number): number => (long * Math.max(0, 1 - metres / within) ** 2) / Math.max(metres, LINE_INDEX.closest) ** 3;

  const cells = new Map<number, readonly Bundle[]>();
  const bundlesAround = (x: number, z: number): readonly Bundle[] => {
    const [column, row] = [Math.floor(x / LINE_INDEX.cellMetres), Math.floor(z / LINE_INDEX.cellMetres)];
    const key = column * 92821 + row;
    const known = cells.get(key);
    if (known) return known;
    const [midX, midZ] = [(column + 0.5) * LINE_INDEX.cellMetres, (row + 0.5) * LINE_INDEX.cellMetres];
    const around = bundles.filter(({ middle, reach }) => Math.hypot(midX - middle[0], midZ - middle[1]) < reach + LINE_INDEX.cellMetres * Math.SQRT1_2);
    cells.set(key, around);
    return around;
  };

  const near = keptByPlace((x: number, z: number): NearLine | undefined => {
    let [nearest, piece, along] = [Infinity, -1, 0];
    let [whole, one, other] = [0, 0, 0];
    for (const { first, count, middle, reach } of bundlesAround(x, z)) {
      if ((x - middle[0]) ** 2 + (z - middle[1]) ** 2 > reach * reach) continue;
      for (let index = first; index < first + count; index++) {
        const [from, to] = [points[index]!, points[index + 1]!];
        const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
        const long = Math.max(dx * dx + dz * dz, 1e-9);
        const share = Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[1]) * dz) / long));
        const blended = (field: number): number => from[field]! + (to[field]! - from[field]!) * share;
        const metres = Math.hypot(x - from[0] - dx * share, z - from[1] - dz * share) - (off === undefined ? 0 : blended(off));
        const weight = metres < within ? weightOf(metres, Math.sqrt(long)) : 0;
        whole += weight;
        one += weight * blended(means[0]);
        other += weight * blended(means[1]);
        if (metres < nearest) [nearest, piece, along] = [metres, index, share];
      }
    }
    if (nearest >= within) return undefined;
    const [from, to] = [points[piece]!, points[piece + 1]!];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return {
      metres: nearest,
      at: from.map((value, field) => value + (to[field]! - value) * along) as unknown as LinePoint,
      along: [(to[0] - from[0]) / long, (to[1] - from[1]) / long],
      means: [one / whole, other / whole],
    };
  });

  const circleRow = ({ first, count, middle, reach }: Bundle): readonly number[] => [...middle, reach, first + count / PACKED];
  const families = Array.from({ length: Math.ceil(bundles.length / LINE_INDEX.family) }, (_, index) => roundAll(bundles.slice(index * LINE_INDEX.family, (index + 1) * LINE_INDEX.family), index * LINE_INDEX.family));
  const rows = new Float32Array([...families.flatMap(circleRow), ...bundles.flatMap(circleRow), ...points.flat()]);
  const [circlesFrom, pointsFrom] = [families.length, families.length + bundles.length];
  const blended = (field: number): string => `mix(rowsOf${name}[at + ${Math.floor(field / 4)}u][${field % 4}], rowsOf${name}[at + ${2 + Math.floor(field / 4)}u][${field % 4}], share)`;
  const walkedWgsl = (visit: string): string => `
  for (var family = 0u; family < ${families.length}u; family++) {
    let all = rowsOf${name}[family];
    let away = place - all.xy;
    if (dot(away, away) > all.z * all.z) {
      continue;
    }
    let eldest = u32(floor(all.w));
    for (var circle = eldest; circle < eldest + min(u32(round(fract(all.w) * ${PACKED}.0)), ${PACKED}u); circle++) {
      let held = rowsOf${name}[${circlesFrom}u + circle];
      let off = place - held.xy;
      if (dot(off, off) > held.z * held.z) {
        continue;
      }
      let start = u32(floor(held.w));
      for (var piece = start; piece < start + min(u32(round(fract(held.w) * ${PACKED}.0)), ${PACKED}u); piece++) {
        let at = ${pointsFrom}u + piece * 2u;
        let origin = rowsOf${name}[at];
        let ahead = rowsOf${name}[at + 2u];
        let way = ahead.xy - origin.xy;
        let share = clamp(dot(place - origin.xy, way) / max(dot(way, way), 1e-9), 0.0, 1.0);
        let metres = distance(place, origin.xy + way * share)${off === undefined ? '' : ` - mix(origin[${off}], ahead[${off}], share)`};
        ${visit}
      }
    }
  }`;
  const wgsl = `
struct Found${name} { metres: f32, share: f32, at: u32 }
struct Near${name} { metres: f32, first: vec4f, second: vec4f }

@group(0) @binding(${LINE_ROWS[name]}) var<storage, read> rowsOf${name}: array<vec4f>;

fn metresFrom${name}(place: vec2f) -> f32 {
  var least = 1e6;${walkedWgsl('least = min(least, metres);')}
  return least;
}

fn found${name}(place: vec2f) -> Found${name} {
  var found = Found${name}(1e6, 0.0, ${pointsFrom}u);${walkedWgsl(`if (metres < found.metres) {
          found = Found${name}(metres, share, at);
        }`)}
  return found;
}

fn near${name}(place: vec2f) -> Near${name} {
  let found = found${name}(place);
  let first = mix(rowsOf${name}[found.at], rowsOf${name}[found.at + 2u], found.share);
  return Near${name}(found.metres, first, mix(rowsOf${name}[found.at + 1u], rowsOf${name}[found.at + 3u], found.share));
}

fn means${name}(place: vec2f) -> vec2f {
  var sum = vec3f(0.0);${walkedWgsl(`let faded = max(1.0 - metres / ${within.toFixed(1)}, 0.0);
        let close = max(metres, ${LINE_INDEX.closest.toFixed(1)});
        sum += vec3f(1.0, ${blended(means[0])}, ${blended(means[1])}) * length(way) * faded * faded / (close * close * close);`)}
  return sum.yz / max(sum.x, 1e-9);
}
`;
  return { near, wgsl, rows };
}
