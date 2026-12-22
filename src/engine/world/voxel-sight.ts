/** @central Line of sight through the voxel volume: `clearShare` walks every cell a segment touches, stops at the first ground cell, and looks closely inside boundary cells, so the camera and the portals share one exact answer to "what is in the way". */
import type { Vec3 } from '../math/vec3.ts';
import { CELL_KINDS, VOXEL, type Volume } from './voxel-volume.ts';
import { walkCells } from './voxel-walk.ts';

export interface Sight {
  readonly clearShare: (from: Vec3, to: Vec3) => number;
  readonly clear: (from: Vec3, to: Vec3) => boolean;
}

const CLEAR = 1;

function firstSolidShare(volume: Volume, from: Vec3, to: Vec3, enters: number, leaves: number): number | null {
  const span = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const steps = Math.max(1, Math.ceil(((leaves - enters) * span) / VOXEL.fineStep));
  for (let step = 0; step <= steps; step++) {
    const share = enters + ((leaves - enters) * step) / steps;
    if (volume.solid([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share])) return share;
  }
  return null;
}

export function createSight(volume: Volume): Sight {
  const clearShare = (from: Vec3, to: Vec3): number => {
    let blockedAt = CLEAR;
    walkCells(from, to, VOXEL.cell, (cell, enters, leaves) => {
      const kind = volume.kindOf(cell);
      if (kind === CELL_KINDS.air) return false;
      const share = kind === CELL_KINDS.ground ? enters : firstSolidShare(volume, from, to, enters, leaves);
      if (share === null) return false;
      blockedAt = share;
      return true;
    });
    return blockedAt;
  };
  return { clearShare, clear: (from, to) => clearShare(from, to) === CLEAR };
}
