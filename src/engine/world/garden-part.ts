/** @central One painted piece of a garden object. Its paint is a role of the ruling palette, pulled part of the way towards a colour of its own when the thing has one, such as the vermilion of a gate or the black iron of a street lamp. */
import type { Vec3 } from '../math/index.ts';
import type { Loft } from './loft.ts';
import type { ROLE_NAMES } from './palette-harmony.ts';

export interface PartPaint {
  readonly role: (typeof ROLE_NAMES)[number];
  readonly shade: number;
  readonly own: Vec3;
  readonly ownShare: number;
}

export interface GardenPart {
  readonly shape: Loft;
  readonly paint: PartPaint;
  readonly faceted: boolean;
  readonly glows: boolean;
}

export const palettePaint = (role: PartPaint['role'], shade = 1): PartPaint => ({ role, shade, own: [0, 0, 0], ownShare: 0 });
export const ownPaint = (own: Vec3, ownShare: number, role: PartPaint['role'] = 'dark'): PartPaint => ({ role, shade: 1, own, ownShare });

export const gardenPart = (shape: Loft, paint: PartPaint, look: { readonly faceted?: boolean; readonly glows?: boolean } = {}): GardenPart => ({ shape, paint, faceted: look.faceted ?? false, glows: look.glows ?? false });
