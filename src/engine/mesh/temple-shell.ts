/** @central The outside of the great hall as triangles, in hall space: plinth and steps, limewashed walls, a low roof round three sides, the balcony before the gallery, broad roofs of dark bark with a gable over the door, and, for eyes close by, frames, lattices, brackets, rails and the open doors. The holes of doors and windows are cut out of the walls while they are painted, by the same numbers the light goes through, so the walls here are plain. The bars of a lattice only ever end on one another, they never cross. */
import { sub, type Vec3 } from '../math/vec3.ts';
import { isGlazed, isOpening, type Pane, SHRINE, SHRINE_WINDOWS } from '../world/shrine.ts';
import { bracketRow, gabledRoof, roofOver, templeRoof } from './temple-roofs.ts';
import { block, finished, type Paint, type Place, quad, slab, smoothTurned, stick, WORK_PAINT, type WorkMatter, type Works } from './work-shapes.ts';

const { hall, well, floor, plinth, step, eaves, upperEaves, roofMeets, upperRoof, door, porch, balcony, gallery, skirt } = SHRINE;
export type OnWall = (out: number, along: number, height: number) => Vec3;
export const inHall: Place = (front, height, side) => [front, height, side];

export interface WallFace {
  readonly at: OnWall;
  readonly inner: number;
  readonly thick: number;
  readonly half: number;
  readonly panes: readonly Pane[];
  readonly isLow: boolean;
  readonly isFront: boolean;
}

export function wallsOf(place: Place): readonly WallFace[] {
  const facing = (axis: 'front' | 'side', sign: number): OnWall => (out, along, height) => (axis === 'front' ? place(sign * out, height, along) : place(along, height, sign * out));
  const { front, back, aside, highFront, highBack, highAside, well: high } = SHRINE_WINDOWS;
  const low = { thick: hall.wall, isLow: true, isFront: false };
  const top = { thick: well.wall, isLow: false, isFront: false, panes: high };
  return [
    { at: facing('front', 1), inner: hall.front, half: hall.side, panes: [...front, ...highFront], ...low, isFront: true },
    { at: facing('front', -1), inner: hall.front, half: hall.side, panes: [...back, ...highBack.filter(({ shape }) => shape !== 'rose')], ...low },
    ...[1, -1].map((sign) => ({ at: facing('side', sign), inner: hall.side, half: hall.front, panes: [...aside, ...highAside], ...low })),
    ...[1, -1].map((sign) => ({ at: facing('front', sign), inner: well.front, half: well.side, ...top })),
    ...[1, -1].map((sign) => ({ at: facing('side', sign), inner: well.side, half: well.front, ...top })),
  ].map((wall) => ({ ...wall, panes: wall.panes.filter(isOpening) }));
}

export function outlineOf({ shape, along, low, half, tall }: Pane, grow: number): readonly (readonly [along: number, height: number])[] {
  if (shape === 'door' || shape === 'lattice') {
    const under = shape === 'door' ? 0.01 : grow;
    return [[along - half - grow, low - under], [along - half - grow, low + tall + grow], [along + half + grow, low + tall + grow], [along + half + grow, low - under], ...(shape === 'lattice' ? [[along - half - grow, low - under] as const] : [])];
  }
  if (shape === 'rose' || shape === 'moon') return Array.from({ length: 41 }, (_, index) => [along + Math.cos((index / 40) * 2 * Math.PI) * (half + grow), low + tall / 2 + Math.sin((index / 40) * 2 * Math.PI) * (half + grow)] as const);
  const springs = low + tall - Math.sqrt(3) * half;
  const reach = 2 * half + grow;
  const top = Math.acos(half / reach);
  const arc = Array.from({ length: 7 }, (_, index) => (index / 6) * top);
  const right = arc.map((angle) => [along - half + Math.cos(angle) * reach, springs + Math.sin(angle) * reach] as const);
  const left = [...arc].reverse().map((angle) => [along + half - Math.cos(angle) * reach, springs + Math.sin(angle) * reach] as const);
  const [bottomRight, bottomLeft] = [[along + half + grow, low - grow], [along - half - grow, low - grow]] as const;
  return [bottomLeft, bottomRight, ...right, ...left.slice(1), bottomLeft];
}

export function frame(works: Works, { at }: Pick<WallFace, 'at'>, pane: Pane, out: number, wide: number, deep: number, paint: Paint, matter: WorkMatter): void {
  const [near, far] = [outlineOf(pane, 0), outlineOf(pane, wide)];
  const facing = sub(at(out + deep, 0, 0), at(out, 0, 0));
  for (let index = 0; index + 1 < near.length; index++) {
    const [a, b, c, d] = [near[index]!, near[index + 1]!, far[index + 1]!, far[index]!];
    const point = ([along, height]: readonly [number, number], lift: number): Vec3 => at(out + lift, along, height);
    quad(works, [point(a, deep), point(b, deep), point(c, deep), point(d, deep)], paint, matter, facing);
    quad(works, [point(d, 0), point(c, 0), point(c, deep), point(d, deep)], paint, matter, sub(point(d, 0), point(a, 0)));
    quad(works, [point(a, 0), point(b, 0), point(b, deep), point(a, deep)], paint, matter, sub(point(a, 0), point(d, 0)));
  }
}

function reveal(works: Works, { at, inner, thick }: WallFace, pane: Pane): void {
  const outline = outlineOf(pane, 0);
  const middle = pane.low + pane.tall / 2;
  for (let index = 0; index + 1 < outline.length; index++) {
    const [[a, h], [b, k]] = [outline[index]!, outline[index + 1]!];
    quad(works, [at(inner, a, h), at(inner, b, k), at(inner + thick, b, k), at(inner + thick, a, h)], WORK_PAINT.plaster, 'plaster', sub(at(inner, pane.along, middle), at(inner, (a + b) / 2, (h + k) / 2)));
  }
}

function lattice(works: Works, { at, inner, thick }: WallFace, pane: Pane): void {
  const out = inner + thick * 0.5;
  const { along, low, half, tall, shape } = pane;
  const bar = (a: readonly [number, number], b: readonly [number, number], wide = 0.024): void => stick(works, at(out, a[0], a[1]), at(out, b[0], b[1]), wide, WORK_PAINT.lacquer, 'lacquer', 4);
  if (shape === 'moon') {
    const middle = low + tall / 2;
    const ring = (radius: number): readonly (readonly [number, number])[] => Array.from({ length: 25 }, (_, index) => [along + Math.cos((index / 24) * 2 * Math.PI) * radius, middle + Math.sin((index / 24) * 2 * Math.PI) * radius] as const);
    const eye = ring(half * 0.56);
    eye.slice(1).forEach((to, index) => bar(eye[index]!, to, 0.03));
    for (let spoke = 0; spoke < 15; spoke++) {
      const turn = ((spoke + 0.25) / 15) * 2 * Math.PI;
      const bends = turn + 0.3;
      bar([along + Math.cos(turn) * half * 0.56, middle + Math.sin(turn) * half * 0.56], [along + Math.cos(bends) * half, middle + Math.sin(bends) * half]);
    }
    return;
  }
  const count = 7;
  for (let index = 1; index < count; index++) {
    const x = along - half + (index / count) * 2 * half;
    bar([x, low], [x, low + tall]);
  }
  for (let index = 0; index < count; index++) {
    const [from, to] = [index, index + 1].map((edge) => along - half + (edge / count) * 2 * half) as [number, number];
    for (let row = 0; row < 3; row++) {
      const height = low + tall * ((row + (index % 2 === 0 ? 0.3 : 0.72)) / 3);
      bar([from, height], [to, height]);
    }
  }
}

function doorLeaf(works: Works, sign: number, low: number, tall: number, out: number): void {
  const turn = 1.35;
  const swung: Place = (along, height, thick) => inHall(out + along * Math.cos(turn), low + height, sign * (door.side + 0.04 + along * Math.sin(turn) + thick));
  block(works, swung, { at: [door.side / 2, 0.04, 0], half: [door.side / 2, 0.045], tall: tall - 0.1 }, WORK_PAINT.lacquer, 'lacquer');
  for (let row = 0; row < Math.floor(tall / 0.55) - 1; row++) {
    for (let stud = 0; stud < 4; stud++) {
      const [along, height] = [0.24 + stud * 0.34, 0.5 + row * 0.52];
      for (const face of [-1, 1]) smoothTurned(works, (a, h, b) => swung(along + a, height + b, face * (0.045 + h)), [0, 0], [[0, 0.06], [0.034, 0.036], [0.043, 0]], 8, WORK_PAINT.gold, 'gold');
    }
  }
}

export function railing(works: Works, place: Place, from: readonly [number, number, number], to: readonly [number, number, number], tall: number = gallery.rail): void {
  const metres = Math.hypot(to[0] - from[0], to[2] - from[2], to[1] - from[1]);
  const posts = Math.max(1, Math.round(metres / 1.25));
  const at = (share: number, height: number): Vec3 => place(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share + height, from[2] + (to[2] - from[2]) * share);
  for (let index = 0; index <= posts; index++) {
    stick(works, at(index / posts, 0), at(index / posts, tall - 0.04), 0.045, WORK_PAINT.lacquer, 'lacquer', 6);
    if (index === posts) continue;
    const [a, b] = [index / posts, (index + 1) / posts];
    stick(works, at(a, tall), at(b, tall), 0.055, WORK_PAINT.lacquer, 'lacquer', 6);
    stick(works, at(a, 0.16), at(b, 0.16), 0.03, WORK_PAINT.maroon, 'lacquer', 4);
    stick(works, at(a, tall * 0.7), at(b, tall * 0.7), 0.028, WORK_PAINT.gold, 'gold', 4);
    for (let slat = 1; slat < 6; slat++) stick(works, at(a + ((b - a) * slat) / 6, 0.18), at(a + ((b - a) * slat) / 6, tall * 0.69), 0.016, WORK_PAINT.green, 'painted', 4);
  }
}

export function redRail(works: Works, place: Place, from: Vec3, to: Vec3, tall: number = gallery.rail): void {
  const metres = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const posts = Math.max(1, Math.round(metres / 2.1));
  const at = (share: number, height: number): Vec3 => place(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share + height, from[2] + (to[2] - from[2]) * share);
  for (let index = 0; index <= posts; index++) {
    const share = index / posts;
    const post: Place = (a, h, b) => place(from[0] + (to[0] - from[0]) * share + a, from[1] + (to[1] - from[1]) * share + h, from[2] + (to[2] - from[2]) * share + b);
    smoothTurned(works, post, [0, 0], [[0, 0.085], [tall + 0.02, 0.085]], 10, WORK_PAINT.vermilion, 'lacquer');
    smoothTurned(works, post, [0, 0], [[tall + 0.02, 0.1], [tall + 0.09, 0.1], [tall + 0.12, 0.07], [tall + 0.2, 0.105], [tall + 0.27, 0.07], [tall + 0.36, 0]], 10, WORK_PAINT.ink, 'bronze');
    if (index === posts) continue;
    const next = (index + 1) / posts;
    for (const [height, reach] of [[tall - 0.06, 0.055], [tall * 0.55, 0.036], [0.16, 0.045]] as const) stick(works, at(share, height), at(next, height), reach, WORK_PAINT.vermilion, 'lacquer', 6);
    for (const part of [1 / 3, 2 / 3]) stick(works, at(share + (next - share) * part, 0.16), at(share + (next - share) * part, tall * 0.55), 0.03, WORK_PAINT.vermilion, 'lacquer', 4);
  }
}

export function hangingLamp(works: Works, place: Place, [x, low, z]: Vec3, cord: number): void {
  const at: Place = (a, h, b) => place(x + a, low + h, z + b);
  stick(works, at(0, 0.1, 0), at(0, 0.1 + cord, 0), 0.012, WORK_PAINT.ink, 'bronze', 4);
  smoothTurned(works, at, [0, 0], [[-0.42, 0], [-0.41, 0.12], [-0.36, 0.17], [-0.34, 0.12]], 6, WORK_PAINT.ink, 'bronze');
  smoothTurned(works, at, [0, 0], [[-0.34, 0.12], [-0.08, 0.14]], 6, WORK_PAINT.paperLamp, 'lantern');
  for (let rib = 0; rib < 6; rib++) {
    const [cos, sin] = [Math.cos((rib / 6) * 2 * Math.PI), Math.sin((rib / 6) * 2 * Math.PI)];
    const [nextCos, nextSin] = [Math.cos(((rib + 1) / 6) * 2 * Math.PI), Math.sin(((rib + 1) / 6) * 2 * Math.PI)];
    stick(works, at(cos * 0.123, -0.35, sin * 0.123), at(cos * 0.143, -0.08, sin * 0.143), 0.009, WORK_PAINT.darkWood, 'wood', 4);
    stick(works, at(cos * 0.134, -0.21, sin * 0.134), at(nextCos * 0.134, -0.21, nextSin * 0.134), 0.005, WORK_PAINT.darkWood, 'wood', 3);
  }
  smoothTurned(works, at, [0, 0], [[-0.09, 0.14], [-0.07, 0.25], [0.04, 0.09], [0.1, 0.05], [0.14, 0]], 6, WORK_PAINT.ink, 'bronze');
}

export function templeShell(): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  slab(works, inHall, [-plinth.back, plinth.front], [-plinth.side, plinth.side], [-floor - 1.2, -0.01], WORK_PAINT.deck, 'meadow', { paint: WORK_PAINT.darkWood, matter: 'wood' }, 30);
  for (let index = 0; index < step.count; index++) {
    const high = ((step.count - index) / (step.count + 1)) * floor;
    block(works, inHall, { at: [plinth.front + (index + 0.5) * step.deep, -floor - 0.5, 0], half: [step.deep / 2 + 0.02, step.side], tall: high + 0.5 }, WORK_PAINT.deck, 'planks');
  }
  for (const wall of wallsOf(inHall)) {
    const { at, inner, thick, half, panes, isLow, isFront } = wall;
    const [out, wide] = [inner + thick, half + thick];
    const outward = sub(at(1, 0, 0), at(0, 0, 0));
    const [low, high] = isLow ? [0, hall.tall] : [roofMeets - 0.6, well.tall];
    quad(works, [at(out, -wide, low), at(out, wide, low), at(out, wide, high), at(out, -wide, high)], WORK_PAINT.plaster, 'plaster', outward);
    const band = (from: number, to: number, height: number, tall: number, deep: number, paint: Paint, matter: WorkMatter): void => block(works, (a, h, b) => at(out + a, b, h), { at: [0, height, (from + to) / 2], half: [deep, (to - from) / 2], tall }, paint, matter);
    if (isLow) for (const [from, to] of isFront ? ([[-wide, -door.side - 0.24], [door.side + 0.24, wide]] as const) : ([[-wide, wide]] as const)) band(from, to, 0, 0.34, 0.09, WORK_PAINT.vermilion, 'lacquer');
    if (isLow) band(-wide, wide, gallery.level - 0.5, 0.42, 0.09, WORK_PAINT.vermilion, 'lacquer');
    band(-wide, wide, high - 0.5, 0.5, 0.09, WORK_PAINT.vermilion, 'lacquer');
    const posts = isLow ? 5 : 3;
    const pitch = isLow ? (half > 11 ? 5 : 3.7) : 1.7 * 2;
    for (let post = 0; post < posts + 1; post++) {
      const along = Math.max(-half - 0.2, Math.min(half + 0.2, (post - posts / 2) * pitch));
      smoothTurned(works, (a, h, b) => at(out + a, b, h), [0.02, along], [[low, isLow ? 0.25 : 0.16], [high, isLow ? 0.24 : 0.15]], 12, WORK_PAINT.vermilion, 'lacquer');
    }
    for (const pane of panes) {
      reveal(works, wall, pane);
      if (!isGlazed(pane)) continue;
      const glass = inner + thick / 2;
      const [a, b, c, d] = [pane.along - pane.half, pane.along + pane.half, pane.low, pane.low + pane.tall];
      quad(works, [at(glass, a, c), at(glass, b, c), at(glass, b, d), at(glass, a, d)], WORK_PAINT.black, 'glass', outward);
    }
  }
  const [front, side] = [hall.front + hall.wall, hall.side + hall.wall];
  const [upFront, upSide] = [well.front + well.wall, well.side + well.wall];
  roofOver(works, inHall, { outer: [front + skirt.out + 0.4, side + skirt.out + 0.4], inner: [front - 0.05, side - 0.05], low: skirt.low, tall: skirt.tall, turnsUp: 0.32, steps: 20, without: 0 });
  roofOver(works, inHall, { outer: [front + eaves + 0.7, side + eaves + 0.7], inner: [upFront - 0.05, upSide - 0.05], low: hall.tall - 0.05, tall: roofMeets - hall.tall + 0.05, turnsUp: 0.62, steps: 24 });
  templeRoof(works, inHall, { outer: [upFront + upperEaves + 1.1, upSide + upperEaves + 1.1], gable: [upFront - 0.3, upSide * 0.92], low: well.tall, hip: 1, tall: upperRoof - 0.5, turnsUp: 0.55, ridge: 'front', steps: 18 });
  gabledRoof(works, (a, h, b) => [a + 9.6, h, b], { half: [4.6, 6.4], low: hall.tall - 0.42, tall: 3.1, over: 0.9, steps: 12 });
  for (const sign of [1, -1]) {
    smoothTurned(works, inHall, [porch.front, sign * porch.sides[4]], [[gallery.level, porch.reach * 0.9], [hall.tall - 0.3, porch.reach * 0.82]], 14, WORK_PAINT.vermilion, 'lacquer');
    block(works, inHall, { at: [(front + porch.front) / 2, hall.tall - 0.75, sign * porch.sides[4]], half: [(porch.front - front) / 2, 0.13], tall: 0.36 }, WORK_PAINT.vermilion, 'lacquer');
  }
  block(works, inHall, { at: [porch.front, hall.tall - 0.78, 0], half: [0.14, porch.sides[4] + 0.7], tall: 0.42 }, WORK_PAINT.vermilion, 'lacquer');
  slab(works, inHall, [front, balcony.front], [-balcony.side, balcony.side], [gallery.level - gallery.thick, gallery.level], WORK_PAINT.deck, 'meadow', { paint: WORK_PAINT.vermilion, matter: 'lacquer' }, 30);
  quad(works, [[front, gallery.level - gallery.thick, -balcony.side], [balcony.front, gallery.level - gallery.thick, -balcony.side], [balcony.front, gallery.level - gallery.thick, balcony.side], [front, gallery.level - gallery.thick, balcony.side]], WORK_PAINT.vermilion, 'rafters', [0, -1, 0]);
  for (const at of porch.sides) smoothTurned(works, inHall, [porch.front, at], [[-0.02, 0.36], [0.16, 0.36], [0.22, porch.reach], [gallery.level - gallery.thick, porch.reach * 0.92]], 14, [WORK_PAINT.granite, WORK_PAINT.granite, WORK_PAINT.vermilion], 'lacquer');
  return finished(works);
}

export function shellTrim(): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  for (const wall of wallsOf(inHall)) {
    const { at, inner, thick, half, panes, isLow } = wall;
    const out = inner + thick;
    const onWall: Place = (from, height, along) => at(out + from, along, height);
    bracketRow(works, onWall, half + thick, (isLow ? hall.tall : well.tall) - 0.46);
    for (const pane of panes) {
      const isDoor = pane.shape === 'door';
      const isRed = !isGlazed(pane);
      frame(works, wall, pane, out, isDoor ? 0.24 : 0.13, 0.09, isRed ? WORK_PAINT.vermilion : WORK_PAINT.darkWood, 'lacquer');
      if (pane.shape === 'moon' || pane.shape === 'lattice') lattice(works, wall, pane);
    }
  }
  const beam = gallery.level - gallery.thick;
  bracketRow(works, (from, height, along) => inHall(porch.front - 0.3 + from, height, along), balcony.side, beam - 0.42, 1.6);
  block(works, inHall, { at: [porch.front, beam - 0.42, 0], half: [0.13, balcony.side], tall: 0.38 }, WORK_PAINT.vermilion, 'lacquer');
  block(works, inHall, { at: [hall.front + hall.wall + 0.16, door.tall + 0.2, 0], half: [0.07, 1.25], tall: 0.62 }, WORK_PAINT.darkWood, 'wood');
  const edge = balcony.front - 0.12;
  redRail(works, inHall, [edge, gallery.level, -balcony.side + 0.12], [edge, gallery.level, balcony.side - 0.12]);
  for (const sign of [1, -1]) {
    redRail(works, inHall, [hall.front + hall.wall + 0.05, gallery.level, sign * (balcony.side - 0.12)], [edge, gallery.level, sign * (balcony.side - 0.12)]);
    for (const side of [porch.sides[4], porch.sides[5]]) hangingLamp(works, inHall, [porch.front - 0.7, gallery.level - 0.75, sign * (side - 2)], 0.45);
    hangingLamp(works, inHall, [porch.front + 0.2, hall.tall - 1.35, sign * 2.2], 0.6);
    doorLeaf(works, sign, 0, door.tall, hall.front + hall.wall + 0.1);
    doorLeaf(works, sign, gallery.level, SHRINE.highDoor.tall, hall.front + hall.wall + 0.1);
  }
  return finished(works);
}

