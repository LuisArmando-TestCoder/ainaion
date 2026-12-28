/** @central The plain shapes everything built on the mountains is made of, as triangles: blocks that may lean inwards, turned shapes, sticks and hanging cloths. A vertex holds its place, its normal, its colour, and one number for its matter and the way its piece runs, so wood can show its grain along every beam, post and board (`paintedAs`). A block leaves out the face that `touches` the floor or the ceiling, because two faces in one place flicker; whatever is seen from below must touch the ceiling or nothing, or one looks into it. Shapes are given in their own flat space, and a Place lays every point of it where it belongs, so what is built may follow the curve of the planet. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const WORK_VERTEX_FLOATS = 10;
export const WORK_MATTERS = ['stone', 'plaster', 'wood', 'gold', 'cloth', 'brick', 'lacquer', 'painted', 'coffer', 'silk', 'flame', 'glass', 'bronze', 'mural', 'lantern', 'tile', 'paving', 'weave', 'chime', 'bark', 'planks', 'rafters', 'gravel', 'moss', 'meadow'] as const;
export type WorkMatter = (typeof WORK_MATTERS)[number];

export const WORK_ALONG = { matters: 32, steps: 510 } as const;

export const WORK_PAINT = {
  tread: [0.6, 0.5, 0.37],
  riser: [0.36, 0.29, 0.21],
  plaster: [0.86, 0.82, 0.74],
  maroon: [0.3, 0.045, 0.03],
  black: [0.035, 0.028, 0.026],
  beam: [0.36, 0.11, 0.05],
  roof: [0.78, 0.47, 0.1],
  gold: [0.95, 0.62, 0.16],
  timber: [0.33, 0.235, 0.155],
  oldTimber: [0.42, 0.35, 0.27],
  lacquer: [0.36, 0.028, 0.02],
  green: [0.03, 0.19, 0.13],
  blue: [0.03, 0.09, 0.3],
  brick: [0.2, 0.2, 0.21],
  bronze: [0.2, 0.13, 0.055],
  ochre: [0.72, 0.36, 0.05],
  mural: [0.72, 0.6, 0.42],
  marble: [0.62, 0.6, 0.55],
  flame: [1, 0.55, 0.18],
  lantern: [1, 0.16, 0.05],
  roofTile: [0.62, 0.36, 0.07],
  paving: [0.5, 0.47, 0.42],
  courtWall: [0.42, 0.39, 0.35],
  oxblood: [0.4, 0.075, 0.045],
  jade: [0.06, 0.27, 0.22],
  bark: [0.036, 0.031, 0.03],
  barkEdge: [0.085, 0.06, 0.045],
  vermilion: [0.5, 0.03, 0.013],
  ink: [0.022, 0.02, 0.022],
  deck: [0.125, 0.088, 0.064],
  darkWood: [0.075, 0.052, 0.04],
  white: [0.88, 0.86, 0.8],
  granite: [0.27, 0.27, 0.26],
  gravel: [0.56, 0.55, 0.51],
  straw: [0.62, 0.46, 0.2],
  paperLamp: [1, 0.62, 0.3],
  flags: [[0.03, 0.12, 0.5], [0.85, 0.84, 0.8], [0.62, 0.03, 0.025], [0.02, 0.32, 0.09], [0.85, 0.55, 0.03]],
} as const;

export type Paint = readonly [number, number, number];

export interface Works {
  readonly data: number[];
}

export function paintedAs(matter: WorkMatter, [x, y, z]: Vec3): number {
  const size = (Math.abs(x) + Math.abs(y) + Math.abs(z)) * (y < 0 ? -1 : 1) || 1;
  const step = (value: number): number => Math.round((value / size + 1) * (WORK_ALONG.steps / 2));
  return WORK_MATTERS.indexOf(matter) + WORK_ALONG.matters * (step(x) + (WORK_ALONG.steps + 1) * step(z));
}

export const matterOf = (code: number): WorkMatter | undefined => WORK_MATTERS[code % WORK_ALONG.matters];

export function alongOf(code: number): Vec3 {
  const packed = Math.floor(code / WORK_ALONG.matters);
  const [x, z] = [packed % (WORK_ALONG.steps + 1), Math.floor(packed / (WORK_ALONG.steps + 1))].map((value) => value / (WORK_ALONG.steps / 2) - 1) as [number, number];
  return normalize([x, 1 - Math.abs(x) - Math.abs(z), z]);
}

const longest = (ways: readonly Vec3[]): Vec3 => ways.reduce((most, way) => (dot(way, way) > dot(most, most) ? way : most));

export function triangle({ data }: Works, corners: readonly [Vec3, Vec3, Vec3], paint: Paint, matter: WorkMatter, normal = normalize(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]))), along = longest(corners.map((corner, index) => sub(corners[(index + 1) % 3]!, corner)))): void {
  const made = paintedAs(matter, along);
  for (const corner of corners) data.push(...corner, ...normal, ...paint, made);
}

export function quad(works: Works, [a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3], paint: Paint, matter: WorkMatter, outward?: Vec3, along = longest([sub(add(b, c), add(a, d)), sub(add(c, d), add(a, b))])): void {
  const flat = cross(sub(c, a), sub(d, b));
  if (length(flat) < 1e-7) return;
  const normal = outward && dot(flat, outward) < 0 ? scale(normalize(flat), -1) : normalize(flat);
  triangle(works, [a, b, c], paint, matter, normal, along);
  triangle(works, [a, c, d], paint, matter, normal, along);
}

export type Place = (front: number, height: number, side: number) => Vec3;

export interface Block {
  readonly at: readonly [front: number, low: number, side: number];
  readonly half: readonly [front: number, side: number];
  readonly tall: number;
  readonly leans?: number;
  readonly touches?: 'floor' | 'ceiling' | 'nothing';
}

export function block(works: Works, place: Place, { at: [front, low, side], half: [deep, wide], tall, leans = 0, touches = 'floor' }: Block, paint: Paint, matter: WorkMatter): void {
  const corner = (f: number, s: number, isTop: boolean): Vec3 => place(front + f * (deep - (isTop ? leans : 0)), low + (isTop ? tall : 0), side + s * (wide - (isTop ? leans : 0)));
  const middle = place(front, low + tall / 2, side);
  const round = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
  const along = longest([sub(place(front, low + tall, side), place(front, low, side)), sub(place(front + deep, low, side), place(front - deep, low, side)), sub(place(front, low, side + wide), place(front, low, side - wide))]);
  const face = (points: readonly [Vec3, Vec3, Vec3, Vec3]): void => quad(works, points, paint, matter, sub(scale(add(points[0], points[2]), 0.5), middle), along);
  round.forEach(([f, s], index) => {
    const [nextF, nextS] = round[(index + 1) % 4]!;
    face([corner(f, s, false), corner(nextF, nextS, false), corner(nextF, nextS, true), corner(f, s, true)]);
  });
  const level = (isTop: boolean): void => face(round.map(([f, s]) => corner(f, s, isTop)) as [Vec3, Vec3, Vec3, Vec3]);
  if (touches !== 'ceiling') level(true);
  if (touches !== 'floor') level(false);
}

export function turnedShape(works: Works, place: Place, [front, side]: readonly [number, number], profile: readonly (readonly [height: number, radius: number])[], sides: number, paint: Paint, matter: WorkMatter): void {
  const point = (level: number, turn: number): Vec3 => {
    const angle = (turn / sides) * 2 * Math.PI;
    return place(front + Math.cos(angle) * profile[level]![1], profile[level]![0], side + Math.sin(angle) * profile[level]![1]);
  };
  const along = sub(place(front, 1, side), place(front, 0, side));
  for (let level = 0; level + 1 < profile.length; level++) {
    const axis = place(front, (profile[level]![0] + profile[level + 1]![0]) / 2, side);
    for (let turn = 0; turn < sides; turn++) {
      const corners = [point(level, turn), point(level, turn + 1), point(level + 1, turn + 1), point(level + 1, turn)] as const;
      const up = profile[level + 1]![1] - profile[level]![1];
      quad(works, corners, paint, matter, add(sub(scale(add(corners[0], corners[2]), 0.5), axis), [0, up < 0 ? 0.01 : 0, 0]), along);
    }
  }
}

export function stick(works: Works, from: Vec3, to: Vec3, thick: number, paint: Paint, matter: WorkMatter, sides = 5): void {
  if (length(sub(to, from)) < 1e-6) return;
  const along = normalize(sub(to, from));
  const across = normalize(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along));
  const over = cross(along, across);
  const rim = (turn: number): Vec3 => {
    const angle = ((turn + 0.5) / sides) * 2 * Math.PI;
    return add(scale(across, Math.cos(angle) * thick), scale(over, Math.sin(angle) * thick));
  };
  for (let turn = 0; turn < sides; turn++) {
    const [a, b] = [rim(turn), rim(turn + 1)];
    quad(works, [add(from, a), add(from, b), add(to, b), add(to, a)], paint, matter, add(a, b), along);
    triangle(works, [add(to, a), add(to, b), to], paint, matter, along, along);
    triangle(works, [add(from, a), add(from, b), from], paint, matter, scale(along, -1), along);
  }
}


export function smoothTurned(works: Works, place: Place, [front, side]: readonly [number, number], profile: readonly (readonly [height: number, radius: number])[], sides: number, paint: Paint | readonly Paint[], matter: WorkMatter): void {
  const origin = place(0, 0, 0);
  const made = paintedAs(matter, sub(place(0, 1, 0), origin));
  const slopeAt = (level: number): readonly [number, number] => {
    const [before, here, after] = [profile[Math.max(0, level - 1)]!, profile[level]!, profile[Math.min(profile.length - 1, level + 1)]!];
    const [rise, out] = [after[0] - before[0], after[1] - before[1]];
    const size = Math.hypot(rise, out);
    if (size < 1e-6) return here[1] > 0 ? [1, 0] : [0, 1];
    return [rise / size, -out / size];
  };
  const corner = (level: number, turn: number): readonly [Vec3, Vec3] => {
    const angle = (turn / sides) * 2 * Math.PI;
    const [height, radius] = profile[level]!;
    const [outward, upward] = slopeAt(level);
    const at = place(front + Math.cos(angle) * radius, height, side + Math.sin(angle) * radius);
    return [at, normalize(sub(place(Math.cos(angle) * outward, upward, Math.sin(angle) * outward), origin))];
  };
  for (let level = 0; level + 1 < profile.length; level++) {
    const shade = typeof paint[0] === 'number' ? (paint as Paint) : (paint as readonly Paint[])[level % paint.length]!;
    for (let turn = 0; turn < sides; turn++) {
      const [a, b, c, d] = [corner(level, turn), corner(level, turn + 1), corner(level + 1, turn + 1), corner(level + 1, turn)];
      for (const [at, normal] of [a, b, c, a, c, d]) works.data.push(...at, ...normal, ...shade, made);
    }
  }
}

export function slab(works: Works, place: Place, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], [low, top]: readonly [number, number], paint: Paint, matter: WorkMatter, side: { readonly paint: Paint; readonly matter: WorkMatter } = { paint, matter }, stride = 4, runs: 'front' | 'side' = x1 - x0 >= z1 - z0 ? 'front' : 'side'): void {
  const middle = [(x0 + x1) / 2, (z0 + z1) / 2] as const;
  const way = sub(runs === 'front' ? place(middle[0] + 0.5, top, middle[1]) : place(middle[0], top, middle[1] + 0.5), place(middle[0], top, middle[1]));
  const [along, across] = [Math.ceil((x1 - x0) / stride), Math.ceil((z1 - z0) / stride)];
  const [xAt, zAt] = [(index: number): number => x0 + ((x1 - x0) * index) / along, (index: number): number => z0 + ((z1 - z0) * index) / across];
  for (let i = 0; i < along; i++) {
    const [a, b] = [xAt(i), xAt(i + 1)];
    for (let j = 0; j < across; j++) quad(works, [place(a, top, zAt(j)), place(b, top, zAt(j)), place(b, top, zAt(j + 1)), place(a, top, zAt(j + 1))], paint, matter, [0, 1, 0], way);
    for (const [z, sign] of [[z0, -1], [z1, 1]] as const) quad(works, [place(a, low, z), place(b, low, z), place(b, top, z), place(a, top, z)], side.paint, side.matter, [0, 0, sign]);
  }
  for (let j = 0; j < across; j++) for (const [x, sign] of [[x0, -1], [x1, 1]] as const) quad(works, [place(x, low, zAt(j)), place(x, low, zAt(j + 1)), place(x, top, zAt(j + 1)), place(x, top, zAt(j))], side.paint, side.matter, [sign, 0, 0]);
}

export const movedTo = (place: Place, x: number, height: number, z: number, turn = 0): Place => {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return (front, high, side) => place(x + front * cos - side * sin, height + high, z + front * sin + side * cos);
};

export const finished = ({ data }: Works): Float32Array<ArrayBuffer> => new Float32Array(data);
