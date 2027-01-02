/** @central The rowing boat as triangles. The planks lap over each other, each one its own strip with its own lower edge, outside and in; everything else comes from the lofts in world/rowboat.ts, and what people sit and step on is worn like any other stick (engine/mappings/geometry/sawn-form.ts). Each level of BOAT_DETAIL leaves out only what is lost in a pixel where it takes over: `allowed` is how far a surface may move, `courses` how many planks are drawn as one. What lies over something else for an eye inside the boat is laid first, and the outside of the hull last, so the card hardly paints anything twice. A vertex holds its place, its paint and the number of its part (the same in every level, since its years are read from it), its normal, how open to the sky it is, where it lies in the grain of its wood (across, through and along it, in metres) and how worn that part is. */
import { type LaidStick, WORN_STICK, wornStick } from '../mappings/geometry/index.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { BOAT_PAINTS, floorboardAt, insideAt, keelAt, OAR_PARTS, ROWBOAT, ROWBOAT_FITTINGS, sectionPoint, sheerAt, TRANSOM, type BoatPaint, type BoatPart, type SeatBoard } from '../world/rowboat.ts';
import { HOVERBOARD_PARTS } from '../world/hoverboard.ts';
import type { Ring } from '../world/loft.ts';
import { coarseLoft } from './coarse-loft.ts';
import type { SolidMesh } from './solid-mesh.ts';
import { loftSurface, stitchedRings } from './solid-mesh.ts';

export const BOAT_VERTEX_FLOATS = 12;
export const PARTS_APART = 16;

const PAINT_NAMES = Object.keys(BOAT_PAINTS) as BoatPaint[];

export const BOAT_DETAIL = {
  close: { stations: 26, courses: 1, acrossPlank: 2, hasLaps: true, isWorn: true, allowed: 0, leaves: [] },
  near: { stations: 16, courses: 1, acrossPlank: 1, hasLaps: true, isWorn: false, allowed: 0.0022, leaves: [] },
  far: { stations: 9, courses: 1, acrossPlank: 1, hasLaps: false, isWorn: false, allowed: 0.009, leaves: ['bronze', 'cedar'] },
  afar: { stations: 5, courses: 3, acrossPlank: 1, hasLaps: false, isWorn: false, allowed: 0.03, leaves: ['bronze', 'cedar', 'floor'] },
} as const satisfies Record<string, { readonly stations: number; readonly courses: number; readonly acrossPlank: number; readonly hasLaps: boolean; readonly isWorn: boolean; readonly allowed: number; readonly leaves: readonly BoatPaint[] }>;

export type BoatDetail = (typeof BOAT_DETAIL)[keyof typeof BOAT_DETAIL];
export const OAR_DETAIL = { near: 0, far: 0.006 } as const;
const PARTS = { inside: 2 * ROWBOAT.strakes, transom: 4 * ROWBOAT.strakes, fittings: 4 * ROWBOAT.strakes + 1 } as const;
const DARKEST_INSIDE = 0.42;
const BESIDE_PLANK = 0.6;

interface Corner {
  readonly at: Vec3;
  readonly paint: BoatPaint;
  readonly normal: Vec3;
  readonly open: number;
  readonly grain: Vec3;
  readonly worn?: number;
}

interface Builder {
  readonly vertices: number[];
  readonly indices: number[];
}

const count = ({ vertices }: Builder): number => vertices.length / BOAT_VERTEX_FLOATS;

function push({ vertices }: Builder, { at, paint, normal, open, grain, worn = 0 }: Corner, part: number): void {
  vertices.push(...at, PAINT_NAMES.indexOf(paint) + PARTS_APART * part, ...normal, open, ...grain, worn);
}

function openInside(at: Vec3): number {
  const [x, y, z] = at;
  const floor = floorboardAt(z);
  const isInside = z > ROWBOAT.stern + 0.02 && Math.abs(x) < insideAt(z, Math.max(y, floor)) + 0.005 && y < sheerAt(z) - 0.02 && y > keelAt(z);
  if (!isInside) return 1;
  const share = Math.min(1, Math.max(0, (y - floor) / (sheerAt(z) - floor)));
  return DARKEST_INSIDE + (1 - DARKEST_INSIDE) * share ** 0.8;
}

const unitOr = (v: Vec3, other: Vec3): Vec3 => (length(v) < 1e-9 ? other : normalize(v));

function grainAlong(rings: readonly Ring[]): (ring: number, at: Vec3) => Vec3 {
  let run = 0;
  const runs = rings.map((ring, index) => (run += index === 0 ? 0 : length(sub(ring.at, rings[index - 1]!.at))));
  const sized = rings.find(({ wide }) => length(wide) > 0) ?? rings[0]!;
  return (ring, at) => {
    const { at: middle, wide, tall } = rings[ring]!;
    const away = sub(at, middle);
    return [dot(away, unitOr(wide, normalize(sized.wide))), dot(away, unitOr(tall, normalize(sized.tall))), runs[ring]! - run / 2];
  };
}

function loftInto(builder: Builder, part: number, { paint, shape, worn = 0 }: BoatPart, open: (at: Vec3) => number, allowed: number): void {
  const plain = allowed > 0 ? coarseLoft(shape, allowed) : shape;
  const { points, normals } = loftSurface(plain);
  const grainOf = grainAlong(plain.rings);
  const first = count(builder);
  points.forEach((at, index) => push(builder, { at, paint, worn, normal: normals[index]!, open: open(at), grain: grainOf(Math.floor(index / plain.sides), at) }, part));
  builder.indices.push(...stitchedRings(plain, first));
}

const SAT_WIDE = 0.19;
const satOn = (_across: number, along: number): number => Math.exp(-((along / SAT_WIDE) ** 2) / 2);

function boardInto(builder: Builder, part: number, { paint, worn = 0 }: BoatPart, { middle, half, up, along = [1, 0, 0] }: SeatBoard, open: (at: Vec3) => number): void {
  const ways = [cross(up, along), up, along] as const;
  const laid = ([x, y, z]: Vec3): Vec3 => add(add(scale(ways[0], x), scale(ways[1], y)), scale(ways[2], z));
  const { corners, triangles }: LaidStick = wornStick(WORN_STICK, { half, own: (part * 0.377) % 1 }, { pixel: 0, trodden: satOn });
  const first = count(builder);
  corners.forEach(({ at, normal }) => {
    const place = add(middle, laid(at));
    push(builder, { at: place, paint, worn, normal: laid(normal), open: open(place), grain: at }, part);
  });
  builder.indices.push(...triangles.map((corner) => corner + first));
}

type Skin = (z: number, up: number) => Vec3;

interface Strip {
  readonly skin: Skin;
  readonly from: number;
  readonly to: number;
  readonly side: number;
  readonly facing: number;
  readonly look: (at: Vec3) => Pick<Corner, 'paint' | 'open'>;
  readonly stations: number;
  readonly across: number;
  readonly part: number;
}

function stripInto(builder: Builder, { skin, from, to, side, facing, look, stations, across, part }: Strip): void {
  const first = count(builder);
  const wideAt = (z: number, up: number): number => length(sub(skin(z, up), skin(z, from)));
  const zAt = (station: number): number => ROWBOAT.stern + (ROWBOAT.bow - ROWBOAT.stern) * (1 - (1 - station / stations) ** 1.25);
  const upAt = (step: number): number => from + ((to - from) * step) / across;
  const [dz, du] = [0.004, 0.004];
  for (let station = 0; station <= stations; station++) {
    for (let step = 0; step <= across; step++) {
      const [z, up] = [zAt(station), upAt(step)];
      const place = skin(z, up);
      const lengthwise = sub(skin(Math.min(ROWBOAT.bow, z + dz), up), skin(Math.max(ROWBOAT.stern, z - dz), up));
      const upward = sub(skin(z, Math.min(to, up + du)), skin(z, Math.max(from, up - du)));
      const outward = normalize(cross(upward, lengthwise));
      const signed = scale(outward, facing * (dot(outward, [1, -0.3, 0]) < 0 ? -1 : 1));
      push(builder, { at: [place[0] * side, place[1], place[2]], normal: [signed[0] * side, signed[1], signed[2]], ...look(place), grain: [wideAt(z, up), 0, z] }, part);
    }
  }
  const row = across + 1;
  for (let station = 0; station < stations; station++) {
    for (let step = 0; step < across; step++) {
      const [a, b, c, d] = [0, 1, row, row + 1].map((offset) => first + station * row + step + offset) as [number, number, number, number];
      builder.indices.push(a, b, d, a, d, c);
    }
  }
}

const offsetSkin = (metres: (up: number) => number): Skin => (z, up) => {
  const [x, y] = sectionPoint(z, up);
  const [x1, y1] = sectionPoint(z, Math.min(1, up + 0.01));
  const [x0, y0] = sectionPoint(z, Math.max(0, up - 0.01));
  const size = Math.hypot(x1 - x0, y1 - y0) || 1;
  const push = metres(up);
  return [Math.max(0, x + ((y1 - y0) / size) * push), y - ((x1 - x0) / size) * push, z];
};

function hullInto(builder: Builder, { stations, courses, acrossPlank, hasLaps }: BoatDetail): void {
  const { strakes, plank } = ROWBOAT;
  const sheer = strakes - 1;
  const firsts = [...Array.from({ length: sheer / courses }, (_, course) => course * courses), sheer];
  for (const side of [1, -1]) {
    firsts.forEach((strake, course) => {
      const [from, to] = [strake / strakes, (firsts[course + 1] ?? strakes) / strakes];
      const lapped = (up: number): number => plank * (1 - ((up - from) / (to - from)) * 0.95);
      const paint = strake === sheer ? 'sheer' : 'hull';
      const strip = { from, to, side, stations, across: acrossPlank, part: strake + (side > 0 ? 0 : strakes) };
      stripInto(builder, { ...strip, part: strip.part + PARTS.inside, skin: offsetSkin((up) => lapped(up) - plank), facing: -1, look: (at) => ({ paint: 'cedar', open: openInside(at) }) });
      stripInto(builder, { ...strip, skin: offsetSkin(lapped), facing: 1, look: () => ({ paint, open: 1 }) });
      if (hasLaps) stripInto(builder, { ...strip, across: 1, skin: (z, up) => offsetSkin(() => plank * (up - from) * strakes)(z, from), facing: 1, look: () => ({ paint, open: BESIDE_PLANK }) });
    });
  }
}

function transomInto(builder: Builder): void {
  const { sides, rings } = TRANSOM.shape;
  const outline = Array.from({ length: sides + 1 }, (_, step) => {
    const share = (step / sides) * 2 - 1;
    const [x, y] = sectionPoint(ROWBOAT.stern, Math.abs(share));
    return [Math.sign(share) * x, y] as const;
  });
  const crown = sheerAt(ROWBOAT.stern) + 0.035;
  rings.forEach(({ at }, face) => {
    const first = count(builder);
    outline.forEach(([x, y]) => {
      const top = crown - 0.09 * (x / ROWBOAT.transomHalfBeam) ** 2 * 0.4;
      [y, Math.max(y, top)].forEach((height) => push(builder, { at: [x, height, at[2]], paint: 'oak', normal: [0, 0, face === 0 ? -1 : 1], open: face === 0 ? 1 : openInside([x * 0.9, height, at[2] + 0.04]), grain: [height, at[2], x] }, PARTS.transom));
    });
    for (let step = 0; step < sides; step++) {
      const at0 = first + step * 2;
      builder.indices.push(at0, at0 + 1, at0 + 3, at0, at0 + 3, at0 + 2);
    }
  });
}

const meshOf = ({ vertices, indices }: Builder): SolidMesh => ({ vertices: new Float32Array(vertices), indices: new Uint32Array(indices) });

const highest = ({ shape }: BoatPart): number => Math.max(...shape.rings.map(({ at }) => at[1]));
const FROM_THE_TOP = ROWBOAT_FITTINGS.map((fitting, index) => ({ fitting, index })).sort((one, other) => highest(other.fitting) - highest(one.fitting));

export function rowboatMesh(detail: BoatDetail): SolidMesh {
  const builder: Builder = { vertices: [], indices: [] };
  const leaves: readonly BoatPaint[] = detail.leaves;
  FROM_THE_TOP.forEach(({ fitting, index }) => {
    if (leaves.includes(fitting.paint)) return;
    if (detail.isWorn && fitting.board) boardInto(builder, PARTS.fittings + index, fitting, fitting.board, openInside);
    else loftInto(builder, PARTS.fittings + index, fitting, openInside, detail.allowed);
  });
  hullInto(builder, detail);
  transomInto(builder);
  return meshOf(builder);
}

export const oarMesh = (allowed: number): SolidMesh => partsMesh(OAR_PARTS, allowed);

export const hoverboardMesh = (allowed: number): SolidMesh => partsMesh(HOVERBOARD_PARTS, allowed);

function partsMesh(solids: readonly BoatPart[], allowed: number): SolidMesh {
  const builder: Builder = { vertices: [], indices: [] };
  const open = (): number => 1;
  solids.forEach((part, index) => {
    if (part.board && allowed === 0) boardInto(builder, index, part, part.board, open);
    else loftInto(builder, index, part, open, allowed);
  });
  return meshOf(builder);
}
