/** @central The menu pictures of what lies in the deep of Voluna and inside the buildings of Terra: the hotel in its rock wall, the great cave and its neighbours, the tunnel, the painted dome, the hall of the temple and the drowned street. Each is drawn from a few plain shapes that say what the place is, and stays inside a ball two wide. Every room of rock is a `vault`. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import { standingStill } from './beings.ts';
import { type Form, joined, listed, moved, moving, placed, standing, strand, strandMoving } from './form.ts';
import { circle, falling, type Ground, shapedGround, star } from './lands.ts';
import { scattered, stood, strewn, TURN, wave } from './setting.ts';
import { boat, pillar, rock, tree, tube } from './things.ts';

type Spot = readonly [x: number, y: number];

const SIDES = [-1, 1] as const;
const level = (high: number): Ground => ({ form: strand([]), heightAt: () => high });
const arch = (half: number, tall: number, foot: number, z: number, rough = 0, steps = 17): readonly Vec3[] => listed(steps, (share, step): Vec3 => {
  const turn = Math.PI * share;
  const wide = 1 + rough * Math.sin(5 * turn + 2.7 * z) * Math.sin(turn) + rough * 0.4 * Math.sin(step * 2.3 + z);
  return [half * wide * Math.cos(turn), foot + tall * wide * Math.sin(turn), z];
});
const facing = (corners: readonly Spot[], z: number): Form => strand(corners.map(([x, y]): Vec3 => [x, y, z]), true);
const pane = (x: number, y: number, half: number, tall: number, z: number): Form => facing([[x - half, y], [x + half, y], [x + half, y + tall], [x - half, y + tall]], z);
const person = (tall: number, at: Vec3): Form => placed(standing(standingStill(240), tall), { at });

interface Vault {
  readonly half: number;
  readonly tall: number;
  readonly foot: number;
  readonly from: number;
  readonly to: number;
  readonly ribs: number;
  readonly narrows?: number;
}

function vault({ half, tall, foot, from, to, ribs, narrows = 0 }: Vault): Form {
  const rows = listed(ribs, (share) => arch(half * (1 - narrows * share), tall * (1 - narrows * share), foot, from + (to - from) * share, 0.09));
  const seams = [0, 4, 8, 12, 16].map((step) => strand(rows.map((row) => row[step]!)));
  return joined(...rows.map((row) => strand(row)), ...seams);
}

export function hotelInRock(): Form {
  const [front, foot, storey] = [0.12, -0.66, 0.34];
  const storeys = [0, 1, 2, 3].map((floor) => {
    const [y, half] = [foot + floor * storey, 0.66 - 0.05 * floor];
    const slab = [front, front + 0.16].map((z) => strand([[-half, y, z], [half, y, z]]));
    const ends = SIDES.map((side) => strand([[side * half, y, front], [side * half, y, front + 0.16]]));
    const rail = floor === 0 ? [] : [strand([[-half, y + 0.1, front + 0.16], [half, y + 0.1, front + 0.16]]), ...listed(9, (share) => strand([[half * (2 * share - 1), y, front + 0.16], [half * (2 * share - 1), y + 0.1, front + 0.16]]))];
    const windows = [-0.42, -0.21, 0.21, 0.42].map((x) => pane(x, y + 0.06, 0.07, 0.2, front));
    return joined(...slab, ...ends, ...rail, ...windows, ...(floor === 0 ? [strand(arch(0.1, 0.27, y, front))] : [pane(0, y + 0.03, 0.08, 0.24, front)]));
  });
  const roof = strand([[-0.56, foot + 4 * storey, front], [0.56, foot + 4 * storey, front]]);
  const cliff = SIDES.flatMap((side) => [moved(stood(rock('mesa', 0, 90), 1.62, level(foot - 0.06), 0, 0, side), ([x, y, z]) => [0.34 * x + side * 0.92, y, 0.4 * z - 0.1]), stood(rock('butte', 1, 60), 0.5, level(foot - 0.06), side * 0.8, 0.5, side * 2)]);
  const terrace = strand([[-0.66, foot, front + 0.16], [-0.5, foot, 0.72], [0.5, foot, 0.72], [0.66, foot, front + 0.16]]);
  return joined(...storeys, roof, terrace, ...cliff, person(0.2, [0.16, foot, 0.5]));
}

export function houseInRock(): Form {
  const [foot, top] = [-0.66, 0.34];
  const arched = (x: number, low: number, half: number, tall: number): Form => strand([[x - half, low, 0], [x - half, low + tall, 0], [x, low + tall + half * 0.8, 0], [x + half, low + tall, 0], [x + half, low, 0]], true);
  const courses = listed(5, (share) => strand([[-0.9, foot + (top - foot) * share, 0], [0.9, foot + (top - foot) * share, 0]]));
  const windows = SIDES.flatMap((side) => [arched(side * 0.58, foot + 0.34, 0.13, 0.28), strand([[side * 0.58, foot + 0.34, 0], [side * 0.58, foot + 0.72, 0]])]);
  const wall = facing([[-0.9, foot], [0.9, foot], [0.9, top], [-0.9, top]], -0.02);
  const overhang = strand([[-1.05, top, 0.16], [-0.6, top + 0.22, 0.1], [-0.1, top + 0.1, 0.2], [0.4, top + 0.28, 0.1], [1.05, top + 0.04, 0.16]]);
  return joined(wall, ...courses, arched(0, foot, 0.2, 0.5), ...windows, overhang, person(0.42, [0.3, foot, 0.45]));
}

export function readingRoom(): Form {
  const [foot, back] = [-0.66, -0.5];
  const boards = listed(6, (share) => strand([[-0.78, foot + 1.3 * share, back], [0.78, foot + 1.3 * share, back]]));
  const spines = listed(5, (_, shelf) => joined(...listed(22, (share, nth) => {
    const [x, y] = [-0.72 + 1.44 * share, foot + 0.26 * shelf];
    return strand([[x, y, back], [x + 0.02 * scattered(nth, shelf), y + 0.15 + 0.07 * scattered(shelf, nth), back]]);
  })));
  const top = foot + 0.34;
  const table = joined(strand([[-0.36, top, -0.02], [0.36, top, -0.02], [0.36, top, 0.34], [-0.36, top, 0.34]], true), ...SIDES.flatMap((side) => [0.02, 0.3].map((z) => strand([[side * 0.32, foot, z], [side * 0.32, top, z]]))));
  const book = joined(...SIDES.map((side) => strand([[0, top + 0.01, 0.1], [side * 0.11, top + 0.05, 0.1], [side * 0.11, top + 0.05, 0.25], [0, top + 0.01, 0.25]], true)));
  return joined(facing([[-0.78, foot], [0.78, foot], [0.78, foot + 1.3], [-0.78, foot + 1.3]], back), ...boards, ...spines, table, book, person(0.62, [0.58, foot, 0.2]));
}

export function greatCavern(): Form {
  const [foot, lit] = [-0.7, -0.15];
  const hole = moved(circle([0, 0, 0], 0.26, 18, 'y'), ([x, y, z]) => [x * (1 + 0.12 * Math.sin(9 * x)), y + 0.56, z + lit]);
  const beams = listed(7, (share, index) => strandMoving((time) => {
    const turn = TURN * (index / 7) + 0.05 * wave(time + index * 0.3);
    return [[0.25 * Math.cos(turn), 0.55, lit + 0.25 * Math.sin(turn)], [0.42 * Math.cos(turn) + 0.02 * share, foot, lit + 0.42 * Math.sin(turn)]];
  }));
  const trees = [[0.06, -0.12, 0.46], [-0.24, 0.02, 0.34], [0.26, -0.3, 0.36]] as const;
  const pillars = [[-0.66, 0.2, 0.34], [0.68, 0.05, 0.42]] as const;
  return joined(vault({ half: 0.98, tall: 1.34, foot, from: 0.72, to: -0.95, ribs: 6, narrows: 0.42 }), hole, ...beams, circle([0, foot, lit], 0.43, 28, 'y'),
    ...trees.map(([x, z, tall], index) => stood(tree('crown', 14 + index, { boughs: 3, clumps: 4 }), tall, level(foot), x, z)),
    ...pillars.map(([x, z, tall], index) => stood(rock('spire', index % 2, 40), tall, level(foot), x, z)), person(0.13, [0.3, foot, 0.5]));
}

export function blueTreeOfLight(): Form {
  const foot = -0.74;
  const boughs = listed(13, (_, index) => {
    const [turn, wide, high] = [index * 2.39996, 0.42 + 0.4 * scattered(index, 3), 0.62 + 0.42 * scattered(index, 4)];
    return strandMoving((time) => listed(14, (share): Vec3 => {
      const [out, twist] = [0.05 + wide * share ** 2.2, turn + 1.5 * share + 0.05 * share * wave(time + index * 0.21)];
      return [out * Math.cos(twist), foot + (high + 0.55) * Math.sin(1.9 * share) * (1 - 0.12 * share), out * Math.sin(twist)];
    }));
  });
  const roots = listed(8, (_, index) => strand(listed(7, (share): Vec3 => {
    const turn = (TURN * index) / 8 + 0.5 * share;
    return [(0.05 + 0.5 * share) * Math.cos(turn), foot + 0.16 * (1 - share) ** 3, (0.05 + 0.5 * share) * Math.sin(turn)];
  })));
  const motes = strewn(9, 7, 0.4, 0.85).map(([x, z], index) => moving(star([x, foot + 0.35 + 0.9 * scattered(index, 8), z], 0.05, index / 9), (time) => ([a, b, c]) => [a, b + 0.05 * wave(time + index / 9), c]));
  const rings = [0.62, 0.8, 0.96].map((size) => circle([0, foot, 0], size, 30, 'y'));
  return joined(...boughs, ...roots, ...motes, ...rings);
}

export function templeInCave(): Form {
  const [foot, front, back] = [-0.7, 0.3, -0.34];
  const box = (half: number, low: number, high: number, near: number, far: number): Form => joined(...[near, far].map((z) => facing([[-half, low], [half, low], [half, high], [-half, high]], z)), ...SIDES.flatMap((side) => [low, high].map((y) => strand([[side * half, y, near], [side * half, y, far]]))));
  const steps = [0, 1, 2].map((step) => box(0.62 - 0.07 * step, foot + 0.07 * step, foot + 0.07 * (step + 1), front + 0.2 - 0.07 * step, back - 0.1 + 0.03 * step));
  const [floor, eaves, ridge] = [foot + 0.21, foot + 0.76, foot + 1.06];
  const posts = [-0.36, -0.13, 0.13, 0.36].map((x) => tube([{ at: [x, floor, front], wide: 0.045 }, { at: [x, eaves, front], wide: 0.038 }], 6));
  const roof = joined(...[front + 0.07, back].map((z) => facing([[-0.52, eaves], [0.52, eaves], [0, ridge]], z)), ...([[-0.52, eaves], [0.52, eaves], [0, ridge]] as const).map(([x, y]) => strand([[x, y, front + 0.07], [x, y, back]])));
  const door = strand(arch(0.11, 0.42, floor, back + 0.12));
  const stones = listed(9, (share, index) => {
    const [x, z, long] = [1.7 * (share - 0.5), -0.5 + 0.8 * scattered(index, 2), 0.14 + 0.24 * scattered(index, 3)];
    const roofAt = foot + 1.62 * Math.sqrt(Math.max(0.1, 1 - (x / 0.98) ** 2));
    return joined(...SIDES.map((side) => strand([[x + side * 0.05, roofAt, z], [x, roofAt - long, z]])));
  });
  return joined(...steps, ...posts, roof, door, ...stones, ...[0.66, -0.7].map((z) => strand(arch(0.98, 1.62, foot, z, 0.07))));
}

export function hangingBoat(): Form {
  const hull = moving(placed(moved(boat(170), ([x, y, z]) => [x * 0.36, y * 0.42, z * 0.36]), { at: [0, 0.2, 0], turn: 0.9, pitch: 0.06 }), (time) => ([x, y, z]) => [x, y + 0.012 * wave(time), z]);
  const roofAt = (x: number, z: number): number => 0.86 - 0.22 * (x * x + z * z);
  const holds = strewn(7, 3, 0.05, 0.42).map(([x, z]) => strand(listed(6, (share): Vec3 => [x + 0.05 * Math.sin(7 * share + x * 9), 0.34 + (roofAt(x, z) - 0.34) * share, z + 0.04 * Math.sin(6 * share + z * 9)])));
  const roof = [0.3, 0.62, 0.94].map((size) => moved(circle([0, 0, 0], size, 26, 'y'), ([x, , z]) => [x, roofAt(x, z) + 0.03 * Math.sin(8 * x + 5 * z), z]));
  const spokes = listed(8, (_, index) => strand(listed(5, (share): Vec3 => {
    const [x, z] = [0.94 * share * Math.cos((TURN * index) / 8), 0.94 * share * Math.sin((TURN * index) / 8)];
    return [x, roofAt(x, z) + 0.03 * Math.sin(8 * x + 5 * z), z];
  })));
  const ground = shapedGround((x, z) => -0.72 + 0.05 * Math.sin(4 * x + 3 * z), 3);
  return joined(hull, ...holds, ...roof, ...spokes, ground.form, person(0.2, [0.1, -0.7, 0.3]));
}

export function glowingThreads(): Form {
  const foot = -0.6;
  const threads = strewn(34, 1, 0.05, 0.9).map(([x, z], index) => {
    const from = foot + 1.24 * Math.sqrt(Math.max(0.05, 1 - (x / 0.96) ** 2));
    const long = 0.12 + 0.34 * scattered(index, 6);
    const hangs = strandMoving((time) => listed(4, (share): Vec3 => [x + 0.025 * share * wave(time + index * 0.17), from - long * share, z]));
    return joined(hangs, moving(star([x, from - long, z], 0.045, index / 34), (time) => ([a, b, c]) => [a + 0.025 * wave(time + index * 0.17), b, c]));
  });
  const water = listed(5, (share, index) => strandMoving((time) => listed(12, (along): Vec3 => [1.3 * (along - 0.5), foot + 0.012 * wave(time + 2 * along + index * 0.3), 0.7 - 1.3 * share])));
  return joined(vault({ half: 0.96, tall: 1.24, foot, from: 0.8, to: -0.8, ribs: 4 }), ...threads, ...water);
}

export function sunkenForest(): Form {
  const [rim, floor] = [0.42, -0.62];
  const rows = listed(5, (share) => {
    const [size, high] = [0.62 - 0.12 * Math.sin(Math.PI * share), rim + (floor - rim) * share];
    return listed(22, (turn, step): Vec3 => {
      const wide = size * (1 + 0.07 * Math.sin(3 * TURN * turn + 4 * share) + 0.03 * Math.sin(step * 2.4));
      return [wide * Math.cos(TURN * turn), high, wide * Math.sin(TURN * turn)];
    });
  });
  const land = [0.78, 0.97].map((size) => circle([0, rim + 0.02, 0], size, 30, 'y'));
  const walls = listed(11, (_, index) => strand(rows.map((row) => row[index * 2]!)));
  const below = [[0, 0.05, 0.78], [-0.28, -0.12, 0.6], [0.26, 0.16, 0.6]] as const;
  const above = [[-0.76, -0.32, 0.36], [0.78, -0.24, 0.42]] as const;
  const planted = ([x, z, tall]: readonly [number, number, number], index: number, high: number): Form => stood(tree('crown', 14 + index, { boughs: 3, clumps: 4 }), tall, level(high), x, z);
  return joined(...rows.map((row) => strand(row)), ...walls, ...land, ...below.map((spot, index) => planted(spot, index, floor)), ...above.map((spot, index) => planted(spot, index + below.length, rim)));
}

export function straightTunnel(): Form {
  const rows = listed(8, (share) => ({ size: 0.92 * (1 - 0.8 * share ** 0.75), z: 0.9 - 2.4 * share }));
  const rings = rows.map(({ size, z }) => circle([0, 0, z], size, 28));
  const at = (turn: number): Form => strand(rows.map(({ size, z }): Vec3 => [size * Math.cos(turn), size * Math.sin(turn), z]));
  const seams = [0.1, 0.25, 0.4, 0.58, 0.67, 0.75, 0.83, 0.92].map((share) => at(TURN * share));
  const air = listed(6, (_, index) => strandMoving((time) => listed(3, (share): Vec3 => {
    const far = (time + index / 6) % 1;
    const [turn, near] = [index * 2.39996, 0.55 * (1 - 0.75 * far)];
    return [near * Math.cos(turn), near * Math.sin(turn), 0.8 - 2.1 * far - 0.12 * share];
  })));
  return joined(...rings, ...seams, ...air, star([0, 0, -1.5], 0.12), person(0.5, [0, -0.72, 0.42]));
}

export function paintedDome(): Form {
  const [foot, tall] = [-0.62, 1.3];
  const over = (turn: number, share: number): Vec3 => [0.95 * Math.cos(turn) * Math.cos((Math.PI / 2) * share), foot + tall * Math.sin((Math.PI / 2) * share), 0.95 * Math.sin(turn) * Math.cos((Math.PI / 2) * share)];
  const bands = [0, 0.2, 0.52, 0.84].map((share) => strand(listed(37, (turn) => over(TURN * turn, share))));
  const ribs = listed(10, (_, index) => strand(listed(9, (share) => over((TURN * index) / 10, share * 0.84))));
  const painted = (turn: number, corners: readonly Spot[], isClosed = false): Form => strand(corners.map(([along, high]) => over(turn + along, 0.36 + high)), isClosed);
  const figures = listed(10, (_, index) => {
    const turn = (TURN * (index + 0.5)) / 10;
    const shapes = [
      [painted(turn, [[0, -0.1], [0, 0.04]]), painted(turn, [[-0.1, 0.03], [0, -0.01], [0.1, 0.03]]), painted(turn, [[-0.06, -0.14], [0, -0.1], [0.06, -0.14]]), painted(turn, [[-0.03, 0.05], [0.03, 0.05], [0.03, 0.09], [-0.03, 0.09]], true)],
      [painted(turn, listed(9, (share): Spot => [0.13 * Math.cos(TURN * share), 0.08 * Math.sin(TURN * share)]), true)],
      [painted(turn, [[-0.16, -0.1], [-0.05, 0.07], [0.02, -0.02], [0.08, 0.05], [0.17, -0.1]])],
    ];
    return joined(...shapes[index % shapes.length]!);
  });
  return joined(...bands, ...ribs, ...figures, person(0.34, [0, foot, 0]));
}

export function hallOfPillars(): Form {
  const [foot, tall] = [-0.68, 1.06];
  const rows = [0.62, 0.14, -0.34, -0.82];
  const posts = rows.flatMap((z) => SIDES.map((side) => stood(pillar(6), tall, level(foot), side * 0.56, z)));
  const vaults = rows.map((z) => strand(listed(11, (share): Vec3 => [-0.56 * Math.cos(Math.PI * share), foot + tall + 0.42 * Math.sin(Math.PI * share), z])));
  const beams = SIDES.map((side) => strand([[side * 0.56, foot + tall, 0.62], [side * 0.56, foot + tall, -0.82]]));
  const ridge = strand([[0, foot + tall + 0.42, 0.62], [0, foot + tall + 0.42, -0.82]]);
  const floor = joined(...rows.map((z) => strand([[-0.74, foot, z], [0.74, foot, z]])), ...[-0.74, -0.28, 0, 0.28, 0.74].map((x) => strand([[x, foot, 0.82], [x, foot, -0.92]])));
  return joined(...posts, ...vaults, ...beams, ridge, floor, person(0.3, [0, foot, 0.2]));
}

export function lampsInWater(): Form {
  const water = -0.36;
  const lamp = (side: number, z: number, index: number): Form => {
    const [x, high] = [side * 0.44, 0.62];
    const head = [0, 0.13].map((up) => pane(x, water + high + up, 0.05 + 0.02 * (up > 0 ? 1 : 0), 0.001, z));
    const glass = SIDES.map((edge) => strand([[x + edge * 0.05, water + high, z], [x + edge * 0.07, water + high + 0.13, z], [x, water + high + 0.2, z]]));
    const shine = [0.09, 0.15].map((size, ring) => moving(circle([0, 0, 0], size, 14, 'y'), (time) => ([a, , c]) => [x + a * (1 + 0.16 * wave(time + ring / 2 + index / 8)), water, z + c * (1 + 0.16 * wave(time + ring / 2 + index / 8))]));
    return joined(strand([[x, water - 0.3, z], [x, water + high, z]]), strand([[x - 0.09, water + high - 0.08, z], [x + 0.09, water + high - 0.08, z]]), ...head, ...glass, ...shine, star([x, water + high + 0.07, z], 0.035, index / 8));
  };
  const lamps = [0.66, 0.22, -0.22, -0.66].flatMap((z, row) => SIDES.map((side) => lamp(side, z, 2 * row + (side > 0 ? 1 : 0))));
  const waves = listed(8, (share, index) => strandMoving((time) => listed(14, (along): Vec3 => {
    const half = Math.sqrt(1 - (0.92 * (2 * share - 1)) ** 2);
    return [2 * half * (along - 0.5), water + 0.014 * wave(time + 2 * along + index * 0.31), 0.92 * (2 * share - 1)];
  })));
  const street = SIDES.map((side) => strand([[side * 0.3, water - 0.3, 0.9], [side * 0.3, water - 0.3, -0.9]]));
  return joined(...lamps, ...waves, ...street, falling(8, 0.9, 0.8, 0.02));
}
