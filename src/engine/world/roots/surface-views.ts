/** @central Where the menu sets one down on the surface of the planetoid: at the head of the climb with the jungle ahead, and out on the salt with Jupiter over it. */
import type { Vec3 } from '../../math/vec3.ts';
import { normalize } from '../../math/vec3.ts';
import { plainAt } from './gorge.ts';
import type { RootSpace } from './root-space.ts';

export const SURFACE_VIEWS = {
  jungle: { stands: [226, 61], faces: [268, 19], looksUp: 0.12 },
  salt: { stands: [400, 420], faces: [215, 690], looksUp: 0.14 },
} as const;

export type SurfacePlace = keyof typeof SURFACE_VIEWS;

export function surfaceView(place: SurfacePlace, space: RootSpace): { readonly at: Vec3; readonly facing: Vec3 } {
  const { stands: [x, z], faces: [toX, toZ] } = SURFACE_VIEWS[place];
  return { at: space.worldOf([x, plainAt(x, z) + 0.6, z]), facing: normalize([0, 1, 2].map((axis) => space.across[axis]! * (toX - x) + space.inward[axis]! * (toZ - z)) as unknown as Vec3) };
}
