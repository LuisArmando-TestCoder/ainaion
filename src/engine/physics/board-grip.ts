/** @central What holds a hoverboard from sliding aside. Its field leans on the ground, and each ground gives it only so much: rock and wood a lot, snow and water little. `BOARD_GRIP.holds` is that most, in metres a second squared. As long as a curve asks for less, the board runs where its nose points; once it asks for more, the way bends only by what the ground gives and the board slides on by its own momentum. A board that slides already is held less than one that still bites, and one that leans on its edge is held more. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Ground } from './walker.ts';
import { type GroundKind, type GroundMix, PURE, sharesIn } from '../world/ground-kind.ts';
import type { Vec3 } from '../math/vec3.ts';

export const BOARD_GRIP = {
  holds: { rock: 27, wood: 24, grass: 19, sand: 16, gravel: 14, snow: 8, water: 10 },
  lets: { from: 0.12, wholly: 0.6, keeps: 0.72 },
  slides: 0.42,
  edge: { from: 0.1, wholly: 0.6, gives: 0.25 },
} as const satisfies { readonly holds: Readonly<Record<GroundKind | 'water', number>>; readonly [part: string]: unknown };

export interface Sideways {
  readonly holds: number | undefined;
  readonly slip: number;
  readonly sliding: number;
  readonly lean: number;
}

const holdOf = (mix: GroundMix): number => sharesIn(mix).reduce((sum, [kind, share]) => sum + BOARD_GRIP.holds[kind] * share, 0) || BOARD_GRIP.holds.rock;

export const holdUnder = (ground: Pick<Ground, 'mixAt'>, direction: Vec3, isOverWater: boolean): number => (isOverWater ? BOARD_GRIP.holds.water : holdOf(ground.mixAt?.(direction) ?? PURE.grass));

export function heldAside({ holds = BOARD_GRIP.holds.rock, slip, sliding, lean }: Sideways): number {
  const { lets, slides, edge } = BOARD_GRIP;
  const stillBites = 1 - (1 - lets.keeps) * smoothstep(lets.from, lets.wholly, Math.abs(slip));
  const edged = 1 + edge.gives * smoothstep(edge.from, edge.wholly, Math.abs(lean));
  return holds * stillBites * edged * (1 - (1 - slides) * sliding);
}
