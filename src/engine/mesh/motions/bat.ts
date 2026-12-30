/** @central How a red bat beats its wings, in the frame of the bat: x to its right, y over it and z ahead. The wings beat from the shoulder, the hand follows a little late and folds on the way up as a bat's does, and in the mood of slipping past somebody both are drawn in. */
import type { Vec3 } from '../../math/vec3.ts';
import { BAT_WING, batMesh } from '../cave/bat-mesh.ts';
import { GROWTH_FLOATS } from '../cave/growth-shapes.ts';
import type { Motion } from '../../math/baked-motion.ts';

export const BAT_BEAT = { raised: 0.18, swings: 0.95, handLate: 0.9, foldsRising: 0.42, tucks: 0.5, bodyBobs: 0.014, moments: 32, moods: 5 } as const;

export function batMotion(): Motion {
  const mesh = batMesh();
  const B = BAT_BEAT;
  const [wrist] = BAT_WING.wrist;
  return {
    corners: mesh.length / GROWTH_FLOATS,
    moments: B.moments,
    moods: B.moods,
    poseAt: (turn, tuck) => {
      const phase = turn * 2 * Math.PI;
      const beat = B.raised + B.swings * Math.sin(phase) * (1 - 0.6 * tuck) + 0.5 * tuck;
      const late = B.raised + B.swings * Math.sin(phase - B.handLate) * (1 - 0.6 * tuck) - 0.4 * tuck;
      const folds = 1 - B.foldsRising * Math.max(Math.cos(phase), 0) * (1 - tuck) - B.tucks * tuck;
      const bob = -B.bodyBobs * Math.sin(phase);
      return (corner) => {
        const [x, y, z, nx, ny, nz, , wing] = mesh.subarray(corner * GROWTH_FLOATS, (corner + 1) * GROWTH_FLOATS) as unknown as [...Vec3, ...Vec3, number, number];
        if (wing <= 0.5) return { place: [x, y + bob, z], normal: [nx, ny, nz] };
        const [hand, reach] = [Math.sign(x), Math.abs(x)];
        const inner = Math.min(reach, wrist);
        const outer = Math.max(reach - wrist, 0) * folds;
        const slope = reach > wrist ? late : beat;
        return {
          place: [hand * (inner * Math.cos(beat) + outer * Math.cos(late)), inner * Math.sin(beat) + outer * Math.sin(late) + bob, z - outer * (1 - folds) * 0.9],
          normal: [-hand * Math.sin(slope), Math.cos(slope), 0],
        };
      };
    },
  };
}
