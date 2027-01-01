/** @central The bodies of the wood's small plants, each written as a few leaves turned by the golden angle. A plant is given where it stands, how large it is and its own dice, so no two are alike. */
import { add, cross, length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import type { Paint, Parts } from './parts.ts';

const GOLDEN = 2.399963;
const UP: Vec3 = [0, 1, 0];
const way = (angle: number, lift: number): Vec3 => normalize([Math.cos(angle), lift, Math.sin(angle)]);
const facing = (along: Vec3, lean = 1): Vec3 => normalize(add(cross(cross(along, UP), along), [0, lean * 0.2, 0]));
const varied = ([r, g, b]: Paint, dice: Dice, by = 0.3): Paint => {
  const [light, warm] = [1 + (dice() - 0.5) * by, (dice() - 0.5) * by];
  return [r * light * (1 + warm), g * light, b * light * (1 - warm)];
};
const each = (count: number, make: (index: number) => void): void => Array.from({ length: Math.round(count) }, (_, index) => index).forEach(make);

export const PAINTS = {
  fern: [0.098, 0.13, 0.024], shadeFern: [0.056, 0.09, 0.027], cover: [0.092, 0.114, 0.02], stalk: [0.155, 0.172, 0.03],
  reed: [0.092, 0.132, 0.036], cattail: [0.13, 0.062, 0.022], broad: [0.066, 0.1, 0.027], moss: [0.142, 0.138, 0.014], ivy: [0.068, 0.086, 0.02], lupin: [0.3, 0.17, 0.52], rose: [0.55, 0.15, 0.24],
  red: [0.5, 0.035, 0.035], white: [0.78, 0.71, 0.6], yellow: [0.85, 0.52, 0.02], heart: [0.04, 0.02, 0.01], amber: [0.5, 0.2, 0.035], gold: [0.36, 0.26, 0.03], litter: [0.17, 0.085, 0.03],
} as const satisfies Record<string, Paint>;

export type PlantName = 'fern' | 'shadeFern' | 'lupin' | 'rosy' | 'redbell' | 'trillium' | 'susan' | 'broadleaf' | 'cover' | 'reed' | 'bush' | 'amber';
export type Grow = (parts: Parts, at: Vec3, size: number, turn: number, dice: Dice) => void;

const FERN = { stalks: 5, reaches: 0.88, stalk: 0.017, fiddles: 3, curls: 9, tall: [0.34, 0.6], coil: 0.075 } as const;

function strandOf(parts: Parts, curve: (share: number) => Vec3, pieces: number, wide: number, paint: Paint): void {
  each(pieces, (piece) => {
    const [from, to] = [curve(piece / pieces), curve((piece + 1.15) / pieces)];
    const along = add(to, scale(from, -1));
    const long = length(along);
    parts.leaf({ at: from, along: scale(along, 1 / long), normal: facing(scale(along, 1 / long)), long, wide: wide * (1.15 - 0.7 * (piece / pieces)), paint, shape: 'blade', open: 0.4, sways: 0.25 + 0.4 * (piece / pieces) });
  });
}

function fiddlehead(parts: Parts, at: Vec3, size: number, angle: number, paint: Paint, dice: Dice): void {
  const [tall, coil, out] = [size * (FERN.tall[0] + (FERN.tall[1] - FERN.tall[0]) * dice()), size * FERN.coil, size * 0.14];
  const ahead: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
  strandOf(parts, (share) => add(at, [ahead[0] * out * share ** 2, tall * share, ahead[2] * out * share ** 2]), 3, size * 0.022, paint);
  const top = add(at, [ahead[0] * (out + coil), tall, ahead[2] * (out + coil)]);
  strandOf(parts, (share) => {
    const [turned, reach] = [Math.PI - share * 3.3 * Math.PI, coil * (1 - 0.8 * share)];
    return add(top, [ahead[0] * Math.cos(turned) * reach, Math.sin(turned) * reach, ahead[2] * Math.cos(turned) * reach]);
  }, FERN.curls, size * 0.024, paint);
}

function fern(paint: Paint): Grow {
  return (parts, at, size, turn, dice) => {
    fronds(paint)(parts, at, size, turn, dice);
    each(FERN.fiddles, (fiddle) => fiddlehead(parts, at, size, turn + 0.7 + fiddle * 2.1, varied(PAINTS.stalk, dice, 0.3), dice));
  };
}

function fronds(paint: Paint): Grow {
  return (parts, at, size, turn, dice) => each(9, (frond) => {
    const [angle, long, lift] = [turn + frond * GOLDEN, size * (0.75 + 0.4 * dice()), 0.75 + 0.5 * dice()];
    const side: Vec3 = [-Math.sin(angle), 0, Math.cos(angle)];
    const spot = (share: number): Vec3 => add(at, [Math.cos(angle) * long * share, long * (lift * share - 0.95 * share ** 2.2), Math.sin(angle) * long * share]);
    const tone = varied(paint, dice, 0.5);
    const tip = normalize(add(spot(0.97), scale(spot(0.91), -1)));
    parts.leaf({ at: spot(0.93), along: tip, normal: facing(tip), long: long * 0.11, wide: long * 0.06, paint: tone, open: 0.9, sways: 0.7 });
    strandOf(parts, (share) => spot(share * FERN.reaches), FERN.stalks, long * FERN.stalk, varied(PAINTS.stalk, dice, 0.3));
    each(13, (pair) => {
      const share = (pair + 1.4) / 14.6;
      const [from, ahead] = [spot(share), normalize(add(spot(Math.min(1, share + 0.05)), scale(spot(share - 0.02), -1)))];
      const pinna = long * 0.36 * Math.sin(Math.PI * (0.12 + 0.86 * share)) ** 0.8;
      [-1, 1].forEach((hand) => {
        const along = normalize(add(add(scale(side, hand), scale(ahead, 0.5)), [0, -0.18, 0]));
        parts.leaf({ at: from, along, normal: normalize(add(UP, scale(along, 0.25))), long: pinna, wide: long * 0.075, paint: tone, open: 0.3 + 0.7 * share, sways: 0.25 + share * 0.5 });
      });
    });
  });
}

function spire(paint: Paint): Grow {
  return (parts, at, size, turn, dice) => {
    each(7, (index) => {
      const along = way(turn + index * GOLDEN, 0.5 + dice() * 0.5);
      parts.leaf({ at: add(at, scale(along, size * 0.05)), along, normal: facing(along), long: size * 0.42, wide: size * 0.09, paint: varied(PAINTS.broad, dice), open: 0.4 });
    });
    const lean = way(turn, 6);
    parts.leaf({ at, along: lean, normal: way(turn, 0), long: size, wide: size * 0.03, paint: PAINTS.broad, shape: 'blade', sways: 0.4 });
    each(54, (index) => {
      const share = index / 54;
      const along = way(turn + index * GOLDEN, 0.45 + share);
      parts.leaf({ at: add(at, scale(lean, size * (0.42 + 0.58 * share))), along, normal: facing(along), long: size * 0.1 * (1.25 - share), wide: size * 0.055 * (1.2 - share * 0.8), paint: varied(paint, dice, 0.4), open: 0.55 + 0.45 * share, sways: 0.3 + 0.4 * share, shape: 'petal' });
    });
  };
}

const redbell: Grow = (parts, at, size, turn, dice) => {
  each(5, (stem) => {
    const lean = way(turn + stem * GOLDEN, 2.2 + dice());
    const tall = size * (0.7 + 0.4 * dice());
    parts.leaf({ at, along: lean, normal: way(turn + stem, 0), long: tall, wide: size * 0.03, paint: PAINTS.broad, shape: 'blade' });
    each(9, (index) => {
      const along = way(stem + index * GOLDEN, 0.35);
      parts.leaf({ at: add(at, scale(lean, tall * (0.15 + index * 0.08))), along, normal: facing(along), long: size * 0.24, wide: size * 0.085, paint: varied(PAINTS.broad, dice), open: 0.3 + index * 0.06 });
    });
    each(19, (index) => {
      const along = way(index * GOLDEN, 0.9 + dice() * 3);
      parts.leaf({ at: add(at, scale(lean, tall)), along, normal: facing(along), long: size * (0.12 + 0.12 * dice()), wide: size * 0.028, paint: varied(PAINTS.red, dice, 0.4), shape: 'petal', sways: 0.6 });
    });
  });
};

const trillium: Grow = (parts, at, size, turn, dice) => {
  const lean = way(turn, 4);
  const top = add(at, scale(lean, size * 0.8));
  parts.leaf({ at, along: lean, normal: way(turn, 0), long: size * 0.82, wide: size * 0.045, paint: PAINTS.stalk, shape: 'blade' });
  each(5, (index) => {
    const along = way(turn + index * GOLDEN, 0.3 + dice() * 0.3);
    parts.leaf({ at: add(at, scale(lean, size * 0.3)), along, normal: facing(along), long: size * 0.72, wide: size * 0.3, paint: varied(PAINTS.broad, dice), open: 0.6 });
  });
  each(3, (index) => {
    const angle = turn + (index / 3) * 2 * Math.PI + 0.3 * dice();
    [0, 1].forEach((half) => {
      const along = way(angle, half ? 0.25 : 1.25);
      parts.leaf({ at: add(top, half ? scale(way(angle, 1.25), size * 0.2) : [0, 0, 0]), along, normal: facing(along), long: size * (half ? 0.4 : 0.34), wide: size * (half ? 0.2 : 0.17), paint: varied(PAINTS.white, dice, 0.12), shape: 'petal', sways: 0.5 });
    });
  });
  each(6, (index) => parts.leaf({ at: top, along: way(index * GOLDEN, 2), normal: way(index, 0.4), long: size * 0.15, wide: size * 0.03, paint: PAINTS.yellow, shape: 'petal' }));
};

const susan: Grow = (parts, at, size, turn, dice) => each(5, (stem) => {
  const lean = way(turn + stem * GOLDEN, 1.8 + 2 * dice());
  const top = add(at, scale(lean, size * (0.65 + 0.4 * dice())));
  parts.leaf({ at, along: lean, normal: way(stem, 0), long: size * 0.95, wide: size * 0.03, paint: PAINTS.broad, shape: 'blade' });
  each(3, (index) => parts.leaf({ at: add(at, scale(lean, size * 0.15 * (index + 1))), along: way(stem + index * GOLDEN, 0.4), normal: UP, long: size * 0.32, wide: size * 0.1, paint: varied(PAINTS.broad, dice), open: 0.4 }));
  const [right, over] = [normalize(cross(lean, [0.3, 0, 1])), normalize(cross(cross(lean, [0.3, 0, 1]), lean))];
  each(13, (petal) => {
    const angle = (petal / 13) * 2 * Math.PI;
    const along = normalize(add(add(scale(right, Math.cos(angle)), scale(over, Math.sin(angle))), scale(lean, 0.12)));
    parts.leaf({ at: top, along, normal: lean, long: size * 0.21, wide: size * 0.075, paint: varied(PAINTS.yellow, dice, 0.2), shape: 'petal', sways: 0.5 });
    parts.leaf({ at: add(top, scale(lean, size * 0.025)), along, normal: lean, long: size * 0.055, wide: size * 0.05, paint: PAINTS.heart, shape: 'petal', sways: 0.5 });
  });
});

const broadleaf: Grow = (parts, at, size, turn, dice) => each(9, (index) => {
  const along = way(turn + index * GOLDEN, 0.25 + 1.1 * dice());
  const stalk = scale(along, size * 0.25);
  const raised = normalize(add(along, [0, 0.3, 0]));
  parts.leaf({ at, along: raised, normal: facing(raised), long: size * 0.38, wide: size * 0.03, paint: PAINTS.stalk, shape: 'blade', open: 0.35 });
  parts.leaf({ at: add(at, stalk), along: normalize(add(along, [0, -0.25, 0])), normal: facing(along), long: size * (0.55 + 0.35 * dice()), wide: size * 0.3, paint: varied(index % 4 ? PAINTS.broad : PAINTS.gold, dice, 0.4), open: 0.35 + 0.6 * dice() });
});

const reed: Grow = (parts, at, size, turn, dice) => {
  each(15, (index) => {
    const angle = turn + index * GOLDEN;
    const from = add(at, scale([Math.cos(angle), 0, Math.sin(angle)], size * 0.16 * Math.sqrt(dice())));
    const along = way(angle, 3.4 + 5 * dice());
    parts.leaf({ at: from, along, normal: facing(along), long: size * (0.55 + 0.45 * dice()), wide: size * 0.024, paint: varied(PAINTS.reed, dice, 0.45), open: 0.7, sways: 0.7, shape: 'blade' });
  });
  each(3, (index) => {
    const along = way(turn + 1 + index * GOLDEN, 9 + 5 * dice());
    const [from, tall] = [add(at, scale(along, size * 0.02)), size * (0.8 + 0.2 * dice())];
    parts.leaf({ at: from, along, normal: way(turn + index, 0), long: tall, wide: size * 0.022, paint: PAINTS.reed, sways: 0.6, shape: 'blade' });
    parts.tube([0.8, 0.84, 0.94, 0.98].map((share) => add(from, scale(along, tall * share))), (share) => size * 0.016 * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(0.9, 0.1 + share))), 5, PAINTS.cattail);
  });
};

const cover: Grow = (parts, at, size, turn, dice) => each(8, (index) => {
  const angle = turn + index * GOLDEN;
  const along = way(angle, 0.25 + 0.5 * dice());
  const spot = add(at, [Math.cos(angle) * size * 0.4 * dice(), size * 0.12 * dice(), Math.sin(angle) * size * 0.4 * dice()]);
  const reach = add(spot, scale(at, -1));
  const long = Math.max(length(reach), 1e-3);
  parts.leaf({ at, along: scale(reach, 1 / long), normal: facing(scale(reach, 1 / long)), long: long * 1.4, wide: size * 0.022, paint: PAINTS.stalk, shape: 'blade', open: 0.3 });
  parts.leaf({ at: spot, along, normal: normalize([along[0] * -0.3, 1, along[2] * -0.3]), long: size * 0.34, wide: size * 0.2, paint: varied(PAINTS.cover, dice, 0.6), open: 0.3 + 0.6 * dice(), sways: 0.12 });
});

function leafy(paint: Paint, count: number, tall: number, long: number): Grow {
  return (parts, at, size, turn, dice) => {
    const twigs = 7;
    each(twigs, (twig) => {
      const lean = way(turn + twig * GOLDEN, 0.9 + dice() * 1.6);
      const reach = size * (0.7 + 0.4 * dice());
      const spot = (share: number): Vec3 => add(at, [lean[0] * reach * share ** 1.4, lean[1] * reach * share * tall, lean[2] * reach * share ** 1.4]);
      parts.tube([0, 0.35, 0.7, 1].map(spot), (share) => size * 0.022 * (1.1 - share), 4, [0.05, 0.032, 0.02]);
      each(count / twigs, () => {
        const share = 0.3 + 0.75 * Math.sqrt(dice());
        const angle = dice() * 7;
        const cloud = size * 0.34 * dice();
        const along = way(angle, dice() * 0.9 - 0.45);
        parts.leaf({ at: add(spot(share), [Math.cos(angle) * cloud, (dice() - 0.4) * cloud * 0.7, Math.sin(angle) * cloud]), along, normal: normalize([along[0] * 0.4, 1, along[2] * 0.4]), long: long * (0.7 + 0.6 * dice()), wide: long * 0.5, paint: varied(paint, dice, 0.5), open: 0.25 + 0.75 * share * dice() ** 0.3, sways: 0.35 });
      });
    });
  };
}

export const GROW: Readonly<Record<PlantName, Grow>> = {
  fern: fern(PAINTS.fern), shadeFern: fern(PAINTS.shadeFern), lupin: spire(PAINTS.lupin), rosy: spire(PAINTS.rose), redbell, trillium, susan, broadleaf, cover, reed,
  bush: leafy(PAINTS.ivy, 420, 0.7, 0.13), amber: leafy(PAINTS.amber, 900, 1.15, 0.17),
};
