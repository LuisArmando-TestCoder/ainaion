/** @central How each kind of plant gives way. The wind itself is one simulated field for the whole world (physics/wind.ts), worked out only around the being. A tree needs no numbers here: how far each of its limbs gives follows from that limb's own length and thickness (engine/mappings/swaying), so its trunk stands still. A plant without wood is one soft `stem`: `gives` is how far it bends, and `limber` how many metres up it begins to bend freely, for the wind and for whoever walks by. `yields` says whether it bends for the being at all: trees never do, on any planet, and every kind has to say so, here or in the table of its own land. The young give more than the old, and no two plants are quite alike. */
export interface Yielding {
  readonly yields: boolean;
}

export interface Stem {
  readonly gives: number;
  readonly limber: number;
}

interface PlantBends extends Yielding, Partial<Stem> {}

const WOODY = { yields: false } as const satisfies PlantBends;

export const PLANT_BENDING = {
  oldTree: WOODY,
  golden: WOODY,
  conifer: WOODY,
  autumn: WOODY,
  crimsonOak: WOODY,
  amberOak: WOODY,
  litter: { gives: 0.3, limber: 0.2, yields: true },
  amber: { gives: 0.22, limber: 0.8, yields: true },
  bush: { gives: 0.2, limber: 0.6, yields: true },
  red: { gives: 0.2, limber: 0.7, yields: true },
  green: { gives: 0.17, limber: 0.7, yields: true },
  pink: { gives: 0.24, limber: 0.5, yields: true },
  fern: { gives: 0.5, limber: 0.25, yields: true },
  shadeFern: { gives: 0.55, limber: 0.25, yields: true },
  ivy: { gives: 0.1, limber: 0.4, yields: false },
  lupin: { gives: 0.62, limber: 0.2, yields: true },
  rosy: { gives: 0.7, limber: 0.18, yields: true },
  redbell: { gives: 0.8, limber: 0.16, yields: true },
  trillium: { gives: 0.45, limber: 0.16, yields: true },
  susan: { gives: 0.66, limber: 0.18, yields: true },
  broadleaf: { gives: 0.3, limber: 0.2, yields: true },
  bottlebrush: { gives: 0.15, limber: 1.8, yields: true },
  threadleaf: { gives: 0.24, limber: 1.5, yields: true },
  dewdrop: { gives: 0.26, limber: 1, yields: true },
  bougainvillea: { gives: 0.2, limber: 0.9, yields: true },
  croton: { gives: 0.14, limber: 0.6, yields: true },
  jade: { gives: 0.08, limber: 0.5, yields: true },
  goldleaf: { gives: 0.22, limber: 0.5, yields: true },
  strap: { gives: 0.36, limber: 0.25, yields: true },
  reed: { gives: 0.62, limber: 0.24, yields: true },
  bloom: { gives: 0.72, limber: 0.18, yields: true },
} as const satisfies Readonly<Record<string, PlantBends>>;

export const BENDING_VARIES = { young: 0.8, own: 0.35 } as const;

const isSown = (kind: string): kind is keyof typeof PLANT_BENDING => kind in PLANT_BENDING;

export const stemOf = (kind: string): Stem | undefined => {
  const bends: PlantBends | undefined = isSown(kind) ? PLANT_BENDING[kind] : undefined;
  return bends?.gives === undefined || bends.limber === undefined ? undefined : { gives: bends.gives, limber: bends.limber };
};

export const yieldsToBeing = (kind: string): boolean => isSown(kind) && PLANT_BENDING[kind].yields;

export const softerBy = (full: number, own: number): number => (1 + BENDING_VARIES.young * (1 - full)) * (1 + BENDING_VARIES.own * (2 * own - 1));
