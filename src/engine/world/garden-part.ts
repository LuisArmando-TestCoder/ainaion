/** @central One painted piece of a thing that stands in the world, and the matter it is made of: solid, the glass of a lamp, charred wood, leaf (which carries snow and sways) or old wood, bare or painted, whose grain runs up a post and lengthwise in a beam, the living bark of a trunk, or stone, which has a paint for its lit and one for its dark side. Wood that can sway says its `stance`, how it carries its weight. Its paint is a role of the ruling palette, pulled part of the way towards a colour of its own when the thing has one, such as the vermilion of a gate or the black iron of a street lamp. */
import type { BarkHabitName } from '../mappings/textures/index.ts';
import type { Stance } from '../mappings/swaying/index.ts';
import type { Vec3 } from '../math/index.ts';
import { toOklab } from './colour.ts';
import type { Loft } from './loft.ts';
import { roleOf } from './palette-blend.ts';
import { ROLE_NAMES } from './palette-harmony.ts';
import { type FloraBiome, paintOf } from './palettes.ts';

export interface PartPaint {
  readonly role: (typeof ROLE_NAMES)[number];
  readonly shade: number;
  readonly own: Vec3;
  readonly ownShare: number;
  readonly dark?: Vec3;
}

export const MATTERS = ['solid', 'lamp', 'charred', 'leaf', 'post', 'beam', 'painted post', 'painted beam', 'stone', 'bark', 'broadleaf', 'twig', 'cobble'] as const;
export type Matter = (typeof MATTERS)[number];

export interface GardenPart {
  readonly shape: Loft;
  readonly paint: PartPaint;
  readonly faceted: boolean;
  readonly matter: Matter;
  readonly bark?: BarkHabitName;
  readonly stance?: Stance;
}

export const palettePaint = (role: PartPaint['role'], shade = 1): PartPaint => ({ role, shade, own: [0, 0, 0], ownShare: 0 });
export const ownPaint = (own: Vec3, ownShare: number, role: PartPaint['role'] = 'dark'): PartPaint => ({ role, shade: 1, own, ownShare });

export const gardenPart = (shape: Loft, paint: PartPaint, look: { readonly faceted?: boolean; readonly matter?: Matter; readonly bark?: BarkHabitName; readonly stance?: Stance } = {}): GardenPart => ({ shape, paint, faceted: look.faceted ?? false, matter: look.matter ?? 'solid', ...(look.bark && { bark: look.bark }), ...(look.stance && { stance: look.stance }) });

export const stonePaint = (biome: FloraBiome, name: string): PartPaint => {
  const { lit, shadow } = paintOf(biome, name);
  return { role: ROLE_NAMES[roleOf(biome, lit)]!, shade: 1, own: toOklab(lit), ownShare: 0, dark: toOklab(shadow) };
};
