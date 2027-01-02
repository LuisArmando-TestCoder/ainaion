/** @central The things of the second hotel that stand in one room alone: the lamp of a lighthouse, a wall of clockwork, easels, the ribs of a whale, glowing mushrooms, a honeycomb, a loom, a balloon to sleep under, a carousel, a tent, a pond of lotus, barrels, a kitchen range and an organ. */
import { around, type Reach } from '../burrow/index.ts';
import type { HotelPaint } from './hotel-paints.ts';
import { basin, type Furnished, type Furnishing, type Rod, type Room, type Solid, standing, together, type Turned } from './hotel-pieces.ts';
import { bodyOf } from './hotel-wonders.ts';

const TURN = 2 * Math.PI;
const counted = <T>(count: number, each: (nth: number) => T): readonly T[] => Array.from({ length: count }, (_, nth) => each(nth));

export function beacon({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standing('beacon', {
    turned: [
      { at, paint: 'ashlar', outline: [[0.62, 0], [0.62, 0.12], [0.5, 0.18], [0.48, 0.6], [0.6, 0.66]] },
      { at, paint: 'brass', outline: [[0.6, 0.66], [0.6, 0.72], [0.36, 0.76]] },
      { at, paint: 'gem', outline: [[0.34, 0.78], [0.41, 0.86], [0.37, 0.95], [0.46, 1.03], [0.41, 1.12], [0.49, 1.25], [0.41, 1.38], [0.46, 1.47], [0.37, 1.55], [0.41, 1.64], [0.34, 1.72]] },
      { at, paint: 'brass', outline: [[0.5, 1.72], [0.5, 1.78], [0.3, 1.98], [0.08, 2.1], [0.1, 2.18], [0.005, 2.3]] },
    ],
    lamps: [{ at: spot(ahead, 1.25, aside), power: 15 }],
    bodies: [bodyOf(at, 0.46, 2.1)],
  });
}

function gear({ place }: Room, wall: number, [ahead, up]: readonly [number, number], radius: number, teeth: number, depth: number): Furnishing {
  const way = -Math.sign(wall);
  const through: Reach = way > 0 ? [wall + depth, wall + depth + 0.05] : [wall - depth - 0.05, wall - depth];
  const size = (TURN * radius) / teeth;
  return { blocks: [
    ...counted(teeth, (nth) => {
      const turn = (nth / teeth) * TURN;
      const out = radius + (nth % 2) * 0.05;
      return place(around(ahead + out * Math.cos(turn), size * 1.15), around(up + out * Math.sin(turn), size * 1.15), through, 'brass', 'soft');
    }),
    place(around(ahead, 2 * radius), around(up, 0.05), through, 'brass', 'soft'),
    place(around(ahead, 0.05), around(up, 2 * radius), through, 'brass', 'soft'),
    place(around(ahead, 0.18), around(up, 0.18), through, 'gilt', 'soft'),
  ] };
}

export function clockwork(room: Room, ahead: number, wall: number): Furnished {
  const { place } = room;
  const inward = (from: number, to: number): Reach => (wall < 0 ? [wall + from, wall + to] : [wall - to, wall - from]);
  return standing('clockwork', gear(room, wall, [ahead, 2.05], 0.72, 28, 0.1), gear(room, wall, [ahead + 1.12, 1.55], 0.4, 16, 0.16), gear(room, wall, [ahead + 1.05, 2.55], 0.36, 14, 0.06), gear(room, wall, [ahead - 1.02, 1.5], 0.38, 16, 0.14), gear(room, wall, [ahead - 1.1, 2.5], 0.5, 20, 0.04), { blocks: [
    place(around(ahead, 0.04), [0.5, 2], inward(0.24, 0.27), 'gilt', 'soft'),
    place(around(ahead, 0.34), [0.42, 0.76], inward(0.22, 0.29), 'gilt', 'soft'),
    place(around(ahead, 0.05), [2.05, 2.62], inward(0.28, 0.3), 'lacquer', 'soft'),
    place([ahead, ahead + 0.4], [2.03, 2.08], inward(0.3, 0.32), 'lacquer', 'soft'),
    place([ahead - 1.6, ahead + 1.6], [0, 0.3], inward(0, 0.34), 'darkwood', 'shades'),
  ] });
}

export function easel({ place, spot }: Room, ahead: number, aside: number): Furnished {
  return standing('easel', {
    blocks: [
      ...[-0.38, 0.38].map((beside) => place(around(ahead, 0.05), [0, 1.75], around(aside + beside, 0.05), 'wood', 'soft')),
      place(around(ahead + 0.45, 0.05), [0, 1.4], around(aside, 0.05), 'wood', 'soft'),
      place([ahead, ahead + 0.45], [1.35, 1.4], around(aside, 0.05), 'wood', 'soft'),
      place(around(ahead - 0.04, 0.12), [0.72, 0.77], around(aside, 1), 'wood', 'soft'),
      place([ahead - 0.07, ahead - 0.03], [0.77, 1.7], around(aside, 1.15), 'picture', 'shades'),
    ],
    bodies: [bodyOf(spot(ahead + 0.15, 0, aside), 0.35, 1.5)],
  });
}

const RIB = { steps: 11, thick: 0.24, spine: 0.3, met: 3, girths: [0.15, 0.075], sides: 12 } as const;

export function whaleRib({ place, spot, half, tall }: Room, ahead: number): Furnished {
  const { steps, thick, spine, met, girths: [widest, least], sides } = RIB;
  const wide = half - 0.2;
  const top = tall - spine;
  const springs = top - 0.06;
  const reachAt = (up: number): number => wide * Math.sqrt(Math.max(0, 1 - (up / tall) ** 2.6));
  const boxesOn = (side: number): readonly Solid[] => counted(steps, (nth) => {
    const [from, to] = [(nth / steps) * springs, ((nth + 1) / steps) * springs];
    const [outer, inner] = [reachAt(from) + 0.06, Math.min(reachAt(to) - 0.06, reachAt(from) - thick)];
    return place(around(ahead, 0.26 - nth * 0.012), [from, to], side < 0 ? [-outer, -inner] : [inner, outer], 'linen', nth < met ? 'solid' : 'soft');
  });
  const turns = counted(steps * 3 + 1, (nth) => (nth / (steps * 3)) * Math.PI);
  const rib: Rod = {
    paint: 'linen',
    sides,
    points: turns.map((turn) => spot(ahead, (tall - spine * 0.5) * Math.sin(turn) ** (1 / 1.3), (wide - thick / 3) * Math.cos(turn))),
    girths: turns.map((turn) => least + (widest - least) * (1 - Math.sin(turn)) ** 1.2),
  };
  const boxes = [-1, 1].flatMap(boxesOn);
  const vertebra: Rod = { paint: 'linen', sides, points: [-0.3, -0.24, -0.12, 0, 0.12, 0.24, 0.3].map((along) => spot(ahead + along, tall - spine * 0.5, 0)), girths: [0.1, 0.17, 0.13, 0.12, 0.13, 0.17, 0.1] };
  return {
    ...together([{ rods: [rib, vertebra], bodies: boxes.filter(({ isSoft }) => !isSoft) }]),
    stands: [...boxes, place(around(ahead, 0.34), [top - 0.06, tall], [-reachAt(top) - 0.05, reachAt(top) + 0.05], 'linen')].map(({ low, high }) => ({ name: 'rib', low, high })),
  };
}

export function mushroom({ spot }: Room, ahead: number, aside: number, tall: number, power = 0): Furnished {
  const at = spot(ahead, 0, aside);
  const wide = tall * 0.42;
  return standing('mushroom', {
    turned: [
      { at, paint: 'linen', outline: [[0.09 + tall * 0.05, 0], [0.05 + tall * 0.03, tall * 0.25], [0.05 + tall * 0.025, tall * 0.68]] },
      { at, paint: 'gem', outline: [[0.05, tall * 0.66], [wide * 0.6, tall * 0.7], [wide * 0.98, tall * 0.68]] },
      { at, paint: 'silk', outline: [[wide, tall * 0.67], [wide * 0.96, tall * 0.78], [wide * 0.7, tall * 0.91], [wide * 0.3, tall * 0.99], [0.005, tall]] },
    ],
    lamps: power > 0 ? [{ at: spot(ahead, tall * 0.55, aside), power }] : [],
    bodies: [bodyOf(at, 0.14, tall * 0.8)],
  });
}

export function honeycomb({ place }: Room, ahead: number, wall: number): Furnished {
  const [size, gap, rows] = [0.36, 0.05, 6];
  const inward = (from: number, to: number): Reach => (wall < 0 ? [wall + from, wall + to] : [wall - to, wall - from]);
  return standing('honeycomb', { blocks: counted(rows, (row) => counted(6 - (row % 2), (nth) => {
    const [along, up] = [ahead + (nth + (row % 2) * 0.5) * (size + gap), 0.3 + row * (size + gap)];
    const isFull = (row * 3 + nth * 5) % 4 !== 0;
    return [
      place([along, along + size], [up, up + size], inward(0, 0.16 + 0.05 * ((row + nth) % 3)), 'gilt', 'soft'),
      place([along + 0.05, along + size - 0.05], [up + 0.05, up + size - 0.05], inward(0.1, 0.18 + 0.05 * ((row + nth) % 3)), isFull ? 'gem' : 'lacquer', 'soft'),
    ];
  })).flat(2).concat(place([ahead, ahead + 6 * (size + gap)], [0, 0.26], inward(0, 0.4), 'gilt', 'shades')) });
}

export function loom({ place }: Room, ahead: number, aside: number): Furnished {
  const [wide, threads] = [1.5, 30];
  return standing('loom', { blocks: [
    ...[-0.6, 0.6].flatMap((along) => [-1, 1].map((side) => place(around(ahead + along, 0.1), [0, along < 0 ? 1.1 : 1.9], around(aside + side * wide / 2, 0.1), 'wood', 'soft'))),
    ...[[-0.6, 0.72], [0.6, 0.72], [0.6, 1.8]].map(([along, up]) => place(around(ahead + along!, 0.14), around(up!, 0.14), around(aside, wide + 0.2), 'darkwood', 'soft')),
    place([ahead - 0.6, ahead + 0.1], [0.72, 0.75], around(aside, wide - 0.24), 'quilt', 'shades'),
    ...counted(threads, (nth) => place([ahead + 0.1, ahead + 0.6], [0.73, 0.738], around(aside - (wide - 0.3) / 2 + (nth / (threads - 1)) * (wide - 0.3), 0.012), 'linen', 'soft')),
    ...counted(threads, (nth) => place(around(ahead + 0.6, 0.012), [0.75, 1.75], around(aside - (wide - 0.3) / 2 + (nth / (threads - 1)) * (wide - 0.3), 0.012), 'linen', 'soft')),
    place(around(ahead + 0.12, 0.05), [0.62, 1.1], around(aside, wide - 0.14), 'wood', 'soft'),
    place([ahead - 0.65, ahead + 0.65], [0, 0.12], around(aside, wide), 'darkwood'),
  ] });
}

export function balloonBed({ place, spot, tall }: Room, ahead: number, aside: number): Furnished {
  const [long, wide, rim] = [2.2, 1.7, 0.72];
  const at = spot(ahead, 0, aside);
  const top = tall - 0.06;
  return standing('balloon', {
    blocks: [
      ...[-1, 1].map((side) => place([ahead - long / 2, ahead + long / 2], [0, rim], around(aside + side * (wide / 2 - 0.05), 0.1), 'wood', side > 0 ? 'solid' : 'shades')),
      ...[-1, 1].map((end) => place(around(ahead + end * (long / 2 - 0.05), 0.1), [0, rim + (end > 0 ? 0.25 : 0)], around(aside, wide), 'wood')),
      place([ahead - long / 2 + 0.1, ahead + long / 2 - 0.1], [0.1, 0.55], around(aside, wide - 0.2), 'linen', 'shades'),
      place([ahead - long / 2 + 0.1, ahead + long / 2 - 0.7], [0.5, 0.6], around(aside, wide - 0.2), 'quilt', 'soft'),
      place([ahead + long / 2 - 0.6, ahead + long / 2 - 0.2], [0.55, 0.68], around(aside, wide - 0.5), 'linen', 'soft'),
      ...[-1, 1].flatMap((end) => [-1, 1].map((side) => place(around(ahead + end * (long / 2 - 0.05), 0.025), [rim, top - 1], around(aside + side * (wide / 2 - 0.05), 0.025), 'linen', 'soft'))),
    ],
    turned: [
      { at, paint: 'gilt', outline: [[1.08, top - 1.1], [1.16, top - 1.02], [1.08, top - 0.96]] },
      { at, paint: 'velvet', outline: [[1.08, top - 1], [1.2, top - 0.72], [1.16, top - 0.42], [0.9, top - 0.16], [0.45, top - 0.03], [0.005, top]] },
      { at, paint: 'glow', outline: [[0.02, top - 1.2], [0.13, top - 1.08], [0.06, top - 0.92], [0.005, top - 0.8]] },
    ],
    lamps: [{ at: spot(ahead, top - 1.05, aside), power: 9 }],
  });
}

function horse({ place }: Room, ahead: number, aside: number, isAlong: boolean, heads: 1 | -1, coat: HotelPaint, lift: number): Furnishing {
  const part = (along: Reach, up: Reach, beside: Reach, paint: HotelPaint) => {
    const [run, across] = [[along[0] * heads, along[1] * heads].sort((one, other) => one - other), beside];
    const [on, by] = isAlong ? [run, across] : [across, run];
    return place([ahead + on[0]!, ahead + on[1]!], [up[0] + lift, up[1] + lift], [aside + by[0]!, aside + by[1]!], paint, 'soft');
  };
  return { blocks: [
    part([-0.3, 0.26], [0.72, 0.98], [-0.1, 0.1], coat),
    part([0.18, 0.32], [0.9, 1.3], [-0.07, 0.07], coat),
    part([0.24, 0.5], [1.2, 1.36], [-0.06, 0.06], coat),
    part([0.1, 0.2], [0.98, 1.36], [-0.035, 0.035], 'gilt'),
    part([-0.42, -0.3], [0.62, 0.95], [-0.035, 0.035], 'gilt'),
    part([-0.12, 0.12], [0.94, 1.03], [-0.11, 0.11], 'velvet'),
    ...[-0.26, 0.16].flatMap((along) => [-0.09, 0.04].map((beside) => part([along, along + 0.06], [0.42, 0.72], [beside, beside + 0.05], coat))),
  ] };
}

export function carousel(room: Room, ahead: number, aside: number): Furnished {
  const { spot, tall } = room;
  const at = spot(ahead, 0, aside);
  const ride = 0.98;
  const high = Math.min(tall - 0.05, 3.2);
  const horses = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
  return standing('carousel', ...horses.map(([on, by], nth) => horse(room, ahead + on * ride, aside + by * ride, on === 0, nth < 2 ? 1 : -1, nth % 2 ? 'lacquer' : 'marble', nth % 2 ? 0.16 : 0)), {
    turned: [
      { at, paint: 'boards', outline: [[1.5, 0], [1.5, 0.22], [0.005, 0.22]] },
      { at, paint: 'gilt', outline: [[1.52, 0.17], [1.53, 0.2], [1.52, 0.24], [1.46, 0.24]] },
      { at, paint: 'gilt', outline: [[0.34, 0.22], [0.22, 0.4], [0.2, high - 0.9], [0.3, high - 0.7]] },
      { at, paint: 'velvet', outline: [[1.55, high - 0.95], [1.58, high - 0.66], [1, high - 0.36], [0.4, high - 0.16], [0.005, high]] },
      { at, paint: 'gilt', outline: [[1.56, high - 0.98], [1.6, high - 0.94], [1.58, high - 0.88]] },
      ...horses.map(([on, by]): Turned => ({ at: spot(ahead + on * ride, 0, aside + by * ride), paint: 'brass', outline: [[0.02, 0.22], [0.02, high - 0.8]] })),
      ...counted(8, (nth): Turned => ({ at: [at[0] + 1.5 * Math.cos((nth / 8) * TURN), at[1] + high - 1.05, at[2] + 1.5 * Math.sin((nth / 8) * TURN)], paint: 'glow', outline: [[0.005, -0.05], [0.045, 0], [0.005, 0.05]] })),
    ],
    lamps: [{ at: spot(ahead, high - 1.1, aside), power: 11 }],
    bodies: [bodyOf(at, 1.25, 1.5)],
  });
}

export function tent({ place, deep, half, tall }: Room, from: number): Furnished {
  const strips = 7;
  const wide = (half - 0.05) / strips;
  return together([-1, 1].flatMap((side) => counted(strips, (nth) => {
    const up = tall - 0.12 - 1.05 * (nth / strips) ** 1.5;
    const aside: Reach = side < 0 ? [-(nth + 1) * wide, -nth * wide] : [nth * wide, (nth + 1) * wide];
    return standing('tent', { blocks: [
      place([from, deep - 0.04], [up, up + 0.03], aside, nth % 2 ? 'silk' : 'velvet', 'soft'),
      place([from, from + 0.03], [up - 0.2, up], aside, nth % 2 ? 'velvet' : 'silk', 'soft'),
    ] });
  })));
}

export function lotusPond({ place, spot }: Room, ahead: Reach, aside: Reach): Furnished {
  const [middle, beside] = [(ahead[0] + ahead[1]) / 2, (aside[0] + aside[1]) / 2];
  const [long, wide] = [(ahead[1] - ahead[0]) / 2 - 0.62, (aside[1] - aside[0]) / 2 - 0.62];
  const level = 0.4 * 0.82;
  const leaves = [[-0.9, -0.7, 0.3], [-0.2, 0.85, 0.34], [0.55, -0.35, 0.28], [0.95, 0.8, 0.3], [-0.95, 0.55, 0.22], [0.9, -0.95, 0.24]] as const;
  return standing('lotus pond', basin(place, ahead, aside, 0.4, 'marble'), {
    turned: leaves.flatMap(([along, away, size], nth): readonly Turned[] => {
      const at = spot(middle + along * long, level, beside + away * wide);
      const leaf: Turned = { at, paint: 'leaf', outline: [[size, 0.008], [size, 0.022], [0.005, 0.014]] };
      if (nth % 2) return [leaf];
      return [
        leaf,
        { at, paint: 'velvet', outline: [[0.05, 0.02], [0.21, 0.12], [0.17, 0.13], [0.07, 0.07]] },
        { at, paint: 'linen', outline: [[0.04, 0.05], [0.13, 0.2], [0.09, 0.2], [0.03, 0.09]] },
        { at, paint: 'glow', outline: [[0.005, 0.08], [0.035, 0.12], [0.005, 0.17]] },
      ];
    }),
    lamps: [{ at: spot(middle, 0.75, beside), power: 4 }],
  });
}

export function barrel({ spot }: Room, ahead: number, aside: number, tall = 1.1): Furnished {
  const at = spot(ahead, 0, aside);
  const wide = tall * 0.36;
  const hoop = (up: number, radius: number): Turned => ({ at, paint: 'brass', outline: [[radius, up], [radius + 0.012, up + 0.01], [radius + 0.012, up + 0.05], [radius, up + 0.06]] });
  return standing('barrel', {
    turned: [{ at, paint: 'wood', outline: [[wide * 0.8, 0], [wide, tall * 0.33], [wide, tall * 0.66], [wide * 0.8, tall], [0.005, tall]] }, hoop(tall * 0.12, wide * 0.88), hoop(tall * 0.36, wide), hoop(tall * 0.6, wide), hoop(tall * 0.82, wide * 0.9)],
    bodies: [bodyOf(at, wide * 0.8, tall)],
  });
}

export function range({ place, spot, half, tall }: Room, ahead: Reach): Furnished {
  const deep = 0.85;
  const wall = -half;
  const middle = (ahead[0] + ahead[1]) / 2;
  const pots = [[-0.9, 0.2, 'brass'], [-0.3, 0.26, 'pottery'], [0.35, 0.22, 'brass'], [0.95, 0.17, 'slate']] as const;
  return standing('range', {
    blocks: [
      place(ahead, [0, 0.88], [wall, wall + deep], 'mosaic', 'shades'),
      place([ahead[0] - 0.05, ahead[1] + 0.05], [0.88, 0.94], [wall, wall + deep + 0.05], 'slate', 'soft'),
      ...[-0.75, 0.75].flatMap((away) => [place(around(middle + away, 0.62), [0.22, 0.66], [wall + deep - 0.02, wall + deep + 0.012], 'slate', 'soft'), place(around(middle + away, 0.5), [0.28, 0.58], [wall + deep, wall + deep + 0.02], 'fire', 'soft')]),
      place([ahead[0], ahead[1]], [2.1, 2.5], [wall, wall + deep], 'mosaic', 'soft'),
      place([ahead[0] + 0.3, ahead[1] - 0.3], [2.5, tall], [wall, wall + deep * 0.6], 'mosaic', 'soft'),
    ],
    turned: pots.map(([away, size, paint]): Turned => ({ at: spot(middle + away, 0.94, wall + 0.42), paint, outline: [[size * 0.9, 0], [size, size * 0.3], [size, size], [size * 0.94, size], [size * 0.5, size * 1.2], [0.03, size * 1.26], [0.05, size * 1.45], [0.005, size * 1.5]] })),
    lamps: [{ at: spot(middle, 0.6, wall + deep + 0.25), power: 5 }],
  });
}

export function organ({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const pipes = 13;
  return standing('organ', {
    blocks: [
      place(around(ahead, 0.7), [0, 1.05], around(aside, 2.6), 'wood', 'shades'),
      place(around(ahead, 0.78), [1.05, 1.13], around(aside, 2.7), 'gilt', 'soft'),
      place([ahead + 0.35, ahead + 0.62], [0.68, 0.76], around(aside, 1.3), 'lacquer', 'soft'),
      place([ahead + 0.42, ahead + 0.61], [0.76, 0.78], around(aside, 1.2), 'linen', 'soft'),
    ],
    turned: counted(pipes, (nth) => {
      const off = Math.abs(nth - (pipes - 1) / 2) / ((pipes - 1) / 2);
      const [wide, tall] = [0.085, 1.2 + 0.95 * (1 - off) + 0.35 * off ** 3];
      return { at: spot(ahead, 1.13, aside + (nth - (pipes - 1) / 2) * 0.195), paint: 'gilt', outline: [[0.03, 0], [wide, 0.22], [wide * 0.8, 0.27], [wide, 0.33], [wide, tall], [wide + 0.012, tall + 0.03], [wide * 0.7, tall + 0.03]] };
    }),
  });
}
