/** @central The parts of a stone bridge as triangles. Every kind of part has its own geometry and its own stone: wedges stand proud in the arches with a chamfer round each, windows are cut through the wall and splay inwards, treads wind round their well, and banners hang in folds. A corner holds its place, its normal, where it lies on its stone in metres, how much open sky reaches it, and one number for its stone and for the tower it is inside of (`stoneCode`). Beds run level through neighbouring parts, and on a sloping road they follow the road. What only a visitor inside a tower can see goes into `inside`. */
import { hurried, type Patient } from '../../math/patience.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Arch, type Bridge, type Flat, type Floor, FULL_TURN, type Gate, gateParts, type Opening, MASONRY, masonryPlanPatiently, openingHalf, openingTop, type Part, type Prism, type Seen, type Stair, type Stone, type Tube, turnBetween, turnFrom } from '../../world/bridges/index.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { joined } from '../measured.ts';

export const STONE_ORDER = ['ashlar', 'bossed', 'dressed', 'paving', 'slate', 'banner', 'gold', 'iron', 'pane'] as const satisfies readonly Stone[];
export const STONE_TILE = 4;
export const STONE_COURSES = { dressed: 4, dressedBlocks: 3 } as const;

export const OPEN_SKY = { full: 1, foot: 0.82, under: 0.42, vault: 0.5, jamb: 0.55, sheltered: 0.38, inside: 0.16, reveal: 0.7 } as const;
export const MASONRY_MESH = { chamfer: 0.045, slices: 4, openingSteps: 6, vaultSteps: 2, surround: { wide: 0.26, proud: 0.09 }, banner: { across: 14, down: 18, folds: 3.2, deep: 0.13 } } as const;

export type MasonryMesh = Readonly<Record<Seen, Float32Array<ArrayBuffer>>>;

interface Corner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly on: Flat;
  readonly sky: number;
}

type Quad = readonly [Corner, Corner, Corner, Corner];
type Lay = (corners: Quad, stone?: Stone) => void;

export const stoneCode = (stone: Stone, tower: number): number => STONE_ORDER.indexOf(stone) + STONE_ORDER.length * tower;

const round = (angle: number, radius: number, height: number, [x, z]: Flat): Vec3 => [x + Math.cos(angle) * radius, height, z + Math.sin(angle) * radius];
const outward = (angle: number, up = 0): Vec3 => normalize([Math.cos(angle), up, Math.sin(angle)]);
const roundTile = (radius: number): number => (Math.max(1, Math.round((FULL_TURN * radius) / STONE_TILE)) * STONE_TILE) / FULL_TURN;
const levelled = ([x, , z]: Vec3): Flat => [z, x];

function flatQuad(lay: Lay, points: readonly [Vec3, Vec3, Vec3, Vec3], normal: Vec3, on: (point: Vec3) => Flat, sky: number, stone?: Stone): void {
  lay(points.map((at): Corner => ({ at, normal, on: on(at), sky })) as unknown as Quad, stone);
}

function layPrism(lay: Lay, part: Prism, own: number): void {
  const { at: [x, y, z], plan, tall, grows: [bottom, top], slope, bevel, isRound, showsUnder, showsTop, bore, stone } = part;
  const lowAt = (px: number): number => y + slope * (px - x);
  const cornerAt = ([px, pz]: Flat, share: number, inset = 0): Vec3 => {
    const grown = bottom + (top - bottom) * share;
    const size = Math.max(Math.hypot(px, pz), 1e-6);
    const kept = grown - inset / size;
    return [x + px * kept, lowAt(x + px * kept) + tall * share, z + pz * kept];
  };
  const bedOf = ([px, py]: Vec3): number => (stone === 'dressed' ? py - lowAt(px) + 0.06 : slope === 0 ? py : py - lowAt(px));
  const wide = Math.max(...plan.map(([px, pz]) => Math.hypot(px, pz)));
  const lean = ((bottom - top) * wide) / tall;
  const sideTop = 1 - Math.min(0.5, bevel / tall);
  const slices = isRound && Math.abs(bottom - top) > 0.15 ? MASONRY_MESH.slices : 1;
  const tile = roundTile(wide * Math.max(bottom, top));
  plan.forEach((from, index) => {
    const to = plan[(index + 1) % plan.length]!;
    const [fromAngle, sweep] = [Math.atan2(from[1], from[0]), FULL_TURN / plan.length];
    const tangent: Flat = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(...tangent);
    const rises = sub(cornerAt(from, 1), cornerAt(from, 0));
    const straight = normalize(cross(rises, [tangent[0], slope * tangent[0], tangent[1]]));
    const middle: Vec3 = [from[0] + to[0], 0, from[1] + to[1]];
    const flat = dot(straight, middle) < 0 ? scale(straight, -1) : straight;
    const runs = (point: Vec3): number => (point[0] * tangent[0] + point[2] * tangent[1]) / long + own;
    for (let slice = 0; slice < slices; slice++) {
      const [low, high] = [(slice / slices) * sideTop, ((slice + 1) / slices) * sideTop];
      const corner = (which: Flat, turn: number, share: number): Corner => {
        const at = cornerAt(which, share);
        const angle = fromAngle + turn * sweep;
        return { at, normal: isRound ? outward(angle, lean) : flat, on: [isRound ? angle * tile : runs(at), bedOf(at)], sky: showsUnder ? OPEN_SKY.full : OPEN_SKY.foot + (OPEN_SKY.full - OPEN_SKY.foot) * share };
      };
      lay([corner(from, 0, low), corner(to, 1, low), corner(to, 1, high), corner(from, 0, high)]);
    }
    if (bevel > 0) {
      const [a, b, c, d] = [cornerAt(from, sideTop), cornerAt(to, sideTop), cornerAt(to, 1, bevel), cornerAt(from, 1, bevel)];
      flatQuad(lay, [a, b, c, d], normalize(add(flat, [0, 1, 0])), (at) => [runs(at), bedOf(at)], OPEN_SKY.full);
    }
  });
  const level = (share: number, sky: number, normal: Vec3): void => {
    const rim = plan.map((corner) => cornerAt(corner, share, share === 1 ? bevel : 0));
    const on = (at: Vec3): Flat => (stone === 'dressed' ? [at[0] + own, 0.5 + Math.min(0.4, Math.max(-0.4, at[2] - z))] : levelled(at));
    if (bore > 0) {
      const hole = plan.map(([px, pz]): Vec3 => [x + px * bore, rim[0]![1], z + pz * bore]);
      rim.forEach((from, index) => {
        const next = (index + 1) % rim.length;
        flatQuad(lay, [from, rim[next]!, hole[next]!, hole[index]!], normal, on, sky);
      });
      return;
    }
    for (let index = 1; index + 1 < rim.length; index += 2) flatQuad(lay, [rim[0]!, rim[index]!, rim[index + 1]!, rim[Math.min(index + 2, rim.length - 1)]!], normal, on, sky);
  };
  if (showsTop && top > 0.05) level(1, OPEN_SKY.full, normalize([-slope, 1, 0]));
  if (showsUnder && bottom > 0.05) level(0, OPEN_SKY.under, normalize([slope, -1, 0]));
}

function layArch(lay: Lay, layWedge: Lay, part: Arch, dice: () => number, look: { readonly ring: number; readonly proud: number; readonly keystone: number }): void {
  const { at: [x, y, z], runs, opens, crown, wide, half, topAt, voussoirs } = part;
  const place = (along: number, height: number, across: number): Vec3 => (runs === 'ahead' ? [x + along, y + height, z + across] : [x + across, y + height, z + along]);
  const way = (along: number, up: number, across: number): Vec3 => sub(place(along, up, across), place(0, 0, 0));
  const steps = voussoirs * MASONRY_MESH.vaultSteps;
  const bow = (turn: number): Flat => [-Math.cos(turn * Math.PI) * opens, Math.sin(turn * Math.PI) * crown];
  const lines = [[-wide, 0] as const, [-opens, 0] as const, ...Array.from({ length: steps - 1 }, (_, index) => bow((index + 1) / steps)), [opens, 0] as const, [wide, 0] as const];
  let long = 0;
  lines.slice(1).forEach(([x1, y1], index) => {
    const [x0, y0] = lines[index]!;
    [-1, 1].forEach((side) => flatQuad(lay, [place(x0, y0, side * half), place(x1, y1, side * half), place(x1, topAt(x1) - y, side * half), place(x0, topAt(x0) - y, side * half)], way(0, 0, side), (at) => [runs === 'ahead' ? at[0] : at[2], at[1]], OPEN_SKY.full));
    const reach = Math.hypot(x1 - x0, y1 - y0);
    const inwardAt = (px: number, py: number): Vec3 => (y0 === 0 && y1 === 0 ? way(0, -1, 0) : normalize(way(-px / opens ** 2, -py / crown ** 2, 0)));
    const [from, to] = [long, long + reach];
    long = to;
    lay([[x0, y0, -half, from], [x1, y1, -half, to], [x1, y1, half, to], [x0, y0, half, from]].map(([px, py, pz, run]): Corner => ({ at: place(px!, py!, pz!), normal: inwardAt(px!, py!), on: [pz!, run!], sky: OPEN_SKY.vault })) as unknown as Quad);
    if (runs === 'aside') flatQuad(lay, [place(x0, topAt(x0) - y, -half), place(x1, topAt(x1) - y, -half), place(x1, topAt(x1) - y, half), place(x0, topAt(x0) - y, half)], [0, 1, 0], levelled, OPEN_SKY.full, 'paving');
  });
  const wedge = (index: number, side: number): void => {
    const isKey = index === (voussoirs - 1) / 2;
    const ring = look.ring + (isKey ? look.keystone : 0);
    const front = half + look.proud + (isKey ? 0.1 : 0.03 * dice());
    const { chamfer } = MASONRY_MESH;
    const width = (Math.PI * (opens + crown)) / 2 / voussoirs;
    const edge = chamfer / width / voussoirs;
    const [start, end] = [index / voussoirs, (index + 1) / voussoirs];
    const point = (turn: number, out: number, across: number): Vec3 => {
      const [px, py] = bow(turn);
      const [nx, ny] = [px / opens ** 2, py / crown ** 2];
      const size = Math.max(Math.hypot(nx, ny), 1e-6);
      return place(px + (nx / size) * out, py + (ny / size) * out, side * across);
    };
    const own = Math.floor(dice() * STONE_COURSES.dressedBlocks * 8);
    const block = STONE_TILE / STONE_COURSES.dressedBlocks;
    const row = Math.floor(dice() * STONE_COURSES.dressed);
    const on = (turn: number, out: number): Flat => [(own + 0.08 + 0.84 * (turn - start) * voussoirs) * block, row + 0.07 + (0.86 * (out + 0.02)) / (look.ring + look.keystone)];
    const corner = (turn: number, out: number, across: number, normal: Vec3, sky: number = OPEN_SKY.full): Corner => ({ at: point(turn, out, across), normal, on: on(turn, out), sky });
    const face = way(0, 0, side);
    const [a, b, low, high] = [start + edge, end - edge, chamfer, ring - chamfer];
    const [px, py] = bow((start + end) / 2);
    const out = normalize(way(px / opens ** 2, py / crown ** 2, 0));
    const aside = normalize(sub(point(end, 0, front), point(start, 0, front)));
    layWedge([corner(a, low, front, face), corner(b, low, front, face), corner(b, high, front, face), corner(a, high, front, face)], 'dressed');
    const slant = (normal: Vec3, [t0, o0, t1, o1]: readonly [number, number, number, number], [t2, o2, t3, o3]: readonly [number, number, number, number]): void => layWedge([corner(t0, o0, front, normal), corner(t1, o1, front, normal), corner(t3, o3, front - chamfer, normal), corner(t2, o2, front - chamfer, normal)], 'dressed');
    slant(normalize(add(face, out)), [a, high, b, high], [start, ring, end, ring]);
    slant(normalize(sub(face, out)), [a, low, b, low], [start, 0, end, 0]);
    slant(normalize(sub(face, aside)), [a, low, a, high], [start, 0, start, ring]);
    slant(normalize(add(face, aside)), [b, low, b, high], [end, 0, end, ring]);
    layWedge([corner(start, ring, front - chamfer, out), corner(end, ring, front - chamfer, out), corner(end, ring, half - 0.02, out), corner(start, ring, half - 0.02, out)], 'dressed');
    layWedge([corner(start, 0, front - chamfer, scale(out, -1), OPEN_SKY.vault), corner(end, 0, front - chamfer, scale(out, -1), OPEN_SKY.vault), corner(end, 0, half - 0.02, scale(out, -1), OPEN_SKY.vault), corner(start, 0, half - 0.02, scale(out, -1), OPEN_SKY.vault)], 'dressed');
  };
  for (let index = 0; index < voussoirs; index++) [-1, 1].forEach((side) => wedge(index, side));
}

function wallColumns(part: Tube, radius: number): readonly number[] {
  const { openings, sides } = part;
  const edges = openings.flatMap((opening) => {
    const half = openingHalf(opening, part, radius) / radius;
    return Array.from({ length: MASONRY_MESH.openingSteps + 1 }, (_, step) => turnFrom(0, opening.angle + half * ((2 * step) / MASONRY_MESH.openingSteps - 1)));
  });
  const regular = Array.from({ length: sides }, (_, index) => (index / sides) * FULL_TURN).filter((angle) => edges.every((edge) => turnBetween(edge, angle) > 0.02));
  return [...regular, ...edges].toSorted((a, b) => a - b).filter((angle, index, all) => index === 0 || angle - all[index - 1]! > 1e-5);
}

function layWall(lay: Lay, part: Tube, isOuter: boolean): void {
  const { at, low, tall, outer: [wide, narrow], inner, openings, tower } = part;
  const radius = isOuter ? wide : inner;
  const radiusAt = (height: number): number => (isOuter ? wide + ((narrow - wide) * (height - low)) / tall : inner);
  const tile = roundTile(radius);
  const columns = wallColumns(part, Math.max(wide, narrow) === radius || !isOuter ? radius : Math.max(wide, narrow));
  const sky = isOuter ? OPEN_SKY.full : tower ? OPEN_SKY.inside : OPEN_SKY.sheltered;
  const corner = (angle: number, height: number): Corner => ({ at: round(angle, radiusAt(height), height, at), normal: scale(outward(angle), isOuter ? 1 : -1), on: [angle * tile, height], sky });
  const seamAt = (angle: number, bottom: number, top: number): readonly number[] => {
    const touching = openings.filter((opening) => turnBetween(angle, opening.angle) * radius < openingHalf(opening, part, radius) + 1e-4);
    const meets = touching.flatMap((opening) => [opening.low, openingTop(opening, openingHalf(opening, part, radius), Math.min(turnBetween(angle, opening.angle) * radius, openingHalf(opening, part, radius)))]);
    return [bottom, ...meets.filter((height) => height > bottom + 1e-3 && height < top - 1e-3).toSorted((a, b) => a - b), top];
  };
  columns.forEach((from, index) => {
    const to = index + 1 < columns.length ? columns[index + 1]! : columns[0]! + FULL_TURN;
    const middle = (from + to) / 2;
    const cut = openings.filter((opening) => turnBetween(middle, opening.angle) * radius < openingHalf(opening, part, radius)).toSorted((a, b) => a.low - b.low);
    const heads = cut.map((opening) => [from, to].map((angle) => openingTop(opening, openingHalf(opening, part, radius), Math.min(turnBetween(angle, opening.angle) * radius, openingHalf(opening, part, radius)))) as unknown as Flat);
    const floors: readonly Flat[] = [[low, low], ...heads];
    const ceilings: readonly Flat[] = [...cut.map((opening): Flat => [opening.low, opening.low]), [low + tall, low + tall]];
    floors.forEach(([a, b], piece) => {
      const [d, c] = ceilings[piece]!;
      if (Math.max(d - a, c - b) <= 1e-3) return;
      const [left, right] = [seamAt(from, a, d), seamAt(to, b, c)];
      for (let rung = 0; rung + 1 < Math.max(left.length, right.length); rung++) {
        const [l0, l1, r0, r1] = [left[rung] ?? d, left[rung + 1] ?? d, right[rung] ?? c, right[rung + 1] ?? c];
        lay([corner(from, l0), corner(to, r0), corner(to, r1), corner(from, l1)]);
      }
    });
  });
}

function laySurround(lay: Lay, { at, outer: [wide, narrow], low: foot, tall: high, inner, openings }: Tube, opening: Opening): void {
  const { openingSteps: steps, surround: { wide: band, proud } } = MASONRY_MESH;
  const { angle, low } = opening;
  const wall = wide + ((narrow - wide) * (low + opening.tall / 2 - foot)) / high;
  const half = openingHalf(opening, { inner, outer: [wide, narrow] }, wall);
  const isDoor = low <= foot + 0.01;
  const own = openings.indexOf(opening) * 0.7;
  const rim = (out: number): readonly Flat[] => {
    const arch = Array.from({ length: steps + 1 }, (_, step) => 1 - (2 * step) / steps).map((share): Flat => {
      const rise = openingTop(opening, half, Math.abs(share) * half) - (low + opening.tall - half);
      return [share * (half + out), low + opening.tall - half + rise * (1 + out / half)];
    });
    const sill = low - (isDoor ? 0 : out);
    return [[half + out, sill], ...arch, [-half - out, sill]];
  };
  const [near, far] = [rim(0), rim(band)];
  const spot = ([aside, height]: Flat, out: number): Vec3 => round(angle + aside / wall, wall + out, height, at);
  const facing = outward(angle);
  const last = isDoor ? near.length - 1 : near.length;
  for (let index = 0; index < last; index++) {
    const next = (index + 1) % near.length;
    const [a, b, c, d] = [near[index]!, near[next]!, far[next]!, far[index]!];
    const long = Math.hypot(d[0] - c[0], d[1] - c[1]);
    const away = normalize(sub(spot(d, 0), spot(a, 0)));
    const on = (u: number, v: number): Flat => [own + index * 1.9 + u, 0.06 + v];
    const corners = (points: readonly [Vec3, Vec3, Vec3, Vec3], normal: Vec3): Quad => points.map((point, turn): Corner => ({ at: point, normal, on: on(turn === 1 || turn === 2 ? long : 0, turn > 1 ? band : 0), sky: OPEN_SKY.full })) as unknown as Quad;
    lay(corners([spot(a, proud), spot(b, proud), spot(c, proud), spot(d, proud)], facing), 'dressed');
    lay(corners([spot(d, proud), spot(c, proud), spot(c, -0.05), spot(d, -0.05)], away), 'dressed');
    lay(corners([spot(a, proud), spot(b, proud), spot(b, -0.1), spot(a, -0.1)], scale(away, -1)), 'dressed');
  }
}

function layOpenings(lay: Lay, part: Tube, layDetail: Lay): void {
  const { at, outer: [wide, narrow], inner, openings, tower } = part;
  const outer = (wide + narrow) / 2;
  const { openingSteps: steps } = MASONRY_MESH;
  openings.forEach((opening) => {
    const { angle, low } = opening;
    const outline = (radius: number): readonly Vec3[] => {
      const half = openingHalf(opening, part, radius);
      const spot = (share: number, height: number): Vec3 => round(angle + (share * half) / radius, radius, height, at);
      const arch = Array.from({ length: steps + 1 }, (_, step) => 1 - (2 * step) / steps).map((share) => spot(share, openingTop(opening, half, Math.abs(share) * half)));
      return [spot(-1, low), spot(1, low), ...arch];
    };
    const [out, within] = [outline(outer), outline(inner)];
    laySurround(layDetail, part, opening);
    const middle = scale(add(add(out[0]!, out[1]!), scale(add(out[2 + steps / 2]!, [0, 0, 0]), 2)), 0.25);
    out.forEach((from, index) => {
      const next = (index + 1) % out.length;
      const [a, b, c, d] = [from, out[next]!, within[next]!, within[index]!];
      const straight = normalize(cross(sub(b, a), sub(d, a)));
      const normal = dot(straight, sub(middle, a)) < 0 ? scale(straight, -1) : straight;
      const run = Math.hypot(...sub(b, a));
      const corners = [[a, 0, 0, OPEN_SKY.reveal], [b, run, 0, OPEN_SKY.reveal], [c, run, outer - inner, tower ? OPEN_SKY.inside : OPEN_SKY.jamb], [d, 0, outer - inner, tower ? OPEN_SKY.inside : OPEN_SKY.jamb]] as const;
      lay(corners.map(([spot, u, v, sky]): Corner => ({ at: spot, normal, on: [v + index * 1.37, u + 0.08], sky })) as unknown as Quad, 'dressed');
    });
  });
}

function turnsOf(sides: number, seams: readonly number[] = []): readonly number[] {
  const regular = Array.from({ length: sides }, (_, index) => (index / sides) * FULL_TURN).filter((turn) => seams.every((seam) => turnBetween(seam, turn) > 0.01));
  return [...regular, ...seams.map((seam) => turnFrom(0, seam))].toSorted((one, other) => one - other);
}

function turnsWithin(turns: readonly number[], [from, to]: Flat): readonly number[] {
  return [from, ...turns.map((turn) => from + turnFrom(from, turn)).filter((turn) => turn > from + 1e-4 && turn < to - 1e-4).toSorted((one, other) => one - other), to];
}

function layRing(lay: Lay, at: Flat, [inner, outer]: Flat, turns: readonly number[], height: number, isUp: boolean, sky: number): void {
  turns.slice(1).forEach((b, index) => {
    const a = turns[index]!;
    flatQuad(lay, [round(a, inner, height, at), round(b, inner, height, at), round(b, outer, height, at), round(a, outer, height, at)], [0, isUp ? 1 : -1, 0], levelled, sky);
  });
}

function layFloor(lay: Lay, layUnder: Lay, { at, top, thick, outer, gap, tower }: Floor): void {
  const [high, under] = [tower ? OPEN_SKY.inside : OPEN_SKY.full, OPEN_SKY.under];
  const whole: Flat = [0, FULL_TURN];
  const turns = turnsOf(32, gap ? [gap.from, gap.from + gap.sweep] : []);
  [true, false].forEach((isUp) => {
    const [height, sky, within] = isUp ? [top, high, lay] : [top - thick, under, layUnder];
    const ring = (brush: Lay, radii: Flat, turn: Flat): void => layRing(brush, at, radii, turnsWithin(turns, turn), height, isUp, sky);
    if (!gap) {
      ring(lay, [0, outer], whole);
      return;
    }
    ring(within, [0, gap.inner], whole);
    ring(within, [gap.inner, gap.outer], [gap.from + gap.sweep, gap.from + FULL_TURN]);
    ring(lay, [gap.outer, outer], whole);
  });
  const edge = (radius: number, turn: Flat, inwards: number): void => {
    const steps = turnsWithin(turns, turn);
    for (let step = 1; step < steps.length; step++) {
      const [a, b] = [steps[step - 1]!, steps[step]!];
      lay([[a, top - thick], [b, top - thick], [b, top], [a, top]].map(([angle, height]): Corner => ({ at: round(angle!, radius, height!, at), normal: scale(outward(angle!), inwards), on: [angle! * radius, height! - top + thick + 0.1], sky: OPEN_SKY.jamb })) as unknown as Quad, 'dressed');
    }
  };
  if (!gap) return;
  edge(gap.inner, [gap.from, gap.from + gap.sweep], 1);
  edge(gap.outer, [gap.from, gap.from + gap.sweep], -1);
  [[gap.from, 1], [gap.from + gap.sweep, -1]].forEach(([angle, turn]) => {
    const [a, b] = [gap.inner, gap.outer];
    flatQuad(lay, [round(angle!, a, top - thick, at), round(angle!, b, top - thick, at), round(angle!, b, top, at), round(angle!, a, top, at)], scale(outward(angle! + Math.PI / 2), turn!), (point) => [Math.hypot(point[0] - at[0], point[2] - at[1]), point[1] - top + thick + 0.1], OPEN_SKY.jamb, 'dressed');
  });
}

function layStair(lay: Lay, { at, low, inner, outer, from, steps, perTurn, rise, thick }: Stair, dice: () => number): void {
  const turn = FULL_TURN / perTurn;
  for (let step = 0; step < steps; step++) {
    const [a, b] = [from + step * turn, from + (step + 1) * turn];
    const top = low + (step + 1) * rise;
    const own = Math.floor(dice() * 24) * (STONE_TILE / STONE_COURSES.dressedBlocks);
    const row = Math.floor(dice() * STONE_COURSES.dressed) + 0.5;
    const middle = (inner + outer) / 2;
    const tread = (angle: number, radius: number): Flat => [own + radius * 0.55, row + (angle - (a + b) / 2) * Math.min(radius, middle)];
    lay([[a, inner], [b, inner], [b, outer], [a, outer]].map(([angle, radius]): Corner => ({ at: round(angle!, radius!, top, at), normal: [0, 1, 0], on: tread(angle!, radius!), sky: OPEN_SKY.inside })) as unknown as Quad);
    flatQuad(lay, [round(a, inner, top - rise, at), round(a, outer, top - rise, at), round(a, outer, top, at), round(a, inner, top, at)], scale(outward(a + Math.PI / 2), -1), ([px, py, pz]) => [own + Math.hypot(px - at[0], pz - at[1]) * 0.55, row + py - top], OPEN_SKY.inside);
    const soffit = (height: number): number => Math.max(low, height - thick);
    lay([[a, inner, top - rise], [b, inner, top], [b, outer, top], [a, outer, top - rise]].map(([angle, radius, height]): Corner => ({ at: round(angle!, radius!, soffit(height!), at), normal: [0, -1, 0], on: [angle! * middle, radius!], sky: OPEN_SKY.inside * 0.7 })) as unknown as Quad, 'ashlar');
    [[inner, -1], [outer, 1]].forEach(([radius, side]) => radius! > 1 && lay([[a, soffit(top - rise)], [b, soffit(top)], [b, top], [a, top]].map(([angle, height]): Corner => ({ at: round(angle!, radius!, height!, at), normal: scale(outward(angle!), side!), on: [angle! * radius!, height! - top + 0.55], sky: OPEN_SKY.inside })) as unknown as Quad));
  }
}

function layBanner(lay: Lay, { at: [x, y, z], plan, tall }: Prism): void {
  const { across, down, folds, deep } = MASONRY_MESH.banner;
  const [first, second] = [plan[0]!, plan[1]!].map((corner) => corner) as [Flat, Flat];
  const third = plan[2]!;
  const ways = [[second[0] - first[0], second[1] - first[1]], [third[0] - second[0], third[1] - second[1]]] as const;
  const [thin, wide] = Math.hypot(...ways[0]) < Math.hypot(...ways[1]) ? ways : [ways[1], ways[0]];
  const half = Math.hypot(...wide) / 2;
  const along: Vec3 = scale([wide[0], 0, wide[1]], 0.5 / half);
  const thickness = Math.hypot(...thin);
  const straight: Vec3 = [thin[0] / thickness, 0, thin[1] / thickness];
  const depthAt = (u: number, v: number): number => deep * (0.25 + 0.75 * v) * (Math.sin(u * folds * Math.PI + 1.4 * v) + 0.35 * Math.sin(u * folds * 2.3 * Math.PI - 2 * v)) + 0.05 * Math.sin(v * 5);
  const pointAt = (u: number, v: number): Vec3 => add([x, y + tall * (1 - v), z], add(scale(along, u * half * (1 - 0.06 * v)), scale(straight, depthAt(u, v))));
  const corner = (i: number, j: number): Corner => {
    const [u, v] = [(2 * i) / across - 1, j / down];
    const normal = normalize(cross(sub(pointAt(u + 0.02, v), pointAt(u - 0.02, v)), sub(pointAt(u, v + 0.02), pointAt(u, v - 0.02))));
    return { at: pointAt(u, v), normal, on: [u, v], sky: OPEN_SKY.full };
  };
  for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) lay([corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]);
}

function layTube(lay: Lay, part: Tube, layInside: Lay, layDetail: Lay): void {
  const { at, low, tall, outer, inner } = part;
  layWall(lay, part, true);
  layWall(layInside, part, false);
  layOpenings(lay, part, layDetail);
  layRing(lay, at, [inner, outer[1]], turnsWithin(turnsOf(part.sides), [0, FULL_TURN]), low + tall, true, OPEN_SKY.full);
}

const LOOK = MASONRY.arch;
const SEEN = ['whole', 'detail', 'fine', 'inside'] as const satisfies readonly Seen[];
const FLOATS_AT_ONCE = 24000;

export function* partsMeshPatiently(parts: readonly Part[], seed: number): Patient<MasonryMesh> {
  const dice = diceOf(seed, 71);
  const fresh: Record<Seen, number[]> = { whole: [], detail: [], fine: [], inside: [] };
  const laid: Record<Seen, Float32Array<ArrayBuffer>[]> = { whole: [], detail: [], fine: [], inside: [] };
  const setDown = (): void => SEEN.forEach((seen) => {
    laid[seen].push(new Float32Array(fresh[seen]));
    fresh[seen] = [];
  });
  const layFor = (part: Part, seen: Seen, tower = 0): Lay => (corners, stone = part.stone) => {
    const code = stoneCode(stone, tower);
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const { at, normal, on, sky } = corners[index]!;
      fresh[seen].push(...at, ...normal, ...on, sky, code);
    }
  };
  for (const part of parts) {
    const lay = layFor(part, part.seen, part.shape === 'tube' ? 0 : part.tower);
    if (part.shape === 'tube') layTube(lay, part, layFor(part, part.tower ? 'inside' : part.seen, part.tower), layFor(part, 'detail'));
    else if (part.shape === 'arch') layArch(lay, layFor(part, 'detail'), part, dice, LOOK);
    else if (part.shape === 'stair') layStair(lay, part, dice);
    else if (part.shape === 'floor') layFloor(lay, layFor(part, part.seen, part.over), part);
    else if (part.stone === 'banner') layBanner(lay, part);
    else layPrism(lay, part, part.stone === 'dressed' ? Math.floor(dice() * 30) * 0.37 : 0);
    if (SEEN.reduce((sum, seen) => sum + fresh[seen].length, 0) < FLOATS_AT_ONCE) continue;
    setDown();
    yield;
  }
  setDown();
  return { whole: joined(laid.whole), detail: joined(laid.detail), fine: joined(laid.fine), inside: joined(laid.inside) };
}

export function* masonryMeshPatiently(bridge: Bridge, seed: number): Patient<MasonryMesh> {
  const { parts } = yield* masonryPlanPatiently(bridge);
  yield;
  return yield* partsMeshPatiently(parts, seed);
}

export function gateMesh(gate: Gate): Float32Array<ArrayBuffer> {
  const floats: number[] = [];
  gateParts(gate).forEach((part) => part.shape === 'prism' && layPrism((corners) => [0, 1, 2, 0, 2, 3].forEach((index) => {
    const { at, normal, on, sky } = corners[index]!;
    floats.push(...at, ...normal, ...on, sky, stoneCode('iron', 0));
  }), part, 0));
  return new Float32Array(floats);
}

export const masonryMesh = (bridge: Bridge, seed: number): MasonryMesh => hurried(masonryMeshPatiently(bridge, seed));
