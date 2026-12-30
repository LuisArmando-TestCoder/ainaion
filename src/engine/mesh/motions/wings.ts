/** @central How the two wings of every butterfly beat about its body, in the frame of the butterfly: x to its right, y over it and z ahead. All butterflies share the corners of WING_CORNERS, six to a wing, and one more corner, WING_BODY, is the body between the wings. A kind differs by its beat: how high the wings are held, how far they swing, whether they can be held still for a glide, and how far the body sinks against them. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Motion } from '../../math/baked-motion.ts';

export const WING_CORNERS: readonly (readonly [along: number, outward: number])[] = [[-1, 0], [1, 0], [-1, 1], [-1, 1], [1, 0], [1, 1]];
export const WING_BODY = WING_CORNERS.length * 2;

export interface WingBeat {
  readonly raised: number;
  readonly swings: number;
  readonly halfLength: number;
  readonly span: number;
  readonly moments: number;
  readonly sinks?: number;
  readonly bodyBobs?: number;
  readonly glide?: { readonly raised: number; readonly moods: number };
}

export function wingMotion({ raised, swings, halfLength, span, moments, sinks = 0, bodyBobs = 0, glide }: WingBeat): Motion {
  return {
    corners: WING_BODY + 1,
    moments,
    moods: glide?.moods ?? 1,
    poseAt: (turn, gliding) => {
      const beat = Math.sin(turn * 2 * Math.PI);
      const lift = (raised + swings * beat) * (1 - gliding) + (glide?.raised ?? raised) * gliding;
      const [level, over] = [Math.cos(lift), Math.sin(lift)];
      return (corner) => {
        if (corner === WING_BODY) return { place: [0, -bodyBobs * beat, 0], normal: [0, 1, 0] };
        const side = corner < WING_CORNERS.length ? -1 : 1;
        const [along, outward] = WING_CORNERS[corner % WING_CORNERS.length]!;
        const place: Vec3 = [side * level * outward * span, over * outward * span - sinks * beat, along * halfLength];
        return { place, normal: [-side * over, level, 0] };
      };
    },
  };
}
