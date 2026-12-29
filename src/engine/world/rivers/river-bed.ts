/** @central The one shape of a river's bed and of the banks beside it, for the open land and for the caves. The bed is a round trough, the bank beside the water lies a little over it, and from there the ground goes back to the height it had, the farther the higher that is, but quickly beside a fall and in a carved channel, where the walls are cliffs. `shelf` cuts the trough that many metres wider than the water that is drawn in it, for a ground that is drawn too coarsely to end where the water ends: the shore is then where the water thins out, a smooth line, and not where two nets of triangles happen to cross. `spare` digs it that much deeper for the same reason, so a coarse ground never comes up through the water. */
import { smoothstep } from '../../math/smoothstep.ts';
import { keyOf, type Ledge, ledgesOf } from './ledges.ts';
import type { LinePoint, NearLine } from './line-index.ts';
import type { RiverPoint } from './river-net.ts';

export interface RiverBanks {
  readonly reach: number;
  readonly bank: { readonly rises: number; readonly over: number; readonly sharesOver: number };
  readonly blends: { readonly from: number; readonly perMetre: number; readonly most: number; readonly byWalls: number; readonly fallsWithin: number };
  readonly round: number;
  readonly fallSteps: number;
  readonly hop?: number;
  readonly shelf: number;
  readonly spare: number;
}

export const FIELD = { level: 2, half: 3, deep: 4, speed: 5, white: 6, walled: 7 } as const;

type Line = readonly RiverPoint[];

function onLedges(point: RiverPoint, next: RiverPoint, steps: number, hop: number | undefined): readonly Ledge[] {
  if (hop !== undefined) return ledgesOf(point.level - next.level, hop, keyOf(point.at)).slice(1, -1);
  return Array.from({ length: steps - 1 }, (_, step): Ledge => ({ out: (step + 1) / steps, down: smoothstep(0, 1, (step + 1) / steps) }));
}

function overFalls(line: Line, steps: number, hop: number | undefined): Line {
  return line.flatMap((point, index) => {
    const next = line[index + 1];
    if (!next || point.level - next.level <= 1) return [point];
    const between = onLedges(point, next, steps, hop).map(({ out, down }): RiverPoint => ({ ...point, at: [point.at[0] + (next.at[0] - point.at[0]) * out, point.at[1] + (next.at[1] - point.at[1]) * out], level: point.level + (next.level - point.level) * down }));
    return [point, ...between];
  });
}

export function linePointsOf(line: Line, { blends, fallSteps, hop }: RiverBanks): readonly LinePoint[] {
  const falls = line.filter(({ level }, index) => Math.max(level - (line[index + 1]?.level ?? level), (line[index - 1]?.level ?? level) - level) > 1);
  return overFalls(line, fallSteps, hop).map(({ at: [x, z], level, half, deep, speed, white, carved }): LinePoint => {
    const toFall = falls.reduce((nearest, { at }) => Math.min(nearest, Math.hypot(at[0] - x, at[1] - z)), Infinity);
    return [x, z, level, half, deep, speed, white, Math.max(carved, 1 - smoothstep(0, blends.fallsWithin, toFall))];
  });
}

export const blendsOver = ({ blends }: RiverBanks, height: number, { means: [around, walled] }: NearLine): number =>
  Math.min(blends.most, blends.from + blends.perMetre * Math.abs(height - around)) * (1 - (1 - blends.byWalls) * walled);

export function bedAcross({ metres, at }: NearLine, { round, shelf }: RiverBanks): number {
  const half = at[FIELD.half] + shelf;
  return at[FIELD.deep] * Math.max(0, 1 - ((metres - shelf + half) / half) ** 2) ** round;
}

export function shapedBy(banks: RiverBanks, height: number, near: NearLine): number {
  const past = near.metres - banks.shelf;
  const { at, means: [around] } = near;
  const level = at[FIELD.level];
  if (past < 0) return level - bedAcross(near, banks) - banks.spare * smoothstep(0, banks.shelf + 0.5, -past);
  const { sharesOver, rises, over } = banks.bank;
  const bank = level + (around - level) * smoothstep(0, sharesOver, past) + rises * smoothstep(0, over, past);
  return bank + (height - bank) * smoothstep(0, blendsOver(banks, height, near), past);
}
