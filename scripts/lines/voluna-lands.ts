/** @central The menu pictures of Voluna's landmarks: its bridges from the plank to the fortress, its running water from the spring to the sea, and its woods, coast and peaks. Each is drawn from a few plain shapes that say what the place is at the size of a tile. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import { standingStill } from './beings.ts';
import { type Form, joined, listed, moving, placed, standing, strand, strandMoving } from './form.ts';
import { circle, sea, shapedGround, streak, sun, type Ground } from './lands.ts';
import { grassOn, on, scattered, stood, strewn, TURN, wave } from './setting.ts';
import { blade, rock, tree } from './things.ts';

const SPANS = {
  stone: { arches: 2, rise: 0.16, wide: 0.24, wall: 0.14, posts: 0, solid: true },
  arched: { arches: 1, rise: 0.34, wide: 0.16, wall: 0.17, posts: 9, solid: false },
  railed: { arches: 0, rise: 0.05, wide: 0.15, wall: 0.2, posts: 7, solid: false },
} as const;
const SIDES = [-1, 1] as const;
const DECK = 0.24;
const WATER = -0.42;
const HALF = 0.92;

const ripples = (count: number, wide: number, level: number): readonly Form[] => listed(count, (share, index) => strandMoving((time) => listed(10, (along): Vec3 => {
  const z = 1.7 * (along - 0.5);
  return [wide * (share - 0.5) + 0.03 * wave(time + along * 1.6 + index * 0.37), level + 0.012 * wave(time + along * 2 + index * 0.21), z];
})));

export function bridgeOf(kind: keyof typeof SPANS): Form {
  const { arches, rise, wide, wall, posts, solid } = SPANS[kind];
  const deckAt = (share: number, side: number, over = 0): Vec3 => {
    const across = 2 * share - 1;
    return [HALF * across, DECK + rise * (1 - across * across) + over, side * wide];
  };
  const run = (side: number, over: number): Form => strand(listed(22, (share) => deckAt(share, side, over)));
  const openings = SIDES.flatMap((side) => listed(arches, (_, arch) => strand(listed(15, (share): Vec3 => {
    const half = (HALF * 0.82) / arches;
    const middle = (arch - (arches - 1) / 2) * half * 2.25;
    return [middle - half * Math.cos(Math.PI * share), WATER + (DECK + rise * (1 - (middle / HALF) ** 2) - WATER - 0.09) * Math.sin(Math.PI * share), side * wide];
  }))));
  const uprights = SIDES.flatMap((side) => listed(posts, (share) => strand([deckAt(share, side), deckAt(share, side, wall)])));
  const treads = listed(solid ? 9 : 17, (share) => strand([deckAt(share, -1), deckAt(share, 1)]));
  const rails = SIDES.flatMap((side) => [run(side, 0), run(side, wall), ...(solid ? [run(side, -0.06)] : [])]);
  const banks = SIDES.map((end) => stood(rock('mesa', 0, 90), 0.66, { form: strand([]), heightAt: () => WATER }, end * 1.12, 0, end));
  return joined(...openings, ...uprights, ...treads, ...rails, ...banks, ...ripples(5, 1.3, WATER));
}

export function plank(): Form {
  const ground = shapedGround((x, z) => 0.1 - 0.34 * Math.exp(-(((x - 0.08 * Math.sin(3 * z)) / 0.24) ** 2)));
  const boards = listed(4, (share) => {
    const z = 0.27 * (share - 0.5);
    return joined(...SIDES.map((edge) => strand([[-0.62, 0.13, z + edge * 0.037], [0.62, 0.13, z + edge * 0.037]])), ...SIDES.map((end) => strand([[end * 0.62, 0.13, z - 0.037], [end * 0.62, 0.13, z + 0.037]])));
  });
  return joined(ground.form, ...boards, ...ripples(3, 0.24, -0.15), grassOn(ground, 18, 4, 0.2, 0.16, 0.5));
}

export function fortress(): Form {
  const wall = (z: number): Form => joined(
    strand([[-0.98, 0.1, z], [0.98, 0.1, z]]),
    strand(listed(56, (_, step): Vec3 => [-0.98 + (1.96 * Math.ceil(step / 2)) / 28, 0.2 + (Math.floor(step / 2) % 2 === 0 ? 0.05 : 0), z])),
    ...listed(5, (_, arch) => strand(listed(11, (share): Vec3 => [-0.78 + 0.39 * arch - 0.16 * Math.cos(Math.PI * share), -0.6 + 0.58 * Math.sin(Math.PI * share) ** 0.6, z]))),
  );
  const tower = (x: number, z: number, tall: number): Form => {
    const square = (high: number, half: number): Form => strand([[x - half, high, z - half], [x + half, high, z - half], [x + half, high, z + half], [x - half, high, z + half]], true);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    return joined(square(-0.6, 0.12), square(tall, 0.1), square(tall + 0.02, 0.13), square(tall + 0.09, 0.13), ...corners.map(([along, over]) => strand([[x + along * 0.12, -0.6, z + over * 0.12], [x + along * 0.1, tall, z + over * 0.1], [x + along * 0.13, tall + 0.09, z + over * 0.13], [x, tall + 0.34, z]])));
  };
  const towers = SIDES.flatMap((side) => [tower(-0.58, side * 0.2, 0.42), tower(0.58, side * 0.2, 0.42), tower(0, side * 0.2, 0.62)]);
  return joined(wall(-0.2), wall(0.2), ...towers, ...ripples(4, 1.6, -0.6));
}

export const beneathRoots = (roots: Form): Form => joined(roots, placed(standing(standingStill(300), 0.42), { at: [0, -0.86, 0.1] }), ...strewn(9, 5, 0.35, 0.95).map(([x, z], index) => blade([x, -0.84, z], 0.16, 0.3, TURN * scattered(index, 1), scattered(index, 2))));

export function fall(): Form {
  const [lip, foot] = [0.55, -0.42];
  const curtain = listed(11, (share, index) => streak((along) => [0.5 * (share - 0.5), lip - (lip - foot) * along ** 1.7, 0.02 + 0.26 * Math.sqrt(along)], index * 0.29, 0.5, 8));
  const edges = SIDES.map((side) => strand(listed(9, (along): Vec3 => [side * (0.27 + 0.03 * Math.sin(9 * along)), lip - (lip - foot) * along ** 1.7, 0.02 + 0.26 * Math.sqrt(along)])));
  const pool = [0.24, 0.42, 0.6].map((size, index) => moving(circle([0, foot, 0.38], size, 30, 'y'), (share) => ([x, y, z]) => [x, y + 0.012 * wave(share + index / 3), z]));
  const floor: Ground = { form: strand([]), heightAt: () => foot };
  const cliffs = SIDES.flatMap((side) => [stood(rock('mesa', 0, 150), 1.02, floor, side * 0.74, -0.16, side), stood(rock('butte', 1, 60), 0.4, floor, side * 0.82, 0.42, side * 2)]);
  return joined(...curtain, ...edges, ...pool, ...cliffs, strand([[-0.27, lip, 0.02], [0.27, lip, 0.02]]));
}

const winding = (z: number): number => 0.3 * Math.sin(2.5 * z + 0.6);

function current(ground: Ground, wideAt: (z: number) => number, from: number, to: number): Form {
  const spot = (share: number, side: number): Vec3 => {
    const z = from + (to - from) * share;
    return on(ground, winding(z) + side * wideAt(z), z, -0.03);
  };
  const banks = SIDES.map((side) => strand(listed(20, (share) => spot(share, side))));
  const flow = [-0.6, -0.2, 0.2, 0.6].flatMap((lane, index) => [0, 0.5].map((later) => streak((share) => spot(share, lane), later + index * 0.23, 0.22, 6)));
  return joined(...banks, ...flow);
}

const riverbed = (deep: number, wideAt: (z: number) => number, high = (x: number): number => 0.1 * Math.abs(x)): Ground =>
  shapedGround((x, z) => high(x) - deep * Math.exp(-(((x - winding(z)) / (wideAt(z) * 1.25)) ** 2)));

export function stream(): Form {
  const wide = (): number => 0.19;
  const ground = riverbed(0.13, wide);
  const trees = [[-0.68, -0.2, 0.7], [0.74, 0.3, 0.6], [-0.5, 0.66, 0.5], [0.52, -0.6, 0.66]] as const;
  return joined(ground.form, current(ground, wide, -0.92, 0.92), ...trees.map(([x, z, tall], index) => stood(tree('crown', 14 + index, { boughs: 4, clumps: 4 }), tall, ground, x, z)));
}

export function spring(): Form {
  const wide = (z: number): number => 0.06 + 0.07 * Math.max(0, z + 0.3);
  const ground = shapedGround((x, z) => 0.3 * Math.max(0, -z) - 0.09 * Math.exp(-(((x - winding(z)) / 0.18) ** 2)));
  const [x, y, z] = on(ground, winding(-0.3), -0.3, -0.04);
  const rings = [0.08, 0.15, 0.22].map((size, index) => moving(circle([0, 0, 0], size, 22, 'y'), (share) => ([along, , over]) => {
    const open = 0.75 + 0.25 * wave(share + index / 3);
    return [x + along * open, y, z + over * open];
  }));
  const stones = [[-0.24, -0.52, 0.3], [0.14, -0.6, 0.36], [0.3, -0.32, 0.2], [-0.42, -0.24, 0.22]] as const;
  return joined(ground.form, ...rings, current(ground, wide, -0.2, 0.9), ...stones.map(([along, over, tall], index) => stood(rock('bluff', index % 2, 50), tall, ground, along, over, index)), grassOn(ground, 20, 8, 0.18, 0.16, 0.45));
}

export function meeting(): Form {
  const wide = (z: number): number => 0.09 + 0.24 * Math.max(0, z + 0.5) ** 2;
  const ground = shapedGround((x, z) => 0.16 - 0.3 / (1 + Math.exp(-9 * (z - 0.3 - 0.25 * x * x))) - 0.12 * Math.exp(-(((x - winding(z)) / (wide(z) * 1.2)) ** 2)));
  const waves = [0.46, 0.62, 0.78].map((from, index) => strandMoving((share) => listed(16, (along): Vec3 => {
    const x = (along - 0.5) * 2 * Math.sqrt(1 - from * from) * 0.96;
    return [x, -0.1 + 0.02 * wave(share + along * 2 + index / 3), from + 0.02 * wave(share + index / 3)];
  })));
  return joined(ground.form, current(ground, wide, -0.92, 0.42), ...waves, stood(tree('crown', 15, { boughs: 4, clumps: 4 }), 0.6, ground, -0.62, -0.3), stood(tree('crown', 16, { boughs: 4, clumps: 4 }), 0.52, ground, 0.62, -0.35));
}

const fallingLeaves = (count: number, tall: number, ground: Ground): readonly Form[] => strewn(count, 9).map(([x, z], index) => {
  const turn = TURN * scattered(index, 4);
  return strandMoving((share) => {
    const fallen = (share + scattered(index, 2)) % 1;
    const [at, high] = [x + 0.08 * wave(fallen * 2), ground.heightAt(x, z) + tall * (1 - fallen)];
    return [[at - 0.055 * Math.cos(turn), high, z - 0.055 * Math.sin(turn)], [at, high + 0.04, z], [at + 0.055 * Math.cos(turn), high, z + 0.055 * Math.sin(turn)], [at, high - 0.04, z]];
  }, true);
});

export function autumnCrown(): Form {
  const ground = shapedGround((x, z) => 0.05 * Math.sin(2 * x + z));
  return joined(ground.form, stood(tree('crown', 23, { boughs: 9, clumps: 9 }), 1.25, ground, 0, -0.05), ...fallingLeaves(9, 0.6, ground));
}

export function chaletByLake(): Form {
  const [half, tall, front, back] = [0.5, 0.95, 0.12, -0.62];
  const gable = (z: number, wide: number, high: number): Form => strand([[-wide, 0, z], [0, high, z], [wide, 0, z]], true);
  const beam = (y: number): Form => strand([[-half * 0.84 * (1 - y / tall), y, front], [half * 0.84 * (1 - y / tall), y, front]]);
  const bars = [-0.24, 0, 0.24].map((x) => strand([[x, 0, front], [x, tall * 0.88 * (1 - Math.abs(x) / (half * 0.88)), front]]));
  const seams = [0.33, 0.66].flatMap((share) => [-1, 1].map((side) => strand([[side * half * share, tall * (1 - share), front + 0.12], [side * half * share, tall * (1 - share), back]])));
  const edges = [strand([[0, tall, front + 0.12], [0, tall, back]]), ...[-1, 1].map((side) => strand([[side * half, 0, front + 0.12], [side * half, 0, back]]))];
  const stack = strand([[0.2, tall * 0.62, -0.3], [0.2, tall + 0.16, -0.3], [0.32, tall + 0.16, -0.3], [0.32, tall * 0.4, -0.3]]);
  const jetty = joined(...[-0.42, -0.28].map((x) => strand([[x, 0, front + 0.12], [x, 0, 0.86]])), ...listed(6, (share) => strand([[-0.42, 0, 0.26 + 0.6 * share], [-0.28, 0, 0.26 + 0.6 * share]])));
  const ripples = listed(5, (share, index) => strandMoving((time) => listed(16, (along): Vec3 => [1.5 * (along - 0.5) * (0.6 + 0.4 * scattered(index, 1)), -0.1 + 0.014 * wave(time + along * 2 + index * 0.3), 0.38 + 0.55 * share])));
  return joined(gable(front + 0.12, half, tall), gable(front, half * 0.88, tall * 0.88), gable(back, half, tall), beam(0.3), ...bars, ...seams, ...edges, stack, jetty, ...ripples);
}

export function palaceAloft(): Form {
  const [nose, tail, high, middle] = [1.05, -0.95, 0.24, 0.42];
  const half = (along: number): number => (along > 0.2 ? Math.sqrt(1 - ((along - 0.2) / (nose - 0.2)) ** 2) : 0.08 + 0.92 * (1 - ((0.2 - along) / (0.2 - tail)) ** 1.7));
  const line = (turn: number): Form => strand(listed(32, (share): Vec3 => {
    const along = tail + (nose - tail) * share;
    return [along, middle + high * half(along) * Math.sin(turn), high * 1.4 * half(along) * Math.cos(turn)];
  }));
  const hoop = (along: number): Form => strand(listed(24, (share): Vec3 => [along, middle + high * half(along) * Math.sin(TURN * share), high * 1.4 * half(along) * Math.cos(TURN * share)]), true);
  const loop = strand(listed(28, (share): Vec3 => [-1.12 - 0.06 * Math.cos(TURN * share), middle + 0.2 + 0.24 * Math.cos(TURN * share), 0.32 * Math.sin(TURN * share)]), true);
  const blades = listed(6, (share) => strandMoving((time) => [[-1.12, middle + 0.2, 0], [-1.12, middle + 0.2 + 0.17 * Math.cos(TURN * (share + time)), 0.17 * Math.sin(TURN * (share + time))]]));
  const gondola = [-1, 1].map((side) => strand([[-0.2, middle - 0.27, side * 0.08], [0.5, middle - 0.27, side * 0.08], [0.55, middle - 0.36, side * 0.06], [-0.24, middle - 0.36, side * 0.06]], true));
  const fins = [-1, 1].map((side) => strand([[-0.05, middle - 0.1, side * 0.3], [-0.75, middle - 0.24, side * 0.72], [-0.4, middle - 0.1, side * 0.26]]));
  const land = moving(sea({ rings: 3, tall: 0.03 }), () => ([x, y, z]) => [x, y - 0.35, z]);
  return joined(...[0, 0.13, 0.25, 0.37, 0.5, 0.75].map((share) => line(TURN * share)), ...[-0.5, -0.1, 0.3, 0.7].map(hoop), loop, ...blades, ...gondola, ...fins, land);
}

export function goldenValley(): Form {
  const ground = shapedGround((x) => 0.5 * Math.min(1, Math.abs(x)) ** 1.8 - 0.16);
  const trees = [[-0.68, -0.1, 0.8], [0.7, -0.3, 0.86], [0.56, 0.5, 0.6], [-0.52, 0.56, 0.56]] as const;
  return joined(ground.form, sun([0, 0.5, -0.8], 0.2, { rays: 12 }), ...trees.map(([x, z, tall], index) => stood(tree('crown', 14 + index, { boughs: 5, clumps: 5 }), tall, ground, x, z)), ...fallingLeaves(16, 0.75, ground));
}

export function coastInMist(): Form {
  const water = moving(sea({ rings: 4, tall: 0.04 }), () => ([x, y, z]) => [x, y - 0.2, z]);
  const mist = listed(10, (share, index) => strandMoving((time) => listed(14, (along): Vec3 => {
    const long = 0.8 + 0.8 * scattered(index, 1);
    return [long * (along - 0.5) + 0.3 * (scattered(index, 2) - 0.5) + 0.05 * wave(time + index / 10), 0.02 + 0.5 * share + 0.025 * wave(time + along * 1.5 + index * 0.3), 0.9 * (scattered(index, 3) - 0.5)];
  })));
  const shore: Ground = { form: strand([]), heightAt: () => -0.22 };
  return joined(water, ...mist, stood(rock('spire', 0, 90), 0.95, shore, -0.5, -0.25), stood(rock('bluff', 0, 90), 0.5, shore, 0.52, -0.4, 1));
}

export function tangle(): Form {
  const ground = shapedGround((x, z) => 0.05 * Math.sin(3 * x + 2 * z));
  const bushes = strewn(6, 2, 0, 0.8).map(([x, z], index) => stood(tree('sapling', 8 + index, { boughs: 3, clumps: 3 }), 0.44 + 0.3 * scattered(index, 6), ground, x, z, index));
  const briars = listed(5, (_, index) => {
    const [x, z, turn] = [1.1 * (scattered(index, 11) - 0.5), 1.1 * (scattered(index, 12) - 0.5), TURN * scattered(index, 13)];
    return strand(listed(12, (share): Vec3 => [x + 0.7 * (share - 0.5) * Math.cos(turn), 0.42 * Math.sin(Math.PI * share), z + 0.7 * (share - 0.5) * Math.sin(turn)]));
  });
  return joined(ground.form, ...bushes, ...briars, grassOn(ground, 26, 3, 0.26));
}

export function peak(): Form {
  const ground = shapedGround((x, z) => {
    const out = Math.hypot(x, z);
    return 1.15 * Math.max(0, 1 - out) ** 1.5 * (1 + 0.18 * Math.sin(5 * Math.atan2(z, x))) + 0.4 * Math.exp(-(((x - 0.55) / 0.2) ** 2) - (((z + 0.15) / 0.2) ** 2)) - 0.4;
  }, 6);
  const clouds = [[-0.45, 0.32, 0.3], [0.5, 0.42, -0.1], [0, 0.18, 0.62]].map(([x, y, z], index) => strandMoving((share) => listed(12, (along): Vec3 => [x! + 0.5 * (along - 0.5) + 0.05 * wave(share + index / 3), y! + 0.03 * Math.abs(Math.sin(3 * Math.PI * along)), z!])));
  return joined(ground.form, ...clouds);
}
