/** @central A rod bent by a smith: a line of places with a girth each, hammered to `sides` flat or round sides, with its ends closed. It takes its frame from limb-line.ts, so it never twists more than the line bends. */
import { add, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { limbLine, type PlainLimb } from './limb-line.ts';

export interface SweptCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
}

export function sweptFaces(limb: PlainLimb, sides: number, lay: (corners: readonly SweptCorner[]) => void): void {
  const { rings } = limbLine(limb, 0);
  const turns = Array.from({ length: sides }, (_, side) => ((side + 0.5) / sides) * 2 * Math.PI);
  const laid = rings.map(({ at, across, over, girth }) => turns.map((turn): SweptCorner => {
    const out = normalize(add(scale(across, Math.cos(turn)), scale(over, Math.sin(turn))));
    return { at: add(at, scale(out, girth)), normal: out };
  }));
  laid.slice(1).forEach((ring, nth) => ring.forEach((corner, side) => {
    const after = (side + 1) % sides;
    lay([laid[nth]![side]!, laid[nth]![after]!, ring[after]!, corner]);
  }));
  const [first, last] = [rings[0]!, rings[rings.length - 1]!];
  lay(laid[0]!.map(({ at }) => ({ at, normal: scale(first.heading, -1) })));
  lay(laid[laid.length - 1]!.map(({ at }) => ({ at, normal: last.heading })));
}
