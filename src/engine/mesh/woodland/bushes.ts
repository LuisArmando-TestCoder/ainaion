/** @central The bodies of the thicket's bushes. Each kind has one pattern of its own, read off photographs: the bottlebrush weeps in long wands whose leaves lie forward along the twig, the threadleaf forks and forks again into scaly threads, the dewdrop hangs its fruit in strands under arching canes, the croton stacks whorls of painted leaves, the jade forks into paddles. What makes them all look heavy is the same: a dark core of broad shaded leaves behind a bright outer skin. */
import { add, cross, dot, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import type { BushName } from '../../world/woodland/index.ts';
import type { Paint, Parts } from './parts.ts';

export const BUSH_PAINTS = {
  bottlebrush: { deep: [0.027, 0.06, 0.021], skin: [0.05, 0.105, 0.028], tip: [0.13, 0.24, 0.045], flower: [0.66, 0.05, 0.05], bark: [0.11, 0.083, 0.055] },
  threadleaf: { deep: [0.051, 0.051, 0.024], skin: [0.06, 0.095, 0.036], tip: [0.12, 0.21, 0.055], bark: [0.095, 0.074, 0.05] },
  dewdrop: { deep: [0.027, 0.057, 0.015], skin: [0.075, 0.15, 0.022], tip: [0.17, 0.3, 0.035], berry: [0.78, 0.27, 0.02], flower: [0.38, 0.28, 0.62], bark: [0.12, 0.09, 0.06] },
  bougainvillea: { deep: [0.027, 0.06, 0.021], skin: [0.052, 0.115, 0.032], bracts: [[0.68, 0.012, 0.075], [0.74, 0.02, 0.05], [0.6, 0.02, 0.24], [0.8, 0.15, 0.05]], heart: [0.8, 0.72, 0.5], bark: [0.1, 0.075, 0.05] },
  croton: { ages: [[0.34, 0.34, 0.03], [0.6, 0.33, 0.02], [0.62, 0.13, 0.02], [0.42, 0.03, 0.025], [0.13, 0.016, 0.022]], veins: [[0.7, 0.5, 0.05], [0.78, 0.22, 0.03]], bark: [0.15, 0.12, 0.08] },
  jade: { leaf: [0.075, 0.16, 0.035], shade: [0.034, 0.08, 0.028], bark: [0.15, 0.113, 0.074] },
  goldleaf: { deep: [0.027, 0.057, 0.015], skin: [0.085, 0.16, 0.018], tip: [0.3, 0.42, 0.03] },
  strap: { leaf: [0.055, 0.1, 0.035], margin: [0.42, 0.45, 0.28] },
} as const;

export const BUSH_BODY = {
  bottlebrush: { tall: 6, limbs: 15, wands: 19, leaves: 36, brushes: 34, hairs: 26 },
  threadleaf: { tall: 5.6, limbs: 15, sprays: 20, forks: 4 },
  dewdrop: { tall: 3.3, canes: 17, leaves: 330, strands: 72, berries: 13 },
  bougainvillea: { tall: 2.9, canes: 15, leaves: 150, clusters: 30 },
  croton: { tall: 2, stems: 8, whorls: 4, leaves: 13 },
  jade: { tall: 1.5, trunks: 5, forks: 3, pairs: 3 },
  goldleaf: { tall: 1.05, leaves: 2500 },
  strap: { leaves: 26 },
  coreLeaves: 1100,
} as const;

type Grow = (parts: Parts, dice: Dice) => void;
type Curve = (share: number) => Vec3;

const GOLDEN = 2.399963;
const UP: Vec3 = [0, 1, 0];
const FOOT: Vec3 = [0, 0, 0];
const each = (count: number, make: (index: number, share: number) => void): void => Array.from({ length: count }, (_, index) => index).forEach((index) => make(index, (index + 0.5) / count));
const toward = (angle: number, lift = 0): Vec3 => normalize([Math.cos(angle), lift, Math.sin(angle)]);
const spread = (dice: Dice, by: number): number => 1 + (dice() - 0.5) * by;
const shaded = (paint: Paint, by: number): Paint => [paint[0] * by, paint[1] * by, paint[2] * by];
const anyWay = (dice: Dice): Vec3 => {
  const [turn, lift] = [dice() * 2 * Math.PI, dice() * 2 - 1];
  const flat = Math.sqrt(1 - lift * lift);
  return [Math.cos(turn) * flat, lift, Math.sin(turn) * flat];
};
const besides = (along: Vec3): readonly [Vec3, Vec3] => {
  const right = normalize(cross(along, Math.abs(along[1]) > 0.95 ? [1, 0, 0] : UP));
  return [right, cross(right, along)];
};
const around = ([right, over]: readonly [Vec3, Vec3], angle: number): Vec3 => add(scale(right, Math.cos(angle)), scale(over, Math.sin(angle)));
const headingOf = (curve: Curve, share: number): Vec3 => normalize(sub(curve(Math.min(1, share + 0.04)), curve(Math.max(0, share - 0.04))));

const arch = (from: Vec3, angle: number, reach: number, rise: number, falls: number): Curve => (share) => add(from, [Math.cos(angle) * reach * share ** 1.25, rise * share - falls * share ** 3, Math.sin(angle) * reach * share ** 1.25]);
const twig = (parts: Parts, curve: Curve, pieces: number, girth: number, sides: number, paint: Paint): void => parts.tube(Array.from({ length: pieces + 1 }, (_, piece) => curve(piece / pieces)), (share) => girth * (1.08 - share), sides, paint);

function darkCore(parts: Parts, dice: Dice, middle: Vec3, reach: Vec3, long: number, paint: Paint): void {
  each(BUSH_BODY.coreLeaves, () => {
    const out = anyWay(dice);
    const far = 0.9 * Math.cbrt(dice());
    parts.leaf({ at: add(middle, [out[0] * reach[0] * far, out[1] * reach[1] * far, out[2] * reach[2] * far]), along: normalize(add(anyWay(dice), [0, -0.5, 0])), normal: normalize(add(out, [0, 0.4, 0])), long: long * spread(dice, 0.6), wide: long * 0.42, paint: shaded(paint, spread(dice, 0.7)), open: 0.25 + 0.2 * dice(), sways: 0.1 });
  });
}

const bottlebrush: Grow = (parts, dice) => {
  const { tall, limbs, wands, leaves, brushes, hairs } = BUSH_BODY.bottlebrush;
  const { deep, skin, tip, flower, bark } = BUSH_PAINTS.bottlebrush;
  darkCore(parts, dice, [0, tall * 0.45, 0], [1.35, tall * 0.42, 1.35], 0.19, deep);
  const hung: Curve[] = [];
  each(limbs, (limb, order) => {
    const angle = limb * GOLDEN;
    const high = 0.5 + 0.5 * order;
    const bough = arch(FOOT, angle, 2.5 * (1.12 - 0.62 * order) * spread(dice, 0.3), tall * high * 1.12, tall * 0.16);
    twig(parts, bough, 7, 0.06, 5, bark);
    each(wands, (_, along) => {
      const from = bough(0.26 + 0.74 * along);
      const long = (0.8 + 0.9 * dice()) * (1.1 - 0.35 * order);
      const turn = angle + (dice() - 0.5) * 3.2;
      const hangs = arch(from, turn, long * 0.62, long * 0.42, long * (0.75 + 0.75 * dice()));
      const light = spread(dice, 0.5);
      hung.push(hangs);
      parts.leaf({ at: from, along: headingOf(hangs, 0.2), normal: anyWay(dice), long: long * 0.5, wide: 0.016, paint: bark, open: 0.3, shape: 'blade', sways: 0.1 });
      each(leaves, (leaf, share) => {
        const heading = headingOf(hangs, share);
        const out = around(besides(heading), leaf * GOLDEN);
        const paint = mix(skin, tip, Math.max(0, share - 0.45) * 1.8);
        parts.leaf({ at: hangs(share), along: normalize(add(scale(heading, 0.85), scale(out, 0.75 - 0.25 * share))), normal: normalize(add(scale(out, 0.8), scale(UP, 0.45))), long: 0.22 * spread(dice, 0.4) * (1.08 - 0.35 * share), wide: 0.037, paint: shaded(paint, light * spread(dice, 0.3)), open: 0.22 + 0.72 * share, sways: 0.35 + 0.35 * share });
      });
    });
  });
  each(brushes, () => {
    const hangs = hung[Math.floor(dice() * hung.length)]!;
    const at = 0.5 + 0.3 * dice();
    each(hairs, (hair, share) => {
      const [spot, heading] = [hangs(at + 0.17 * share), headingOf(hangs, at)];
      const out = around(besides(heading), hair * GOLDEN);
      parts.leaf({ at: spot, along: normalize(add(out, scale(heading, 0.2))), normal: heading, long: 0.1, wide: 0.024, paint: shaded(flower, spread(dice, 0.5)), open: 0.9, sways: 0.4, shape: 'petal' });
    });
  });
};

const threadleaf: Grow = (parts, dice) => {
  const { tall, limbs, sprays, forks } = BUSH_BODY.threadleaf;
  const { deep, skin, tip, bark } = BUSH_PAINTS.threadleaf;
  darkCore(parts, dice, [0, tall * 0.5, 0], [0.85, tall * 0.42, 0.85], 0.17, deep);
  const fork = (from: Vec3, heading: Vec3, flat: Vec3, long: number, left: number, light: number): void => {
    const done = 1 - left / forks;
    parts.leaf({ at: from, along: heading, normal: normalize(cross(heading, flat)), long: long * 1.12, wide: 0.044 - 0.014 * done, paint: shaded(mix(skin, tip, done ** 1.5), light), open: 0.25 + 0.7 * done, sways: 0.15 + 0.35 * done, shape: 'blade' });
    if (left === 0) return;
    const end = add(from, scale(heading, long));
    [-1, 1].forEach((hand) => fork(end, normalize(add(add(heading, scale(flat, hand * (0.32 + 0.3 * dice()))), scale(anyWay(dice), 0.22))), flat, long * (0.7 + 0.2 * dice()), left - 1, light));
  };
  each(limbs, (limb, order) => {
    const angle = limb * GOLDEN;
    const bough = arch(FOOT, angle, 1.6 * (1.1 - 0.75 * order) * spread(dice, 0.3), tall * (0.52 + 0.5 * order), tall * 0.05);
    twig(parts, bough, 6, 0.055, 5, bark);
    each(sprays, (_, along) => {
      const from = bough(0.12 + 0.88 * along);
      const heading = normalize(add(toward(angle + (dice() - 0.5) * 4, 0.35 + 0.8 * along), scale(anyWay(dice), 0.3)));
      fork(from, heading, normalize(cross(heading, anyWay(dice))), 0.28 * spread(dice, 0.4), forks, spread(dice, 0.5));
    });
  });
};

const dewdrop: Grow = (parts, dice) => {
  const { tall, canes, leaves, strands, berries } = BUSH_BODY.dewdrop;
  const { deep, skin, tip, berry, flower, bark } = BUSH_PAINTS.dewdrop;
  darkCore(parts, dice, [0, tall * 0.42, 0], [1.05, tall * 0.4, 1.05], 0.16, deep);
  const grown = Array.from({ length: canes }, (_, cane) => arch(FOOT, cane * GOLDEN, (1.15 + 0.95 * dice()) * (1.15 - 0.5 * (cane / canes)), tall * (0.8 + 0.5 * (cane / canes)), tall * 0.38));
  grown.forEach((cane) => {
    twig(parts, cane, 6, 0.032, 4, bark);
    const light = spread(dice, 0.4);
    each(leaves, (leaf, share) => {
      const along = 0.16 + 0.84 * share;
      const heading = headingOf(cane, along);
      const out = around(besides(heading), leaf * GOLDEN);
      const cloud = 0.42 * Math.sqrt(dice()) * (1.15 - 0.6 * along);
      const lifted = Math.max(0, out[1]);
      parts.leaf({ at: add(cane(along), scale(out, cloud)), along: normalize(add(add(out, scale(heading, 0.7)), [0, 0.15, 0])), normal: normalize(add(UP, scale(anyWay(dice), 0.6))), long: 0.125 * spread(dice, 0.5), wide: 0.068, paint: shaded(mix(skin, tip, 0.15 + 0.6 * lifted * along + 0.25 * dice()), light * spread(dice, 0.3)), open: 0.18 + 0.4 * (cloud / 0.42) + 0.4 * along * (0.5 + 0.5 * lifted), sways: 0.35 });
    });
  });
  each(strands, (strand) => {
    const cane = grown[strand % canes]!;
    const from = add(cane(0.45 + 0.55 * dice()), scale(toward(dice() * 7), 0.3 * dice()));
    const sways = toward(dice() * 7);
    each(berries, (bead, share) => {
      const spot = add(from, add([0, -0.08 - 0.42 * share, 0], add(scale(sways, 0.12 * share), scale(toward(bead * GOLDEN), 0.032 * (1.2 - share)))));
      const out = toward(bead * GOLDEN, 0.3);
      [0, 1].forEach((half) => parts.leaf({ at: add(spot, half ? [0, 0.026, 0] : scale(cross(UP, out), -0.026)), along: half ? [0, -1, 0] : normalize(cross(UP, out)), normal: out, long: 0.06, wide: 0.064, paint: shaded(berry, spread(dice, 0.35)), open: 0.85, sways: 0.12, shape: 'petal' }));
    });
  });
  each(strands, () => parts.leaf({ at: add(grown[Math.floor(dice() * canes)]!(0.85 + 0.15 * dice()), scale(anyWay(dice), 0.16)), along: anyWay(dice), normal: UP, long: 0.07, wide: 0.06, paint: flower, open: 1, sways: 0.4, shape: 'petal' }));
};

const bougainvillea: Grow = (parts, dice) => {
  const { tall, canes, leaves, clusters } = BUSH_BODY.bougainvillea;
  const { deep, skin, bracts, heart, bark } = BUSH_PAINTS.bougainvillea;
  const colour = bracts[Math.floor(dice() * bracts.length)]!;
  darkCore(parts, dice, [0, tall * 0.4, 0], [0.95, tall * 0.36, 0.95], 0.16, deep);
  each(canes, (cane, order) => {
    const curve = arch(FOOT, cane * GOLDEN, (1.3 + 0.9 * dice()) * (1.1 - 0.45 * order), tall * (0.75 + 0.6 * order), tall * 0.42);
    twig(parts, curve, 6, 0.034, 4, bark);
    each(leaves, (leaf, share) => {
      const along = 0.12 + 0.86 * share;
      const out = around(besides(headingOf(curve, along)), leaf * GOLDEN);
      const cloud = 0.4 * Math.sqrt(dice()) * (1.1 - 0.6 * along);
      parts.leaf({ at: add(curve(along), scale(out, cloud)), along: normalize(add(out, [0, -0.25, 0])), normal: normalize(add(UP, scale(anyWay(dice), 0.7))), long: 0.16 * spread(dice, 0.5), wide: 0.105, paint: shaded(skin, spread(dice, 0.7)), open: 0.15 + 0.5 * (cloud / 0.4) + 0.3 * along, sways: 0.3 });
    });
    each(clusters, (cluster, share) => {
      const along = 0.34 + 0.66 * Math.sqrt(share);
      const out = normalize(add(around(besides(headingOf(curve, along)), cluster * GOLDEN), [0, 0.55, 0]));
      const spot = add(curve(along), scale(out, 0.3 * spread(dice, 0.8) * (1.25 - 0.7 * along)));
      const own = shaded(colour, spread(dice, 0.35));
      [0, 1, 2].forEach((bract) => {
        const opens = normalize(add(around(besides(out), bract * ((2 * Math.PI) / 3) + cluster), scale(out, 0.75)));
        parts.leaf({ at: spot, along: opens, normal: normalize(sub(out, scale(opens, 0.5))), long: 0.125, wide: 0.115, paint: own, open: 0.6 + 0.4 * along, sways: 0.45 });
      });
      parts.leaf({ at: spot, along: out, normal: anyWay(dice), long: 0.07, wide: 0.022, paint: heart, open: 1, sways: 0.45, shape: 'petal' });
    });
  });
};

const croton: Grow = (parts, dice) => {
  const { tall, stems, whorls, leaves } = BUSH_BODY.croton;
  const { ages, veins, bark } = BUSH_PAINTS.croton;
  const isRed = dice() < 0.5;
  each(stems, (stem, order) => {
    const curve = arch(FOOT, stem * GOLDEN, 0.62 * (1.1 - 0.7 * order) * spread(dice, 0.4), tall * (0.5 + 0.5 * order), 0);
    twig(parts, curve, 4, 0.03, 5, bark);
    each(whorls, (whorl, along) => each(leaves, (leaf, share) => {
      const height = 0.3 + 0.7 * along + 0.12 * share;
      const old = Math.min(ages.length - 1, Math.floor((1 - along) * 3.2 + dice() * 1.6 + (isRed ? 1 : 0)));
      const heading = toward(leaf * GOLDEN + whorl + stem, 0.25 + 1.5 * along * share);
      const [from, flat] = [curve(Math.min(1, height)), normalize(sub(UP, scale(heading, dot(UP, heading))))];
      const long = 0.42 * spread(dice, 0.4);
      const open = 0.25 + 0.7 * along * (0.6 + 0.4 * dice());
      parts.leaf({ at: from, along: heading, normal: flat, long, wide: long * 0.36, paint: shaded(ages[old]!, spread(dice, 0.4)), open, sways: 0.18 });
      parts.leaf({ at: add(from, scale(flat, 0.006)), along: heading, normal: flat, long: long * 0.95, wide: long * 0.045, paint: veins[old > 2 ? 1 : 0], open, sways: 0.18, shape: 'petal' });
    }));
  });
};

const jade: Grow = (parts, dice) => {
  const { tall, trunks, forks, pairs } = BUSH_BODY.jade;
  const { leaf, shade, bark } = BUSH_PAINTS.jade;
  const paddles = (from: Vec3, heading: Vec3, count: number): void => each(count * 2, (index) => {
    const out = around(besides(heading), Math.floor(index / 2) * 1.35 + (index % 2) * Math.PI);
    const along = normalize(add(scale(out, 0.75), scale(heading, 0.45 + 0.28 * Math.floor(index / 2))));
    parts.leaf({ at: add(from, scale(heading, -0.05 * (count - Math.floor(index / 2)))), along, normal: normalize(sub(heading, scale(along, dot(heading, along)))), long: 0.17 * spread(dice, 0.35), wide: 0.13, paint: shaded(mix(shade, leaf, 0.4 + 0.6 * dice()), spread(dice, 0.3)), open: 0.55 + 0.45 * dice(), sways: 0.05, shape: 'petal' });
  });
  const branch = (from: Vec3, heading: Vec3, long: number, girth: number, left: number): void => {
    const end = add(from, scale(heading, long));
    parts.tube([from, add(add(from, scale(heading, long * 0.5)), scale(anyWay(dice), long * 0.07)), end], (share) => girth * (1 - 0.3 * share) * (1 + 0.1 * Math.sin(share * 25)), 6, bark);
    if (left === 0) return paddles(end, heading, pairs);
    if (left < forks) paddles(end, heading, 1);
    each(left === forks ? 3 : 2, (index) => branch(end, normalize(add(add(heading, scale(around(besides(heading), index * GOLDEN + dice() * 2), 0.75)), [0, 0.3, 0])), long * (0.72 + 0.2 * dice()), girth * 0.68, left - 1));
  };
  each(trunks, (trunk) => branch(scale(toward(trunk * GOLDEN), 0.1), toward(trunk * GOLDEN + dice(), 1.7 + dice()), tall * 0.3 * spread(dice, 0.3), 0.05, forks));
};

const goldleaf: Grow = (parts, dice) => {
  const { tall, leaves } = BUSH_BODY.goldleaf;
  const { deep, skin, tip } = BUSH_PAINTS.goldleaf;
  darkCore(parts, dice, [0, tall * 0.42, 0], [0.6, tall * 0.42, 0.6], 0.11, deep);
  each(leaves, () => {
    const out = anyWay(dice);
    const lumps = 1 + 0.16 * Math.sin(out[0] * 5 + out[2] * 7) + 0.18 * (dice() - 0.5);
    const rises = Math.max(0, out[1]);
    parts.leaf({ at: [out[0] * 0.78 * lumps, tall * (0.45 + 0.5 * out[1] * lumps), out[2] * 0.78 * lumps], along: normalize(add(add(out, scale(anyWay(dice), 0.7)), [0, 0.55, 0])), normal: normalize(add(UP, scale(anyWay(dice), 0.8))), long: 0.085 * spread(dice, 0.5), wide: 0.046, paint: shaded(mix(skin, tip, rises ** 0.7 * (0.5 + 0.5 * dice())), spread(dice, 0.3)), open: 0.2 + 0.75 * (0.35 + 0.65 * rises), sways: 0.15 });
  });
};

const strap: Grow = (parts, dice) => each(BUSH_BODY.strap.leaves, (index, share) => {
  const { leaf, margin } = BUSH_PAINTS.strap;
  const along = toward(index * GOLDEN, 0.5 + 2.6 * (1 - share) + 0.5 * dice());
  const normal = normalize(sub(UP, scale(along, along[1])));
  const [long, light] = [0.72 * spread(dice, 0.4), spread(dice, 0.35)];
  parts.leaf({ at: scale(toward(index * GOLDEN), 0.05), along, normal, long, wide: 0.05, paint: shaded(margin, light), open: 0.3 + 0.6 * share, sways: 0.35, shape: 'blade' });
  parts.leaf({ at: add(scale(toward(index * GOLDEN), 0.05), scale(normal, 0.006)), along, normal, long: long * 0.96, wide: 0.026, paint: shaded(leaf, light), open: 0.3 + 0.6 * share, sways: 0.35, shape: 'blade' });
});

export const GROWN_BUSHES: Readonly<Record<BushName, Grow>> = { bottlebrush, threadleaf, dewdrop, bougainvillea, croton, jade, goldleaf, strap };

const SHRUB = { girth: 0.022, sides: 5, pieces: 4, twigs: 17, leavesFrom: 0.28, twig: 0.011, lift: 0.5, angle: 0.95 } as const;

export interface ShrubGrown {
  readonly foot: Vec3;
  readonly hearts: readonly Vec3[];
  readonly lobe: Vec3;
  readonly size: number;
  readonly leaves: number;
  readonly long: number;
  readonly paint: Paint;
  readonly bark: Paint;
}

interface Twig {
  readonly from: Vec3;
  readonly along: Vec3;
  readonly aside: Vec3;
  readonly long: number;
}

function limbToward(foot: Vec3, heart: Vec3, size: number): (share: number) => Vec3 {
  const way = sub(heart, foot);
  return (share) => add(foot, [way[0] * share ** 1.3, way[1] * share ** 0.85 - 0.1 * size * (1 - share), way[2] * share ** 1.3]);
}

function twigInto({ foot, hearts, lobe, size }: ShrubGrown, index: number, dice: Dice): Twig {
  const heart = hearts[index % hearts.length]!;
  const nth = Math.floor(index / hearts.length);
  const lift = 1 - (1.7 * (nth + 0.5)) / SHRUB.twigs;
  const flat = Math.sqrt(1 - lift * lift);
  const turn = nth * GOLDEN + index;
  const tip = add(heart, [Math.cos(turn) * flat * lobe[0], lift * lobe[1], Math.sin(turn) * flat * lobe[2]]);
  const from = limbToward(foot, heart, size)(0.5 + 0.5 * dice());
  const way = sub(tip, from);
  const along = normalize(way);
  return { from, along, aside: normalize(cross(along, Math.abs(along[1]) > 0.95 ? [1, 0, 0] : UP)), long: Math.hypot(...way) };
}

export function growShrub(parts: Parts, grown: ShrubGrown, dice: Dice): void {
  const { foot, hearts, size, leaves, long, paint, bark } = grown;
  const twigs = Array.from({ length: hearts.length * SHRUB.twigs }, (_, index) => twigInto(grown, index, dice));
  const each = Math.ceil(leaves / twigs.length);
  for (let index = 0; index < leaves; index++) {
    const { from, along, aside, long: reach } = twigs[index % twigs.length]!;
    const nth = Math.floor(index / twigs.length);
    const share = 1 - ((1 - SHRUB.leavesFrom) * nth) / (each - 1);
    const side = nth === 0 ? 0 : (nth % 2 === 0 ? 1 : -1) * (SHRUB.angle + 0.5 * (dice() - 0.5));
    const way = normalize(add(add(scale(along, Math.cos(side)), scale(aside, Math.sin(side))), [0.3 * (dice() - 0.5), -0.35 * dice(), 0.3 * (dice() - 0.5)]));
    const face = add(normalize(cross(aside, along)), [0.7 * (dice() - 0.5), SHRUB.lift, 0.7 * (dice() - 0.5)]);
    const stands = long * (0.7 + 0.6 * dice());
    parts.leaf({ at: add(from, scale(along, reach * share)), along: way, normal: normalize(sub(face, scale(way, dot(face, way)))), long: stands, wide: stands * 0.6, paint: shaded(paint, 0.7 + 0.6 * dice()), open: 0.35 + 0.6 * share * (0.6 + 0.4 * dice()), sways: 0.3 });
  }
  hearts.forEach((heart) => {
    const spot = limbToward(foot, heart, size);
    parts.tube(Array.from({ length: SHRUB.pieces + 1 }, (_, piece) => spot(piece / SHRUB.pieces)), (share) => size * SHRUB.girth * (1.1 - 0.8 * share), SHRUB.sides, bark);
  });
  twigs.forEach(({ from, along, aside, long: reach }) => parts.leaf({ at: from, along, normal: normalize(cross(aside, along)), long: reach, wide: size * SHRUB.twig, paint: bark, open: 0.4, shape: 'blade', sways: 0 }));
}
