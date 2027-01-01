/** @central The plain limb under the layers: a line of places with a girth each, and one frame carried along it that never twists more than the line bends. Whatever has limbs, a tree, a root, an arm of coral, hands over its places and gets a `LimbLine` that `layLimb` can lay and `skinOn` can ask. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { LimbLine, LimbRing } from './limb-skin.ts';

export interface PlainLimb {
  readonly points: readonly Vec3[];
  readonly girths: readonly number[];
}

export interface RingedLine extends LimbLine {
  readonly rings: readonly LimbRing[];
}

const STEEP = 0.9;

const mixed = (one: Vec3, other: Vec3, share: number): Vec3 => add(scale(one, 1 - share), scale(other, share));

function ringsOf({ points, girths }: PlainLimb): readonly LimbRing[] {
  let across: Vec3 = [1, 0, 0];
  let along = 0;
  return points.map((at, index): LimbRing => {
    const before = points[Math.max(0, index - 1)]!;
    const heading = normalize(sub(points[Math.min(points.length - 1, index + 1)]!, before));
    if (index === 0) across = Math.abs(heading[0]) > STEEP ? [0, 0, 1] : [1, 0, 0];
    across = normalize(sub(across, scale(heading, dot(across, heading))));
    along += index === 0 ? 0 : length(sub(at, before));
    return { at, heading, across, over: cross(heading, across), girth: girths[index]!, along };
  });
}

export function limbLine(limb: PlainLimb, own: number): RingedLine {
  const rings = ringsOf(limb);
  return {
    rings,
    own,
    metres: rings[rings.length - 1]!.along,
    stout: rings.reduce((most, { girth }) => Math.max(most, girth), 0),
    ringAt: (share) => {
      const place = Math.min(1, Math.max(0, share)) * (rings.length - 1);
      const ring = Math.min(rings.length - 2, Math.floor(place));
      const [low, high, part] = [rings[ring]!, rings[ring + 1]!, place - ring];
      return {
        at: mixed(low.at, high.at, part),
        heading: normalize(mixed(low.heading, high.heading, part)),
        across: normalize(mixed(low.across, high.across, part)),
        over: normalize(mixed(low.over, high.over, part)),
        along: low.along + (high.along - low.along) * part,
        girth: low.girth + (high.girth - low.girth) * part,
      };
    },
  };
}

export const turnToward = ({ across, over }: Pick<LimbRing, 'across' | 'over'>, way: Vec3): number => Math.atan2(dot(way, over), dot(way, across));
