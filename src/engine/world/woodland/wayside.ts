/** @central How plants give way to whoever walks. The nearer a plant stands to a path or a bridge the smaller it grows, and what is taller than a knee never reaches over the way. GROWN_BODIES says how far each kind reaches aside and up at its full size, a crown that begins over the head may pass above, and what would be a dwarf does not grow at all. */
import type { PlantRoom } from '../plant-spacing.ts';
import { smoothstep } from '../../math/smoothstep.ts';

export const WAYSIDE = { free: 1.1, grownFrom: 6.5, least: 0.45, knee: 0.45, head: 2.5, dwarf: 0.3 } as const;

export interface Stature {
  readonly aside: number;
  readonly tall: number;
}

export const GROWN_BODIES: Readonly<Record<string, Stature>> = {
  oldTree: { aside: 5.69, tall: 19.94 }, golden: { aside: 9.26, tall: 20.48 }, conifer: { aside: 2.45, tall: 13.40 }, autumn: { aside: 2.88, tall: 8.75 },
  red: { aside: 1.31, tall: 2.13 }, green: { aside: 1.32, tall: 2.09 }, pink: { aside: 0.98, tall: 1.50 }, ivy: { aside: 0.65, tall: 0.81 },
  amber: { aside: 1.27, tall: 1.39 }, bush: { aside: 1.25, tall: 0.83 }, fern: { aside: 1.14, tall: 0.50 }, shadeFern: { aside: 1.14, tall: 0.50 },
  lupin: { aside: 0.44, tall: 1.04 }, rosy: { aside: 0.43, tall: 1.04 }, redbell: { aside: 0.55, tall: 1.28 }, trillium: { aside: 0.76, tall: 1.08 },
  susan: { aside: 0.66, tall: 1.11 }, broadleaf: { aside: 1.07, tall: 0.82 }, stone: { aside: 1.09, tall: 1.00 }, wetStone: { aside: 1.09, tall: 1.00 },
  boulder: { aside: 1.09, tall: 1.00 }, stack: { aside: 8.86, tall: 22.52 }, bloom: { aside: 0.17, tall: 0.67 }, fallenOak: { aside: 4.03, tall: 0.65 },
  bottlebrush: { aside: 3.84, tall: 6.09 }, threadleaf: { aside: 2.76, tall: 6.39 }, dewdrop: { aside: 2.58, tall: 3.36 }, bougainvillea: { aside: 2.41, tall: 3.03 },
  croton: { aside: 1.10, tall: 2.43 }, jade: { aside: 1.31, tall: 1.76 }, goldenCane: { aside: 3.12, tall: 4.07 }, goldleaf: { aside: 1.10, tall: 1.26 },
  crimsonOak: { aside: 6.2, tall: 11.4 }, amberOak: { aside: 6.2, tall: 11.4 }, litter: { aside: 0.7, tall: 0.2 },
  strap: { aside: 0.73, tall: 0.85 }, reed: { aside: 0.46, tall: 1.04 },
};

export function shareBesideWay(kind: string, { stem, from }: Pick<PlantRoom, 'stem' | 'from'>, { tall, wide }: { readonly tall: number; readonly wide: number }, metresToWay: number): number {
  const aside = Math.max(0, metresToWay - WAYSIDE.free);
  if (from * tall > WAYSIDE.head) return stem * wide < aside ? 1 : 0;
  const shrinks = WAYSIDE.least + (1 - WAYSIDE.least) * smoothstep(WAYSIDE.free, WAYSIDE.grownFrom, metresToWay);
  const body = GROWN_BODIES[kind]!;
  const share = Math.min(shrinks, Math.max(WAYSIDE.knee / (body.tall * tall), aside / (body.aside * wide)));
  return share < WAYSIDE.dwarf ? 0 : share;
}
