/** @central The large bodies of the wood: trunks with flared and ridged feet, limbs that reach exactly as far as crown-room.ts allows, moss and ferns on bark, stones and fallen logs. */
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { grownFrom, limbLine, type RingedLine, surfaceOn, turnToward } from '../../mappings/geometry/index.ts';
import { heardFrom, type Place } from '../../mappings/places/index.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import type { Crown } from '../../world/woodland/index.ts';
import { FUNGI, growFungi } from './fungi.ts';
import type { Paint, Parts } from './parts.ts';
import { GROW, PAINTS } from './plants.ts';

export const BARK: Paint = [0.088, 0.054, 0.028];
const TURN = 2 * Math.PI;
const BOUGHS_SEEN = { closest: 9 } as const;

export interface Trunk {
  readonly foot: Vec3;
  readonly tall: number;
  readonly girth: number;
  readonly lean: number;
  readonly leanWay: number;
  readonly bends: number;
  readonly own: number;
}

export const TRUNK_HEARS = { girth: { aged: 0.18, shaded: -0.12 }, bends: { aged: 0.6, shaded: -0.8 }, leans: { steep: 0.3 } } as const;

export const livedThrough = (trunk: Trunk, place: Place): Trunk => ({ ...trunk, girth: trunk.girth * heardFrom(TRUNK_HEARS.girth, place), bends: trunk.bends * heardFrom(TRUNK_HEARS.bends, place), lean: trunk.lean * heardFrom(TRUNK_HEARS.leans, place) });

export const spineOf = ({ foot, tall, lean, leanWay, bends }: Trunk) => (share: number): Vec3 => {
  const out = lean * tall * share + bends * Math.sin(share * 5) * share;
  return add(foot, [Math.cos(leanWay) * out, tall * share - 0.4 * (1 - share), Math.sin(leanWay) * out]);
};

export const girthOf = ({ girth }: Trunk) => (share: number): number => girth * (1 - 0.55 * share);

const LOWER = 1.7;
const PIECES = 26;
const shareAt = (metres: number, tall: number): number => (metres / tall) ** (1 / LOWER);

interface Bark {
  readonly line: RingedLine;
  readonly spotAt: (metres: number, out: Vec3) => Vec3;
}

function barkOf({ formOf }: Parts, trunk: Trunk): Bark {
  const spine = spineOf(trunk);
  const heights = Array.from({ length: PIECES + 1 }, (_, piece) => (piece / PIECES) ** LOWER);
  const line = limbLine({ points: heights.map(spine), girths: heights.map(girthOf(trunk)) }, trunk.own);
  const surface = surfaceOn(line, formOf('standing'));
  return { line, spotAt: (metres, out) => {
    const share = shareAt(metres, trunk.tall);
    return surface(share, turnToward(line.ringAt(share), out));
  } };
}

export const raiseTrunk = (parts: Parts, trunk: Trunk): void => parts.limb(barkOf(parts, trunk).line, 'standing', BARK);

export function fungiUp(parts: Parts, trunk: Trunk, dice: Dice): void {
  const { spotAt } = barkOf(parts, trunk);
  growFungi(parts, (metres, turn) => {
    const out: Vec3 = [Math.cos(turn), 0, Math.sin(turn)];
    return { at: spotAt(metres, out), out };
  }, dice);
}

export function mossUp(parts: Parts, trunk: Trunk, count: number, reaches: number, shadeWay: number, dice: Dice): void {
  const { spotAt } = barkOf(parts, trunk);
  for (let index = 0; index < count; index++) {
    const metres = reaches * dice() ** 2.1;
    const angle = shadeWay + (dice() + dice() - 1) * Math.PI * (metres < 1 ? 1 : 0.7);
    if (gradientNoise3(angle * 1.3, metres * 0.7, trunk.own * 40, 17) < metres * 0.05 - 0.12) continue;
    const out: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
    const along = normalize([out[0] + (dice() - 0.5), dice() < 0.7 ? -0.9 : 0.8, out[2] + (dice() - 0.5)]);
    parts.leaf({ at: add(spotAt(metres, out), scale(out, -trunk.girth * 0.02)), along, normal: normalize(add(out, [0, 0.6, 0])), long: 0.07 + 0.12 * dice(), wide: 0.045, paint: scale(PAINTS.moss, 0.6 + 0.7 * dice()), open: 0.4 + 0.5 * dice(), sways: 0.03 });
  }
}

export function growCrown(parts: Parts, trunk: Trunk, crown: Crown, leaves: number, paint: Paint, dice: Dice): void {
  const spine = spineOf(trunk);
  const fromTrunk = grownFrom([{ line: barkOf(parts, trunk).line, form: parts.formOf('standing') }]);
  const limbs = 30;
  for (let limb = 0; limb < limbs; limb++) {
    const angle = limb * 2.399963;
    const height = 0.56 + (0.44 * (limb + dice())) / limbs;
    const from = spine(Math.min(1, height));
    const wanted = crown.reachTo(angle) * (1.02 - 0.75 * Math.max(0, height - 0.72) / 0.28);
    const tip: Vec3 = [crown.at[0] + Math.cos(angle) * wanted, from[1] + 0.8 + wanted * 0.22 + dice(), crown.at[1] + Math.sin(angle) * wanted];
    const bow = (share: number): Vec3 => add(add(scale(from, 1 - share), scale(tip, share)), [0.35 * Math.sin(share * 7 + limb) * share, -0.6 * Math.sin(share * Math.PI), 0.35 * Math.cos(share * 6 + limb) * share]);
    const shares = Array.from({ length: 13 }, (_, piece) => piece / 12);
    parts.limb(limbLine({ points: shares.map(bow), girths: shares.map((share) => 0.02 + trunk.girth * 0.2 * (1 - share) ** 1.2) }, limb / limbs), 'bough', BARK, { ...BOUGHS_SEEN, grownFrom: fromTrunk });
    for (let index = 0; index < leaves / limbs; index++) {
      const share = 0.22 + 0.82 * dice() ** 0.6;
      const cloud = (0.35 + 0.75 * Math.sin(Math.min(1, share) * Math.PI)) * Math.sqrt(dice());
      const turn = dice() * TURN;
      const along = normalize([Math.cos(turn) + Math.cos(angle), dice() * 0.9 - 0.5, Math.sin(turn) + Math.sin(angle)]);
      const at = add(bow(share), [Math.cos(turn) * cloud, (dice() - 0.45) * cloud, Math.sin(turn) * cloud]);
      const isOutside = !crown.holds(at[0], at[2]);
      if (isOutside) continue;
      const tone = 0.75 + 0.5 * dice();
      parts.leaf({ at, along, normal: normalize([dice() - 0.5, 1, dice() - 0.5]), long: 0.25 + 0.2 * dice(), wide: 0.15, paint: [paint[0] * tone * (0.7 + 0.8 * share), paint[1] * tone, paint[2] * tone], open: 0.2 + 0.8 * Math.min(1, share) ** 2, sways: 0.35 });
    }
  }
}

export function layLog(parts: Parts, from: Vec3, to: Vec3, girth: number, dice: Dice): void {
  const shares = Array.from({ length: 14 }, (_, piece) => piece / 13);
  const line = limbLine({ points: shares.map((share) => add(add(scale(from, 1 - share), scale(to, share)), [0, 0.12 * Math.sin(share * 9.1), 0])), girths: shares.map((share) => girth * (1 - 0.3 * share)) }, dice());
  const surface = surfaceOn(line, parts.formOf('trunk'));
  const spotAt = (share: number, out: Vec3): Vec3 => surface(share, turnToward(line.ringAt(share), out));
  parts.limb(line, 'trunk', BARK);
  const side = normalize(cross(normalize(add(to, scale(from, -1))), [0, 1, 0]));
  for (let index = 0; index < 5200; index++) {
    const [share, turn] = [dice(), (dice() + dice() - 1) * 1.5];
    const out = add(scale([0, 1, 0], Math.cos(turn)), scale(side, Math.sin(turn)));
    const hangs = Math.abs(turn) > 0.95;
    parts.leaf({ at: spotAt(share, out), along: hangs ? [side[0] * 0.1, -1, side[2] * 0.1] : normalize(add(out, [dice() - 0.5, 0, dice() - 0.5])), normal: normalize(add(out, [0, 0.3, 0])), long: hangs ? 0.15 + 0.5 * dice() ** 3 : 0.1, wide: 0.04, paint: scale(PAINTS.moss, 0.6 + 0.7 * dice()), open: 0.6, sways: hangs ? 0.2 : 0.02 });
  }
  growFungi(parts, (metres, turn) => {
    const share = Math.min(0.95, metres / FUNGI.highest);
    const out = scale(side, Math.sin(turn) < 0 ? -1 : 1);
    return { at: spotAt(share, normalize(add(out, [0, 0.35 * Math.cos(turn), 0]))), out };
  }, dice);
  for (let index = 0; index < 9; index++) GROW.fern(parts, add(spotAt(index / 9, [0, 1, 0]), [0, -girth * 0.05, 0]), 0.3 + 0.2 * dice(), dice() * 6, dice);
}

export function layStone(parts: Parts, at: Vec3, size: number, turn: number, own: number): void {
  const cuts = Array.from({ length: 9 }, (_, index): Vec3 => normalize([Math.sin(index * 2.4 + own * 9), Math.cos(index * 1.7 + own * 5) * 0.9, Math.cos(index * 3.1 + own * 7)]));
  parts.stone(at, [size, size * 0.72, size * 0.8], turn, [0.15, 0.155, 0.165], (way) => cuts.reduce((least, cut) => {
    const toward = way[0] * cut[0] + way[1] * cut[1] + way[2] * cut[2];
    return toward > 0.05 ? Math.min(least, 0.78 / toward) : least;
  }, 1.05));
}
