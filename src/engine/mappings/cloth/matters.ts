/** @central What cloths are like, in the units of ClothMatter. Each is a whole table, so a garment takes the nearest one and changes what it needs. */
import type { ClothMatter } from './cloth.ts';

export const CLOTH_MATTERS = {
  heavyWool: { weighs: 0.8, thick: 0.006, stretch: 900, compression: 260, shear: 32, droops: 0.055, damping: 0.05, calms: 0.9, friction: 0.7 },
  linen: { weighs: 0.25, thick: 0.002, stretch: 1400, compression: 300, shear: 14, droops: 0.034, damping: 0.02, calms: 0.5, friction: 0.35 },
  silk: { weighs: 0.07, thick: 0.001, stretch: 900, compression: 120, shear: 3, droops: 0.018, damping: 0.008, calms: 0.3, friction: 0.18 },
} as const satisfies Record<string, ClothMatter>;
