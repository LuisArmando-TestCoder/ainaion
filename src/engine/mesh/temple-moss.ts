/** @central Where moss has settled on the old temple, and the meadow flowers that came up through it. Moss likes what nobody walks on and what stays damp: the feet of walls, posts, rails and lamps, the ends of the steps, and the bark of the lower roofs. `mossTufts` finds such places on the built shapes themselves, and `isHeld` makes sure the whole rim of a cushion lies on them, so none hangs over an edge, and leaves the walks, the seats, the ways and the court of the tree free. The same slow noise (`mossiness`) paints the thin moss between stones, so cushions stand where the stone is green. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3, hash3 } from '../world/noise.ts';
import { flightsOf, onTemple, seatsOf, TEMPLE, type Temple, templeTopAt, toriiOnStair } from '../world/temple.ts';
import { apartIn } from '../world/placement-rules.ts';
import { TEMPLE_FLOOR } from '../world/temple-flowers.ts';
import { summitRadius } from '../world/mount.ts';
import { courtMasses } from './temple-courts.ts';
import { matterOf, triangle, WORK_VERTEX_FLOATS, type Works } from './work-shapes.ts';

export const TEMPLE_MOSS = {
  salt: 420,
  patches: 0.42,
  settlesFrom: 0.02,
  onGround: 150,
  onRoofs: 120,
  highest: 9.5,
  reach: [0.17, 0.44],
  rises: 0.24,
  mostSunk: 0.16,
  shelter: 0.34,
  wayHalf: 2.3,
  seatRoom: 1.7,
  flowersEach: 4,
  flowerTall: [0.13, 0.32],
} as const;

const MOSS_CUSHION = { kind: 'moss cushion', size: 1 } as const;
const cushionsApart = apartIn(TEMPLE_FLOOR)(MOSS_CUSHION, MOSS_CUSHION);

export interface Tuft {
  readonly at: Vec3;
  readonly out: Vec3;
  readonly reach: number;
  readonly own: number;
}

export const mossiness = ([x, y, z]: Vec3): number => gradientNoise3(x * TEMPLE_MOSS.patches, y * TEMPLE_MOSS.patches, z * TEMPLE_MOSS.patches, TEMPLE_MOSS.salt) + 0.4 * gradientNoise3(x * TEMPLE_MOSS.patches * 3.1, y * TEMPLE_MOSS.patches * 3.1, z * TEMPLE_MOSS.patches * 3.1, TEMPLE_MOSS.salt + 1);

const chance = (a: number, b: number): number => hash3(a, b, 7, TEMPLE_MOSS.salt + 2) / 4294967296;
const inWorld = ({ foot, up, ahead, aside }: Temple, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

function isLeftAlone(temple: Temple, x: number, z: number): boolean {
  if (Math.hypot(x, z) < TEMPLE.treeRoom - 0.4) return false;
  if (x > TEMPLE.court.to && Math.abs(z) < TEMPLE_MOSS.wayHalf) return false;
  if (seatsOf(temple).some(({ at }) => Math.hypot(x - at[0], z - at[1]) < TEMPLE_MOSS.seatRoom)) return false;
  return !flightsOf.some(({ axis, edge, sign, count, deep, middle, half }) => {
    const [out, across] = axis === 'x' ? [x, z] : [z, x];
    const past = sign * (out - edge);
    return past > -1.2 && past < count * deep + 1.2 && Math.abs(across - middle) < half - 0.35;
  });
}

function isSheltered(temple: Temple, at: Vec3): boolean {
  const topAt = (x: number, z: number): number => templeTopAt(temple, normalize(inWorld(temple, [x, at[1], z]))) - summitRadius;
  const direction = normalize(inWorld(temple, at));
  const [x, z] = onTemple(temple, direction);
  const top = templeTopAt(temple, direction) - summitRadius;
  const height = distanceBetween([0, 0, 0], inWorld(temple, at)) - summitRadius;
  if (Math.abs(top - height) > 0.06 || !isLeftAlone(temple, x, z)) return false;
  const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => topAt(at[0] + a! * TEMPLE_MOSS.shelter, at[2] + b! * TEMPLE_MOSS.shelter) > top + 0.3);
  return beside || toriiOnStair.some((gate) => Math.abs(x - gate.at) < 0.7 && Math.abs(z) > 2.6);
}

const AROUND = 9;
const RINGS = [[1, -0.4], [0.82, 0.45], [0.45, 0.86], [0, 1]] as const;

function cushionPoint({ at, out, reach, own }: Tuft, ring: number, step: number): Vec3 {
  const east = normalize(cross(out, Math.abs(out[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0]));
  const [wide, high] = RINGS[ring]!;
  const turn = ((step % AROUND) / AROUND + own) * 2 * Math.PI;
  const uneven = reach * wide * (0.78 + 0.22 * Math.sin(turn * 2 + own * 30) + 0.16 * Math.sin(turn * 3 + own * 71));
  return add(at, add(scale(out, high * reach * TEMPLE_MOSS.rises), add(scale(east, Math.cos(turn) * uneven), scale(cross(out, east), Math.sin(turn) * uneven))));
}

type Faces = ReadonlyMap<string, readonly (readonly [Vec3, Vec3, Vec3])[]>;
const cellOf = (x: number, z: number): string => `${Math.floor(x / 2)} ${Math.floor(z / 2)}`;

function facesByPlace(data: Float32Array): Faces {
  const faces = new Map<string, [Vec3, Vec3, Vec3][]>();
  for (let first = 0; first < data.length; first += 3 * WORK_VERTEX_FLOATS) {
    if (Math.abs(data[first + 4]!) < 0.3) continue;
    const corners = [0, 1, 2].map((corner) => [...data.subarray(first + corner * WORK_VERTEX_FLOATS, first + corner * WORK_VERTEX_FLOATS + 3)] as unknown as Vec3) as [Vec3, Vec3, Vec3];
    const [low, high] = [Math.min, Math.max].map((most) => [0, 2].map((axis) => Math.floor(most(...corners.map((corner) => corner[axis]!)) / 2))) as [number[], number[]];
    for (let x = low[0]!; x <= high[0]!; x++) for (let z = low[1]!; z <= high[1]!; z++) {
      const key = `${x} ${z}`;
      const known = faces.get(key);
      if (known) known.push(corners);
      else faces.set(key, [corners]);
    }
  }
  return faces;
}

function liesOn(faces: Faces, [x, y, z]: Vec3): boolean {
  return (faces.get(cellOf(x, z)) ?? []).some(([a, b, c]) => {
    const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(area) < 1e-9) return false;
    const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) return false;
    const above = y - (a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
    return above < 0.004 && above > -TEMPLE_MOSS.mostSunk;
  });
}

const isHeld = (faces: Faces, tuft: Tuft): boolean => Array.from({ length: AROUND }, (_, step) => cushionPoint(tuft, 0, step)).every((point) => liesOn(faces, point));

const found = new WeakMap<Temple['treads'], readonly Tuft[]>();

export function mossTufts(temple: Temple): readonly Tuft[] {
  const known = found.get(temple.treads);
  if (known) return known;
  const data = courtMasses(temple);
  const faces = facesByPlace(data);
  const tufts: Tuft[] = [];
  const left = { ground: TEMPLE_MOSS.onGround as number, roof: TEMPLE_MOSS.onRoofs as number };
  const triangles = data.length / (3 * WORK_VERTEX_FLOATS);
  const cornerOf = (index: number, corner: number): Vec3 => data.subarray((index * 3 + corner) * WORK_VERTEX_FLOATS, (index * 3 + corner) * WORK_VERTEX_FLOATS + 3) as unknown as Vec3;
  for (let turn = 0; turn < triangles * 4 && (left.ground > 0 || left.roof > 0); turn++) {
    const index = hash3(turn, 1, 3, TEMPLE_MOSS.salt + 3) % triangles;
    if (data[index * 3 * WORK_VERTEX_FLOATS + 4]! < 0.55 || data[index * 3 * WORK_VERTEX_FLOATS + 1]! > TEMPLE_MOSS.highest) continue;
    const matter = matterOf(data[index * 3 * WORK_VERTEX_FLOATS + 9]!);
    const isRoof = matter === 'bark';
    if (left[isRoof ? 'roof' : 'ground'] <= 0 || !(isRoof || matter === 'stone' || matter === 'paving' || matter === 'planks' || matter === 'meadow')) continue;
    if (data[index * 3 * WORK_VERTEX_FLOATS + 4]! < 0.95 && !isRoof) continue;
    const [a, b, c] = [cornerOf(index, 0), cornerOf(index, 1), cornerOf(index, 2)];
    const [u, v] = [Math.sqrt(chance(turn, 1)), chance(turn, 2)];
    const at = add(scale(a, 1 - u), add(scale(b, u * (1 - v)), scale(c, u * v)));
    if (mossiness(at) < TEMPLE_MOSS.settlesFrom || tufts.some((tuft) => distanceBetween(tuft.at, at) < cushionsApart)) continue;
    if (!isRoof && !isSheltered(temple, at)) continue;
    const out = normalize(cross(sub(b, a), sub(c, a)));
    const own = chance(turn, 3);
    const reach = TEMPLE_MOSS.reach[0] + (TEMPLE_MOSS.reach[1] - TEMPLE_MOSS.reach[0]) * own ** 1.6;
    const lies = out[1] < 0 ? scale(out, -1) : out;
    if (!isHeld(faces, { at, out: lies, reach, own })) continue;
    tufts.push({ at, out: lies, reach, own });
    left[isRoof ? 'roof' : 'ground']--;
  }
  found.set(temple.treads, tufts);
  return tufts;
}

export function mossCushions(works: Works, temple: Temple): void {
  for (const tuft of mossTufts(temple)) {
    const { at, out, reach, own } = tuft;
    const place = (ring: number, step: number): Vec3 => cushionPoint(tuft, ring, step);
    const paint = [0.045 + 0.025 * own, 0.075 + 0.025 * own, 0.016] as const;
    for (let ring = 0; ring + 1 < RINGS.length; ring++) {
      for (let step = 0; step < AROUND; step++) {
        const [a, b, c, d] = [place(ring, step), place(ring, step + 1), place(ring + 1, step + 1), place(ring + 1, step)];
        for (const corners of ring + 2 < RINGS.length ? ([[a, b, c], [a, c, d]] as const) : ([[a, b, c]] as const)) {
          const middle = scale(add(corners[0], add(corners[1], corners[2])), 1 / 3);
          const face = normalize(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])));
          const way = dot(face, out) < 0 ? scale(face, -1) : face;
          triangle(works, corners, paint, 'moss', normalize(add(way, scale(sub(middle, at), 0.6 / reach))), out);
        }
      }
    }
  }
}

export interface MossFlower {
  readonly foot: Vec3;
  readonly tall: number;
}

export function mossFlowers(temple: Temple): readonly MossFlower[] {
  return mossTufts(temple).flatMap(({ at, out, reach, own }, index) => {
    const count = own < 0.14 ? 0 : 1 + Math.floor(own * TEMPLE_MOSS.flowersEach);
    const east = normalize(cross(out, Math.abs(out[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0]));
    const north = cross(out, east);
    return Array.from({ length: count }, (_, flower): MossFlower => {
      const [turn, away] = [(chance(index, flower + 10) + flower / count) * 2 * Math.PI, 0.7 * Math.sqrt(chance(index, flower + 30))];
      const lift = TEMPLE_MOSS.rises * (1 - away * away) * 0.8;
      const spot = add(at, scale(add(scale(east, Math.cos(turn) * away), add(scale(north, Math.sin(turn) * away), scale(out, lift))), reach));
      return { foot: inWorld(temple, spot), tall: TEMPLE_MOSS.flowerTall[0] + (TEMPLE_MOSS.flowerTall[1] - TEMPLE_MOSS.flowerTall[0]) * chance(index, flower + 50) };
    });
  });
}
