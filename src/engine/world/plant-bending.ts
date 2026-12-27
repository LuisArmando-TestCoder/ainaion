/** @central How each kind of plant gives way to the wind. The wind itself is one simulated field for the whole world (physics/wind.ts), worked out only around the being; here is only what a stem makes of it. `gives` is how far it bends, `beats` how often it springs back in a second, for a stiff stem swings fast and little and a soft one slowly and far, and `limber` is how many metres up it begins to bend freely. The young give more than the old, and no two plants are quite alike. */
export interface Bending {
  readonly gives: number;
  readonly beats: number;
  readonly limber: number;
}

export const STIFF: Bending = { gives: 0, beats: 0, limber: 1 };

export const PLANT_BENDING = {
  oldTree: { gives: 0.09, beats: 0.24, limber: 3.4 },
  golden: { gives: 0.07, beats: 0.18, limber: 4 },
  conifer: { gives: 0.13, beats: 0.32, limber: 2.6 },
  autumn: { gives: 0.17, beats: 0.4, limber: 2.2 },
  amber: { gives: 0.22, beats: 0.7, limber: 0.8 },
  bush: { gives: 0.2, beats: 0.9, limber: 0.6 },
  red: { gives: 0.2, beats: 0.8, limber: 0.7 },
  green: { gives: 0.17, beats: 0.95, limber: 0.7 },
  pink: { gives: 0.24, beats: 1, limber: 0.5 },
  fern: { gives: 0.5, beats: 1.1, limber: 0.25 },
  shadeFern: { gives: 0.55, beats: 1, limber: 0.25 },
  ivy: { gives: 0.1, beats: 1.6, limber: 0.4 },
  lupin: { gives: 0.62, beats: 1.25, limber: 0.2 },
  rosy: { gives: 0.7, beats: 1.4, limber: 0.18 },
  redbell: { gives: 0.8, beats: 1.6, limber: 0.16 },
  trillium: { gives: 0.45, beats: 2, limber: 0.16 },
  susan: { gives: 0.66, beats: 1.5, limber: 0.18 },
  broadleaf: { gives: 0.3, beats: 1.8, limber: 0.2 },
  bottlebrush: { gives: 0.15, beats: 0.45, limber: 1.8 },
  threadleaf: { gives: 0.24, beats: 0.5, limber: 1.5 },
  goldenCane: { gives: 0.3, beats: 0.55, limber: 1.4 },
  dewdrop: { gives: 0.26, beats: 0.7, limber: 1 },
  bougainvillea: { gives: 0.2, beats: 0.75, limber: 0.9 },
  croton: { gives: 0.14, beats: 1, limber: 0.6 },
  jade: { gives: 0.08, beats: 1.2, limber: 0.5 },
  goldleaf: { gives: 0.22, beats: 1.1, limber: 0.5 },
  strap: { gives: 0.36, beats: 1.4, limber: 0.25 },
  bloom: { gives: 0.72, beats: 1.35, limber: 0.18 },
} as const satisfies Readonly<Record<string, Bending>>;

export const BENDING_VARIES = { young: 0.8, own: 0.35 } as const;

const isPliant = (kind: string): kind is keyof typeof PLANT_BENDING => kind in PLANT_BENDING;

export function bendingOf(kind: string, full: number, own: number): Bending {
  if (!isPliant(kind)) return STIFF;
  const { gives, beats, limber } = PLANT_BENDING[kind];
  const softer = (1 + BENDING_VARIES.young * (1 - full)) * (1 + BENDING_VARIES.own * (2 * own - 1));
  return { gives: gives * softer, beats: beats / Math.sqrt(softer), limber };
}
