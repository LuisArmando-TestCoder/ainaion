/** @central How a limb grows out of another one. A parent is laid as if it had no children; whoever leaves it spreads at its foot until it meets the parent's skin and turns its light the parent's way there, though it keeps its own relief, so no edge is left where one enters the other, while a part that still runs wholly inside its parent stays there unseen, and a child can be added or left out without touching its parent. The spread is a form like any other: it stands as high as its `reach` in girths of the thinner limb says, and sinks when that height is lost in a pixel. Hand `layLimb` and `skinOn` the same `grownFrom`, and whatever sits on the skin follows it. */
import { add, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { LayeredForm, SeenBetween } from './form-grammar.ts';
import { besideLimb, nearestOn } from './limb-nearness.ts';
import type { RingedLine } from './limb-line.ts';
import type { LimbRing } from './limb-skin.ts';
import { stillStands } from './stands-out.ts';

export const LIMB_JOINS = { reach: 1.3, spreads: 0.45, parentsFrom: 0.05, emerges: 1 } as const;

export const mostSpread = (girth: number): number => LIMB_JOINS.reach * LIMB_JOINS.spreads * girth;

export interface ParentLimb {
  readonly line: RingedLine;
  readonly form: LayeredForm;
}

export interface Spread {
  readonly whole: number;
  readonly lasting: number;
  readonly turns: number;
  readonly toward: Vec3;
}

export type SpreadAt = (at: Vec3) => Spread | undefined;
export type GrownFrom = (ring: LimbRing, seen: SeenBetween) => SpreadAt | undefined;

const WINDOW = 3;

function spreadToward(parent: ParentLimb, ring: LimbRing, seen: SeenBetween): SpreadAt | undefined {
  const { line, form } = parent;
  const wideBeside = (girth: number): number => LIMB_JOINS.reach * Math.min(ring.girth, girth);
  const middle = nearestOn(line, ring.at, 0, line.rings.length - 1);
  const beside = line.rings[middle.piece]!.girth;
  if (middle.metres > beside * 1.4 + ring.girth * 1.6 + wideBeside(beside)) return undefined;
  const emerges = smoothstep(0, LIMB_JOINS.emerges * ring.girth, middle.metres + ring.girth - beside);
  if (emerges === 0) return undefined;
  const besideSkin = besideLimb(line, form, seen);
  return (at) => {
    const { outside, girth, toward } = besideSkin(at, middle.piece - WINDOW, middle.piece + WINDOW + 1);
    const wide = wideBeside(girth);
    if (outside >= wide) return undefined;
    const close = Math.min(1, 1 - outside / wide);
    const height = wide * LIMB_JOINS.spreads * emerges;
    const stays = stillStands(height, seen.first);
    return { whole: height * close * close * stays, lasting: height * close * close * stillStands(height, seen.last), turns: smoothstep(0, 1, close) * emerges * stays, toward };
  };
}

export function grownFrom(parents: readonly ParentLimb[]): GrownFrom | undefined {
  const sturdy = parents.filter(({ line }) => line.stout > LIMB_JOINS.parentsFrom);
  if (sturdy.length === 0) return undefined;
  return (ring, seen) => {
    const near = sturdy.flatMap((parent) => spreadToward(parent, ring, seen) ?? []);
    if (near.length === 0) return undefined;
    return (at) => {
      const spreads = near.flatMap((spreadAt) => spreadAt(at) ?? []);
      if (spreads.length === 0) return undefined;
      const most = (of: (spread: Spread) => number): number => spreads.reduce((highest, spread) => Math.max(highest, of(spread)), 0);
      const toward = spreads.reduce<Vec3>((sum, spread) => add(sum, scale(spread.toward, spread.turns)), [0, 0, 0]);
      return { whole: most(({ whole }) => whole), lasting: most(({ lasting }) => lasting), turns: most(({ turns }) => turns), toward: length(toward) < 1e-6 ? spreads[0]!.toward : normalize(toward) };
    };
  };
}

export const turnedToward = (normal: Vec3, out: Vec3, { turns, toward }: Spread): Vec3 => {
  const turned = add(normal, scale(sub(toward, out), turns));
  return length(turned) < 1e-3 ? normal : normalize(turned);
};
