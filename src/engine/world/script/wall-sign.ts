/** @central One sign of a text on a wall, as every writer hands it to whoever draws: the middle of its foot, which way the line runs, which way is up, and which way the wall looks. */
import type { Vec3 } from '../../math/vec3.ts';

export interface WallSign {
  readonly sign: string;
  readonly at: Vec3;
  readonly across: Vec3;
  readonly up: Vec3;
  readonly out: Vec3;
  readonly size: number;
  readonly phase: number;
  readonly message: string;
}
