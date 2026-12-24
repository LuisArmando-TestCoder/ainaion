/** @central The staff glider as triangles, for any stage of its opening. The staff itself never changes; ribs, rods and cloth are laid anew by `reshape`, which is called only while it opens or shuts. A vertex holds its place, what it is made of, its normal, how freely it billows, and where it lies on its cloth or along its wood. */
import { add, cross, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { barRods, clothPoint, clothReach, CREASES, type Fan, GLIDER, inFrame, restRods, ribPoint, type Rod, type Wing, wingAt } from '../world/glider.ts';
import { along, type Loft } from '../world/loft.ts';
import { loftSurface, stitchedRings } from './solid-mesh.ts';

export const GLIDER_VERTEX_FLOATS = 12;
export const GLIDER_MATTERS = ['cloth', 'wood', 'lacquer', 'gilt', 'turquoise', 'drum'] as const;
export type GliderMatter = (typeof GLIDER_MATTERS)[number];
export const CLOTH_ROWS = 6;
export const FAN_NAMES = ['inner', 'outer', 'tail'] as const;

const ROD_SIDES = 8;
const KNOB_SIDES = 8;
const KNOB_RINGS = 5;
const PANELS_PER_FAN = 10;

interface Turnery {
  readonly matter: GliderMatter;
  readonly profile: readonly (readonly [along: number, radius: number])[];
  readonly sides?: number;
}

export const STAFF_TURNERY: readonly Turnery[] = [
  { matter: 'wood', profile: [[GLIDER.tail + 0.02, GLIDER.core], [-0.3, GLIDER.core], [0.3, GLIDER.core], [GLIDER.head - 0.06, GLIDER.core]], sides: 14 },
  { matter: 'gilt', profile: [[-1, 0.006], [-0.996, 0.017], [-0.975, 0.021], [-0.96, 0.019], [-0.955, 0.024], [-0.945, 0.024], [-0.94, 0.0185]], sides: 18 },
  { matter: 'turquoise', profile: [[-0.932, 0.021], [-0.926, 0.0265], [-0.912, 0.0265], [-0.906, 0.021]], sides: 18 },
  { matter: 'gilt', profile: [[-0.904, 0.022], [-0.898, 0.033], [-0.888, 0.0335], [-0.882, 0.03]], sides: 18 },
  { matter: 'gilt', profile: [[0.566, 0.03], [0.572, 0.0345], [0.584, 0.0345], [0.59, 0.027]], sides: 18 },
  { matter: 'turquoise', profile: [[0.59, 0.024], [0.598, 0.0285], [0.61, 0.0285], [0.618, 0.022]], sides: 18 },
  { matter: 'lacquer', profile: [[0.618, 0.0215], [0.66, 0.0205], [0.7, 0.0225]], sides: 14 },
  { matter: 'gilt', profile: [[0.7, 0.024], [0.712, 0.0385], [0.722, 0.042], [0.73, 0.039], [0.736, 0.03]], sides: 24 },
  { matter: 'drum', profile: [[0.736, 0.0315], [0.742, 0.0345], [0.85, 0.0345], [0.856, 0.0315]], sides: 28 },
  { matter: 'gilt', profile: [[0.856, 0.03], [0.862, 0.041], [0.872, 0.043], [0.884, 0.033], [0.9, 0.019], [0.906, 0.0165]], sides: 24 },
  { matter: 'turquoise', profile: [[0.905, 0.0165], [0.914, 0.0235], [0.93, 0.0265], [0.946, 0.021], [0.954, 0.012]], sides: 18 },
  { matter: 'gilt', profile: [[0.952, 0.012], [0.958, 0.0165], [0.968, 0.0145], [0.984, 0.0065], [1, 0.0015]], sides: 14 },
];

interface Builder {
  readonly put: (at: Vec3, matter: GliderMatter, normal: Vec3, billow: number, lies: readonly [number, number, number, number]) => void;
  readonly count: () => number;
}

const matterIndex = Object.fromEntries(GLIDER_MATTERS.map((name, index) => [name, index])) as Record<GliderMatter, number>;

function builderOver(out: Float32Array): Builder {
  let at = 0;
  return {
    count: () => at / GLIDER_VERTEX_FLOATS,
    put: (place, matter, normal, billow, lies) => {
      out[at] = place[0];
      out[at + 1] = place[1];
      out[at + 2] = place[2];
      out[at + 3] = matterIndex[matter];
      out[at + 4] = normal[0];
      out[at + 5] = normal[1];
      out[at + 6] = normal[2];
      out[at + 7] = billow;
      out[at + 8] = lies[0];
      out[at + 9] = lies[1];
      out[at + 10] = lies[2];
      out[at + 11] = lies[3];
      at += GLIDER_VERTEX_FLOATS;
    },
  };
}

const turneryLoft = ({ profile, sides = 12 }: Turnery): Loft => along(profile.map(([at, radius]) => ({ at: [0, 0, at], wide: radius })), sides);

const STAFF: readonly { readonly matter: GliderMatter; readonly loft: Loft; readonly surface: ReturnType<typeof loftSurface> }[] = STAFF_TURNERY.map((part) => {
  const loft = turneryLoft(part);
  return { matter: part.matter, loft, surface: loftSurface(loft) };
});

function putStaff(builder: Builder): void {
  STAFF.forEach(({ matter, surface }) => surface.points.forEach((point, index) => builder.put(point, matter, surface.normals[index]!, 0, [point[2], Math.atan2(point[1], point[0]) / (2 * Math.PI), 0, 0])));
}

interface Bar {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly wide: Vec3;
  readonly tall: Vec3;
  readonly slims: number;
  readonly matter: GliderMatter;
}

function putBar(builder: Builder, { from, to, wide, tall, slims, matter }: Bar): void {
  const run = normalize(sub(to, from));
  const reach = length(sub(to, from));
  const lies = (end: number, side: number): readonly [number, number, number, number] => [end * reach, side / ROD_SIDES, 0, 0];
  const point = (end: number, side: number, size: number): Vec3 => {
    const angle = (side / ROD_SIDES) * 2 * Math.PI;
    return add(add(mix(from, to, end), scale(wide, Math.cos(angle) * size)), scale(tall, Math.sin(angle) * size));
  };
  const outward = (side: number): Vec3 => {
    const angle = (side / ROD_SIDES) * 2 * Math.PI;
    return normalize(add(scale(wide, Math.cos(angle) / dot(wide, wide)), scale(tall, Math.sin(angle) / dot(tall, tall))));
  };
  for (const end of [0, 1]) for (let side = 0; side < ROD_SIDES; side++) builder.put(point(end, side, end === 0 ? 1 : slims), matter, outward(side), 0, lies(end, side));
  for (const end of [0, 1]) for (let side = 0; side < ROD_SIDES; side++) builder.put(point(end, side, end === 0 ? 1 : slims), matter, scale(run, end * 2 - 1), 0, lies(end, side));
}

function putKnob(builder: Builder, at: Vec3, radius: number, matter: GliderMatter): void {
  for (let ring = 0; ring < KNOB_RINGS; ring++) {
    const tilt = (ring / (KNOB_RINGS - 1)) * Math.PI;
    for (let side = 0; side < KNOB_SIDES; side++) {
      const turn = (side / KNOB_SIDES) * 2 * Math.PI;
      const normal: Vec3 = [Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)];
      builder.put(add(at, scale(normal, radius)), matter, normal, 0, [0, 0, 0, 0]);
    }
  }
}

const SLAT = { wide: 0.0077, tall: 0.003, armWide: 0.0095, armTall: 0.0075, innerWide: 0.0045, innerTall: 0.003, under: 0.004 } as const;

function putRib(builder: Builder, fan: Fan, rib: number): void {
  const { angle, length: reach, roll } = fan.ribs[rib]!;
  const isArm = fan.name === 'inner' && rib === fan.ribs.length - 1;
  const [root, tip] = [ribPoint(fan, rib, 0), ribPoint(fan, rib, reach)];
  const run = normalize(sub(tip, root));
  const openUp = normalize(sub(inFrame(fan, 0, 1, 0), inFrame(fan, 0, 0, 0)));
  const rolledUp: Vec3 = [fan.side * Math.sin(roll), Math.cos(roll), 0];
  const facing = mix(openUp, rolledUp, fan.rolled);
  const up = normalize(sub(facing, scale(run, dot(facing, run))));
  const across = cross(up, run);
  const grown = 1 - fan.rolled;
  const [wide, tall] = isArm ? [SLAT.wide + (SLAT.armWide - SLAT.wide) * grown, SLAT.tall + (SLAT.armTall - SLAT.tall) * grown] : fan.name === 'outer' ? [SLAT.wide, SLAT.tall] : [SLAT.innerWide * (fan.name === 'tail' ? 0.6 : 1), SLAT.innerTall * (fan.name === 'tail' ? 0.7 : 1)];
  const sunk = scale(up, -(SLAT.under + tall) * grown);
  const isOuterMost = isArm || (fan.name === 'outer' && rib === fan.ribs.length - 1);
  putBar(builder, { from: add(root, sunk), to: add(tip, sunk), wide: scale(across, wide), tall: scale(up, tall), slims: isArm ? 0.8 : 1 - 0.35 * grown, matter: isOuterMost || angle < 0 ? 'lacquer' : 'wood' });
}

function putCloth(builder: Builder, fan: Fan): void {
  const fanAt = FAN_NAMES.indexOf(fan.name) * PANELS_PER_FAN;
  const taut = 1 - fan.rolled;
  const shares = Array.from({ length: CLOTH_ROWS }, (_, row) => 0.012 + 0.988 * (row / (CLOTH_ROWS - 1)));
  for (let panel = 0; panel < fan.ribs.length - 1; panel++) {
    const grid = Array.from({ length: CREASES + 1 }, (_, crease) => shares.map((share) => clothPoint(fan, panel, crease, share)));
    const reaches = Array.from({ length: CREASES + 1 }, (_, crease) => clothReach(fan, panel, crease));
    for (let crease = 0; crease < CREASES; crease++) {
      const [near, far] = [grid[crease]!, grid[crease + 1]!];
      const last = CLOTH_ROWS - 1;
      const face = scale(cross(sub(near[last]!, near[0]!), sub(far[last]!, near[0]!)), fan.side * (fan.name === 'tail' ? 1 : 1));
      const size = length(face);
      const normal: Vec3 = size > 1e-7 ? scale(face, 1 / size) : [0, 1, 0];
      for (let row = 0; row < CLOTH_ROWS; row++) {
        for (const [points, at] of [[near, crease], [far, crease + 1]] as const) {
          const across = at / CREASES;
          const share = shares[row]!;
          builder.put(points[row]!, 'cloth', normal, taut * Math.sin(Math.PI * across) * share, [share * reaches[at]!, across, fanAt + panel, share]);
        }
      }
    }
  }
}

const BAR_RODS = 4;
const REST_RODS = 3;
const knobsOf = (bars: readonly Rod[], rests: readonly Rod[], wings: readonly Wing[]): readonly (readonly [Vec3, number])[] => [
  [bars[0]!.to, bars[1]!.thick * 1.7],
  [bars[2]!.to, bars[3]!.thick * 1.7],
  [rests[1]!.to, rests[1]!.thick * 1.5],
  [rests[2]!.to, rests[2]!.thick * 1.5],
  ...wings.map(({ inner }) => {
    const wrist = ribPoint(inner, inner.ribs.length - 1, GLIDER.arm);
    return [add(wrist, [0, -0.008 * (1 - inner.rolled), 0]), 0.0075 + 0.0085 * (1 - inner.rolled)] as const;
  }),
];

function putRod(builder: Builder, { from, to, thick }: Rod, matter: GliderMatter): void {
  const run = normalize(sub(to, from));
  const aside = normalize(cross(run, Math.abs(run[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
  putBar(builder, { from, to, wide: scale(aside, thick), tall: scale(cross(aside, run), thick), slims: 1, matter });
}

function putMoving(builder: Builder, spread: number): void {
  const wings = [wingAt(spread, 1), wingAt(spread, -1)];
  wings.forEach(({ inner, outer, tail }) => [inner, outer, tail].forEach((fan) => {
    fan.ribs.forEach((_, rib) => putRib(builder, fan, rib));
    putCloth(builder, fan);
  }));
  const [bars, rests] = [barRods(spread), restRods(spread)];
  bars.forEach((rod, index) => putRod(builder, rod, index % 2 === 0 ? 'wood' : 'lacquer'));
  rests.forEach((rod, index) => putRod(builder, rod, index === 0 ? 'wood' : 'lacquer'));
  knobsOf(bars, rests, wings).forEach(([at, radius]) => putKnob(builder, at, radius, 'gilt'));
}

function gliderIndices(): Uint32Array {
  const indices: number[] = [];
  let first = 0;
  STAFF.forEach(({ loft }) => {
    indices.push(...stitchedRings(loft, first));
    first += loft.rings.length * loft.sides;
  });
  const bar = (): void => {
    for (let side = 0; side < ROD_SIDES; side++) {
      const next = (side + 1) % ROD_SIDES;
      indices.push(first + side, first + next, first + ROD_SIDES + next, first + side, first + ROD_SIDES + next, first + ROD_SIDES + side);
    }
    for (const end of [2, 3]) for (let side = 1; side < ROD_SIDES - 1; side++) indices.push(first + end * ROD_SIDES, first + end * ROD_SIDES + side, first + end * ROD_SIDES + side + 1);
    first += 4 * ROD_SIDES;
  };
  const cloth = (): void => {
    for (let crease = 0; crease < CREASES; crease++) {
      for (let row = 0; row < CLOTH_ROWS - 1; row++) {
        const at = first + row * 2;
        indices.push(at, at + 1, at + 3, at, at + 3, at + 2);
      }
      first += CLOTH_ROWS * 2;
    }
  };
  const fans = [GLIDER.innerRibs.length, GLIDER.outerRibs.length, GLIDER.tailFan.ribs.length];
  for (let wing = 0; wing < 2; wing++) {
    fans.forEach((ribs) => {
      for (let rib = 0; rib < ribs; rib++) bar();
      for (let panel = 0; panel < ribs - 1; panel++) cloth();
    });
  }
  for (let rod = 0; rod < BAR_RODS + REST_RODS; rod++) bar();
  for (let knob = 0; knob < 6; knob++) {
    for (let ring = 0; ring < KNOB_RINGS - 1; ring++) {
      for (let side = 0; side < KNOB_SIDES; side++) {
        const next = (side + 1) % KNOB_SIDES;
        const [a, b, c, d] = [ring * KNOB_SIDES + side, ring * KNOB_SIDES + next, (ring + 1) * KNOB_SIDES + side, (ring + 1) * KNOB_SIDES + next].map((corner) => first + corner) as [number, number, number, number];
        indices.push(a, b, d, a, d, c);
      }
    }
    first += KNOB_RINGS * KNOB_SIDES;
  }
  return new Uint32Array(indices);
}

export interface GliderShape {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly indices: Uint32Array;
  readonly reshape: (spread: number) => void;
}

export function createGliderShape(spread = 0): GliderShape {
  const indices = gliderIndices();
  const count = indices.reduce((most, index) => Math.max(most, index), 0) + 1;
  const vertices = new Float32Array(count * GLIDER_VERTEX_FLOATS);
  const reshape = (next: number): void => {
    const builder = builderOver(vertices);
    putStaff(builder);
    putMoving(builder, next);
  };
  reshape(spread);
  return { vertices, indices, reshape };
}
