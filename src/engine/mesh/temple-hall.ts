/** @central The inside of the great hall as triangles, in hall space: a brick floor, painted walls behind red columns, a gallery on three sides with two flights that lead to it, stacked brackets under painted beams, a coffered ceiling open in the middle to a high well and its wooden dome, lamps and grilles with the stepped lines of the twenties, the altar with its seated Buddha, benches at the windows, and what monks use there every day. It is made in steps, one part at a time, so that walking up to the temple never stalls the picture. HALL_THINGS holds where the small things stand. */
import { add, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { isGlazed, SHRINE } from '../world/shrine.ts';
import { blended, ellipsoid, limb, type SoftSolid, softSolid } from './blended-solid.ts';
import type { Drape } from '../world/hangings.ts';
import { hangChimes, hangCloths } from './temple-hangings.ts';
import { frame, inHall, railing, wallsOf } from './temple-shell.ts';
import { block, finished, type Paint, type Place, quad, smoothTurned, stick, turnedShape, paintedAs, WORK_PAINT, type WorkMatter, type Works } from './work-shapes.ts';

const { hall, well, dome, door, column, altar, seat, censer, drum, bell, attendants, lanterns, gallery, flight, benches, bench, statue } = SHRINE;

export const HALL_THINGS = {
  coffer: 1.45,
  beam: { low: 9.2, tall: 0.55, half: 0.2 },
  posts: { side: [-9.2, -5.55, -1.85, 1.85, 5.55, 9.2], across: [-12.2, -7.5, -2.5, 2.5, 7.5, 12.2], reach: 0.24 },
  props: { front: [-7.2, -3, 3.1, 6.45], side: [-6.6, -2.6, 2.6, 6.6] },
  cushions: { front: [2.6, 1.2, -0.2, -1.6], sides: [1.3, 2.7], reach: 0.38, tall: 0.15 },
  candles: [-2.4, -1.9, -1.4, 1.4, 1.9, 2.4],
  statueCell: 0.042,
  domeRings: 9,
} as const;

const T = HALL_THINGS;

export function seatedBuddha(): SoftSolid {
  const skin = (x: number, y: number, z: number): number => {
    const side = Math.abs(z);
    let body = ellipsoid(x - 0.22, y - 0.17, z, [0.5, 0.2, 0.8]);
    body = blended(body, limb(x, y, side, [0.05, 0.2, 0.4], [0.42, 0.17, 0.62], 0.19), 0.12);
    body = blended(body, limb(x, y, z, [0.55, 0.2, -0.5], [0.6, 0.2, 0.5], 0.14), 0.12);
    body = blended(body, ellipsoid(x, y - 0.62, z, [0.3, 0.5, 0.38]), 0.16);
    body = blended(body, ellipsoid(x - 0.02, y - 1.02, z, [0.27, 0.32, 0.43]), 0.14);
    body = blended(body, limb(x, y, side, [-0.02, 1.2, 0.36], [0.06, 0.74, 0.56], 0.13), 0.08);
    body = blended(body, limb(x, y, side, [0.06, 0.74, 0.56], [0.45, 0.46, 0.14], 0.1), 0.07);
    const folds = Math.sin((y * 0.9 + z * 0.55 + Math.abs(x) * 0.35) * 34) * 0.011 * Math.max(0, Math.min(1, (1.25 - y) * 4));
    body = blended(body + folds, ellipsoid(x - 0.47, y - 0.44, z, [0.14, 0.055, 0.2]), 0.03);
    body = blended(body, limb(x, y, z, [0, 1.3, 0], [0.02, 1.52, 0], 0.115), 0.07);
    let head = ellipsoid(x - 0.035, y - 1.76, z, [0.2, 0.26, 0.19]);
    head = blended(head, ellipsoid(x + 0.01, y - 1.98, z, [0.12, 0.1, 0.115]), 0.05);
    head = blended(head, ellipsoid(x - 0.23, y - 1.72, z, [0.035, 0.07, 0.028]), 0.03);
    head = blended(head, ellipsoid(x - 0.205, y - 1.625, z, [0.03, 0.018, 0.055]), 0.02);
    head = blended(head, ellipsoid(x - 0.19, y - 1.805, side - 0.075, [0.03, 0.012, 0.05]), 0.02);
    head = blended(head, ellipsoid(x - 0.01, y - 1.7, side - 0.195, [0.045, 0.14, 0.026]), 0.02);
    return blended(body, head, 0.03);
  };
  return softSolid(skin, [-0.55, -0.12, -1.02], [0.9, 2.18, 1.02], T.statueCell);
}

function put(works: Works, { corners }: SoftSolid, at: Vec3, size: number, turn: number, paint: Paint, matter: WorkMatter): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const turned = ([x, y, z]: Vec3): Vec3 => [x * cos - z * sin, y, x * sin + z * cos];
  for (const [place, normal] of corners) works.data.push(...add(at, scale(turned(place), size)), ...turned(normal), ...paint, paintedAs(matter, [0, 1, 0]));
}

function petals(works: Works, [front, low, side]: Vec3, radius: number, count: number, tall: number, opens: number, paint: Paint, matter: WorkMatter): void {
  for (let index = 0; index < count; index++) {
    const angle = ((index + 0.5) / count) * 2 * Math.PI;
    const wide = (Math.PI * radius) / count;
    const point = (up: number, across: number): Vec3 => {
      const half = wide * 1.12 * Math.sin(Math.PI * Math.min(1, 0.18 + up * 0.82)) ** 0.6 * across;
      const out = radius + opens * Math.sin(up * 1.9) - 0.05 * across * across;
      return [front + Math.cos(angle) * out - Math.sin(angle) * half, low + tall * up, side + Math.sin(angle) * out + Math.cos(angle) * half];
    };
    for (let up = 0; up < 5; up++) for (const across of [-1, -0.5, 0, 0.5]) quad(works, [point(up / 5, across), point(up / 5, across + 0.5), point((up + 1) / 5, across + 0.5), point((up + 1) / 5, across)], paint, matter, [Math.cos(angle), 0.2, Math.sin(angle)]);
  }
}

function brackets(works: Works, front: number, side: number, low: number): void {
  const tiers = [[0.2, 0.2], [0.42, 0.2], [0.42, 0.42], [0.62, 0.42]] as const;
  tiers.forEach(([deep, wide], tier) => {
    const height = low + tier * 0.17;
    const paint = tier % 2 === 0 ? WORK_PAINT.green : WORK_PAINT.blue;
    block(works, inHall, { at: [front, height, side], half: [deep, 0.075], tall: 0.1 }, paint, 'painted');
    block(works, inHall, { at: [front, height, side], half: [0.075, Math.max(wide, deep * 0.8)], tall: 0.1 }, paint, 'painted');
    for (const [f, s] of [[deep, 0], [-deep, 0], [0, Math.max(wide, deep * 0.8)], [0, -Math.max(wide, deep * 0.8)]] as const) block(works, inHall, { at: [front + f, height + 0.09, side + s], half: [0.095, 0.095], tall: 0.09 }, WORK_PAINT.ochre, 'gold');
  });
}

function room(works: Works): void {
  quad(works, [[-hall.front, 0, -hall.side], [hall.front + hall.wall + 0.3, 0, -hall.side], [hall.front + hall.wall + 0.3, 0, hall.side], [-hall.front, 0, hall.side]], WORK_PAINT.brick, 'brick', [0, 1, 0]);
  for (const wall of wallsOf(inHall)) {
    const { at, inner, half, panes, isLow, isFront } = wall;
    const inward = sub(at(0, 0, 0), at(1, 0, 0));
    const [low, high] = isLow ? [0, hall.tall] : [hall.tall, well.tall];
    quad(works, [at(inner, -half, low), at(inner, half, low), at(inner, half, high), at(inner, -half, high)], WORK_PAINT.mural, 'mural', inward);
    const band = (from: number, to: number, height: number, tall: number, deep: number, paint: Paint, matter: WorkMatter): void => block(works, (a, h, b) => at(inner - deep + a, b, h), { at: [0, height, (from + to) / 2], half: [deep, (to - from) / 2], tall }, paint, matter);
    if (isLow) {
      for (const [from, to] of isFront ? ([[-half, -door.side - 0.2], [door.side + 0.2, half]] as const) : ([[-half, half]] as const)) {
        band(from, to, 0, 0.8, 0.035, WORK_PAINT.timber, 'wood');
        band(from, to, 0.8, 0.09, 0.07, WORK_PAINT.lacquer, 'lacquer');
        band(from, to, 0, 0.16, 0.06, WORK_PAINT.maroon, 'lacquer');
      }
      band(-half, half, T.beam.low + 0.42, 0.38, 0.1, WORK_PAINT.blue, 'painted');
    } else {
      band(-half, half, hall.tall, 0.5, 0.1, WORK_PAINT.blue, 'painted');
      band(-half, half, 11.6, 0.22, 0.08, WORK_PAINT.green, 'painted');
      band(-half, half, well.tall - 0.3, 0.3, 0.1, WORK_PAINT.green, 'painted');
    }
    for (const pane of panes) frame(works, wall, pane, inner, pane.shape === 'rose' ? 0.22 : 0.1, -0.06, isGlazed(pane) ? WORK_PAINT.gold : WORK_PAINT.lacquer, isGlazed(pane) ? 'gold' : 'lacquer');
  }
}

const COLUMN_FOOT = [[0, 0.62], [0.1, 0.62], [0.2, 0.54], [0.28, 0.42]] as const;

function timberwork(works: Works): void {
  for (const front of [column.front, -column.front]) {
    for (const side of [column.side, -column.side]) {
      smoothTurned(works, inHall, [front, side], COLUMN_FOOT, 24, WORK_PAINT.marble, 'stone');
      smoothTurned(works, inHall, [front, side], [[0.28, column.reach], [4, column.reach * 0.98], [T.beam.low, column.reach * 0.9]], 24, WORK_PAINT.lacquer, 'lacquer');
      for (const height of [0.36, 4.7, 8.1]) smoothTurned(works, inHall, [front, side], [[height, column.reach + 0.005], [height + 0.03, column.reach + 0.03], [height + 0.3, column.reach + 0.03], [height + 0.33, column.reach + 0.005]], 24, WORK_PAINT.gold, 'gold');
      brackets(works, front, side, hall.tall - 0.72);
    }
  }
  const { low, tall, half } = T.beam;
  const beam = (from: readonly [number, number], to: readonly [number, number], height: number = low, thick: number = half, deep: number = tall): void => {
    const [front, side] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const [f, s] = [Math.abs(to[0] - from[0]) / 2, Math.abs(to[1] - from[1]) / 2];
    block(works, inHall, { at: [front, height, side], half: [Math.max(f, thick), Math.max(s, thick)], tall: deep }, WORK_PAINT.blue, 'painted');
  };
  for (const sign of [1, -1]) {
    beam([sign * column.front, -hall.side], [sign * column.front, hall.side]);
    beam([-hall.front, sign * column.side], [hall.front, sign * column.side]);
    beam([sign * column.front, -column.side], [sign * column.front, column.side], low - 0.5, 0.12, 0.34);
    beam([-column.front, sign * column.side], [column.front, sign * column.side], low - 0.5, 0.12, 0.34);
    for (const front of T.posts.side) {
      smoothTurned(works, inHall, [front, sign * (hall.side - 0.02)], [[0, T.posts.reach], [hall.tall, T.posts.reach * 0.92]], 12, WORK_PAINT.lacquer, 'lacquer');
      brackets(works, front, sign * (hall.side - 0.1), hall.tall - 0.72);
    }
    for (const side of T.posts.across) {
      smoothTurned(works, inHall, [sign * (hall.front - 0.02), side], [[0, T.posts.reach], [hall.tall, T.posts.reach * 0.92]], 12, WORK_PAINT.lacquer, 'lacquer');
      brackets(works, sign * (hall.front - 0.1), side, hall.tall - 0.72);
    }
  }
}

function galleries(works: Works): void {
  const { level, thick, front, side, rail } = gallery;
  const under = level - thick;
  const floor = (f0: number, f1: number, s0: number, s1: number): void => {
    quad(works, [[f0, level, s0], [f1, level, s0], [f1, level, s1], [f0, level, s1]], WORK_PAINT.timber, 'wood', [0, 1, 0]);
    quad(works, [[f0, under, s0], [f1, under, s0], [f1, under, s1], [f0, under, s1]], WORK_PAINT.green, 'coffer', [0, -1, 0]);
  };
  floor(front, hall.front + hall.wall, -hall.side, hall.side);
  for (const sign of [1, -1]) {
    floor(-hall.front, front, Math.min(sign * side, sign * hall.side), Math.max(sign * side, sign * hall.side));
    block(works, inHall, { at: [(front - hall.front) / 2, under - 0.22, sign * side], half: [(front + hall.front) / 2, 0.1], tall: thick + 0.24 }, WORK_PAINT.blue, 'painted');
    block(works, inHall, { at: [(front - hall.front) / 2, level - 0.02, sign * side], half: [(front + hall.front) / 2, 0.13], tall: 0.05 }, WORK_PAINT.gold, 'gold');
    const edge = sign * (side + 0.02);
    railing(works, inHall, [-hall.front, level, edge], [flight.to, level, edge]);
    railing(works, inHall, [flight.landing, level, edge], [front, level, edge]);
    for (const at of T.props.front) prop(works, at, sign * side);
    flights(works, sign);
  }
  block(works, inHall, { at: [front, under - 0.22, 0], half: [0.1, side], tall: thick + 0.24 }, WORK_PAINT.blue, 'painted');
  block(works, inHall, { at: [front, level - 0.02, 0], half: [0.13, side], tall: 0.05 }, WORK_PAINT.gold, 'gold');
  railing(works, inHall, [front, level, -side], [front, level, side], rail);
  for (const at of T.props.side) prop(works, front, at);
}

function prop(works: Works, front: number, side: number): void {
  const top = gallery.level - gallery.thick - 0.2;
  smoothTurned(works, inHall, [front, side], [[0, 0.27], [0.18, 0.27], [0.24, 0.15], [top - 0.5, 0.14]], 12, [WORK_PAINT.marble, WORK_PAINT.marble, WORK_PAINT.lacquer], 'lacquer');
  for (let fan = 0; fan < 4; fan++) smoothTurned(works, inHall, [front, side], [[top - 0.5 + fan * 0.125, 0.16 + fan * 0.075], [top - 0.4 + fan * 0.125, 0.2 + fan * 0.075]], 12, fan % 2 === 0 ? WORK_PAINT.gold : WORK_PAINT.jade, fan % 2 === 0 ? 'gold' : 'painted');
}

function flights(works: Works, sign: number): void {
  const { from, to, landing, inner, outer, treads } = flight;
  const [near, far] = [Math.min(sign * inner, sign * outer), Math.max(sign * inner, sign * outer)];
  const run = (to - from) / treads;
  const rise = gallery.level / treads;
  for (let index = 0; index < treads; index++) {
    const [a, b, top] = [from + index * run, from + (index + 1) * run, (index + 1) * rise];
    quad(works, [[a - 0.02, top, near], [b, top, near], [b, top, far], [a - 0.02, top, far]], WORK_PAINT.timber, 'wood', [0, 1, 0]);
    quad(works, [[a, top - rise, near], [a, top - rise, far], [a, top, far], [a, top, near]], WORK_PAINT.maroon, 'lacquer', [-1, 0, 0]);
    for (const [side, facing] of [[near, -1], [far, 1]] as const) quad(works, [[a, 0, side], [b, 0, side], [b, top, side], [a, top, side]], WORK_PAINT.oxblood, 'lacquer', [0, 0, facing]);
  }
  block(works, inHall, { at: [(to + landing) / 2, 0, sign * (inner + outer) * 0.5], half: [(landing - to) / 2, (outer - inner) / 2], tall: gallery.level }, WORK_PAINT.oxblood, 'lacquer');
  quad(works, [[to, gallery.level + 0.004, near], [landing, gallery.level + 0.004, near], [landing, gallery.level + 0.004, far], [to, gallery.level + 0.004, far]], WORK_PAINT.timber, 'wood', [0, 1, 0]);
  railing(works, inHall, [from, 0.1, sign * (inner - 0.05)], [to, gallery.level, sign * (inner - 0.05)]);
  railing(works, inHall, [to, gallery.level, sign * (inner - 0.05)], [landing, gallery.level, sign * (inner - 0.05)]);
  railing(works, inHall, [landing + 0.05, gallery.level, sign * inner], [landing + 0.05, gallery.level, sign * outer]);
  for (let step = 0; step < 6; step++) block(works, inHall, { at: [from + 1.2 + step * 1.25, 0.12, sign * (inner - 0.03)], half: [0.05, 0.02], tall: ((1.2 + step * 1.25) / (to - from)) * gallery.level - 0.35 }, WORK_PAINT.gold, 'gold');
}

function ceiling(works: Works): void {
  const panel = (f0: number, f1: number, s0: number, s1: number): void => quad(works, [[f0, hall.tall, s0], [f1, hall.tall, s0], [f1, hall.tall, s1], [f0, hall.tall, s1]], WORK_PAINT.green, 'coffer', [0, -1, 0]);
  panel(-hall.front, hall.front, well.side, hall.side);
  panel(-hall.front, hall.front, -hall.side, -well.side);
  panel(well.front, hall.front, -well.side, well.side);
  panel(-hall.front, -well.front, -well.side, well.side);
  const rib = (from: Vec3, to: Vec3): void => {
    const middle = scale(add(from, to), 0.5);
    block(works, inHall, { at: [middle[0], hall.tall - 0.12, middle[2]], half: [Math.max(0.05, Math.abs(to[0] - from[0]) / 2), Math.max(0.05, Math.abs(to[2] - from[2]) / 2)], tall: 0.12 }, WORK_PAINT.maroon, 'lacquer');
  };
  const ribs = (half: number, gap: number, other: number, along: (a: number, b: number) => Vec3): void => {
    for (let index = -Math.floor(half / T.coffer); index <= half / T.coffer; index++) {
      const at = index * T.coffer;
      if (Math.abs(at) > gap) rib(along(at, -other), along(at, other));
      else for (const sign of [1, -1]) rib(along(at, sign * (other === hall.side ? well.side : well.front)), along(at, sign * other));
    }
  };
  ribs(hall.front, well.front, hall.side, (a, b) => [a, 0, b]);
  ribs(hall.side, well.side, hall.front, (a, b) => [b, 0, a]);
}

function highDome(works: Works): void {
  const rings = T.domeRings;
  const radiusOf = (ring: number): number => 4.26 * (1 - ring / rings) ** 0.82 + 0.4 * (ring / rings);
  const heightOf = (ring: number): number => well.tall + dome * (ring / rings) ** 0.85;
  const corner = (ring: number, turn: number, height: number, radius: number): Vec3 => {
    const angle = ((turn + 0.5) / 8) * 2 * Math.PI + ring * (Math.PI / 24);
    return [Math.cos(angle) * radius, height, Math.sin(angle) * radius];
  };
  const paints = [WORK_PAINT.gold, WORK_PAINT.blue, WORK_PAINT.lacquer, WORK_PAINT.green] as const;
  for (let ring = 0; ring < rings; ring++) {
    const [radius, next, low, high] = [radiusOf(ring), radiusOf(ring + 1), heightOf(ring), heightOf(ring + 1)];
    const paint = paints[ring % paints.length]!;
    const matter = paint === WORK_PAINT.gold ? 'gold' : paint === WORK_PAINT.lacquer ? 'lacquer' : 'painted';
    for (let turn = 0; turn < 8; turn++) {
      const [a, b] = [corner(ring, turn, low, radius), corner(ring, turn + 1, low, radius)];
      const [c, d] = [corner(ring, turn + 1, high, radius), corner(ring, turn, high, radius)];
      const inward: Vec3 = [-(a[0] + b[0]), 0, -(a[2] + b[2])];
      quad(works, [a, b, c, d], paint, matter, inward);
      quad(works, [d, c, corner(ring + 1, turn + 1, high, next * 0.92), corner(ring + 1, turn, high, next * 0.92)], WORK_PAINT.maroon, 'lacquer', [0, -1, 0]);
      for (let part = 0; part < 4; part++) {
        const at = add(scale(a, 1 - (part + 0.5) / 4), scale(b, (part + 0.5) / 4));
        const to = add(at, scale(normalize(inward), (radius - next) * 0.75 + 0.05));
        stick(works, [at[0], high - 0.1, at[2]], [to[0], high - 0.03, to[2]], 0.045, WORK_PAINT.gold, 'gold', 4);
      }
    }
    if (ring > 0) continue;
    const square = (turn: number): Vec3 => {
      const at = corner(0, turn, low, 1);
      const reach = Math.min(well.front / Math.abs(at[0]), well.side / Math.abs(at[2]));
      return [at[0] * reach, low, at[2] * reach];
    };
    for (let turn = 0; turn < 8; turn++) quad(works, [corner(0, turn, low, radius), corner(0, turn + 1, low, radius), square(turn + 1), square(turn)], WORK_PAINT.blue, 'painted', [0, -1, 0]);
  }
  const top = heightOf(rings);
  smoothTurned(works, inHall, [0, 0], [[top + 0.02, 0.001], [top, 0.42], [top - 0.05, 0.3], [top - 0.02, 0.16], [top - 0.14, 0.09], [top - 0.2, 0.001]], 16, WORK_PAINT.gold, 'gold');
}

function statueAndAltar(works: Works, figure: SoftSolid): void {
  const [front, side] = [altar.front, altar.side];
  const slab = (low: number, tall: number, grows: number, paint: Paint, matter: WorkMatter): void => block(works, inHall, { at: [front, low, side], half: [altar.deep + grows, altar.wide + grows], tall }, paint, matter);
  slab(0, 0.16, 0.1, WORK_PAINT.marble, 'stone');
  slab(0.16, 0.1, 0.02, WORK_PAINT.gold, 'gold');
  slab(0.26, 0.42, -0.1, WORK_PAINT.lacquer, 'lacquer');
  slab(0.68, 0.09, 0, WORK_PAINT.gold, 'gold');
  slab(0.77, altar.tall - 0.77, 0.1, WORK_PAINT.maroon, 'lacquer');
  const edge = front + altar.deep + 0.115;
  for (let fold = 0; fold < 40; fold++) {
    const at = (index: number): number => -1.5 + (index / 40) * 3;
    const lift = (index: number): number => 0.018 * Math.sin(index * 1.7);
    const low = (index: number): number => 0.3 + 0.05 * Math.abs(Math.sin((index / 40) * Math.PI * 5));
    quad(works, [[edge + lift(fold), altar.tall + 0.005, at(fold)], [edge + lift(fold + 1), altar.tall + 0.005, at(fold + 1)], [edge + lift(fold + 1) * 2, low(fold + 1), at(fold + 1)], [edge + lift(fold) * 2, low(fold), at(fold)]], WORK_PAINT.ochre, 'silk', [1, 0, 0]);
  }
  const [x, y, z] = seat;
  smoothTurned(works, inHall, [x, z], [[altar.tall, 1.3], [altar.tall + 0.08, 1.34], [altar.tall + 0.14, 1.12], [altar.tall + 0.3, 1.1], [y, 1.36], [y + 0.02, 0.001]], 32, WORK_PAINT.gold, 'gold');
  petals(works, [x, altar.tall + 0.14, z], 1.12, 22, 0.42, 0.28, WORK_PAINT.gold, 'gold');
  petals(works, [x, altar.tall + 0.1, z], 1.26, 22, 0.26, 0.32, [0.95, 0.5, 0.12], 'gold');
  put(works, figure, [x - 0.1, y, z], statue, 0, WORK_PAINT.gold, 'gold');
  const halo = (turn: number, radius: number): Vec3 => [x - 0.5, y + 1.78 * statue + Math.sin(turn) * radius * 1.35, z + Math.cos(turn) * radius * 1.35];
  for (let part = 0; part < 48; part++) {
    const [from, to] = [(part / 48) * 2 * Math.PI, ((part + 1) / 48) * 2 * Math.PI];
    stick(works, halo(from, 0.62), halo(to, 0.62), 0.022, WORK_PAINT.gold, 'gold', 5);
    if (part % 2 === 0) stick(works, halo(from, 0.62), halo(from, part % 4 === 0 ? 0.86 : 0.74), 0.013, WORK_PAINT.gold, 'gold', 4);
  }
  stick(works, [x - 0.5, y, z], halo(-Math.PI / 2, 0.62), 0.03, WORK_PAINT.gold, 'gold', 6);
  for (const [f, s] of attendants) {
    smoothTurned(works, inHall, [f, s], [[0, 0.62], [0.12, 0.62], [0.18, 0.5], [0.7, 0.5], [0.8, 0.62], [0.9, 0.62], [0.91, 0.001]], 20, WORK_PAINT.marble, 'stone');
    put(works, figure, [f - 0.05, 0.9, s], 0.66, 0, WORK_PAINT.bronze, 'bronze');
  }
}

function offerings(works: Works): void {
  const table = altar.tall;
  const front = altar.front + altar.deep - 0.18;
  for (const side of T.candles) {
    const tall = 0.24 + 0.1 * Math.abs(Math.sin(side * 7));
    smoothTurned(works, inHall, [front, side], [[table, 0.085], [table + 0.02, 0.085], [table + 0.05, 0.03], [table + 0.16, 0.025], [table + 0.18, 0.06], [table + 0.2, 0.06]], 12, WORK_PAINT.gold, 'gold');
    smoothTurned(works, inHall, [front, side], [[table + 0.2, 0.032], [table + 0.2 + tall, 0.03], [table + 0.205 + tall, 0.001]], 10, [0.8, 0.62, 0.4], 'plaster');
    smoothTurned(works, inHall, [front, side], [[table + 0.21 + tall, 0.004], [table + 0.245 + tall, 0.017], [table + 0.275 + tall, 0.011], [table + 0.32 + tall, 0]], 8, WORK_PAINT.flame, 'flame');
  }
  for (const side of [-0.8, 0.8]) {
    smoothTurned(works, inHall, [front, side], [[table, 0.075], [table + 0.1, 0.11], [table + 0.2, 0.09], [table + 0.29, 0.04], [table + 0.33, 0.065]], 16, WORK_PAINT.blue, 'lacquer');
    for (let stem = 0; stem < 3; stem++) {
      const turn = stem * 2.1 + side;
      const top: Vec3 = [front + Math.cos(turn) * 0.13, table + 0.62 + stem * 0.09, side + Math.sin(turn) * 0.13];
      stick(works, [front, table + 0.3, side], top, 0.007, WORK_PAINT.green, 'wood', 4);
      petals(works, top, 0.022, 8, 0.11, 0.06, [0.85, 0.32, 0.4], 'silk');
      petals(works, top, 0.012, 6, 0.12, 0.025, [0.9, 0.55, 0.55], 'silk');
    }
  }
  for (const [height, reach, count] of [[0.06, 0.09, 5], [0.15, 0.05, 3], [0.23, 0, 1]] as const) {
    for (let fruit = 0; fruit < count; fruit++) {
      const turn = (fruit / count) * 2 * Math.PI;
      smoothTurned(works, inHall, [front + Math.cos(turn) * reach, Math.sin(turn) * reach], [[table + height - 0.05, 0.005], [table + height - 0.03, 0.04], [table + height, 0.052], [table + height + 0.03, 0.04], [table + height + 0.05, 0.005]], 10, WORK_PAINT.ochre, 'silk');
    }
  }
  const { front: f, side: s, reach, tall } = censer;
  smoothTurned(works, inHall, [f, s], [[0.36, 0.05], [0.4, 0.24], [0.55, reach * 0.95], [0.78, reach], [0.92, reach * 0.8], [0.98, reach * 0.84], [1.04, reach * 0.98], [1.08, reach * 0.98], [1.08, reach * 0.84], [0.98, reach * 0.8], [0.96, 0.01]], 26, WORK_PAINT.bronze, 'bronze');
  smoothTurned(works, inHall, [f, s], [[0.97, reach * 0.82], [0.99, reach * 0.4], [1, 0.01]], 26, WORK_PAINT.plaster, 'cloth');
  for (let leg = 0; leg < 3; leg++) {
    const turn = (leg / 3) * 2 * Math.PI + 0.5;
    stick(works, [f + Math.cos(turn) * 0.38, 0, s + Math.sin(turn) * 0.38], [f + Math.cos(turn) * 0.26, 0.5, s + Math.sin(turn) * 0.26], 0.055, WORK_PAINT.bronze, 'bronze', 8);
  }
  for (const sign of [1, -1]) {
    const handle: readonly Vec3[] = [[f, 1.02, s + sign * 0.38], [f, 1.14, s + sign * 0.5], [f, tall + 0.1, s + sign * 0.5], [f, tall + 0.1, s + sign * 0.36]];
    handle.slice(1).forEach((to, index) => stick(works, handle[index]!, to, 0.032, WORK_PAINT.bronze, 'bronze', 7));
  }
  for (let index = 0; index < 9; index++) {
    const at: Vec3 = [f + Math.cos(index * 2.4) * 0.05 * Math.sqrt(index), 1, s + Math.sin(index * 2.4) * 0.05 * Math.sqrt(index)];
    const top = add(at, [Math.cos(index) * 0.03, 0.42 + 0.05 * Math.sin(index * 3), Math.sin(index) * 0.03]);
    stick(works, at, top, 0.0055, WORK_PAINT.maroon, 'wood', 4);
    stick(works, top, add(top, [0, 0.014, 0]), 0.0075, WORK_PAINT.flame, 'flame', 4);
  }
}

function lamps(works: Works): void {
  for (const [front, height, side] of lanterns) {
    const isHigh = height > 9;
    const [reach, tall, hung] = isHigh ? [0.95, 1.5, well.tall + dome - 0.1] : [0.42, 0.95, height > gallery.level ? T.beam.low : gallery.level - gallery.thick];
    const ring = (low: number, high: number, wide: number, paint: Paint, matter: WorkMatter): void => turnedShape(works, inHall, [front, side], [[low, wide * 0.94], [high, wide]], 16, paint, matter);
    for (let step = 0; step < 4; step++) {
      const share = step / 4;
      ring(height + tall * share, height + tall * (share + 0.21), reach * (0.4 + 0.2 * step), WORK_PAINT.lantern, 'lantern');
      ring(height + tall * (share + 0.21), height + tall * (share + 0.25), reach * (0.46 + 0.2 * step), WORK_PAINT.gold, 'gold');
    }
    for (let fin = 0; fin < 8; fin++) {
      const turn = ((fin + 0.5) / 8) * 2 * Math.PI;
      stick(works, [front + Math.cos(turn) * reach * 0.42, height - 0.06, side + Math.sin(turn) * reach * 0.42], [front + Math.cos(turn) * reach * 1.08, height + tall * 1.08, side + Math.sin(turn) * reach * 1.08], 0.016, WORK_PAINT.gold, 'gold', 4);
      stick(works, [front + Math.cos(turn) * reach * 1.08, height + tall * 1.08, side + Math.sin(turn) * reach * 1.08], [front, Math.min(hung, height + tall * 2.1), side], 0.011, WORK_PAINT.gold, 'gold', 4);
    }
    smoothTurned(works, inHall, [front, side], [[height - 0.2, 0], [height - 0.1, 0.07], [height, reach * 0.42], [height + 0.03, 0.001]], 14, WORK_PAINT.gold, 'gold');
    stick(works, [front, Math.min(hung, height + tall * 2.1), side], [front, hung, side], 0.02, WORK_PAINT.gold, 'gold', 5);
  }
}

function restingPlaces(works: Works): void {
  const cushion = (front: number, low: number, side: number): void => {
    const { reach, tall } = T.cushions;
    smoothTurned(works, inHall, [front, side], [[low, reach * 0.9], [low + tall * 0.5, reach], [low + tall * 0.9, reach * 0.86], [low + tall, reach * 0.5], [low + tall * 0.92, 0.001]], 18, WORK_PAINT.ochre, 'silk');
  };
  for (const front of T.cushions.front) for (const side of T.cushions.sides) for (const sign of [1, -1]) cushion(front, 0, sign * side);
  for (const side of [-10.6, -8.2, 8.2, 10.6]) cushion(8.4, gallery.level, side);
  for (const [front, side] of benches) {
    block(works, inHall, { at: [front, bench.tall - 0.09, side], half: [bench.half, bench.deep], tall: 0.09 }, WORK_PAINT.timber, 'wood');
    block(works, inHall, { at: [front, bench.tall, side], half: [bench.half - 0.08, bench.deep - 0.05], tall: 0.05 }, WORK_PAINT.jade, 'silk');
    for (const sign of [1, -1]) block(works, inHall, { at: [front + sign * (bench.half - 0.2), 0, side], half: [0.06, bench.deep - 0.04], tall: bench.tall - 0.09 }, WORK_PAINT.lacquer, 'lacquer');
  }
}

function drumAndBell(works: Works): void {
  const { front, side } = drum;
  const lying: Place = (a, h, b) => [front + b, 1.18 + a, side + h];
  smoothTurned(works, lying, [0, 0], [[-0.46, 0.44], [-0.3, 0.53], [0, 0.57], [0.3, 0.53], [0.46, 0.44]], 28, WORK_PAINT.lacquer, 'lacquer');
  for (const sign of [1, -1]) {
    smoothTurned(works, lying, [0, 0], [[sign * 0.46, 0.44], [sign * 0.47, 0.42], [sign * 0.472, 0.001]], 28, [0.75, 0.6, 0.4], 'lacquer');
    for (let stud = 0; stud < 28; stud++) {
      const turn = (stud / 28) * 2 * Math.PI;
      block(works, lying, { at: [Math.cos(turn) * 0.46, sign * 0.42 - 0.012, Math.sin(turn) * 0.46], half: [0.014, 0.014], tall: 0.024 }, WORK_PAINT.gold, 'gold');
    }
    for (const leg of [1, -1]) stick(works, [front + leg * 0.5, 0, side + sign * 0.36], [front - leg * 0.3, 1.2, side + sign * 0.36], 0.045, WORK_PAINT.timber, 'wood', 7);
  }
  const hangs = [bell.front, bell.side] as const;
  smoothTurned(works, inHall, hangs, [[0.72, 0.46], [0.76, 0.47], [0.84, 0.42], [1.2, 0.37], [1.5, 0.33], [1.68, 0.2], [1.72, 0.001]], 26, WORK_PAINT.bronze, 'bronze');
  for (const sign of [1, -1]) stick(works, [bell.front + sign * 0.62, 0, bell.side], [bell.front + sign * 0.56, 2.1, bell.side], 0.06, WORK_PAINT.lacquer, 'lacquer', 8);
  stick(works, [bell.front - 0.8, 2.06, bell.side], [bell.front + 0.8, 2.06, bell.side], 0.07, WORK_PAINT.lacquer, 'lacquer', 8);
  stick(works, [bell.front, 1.7, bell.side], [bell.front, 2.06, bell.side], 0.03, WORK_PAINT.bronze, 'bronze', 6);
}

export interface HallWork {
  readonly chores: readonly (() => void)[];
  readonly finished: () => Float32Array<ArrayBuffer>;
}

export function hallWork(drapes: readonly Drape[] = []): HallWork {
  const works: Works = { data: [] };
  let figure: SoftSolid = { corners: [] };
  return {
    chores: [
      () => room(works),
      () => timberwork(works),
      () => galleries(works),
      () => ceiling(works),
      () => highDome(works),
      () => {
        figure = seatedBuddha();
      },
      () => statueAndAltar(works, figure),
      () => offerings(works),
      () => lamps(works),
      () => restingPlaces(works),
      () => drumAndBell(works),
      () => hangCloths(works, drapes),
      () => hangChimes(works),
    ],
    finished: () => finished(works),
  };
}
